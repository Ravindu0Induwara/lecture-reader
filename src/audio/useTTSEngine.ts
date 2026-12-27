import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Lecture, PlaybackSpeed, TextChunk, UserPreferences } from '../types/lecture';
import {
  findChunkAtChar,
  findChunkAtTime1x,
  parseLectureText,
  sanitizeForSpeech,
} from '../utils/textParser';
import {
  buildAudioCacheKey,
  sortBrowserVoices,
  synthesizeNeuralAudio,
  warmupKokoroInBackground,
} from './neuralTTS';
import {
  buildGoogleSinhalaTTSUrl,
  buildSinhalaSpeechChunks,
  findSinhalaBrowserVoice,
  translateToSinhala,
} from '../utils/sinhalaTranslator';

export type PlayerStatus = 'idle' | 'playing' | 'paused';
export type PlayerMode = 'lecture' | 'selection';

interface SavedLectureSnapshot {
  lecture: Lecture;
  chunkIndex: number;
  elapsed1x: number;
}

interface UseTTSEngineOptions {
  preferences: UserPreferences;
  onSaveProgress: (lectureId: string, charOffset: number, positionSeconds1x: number) => void;
  onMarkPlayed: (lectureId: string) => void;
}

export function useTTSEngine({
  preferences,
  onSaveProgress,
  onMarkPlayed,
}: UseTTSEngineOptions) {
  const isBrowserSpeechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const isNeuralEngine = preferences.ttsEngine !== 'browser';
  const isSupported = isNeuralEngine || isBrowserSpeechSupported;

  const [status, setStatus] = useState<PlayerStatus>('idle');
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [mode, setMode] = useState<PlayerMode>('lecture');
  const [isSinhalaMode, setIsSinhalaMode] = useState<boolean>(false);
  const [isTranslatingSinhala, setIsTranslatingSinhala] = useState<boolean>(false);
  const [sinhalaText, setSinhalaText] = useState<string | null>(null);
  const [activeLecture, setActiveLecture] = useState<Lecture | null>(null);
  const [selectionText, setSelectionText] = useState<string | null>(null);

  const [speed, setSpeedState] = useState<PlaybackSpeed>(preferences.playbackSpeed);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURIState] = useState<string | null>(preferences.voiceURI);

  const [currentChunkIndex, setCurrentChunkIndex] = useState<number>(0);
  const [elapsed1x, setElapsed1x] = useState<number>(0);
  const [activeCharOffset, setActiveCharOffset] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  // Refs for stable async callbacks without stale closures
  const sessionTokenRef = useRef<number>(0);
  const statusRef = useRef<PlayerStatus>('idle');
  const speedRef = useRef<PlaybackSpeed>(preferences.playbackSpeed);
  const voiceURIRef = useRef<string | null>(preferences.voiceURI);
  const prefsRef = useRef<UserPreferences>(preferences);
  const modeRef = useRef<PlayerMode>('lecture');
  const isSinhalaModeRef = useRef<boolean>(false);
  const activeLectureRef = useRef<Lecture | null>(null);
  const chunksRef = useRef<TextChunk[]>([]);
  const currentChunkIndexRef = useRef<number>(0);
  const elapsed1xRef = useRef<number>(0);
  const lastTickTimeRef = useRef<number>(0);
  const lastSavedTimeRef = useRef<number>(0);
  const savedLectureSnapshotRef = useRef<SavedLectureSnapshot | null>(null);

  // Neural audio element + cache + abort controller
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightCacheRef = useRef<Map<string, Promise<string>>>(new Map());
  const pauseTimerRef = useRef<number | null>(null);

  statusRef.current = status;
  speedRef.current = speed;
  voiceURIRef.current = selectedVoiceURI;
  prefsRef.current = preferences;
  modeRef.current = mode;
  isSinhalaModeRef.current = isSinhalaMode;
  activeLectureRef.current = activeLecture;
  currentChunkIndexRef.current = currentChunkIndex;
  elapsed1xRef.current = elapsed1x;

  // Sync external initial preferences if loaded async
  useEffect(() => {
    setSpeedState(preferences.playbackSpeed);
    speedRef.current = preferences.playbackSpeed;
    if (audioElRef.current) {
      audioElRef.current.playbackRate = preferences.playbackSpeed;
    }
  }, [preferences.playbackSpeed]);

  useEffect(() => {
    setSelectedVoiceURIState(preferences.voiceURI);
    voiceURIRef.current = preferences.voiceURI;
  }, [preferences.voiceURI]);

  // Pre-warm Kokoro AI worker in the background when selected so playback starts faster
  useEffect(() => {
    if (preferences.ttsEngine === 'kokoro-browser') {
      warmupKokoroInBackground();
    }
  }, [preferences.ttsEngine]);

  // Load & smart-sort available SpeechSynthesis voices (Natural/Neural/Google first)
  useEffect(() => {
    if (!isBrowserSpeechSupported) return;

    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      if (available.length > 0) {
        const sorted = sortBrowserVoices(available);
        setVoices(sorted);
        if (!voiceURIRef.current) {
          const preferred = sorted[0];
          if (preferred) {
            setSelectedVoiceURIState(preferred.voiceURI);
            voiceURIRef.current = preferred.voiceURI;
          }
        }
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [isBrowserSpeechSupported]);

  // Cleanup cached object URLs on unmount
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, []);

  // Parse active text into chunks
  const parsedData = useMemo(() => {
    if (mode === 'selection' && isSinhalaMode && sinhalaText) {
      const built = buildSinhalaSpeechChunks(sinhalaText);
      return { paragraphs: [], chunks: built.chunks, totalDuration1x: built.totalDuration1x };
    }
    if (mode === 'selection' && selectionText) {
      return parseLectureText(selectionText);
    }
    if (activeLecture) {
      return parseLectureText(activeLecture.content);
    }
    return { paragraphs: [], chunks: [], totalDuration1x: 0 };
  }, [mode, isSinhalaMode, sinhalaText, selectionText, activeLecture]);

  chunksRef.current = parsedData.chunks;

  const cancelSpeech = useCallback(() => {
    sessionTokenRef.current += 1;
    setIsBuffering(false);
    setIsTranslatingSinhala(false);

    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.ontimeupdate = null;
        audioElRef.current.src = '';
      } catch {
        // Ignore audio cleanup errors
      }
      audioElRef.current = null;
    }

    if (isBrowserSpeechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors on unsupported environments
      }
    }
  }, [isBrowserSpeechSupported]);

  const persistCurrentProgress = useCallback(
    (force = false) => {
      if (modeRef.current !== 'lecture' || !activeLectureRef.current) return;
      const now = Date.now();
      if (!force && now - lastSavedTimeRef.current < 1800) return;
      lastSavedTimeRef.current = now;
      const chunk = chunksRef.current[currentChunkIndexRef.current];
      const charPos = chunk ? chunk.startChar : activeLectureRef.current.lastPositionChar;
      onSaveProgress(activeLectureRef.current.id, charPos, elapsed1xRef.current);
    },
    [onSaveProgress]
  );

  const getOrFetchNeuralAudioUrl = useCallback(
    async (text: string, signal?: AbortSignal): Promise<string> => {
      const currentPrefs = prefsRef.current;
      const key = buildAudioCacheKey(currentPrefs.ttsEngine, currentPrefs, text);
      const cached = audioCacheRef.current.get(key);
      if (cached) return cached;

      // Deduplicate in-flight requests for the same chunk (e.g. prefetch + immediate play)
      let pending = inFlightCacheRef.current.get(key);
      if (!pending) {
        pending = synthesizeNeuralAudio(text, currentPrefs, signal)
          .then((url) => {
            if (audioCacheRef.current.size >= 80) {
              const oldestKey = audioCacheRef.current.keys().next().value;
              if (oldestKey) {
                const oldUrl = audioCacheRef.current.get(oldestKey);
                if (oldUrl) URL.revokeObjectURL(oldUrl);
                audioCacheRef.current.delete(oldestKey);
              }
            }
            audioCacheRef.current.set(key, url);
            // Pre-warm audio decoder in browser
            const prewarm = new Audio(url);
            prewarm.preload = 'auto';
            prewarm.load();
            return url;
          })
          .finally(() => {
            inFlightCacheRef.current.delete(key);
          });
        inFlightCacheRef.current.set(key, pending);
      }

      return pending;
    },
    []
  );

  const prefetchAhead = useCallback(
    async (startIdx: number, token: number) => {
      if (prefsRef.current.ttsEngine === 'browser') return;
      // Sequentially pre-buffer up to 4 chunks ahead so transitions have zero gap
      for (let offset = 1; offset <= 4; offset++) {
        if (sessionTokenRef.current !== token) return;
        const nextChunk = chunksRef.current[startIdx + offset];
        if (!nextChunk) return;
        const text = sanitizeForSpeech(nextChunk.text) || nextChunk.text;
        try {
          await getOrFetchNeuralAudioUrl(text);
        } catch {
          return;
        }
      }
    },
    [getOrFetchNeuralAudioUrl]
  );

  // Core speak function for a given chunk index (supports Browser Speech & Neural Audio)
  const speakChunk = useCallback(
    async (chunkIdx: number, isNaturalAdvance = false) => {
      const currentPrefs = prefsRef.current;
      // Priority for Sinhala:
      // 1. OpenAI / ElevenLabs (if configured)
      // 2. Natural/Neural Browser si-LK voice (e.g., Microsoft Thilini / Sameera in Edge)
      // 3. Google Sinhala TTS audio (works in Chrome/Firefox without OS voice packs)
      const availVoices = isBrowserSpeechSupported ? window.speechSynthesis.getVoices() : [];
      const browserSinhalaVoice = isSinhalaModeRef.current
        ? findSinhalaBrowserVoice(availVoices)
        : null;
      const hasNaturalBrowserSinhala = Boolean(
        browserSinhalaVoice &&
          /natural|neural|online|thilini|sameera/i.test(browserSinhalaVoice.name)
      );

      const useNeural = isSinhalaModeRef.current
        ? currentPrefs.ttsEngine === 'openai' || currentPrefs.ttsEngine === 'elevenlabs'
        : currentPrefs.ttsEngine !== 'browser';
      const useSinhalaAudio =
        isSinhalaModeRef.current && !useNeural && !hasNaturalBrowserSinhala;

      if (!useNeural && !useSinhalaAudio && !isBrowserSpeechSupported) {
        setError('Text-to-Speech is not supported in this browser.');
        setStatus('idle');
        return;
      }

      const chunks = chunksRef.current;
      if (chunks.length === 0 || chunkIdx < 0 || chunkIdx >= chunks.length) {
        setStatus('idle');
        if (modeRef.current === 'lecture' && activeLectureRef.current) {
          onSaveProgress(activeLectureRef.current.id, 0, 0);
        }
        return;
      }

      if (!isNaturalAdvance) {
        cancelSpeech();
      } else {
        sessionTokenRef.current += 1;
      }
      const token = sessionTokenRef.current;
      const chunk = chunks[chunkIdx];

      setError(null);
      setCurrentChunkIndex(chunkIdx);
      currentChunkIndexRef.current = chunkIdx;
      setActiveCharOffset(chunk.startChar);
      setElapsed1x(chunk.startTime1x);
      elapsed1xRef.current = chunk.startTime1x;
      lastTickTimeRef.current = performance.now();
      setStatus('playing');
      statusRef.current = 'playing';

      const speakableText = isSinhalaModeRef.current
        ? chunk.text
        : sanitizeForSpeech(chunk.text) || chunk.text;

      if (useNeural) {
        const controller = new AbortController();
        abortControllerRef.current = controller;
        setIsBuffering(true);

        try {
          const audioUrl = await getOrFetchNeuralAudioUrl(speakableText, controller.signal);
          if (sessionTokenRef.current !== token) return;

          setIsBuffering(false);
          const audio = new Audio(audioUrl);
          audio.playbackRate = speedRef.current;
          audio.preservesPitch = true;
          audioElRef.current = audio;

          // Prefetch next 3 chunks sequentially in background for gapless transitions
          prefetchAhead(chunkIdx, token);

          audio.ontimeupdate = () => {
            if (sessionTokenRef.current !== token) return;
            if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
              const frac = Math.min(1, audio.currentTime / audio.duration);
              const nextElapsed = chunk.startTime1x + chunk.duration1x * frac;
              setElapsed1x(nextElapsed);
              elapsed1xRef.current = nextElapsed;
              setActiveCharOffset(
                chunk.startChar + Math.floor(chunk.text.length * frac)
              );
              persistCurrentProgress(false);
            }
          };

          audio.onended = () => {
            if (sessionTokenRef.current !== token) return;
            const nextIdx = chunkIdx + 1;
            if (nextIdx < chunksRef.current.length) {
              persistCurrentProgress(false);
              const basePauseMs = chunk.isHeading ? 300 : chunk.isParagraphEnd ? 220 : 0;
              if (basePauseMs === 0) {
                speakChunk(nextIdx, true);
              } else {
                const pauseMs = Math.round(basePauseMs / Math.max(0.75, speedRef.current));
                pauseTimerRef.current = window.setTimeout(() => {
                  pauseTimerRef.current = null;
                  if (sessionTokenRef.current === token) {
                    speakChunk(nextIdx, true);
                  }
                }, pauseMs);
              }
            } else {
              setStatus('idle');
              statusRef.current = 'idle';
              setCurrentChunkIndex(0);
              setElapsed1x(0);
              setActiveCharOffset(0);
              if (modeRef.current === 'lecture' && activeLectureRef.current) {
                onSaveProgress(activeLectureRef.current.id, 0, 0);
              }
            }
          };

          audio.onerror = () => {
            if (sessionTokenRef.current !== token) return;
            setError('Failed to play generated neural audio.');
            setStatus('paused');
            statusRef.current = 'paused';
          };

          await audio.play();
        } catch (err) {
          if (sessionTokenRef.current !== token) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setIsBuffering(false);
          setError(err instanceof Error ? err.message : 'Failed to generate neural speech.');
          setStatus('paused');
          statusRef.current = 'paused';
        }
        return;
      }

      if (useSinhalaAudio) {
        setIsBuffering(true);
        try {
          const ttsUrl = buildGoogleSinhalaTTSUrl(speakableText);
          const audio = new Audio();
          (audio as HTMLAudioElement & { referrerPolicy?: string }).referrerPolicy = 'no-referrer';
          audio.src = ttsUrl;
          // Slightly slower pacing (0.92x) makes Sinhala pronunciation clearer to follow
          audio.playbackRate = Math.max(0.5, Number((speedRef.current * 0.92).toFixed(2)));
          audio.preservesPitch = true;
          audioElRef.current = audio;

          // Preload next Sinhala chunk for smooth transition
          const nextSinhalaChunk = chunksRef.current[chunkIdx + 1];
          if (nextSinhalaChunk) {
            const preload = new Audio();
            (preload as HTMLAudioElement & { referrerPolicy?: string }).referrerPolicy = 'no-referrer';
            preload.preload = 'auto';
            preload.src = buildGoogleSinhalaTTSUrl(nextSinhalaChunk.text);
          }

          audio.oncanplay = () => {
            if (sessionTokenRef.current === token) {
              setIsBuffering(false);
            }
          };

          audio.ontimeupdate = () => {
            if (sessionTokenRef.current !== token) return;
            if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
              const frac = Math.min(1, audio.currentTime / audio.duration);
              const nextElapsed = chunk.startTime1x + chunk.duration1x * frac;
              setElapsed1x(nextElapsed);
              elapsed1xRef.current = nextElapsed;
              persistCurrentProgress(false);
            }
          };

          audio.onended = () => {
            if (sessionTokenRef.current !== token) return;
            const nextIdx = chunkIdx + 1;
            if (nextIdx < chunksRef.current.length) {
              const pauseMs = Math.round(220 / Math.max(0.75, speedRef.current));
              pauseTimerRef.current = window.setTimeout(() => {
                pauseTimerRef.current = null;
                if (sessionTokenRef.current === token) {
                  speakChunk(nextIdx, true);
                }
              }, pauseMs);
            } else {
              setStatus('idle');
              statusRef.current = 'idle';
              setCurrentChunkIndex(0);
              setElapsed1x(0);
              setActiveCharOffset(0);
            }
          };

          audio.onerror = () => {
            if (sessionTokenRef.current !== token) return;
            setIsBuffering(false);
            // Fallback to browser SpeechSynthesis if available
            const avail = isBrowserSpeechSupported ? window.speechSynthesis.getVoices() : [];
            const siVoice = findSinhalaBrowserVoice(avail);
            if (isBrowserSpeechSupported && siVoice) {
              const u = new SpeechSynthesisUtterance(speakableText);
              u.voice = siVoice;
              u.lang = siVoice.lang;
              u.rate = speedRef.current;
              u.onend = () => {
                if (sessionTokenRef.current !== token) return;
                const nextIdx = chunkIdx + 1;
                if (nextIdx < chunksRef.current.length) {
                  speakChunk(nextIdx, true);
                } else {
                  setStatus('idle');
                  statusRef.current = 'idle';
                }
              };
              window.speechSynthesis.speak(u);
              return;
            }
            setError('Unable to play Sinhala audio. Please check your internet connection.');
            setStatus('paused');
            statusRef.current = 'paused';
          };

          await audio.play();
          setIsBuffering(false);
          return;
        } catch {
          if (sessionTokenRef.current !== token) return;
          setIsBuffering(false);
          // Fall through to browser speechSynthesis fallback
        }
      }

      // Browser Web Speech API path
      const utterance = new SpeechSynthesisUtterance(speakableText);
      utterance.rate = chunk.isHeading
        ? Math.max(0.5, Number((speedRef.current * 0.94).toFixed(2)))
        : speedRef.current;

      const availableVoices = window.speechSynthesis.getVoices();
      if (isSinhalaModeRef.current) {
        const sinhalaVoice = findSinhalaBrowserVoice(availableVoices);
        if (sinhalaVoice) {
          utterance.voice = sinhalaVoice;
          utterance.lang = sinhalaVoice.lang;
        } else {
          utterance.lang = 'si-LK';
        }
      } else {
        const matchedVoice = availableVoices.find((v) => v.voiceURI === voiceURIRef.current);
        if (matchedVoice) {
          utterance.voice = matchedVoice;
          utterance.lang = matchedVoice.lang;
        }
      }

      utterance.onboundary = (event) => {
        if (sessionTokenRef.current !== token) return;
        if (typeof event.charIndex === 'number') {
          setActiveCharOffset(chunk.startChar + event.charIndex);
        }
      };

      utterance.onend = () => {
        if (sessionTokenRef.current !== token) return;
        const nextIdx = chunkIdx + 1;
        if (nextIdx < chunksRef.current.length) {
          persistCurrentProgress(false);
          const basePauseMs = chunk.isHeading ? 300 : chunk.isParagraphEnd ? 220 : 0;
          if (basePauseMs === 0) {
            speakChunk(nextIdx, true);
          } else {
            const pauseMs = Math.round(basePauseMs / Math.max(0.75, speedRef.current));
            pauseTimerRef.current = window.setTimeout(() => {
              pauseTimerRef.current = null;
              if (sessionTokenRef.current === token) {
                speakChunk(nextIdx, true);
              }
            }, pauseMs);
          }
        } else {
          setStatus('idle');
          statusRef.current = 'idle';
          setCurrentChunkIndex(0);
          setElapsed1x(0);
          setActiveCharOffset(0);
          if (modeRef.current === 'lecture' && activeLectureRef.current) {
            onSaveProgress(activeLectureRef.current.id, 0, 0);
          }
        }
      };

      utterance.onerror = (event) => {
        if (sessionTokenRef.current !== token) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        setError(`Speech engine error: ${event.error || 'Unable to play audio.'}`);
        setStatus('paused');
        statusRef.current = 'paused';
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to start speech synthesis.');
        setStatus('idle');
      }
    },
    [
      cancelSpeech,
      getOrFetchNeuralAudioUrl,
      isBrowserSpeechSupported,
      onSaveProgress,
      persistCurrentProgress,
      prefetchAhead,
    ]
  );

  // Smooth progress ticker while playing in browser speech mode
  useEffect(() => {
    if (status !== 'playing' || isNeuralEngine) return;

    const interval = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = (now - lastTickTimeRef.current) / 1000;
      lastTickTimeRef.current = now;

      const chunk = chunksRef.current[currentChunkIndexRef.current];
      if (!chunk) return;

      const maxChunkEnd = chunk.startTime1x + chunk.duration1x;
      const nextElapsed = Math.min(maxChunkEnd, elapsed1xRef.current + deltaSec * speedRef.current);
      setElapsed1x(nextElapsed);
      elapsed1xRef.current = nextElapsed;
      persistCurrentProgress(false);
    }, 150);

    return () => window.clearInterval(interval);
  }, [status, isNeuralEngine, persistCurrentProgress]);

  // Save progress on unmount / page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      persistCurrentProgress(true);
      cancelSpeech();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      cancelSpeech();
    };
  }, [cancelSpeech, persistCurrentProgress]);

  const loadLecture = useCallback(
    (lecture: Lecture, autoPlay = false) => {
      const isSameLecture = activeLectureRef.current?.id === lecture.id && modeRef.current === 'lecture';
      if (isSameLecture && !autoPlay) return;

      cancelSpeech();
      savedLectureSnapshotRef.current = null;
      setMode('lecture');
      modeRef.current = 'lecture';
      setIsSinhalaMode(false);
      isSinhalaModeRef.current = false;
      setSinhalaText(null);
      setSelectionText(null);
      setActiveLecture(lecture);
      activeLectureRef.current = lecture;

      const parsed = parseLectureText(lecture.content);
      chunksRef.current = parsed.chunks;

      const startIdx =
        lecture.lastPositionSeconds > 0
          ? findChunkAtTime1x(parsed.chunks, lecture.lastPositionSeconds)
          : lecture.lastPositionChar > 0
          ? findChunkAtChar(parsed.chunks, lecture.lastPositionChar)
          : 0;

      const startChunk = parsed.chunks[startIdx];
      const startTime = startChunk ? startChunk.startTime1x : 0;

      setCurrentChunkIndex(startIdx);
      currentChunkIndexRef.current = startIdx;
      setElapsed1x(startTime);
      elapsed1xRef.current = startTime;
      setActiveCharOffset(startChunk ? startChunk.startChar : 0);

      if (autoPlay && parsed.chunks.length > 0) {
        onMarkPlayed(lecture.id);
        speakChunk(startIdx);
      } else {
        setStatus('idle');
        statusRef.current = 'idle';
      }
    },
    [cancelSpeech, onMarkPlayed, speakChunk]
  );

  const play = useCallback(() => {
    if (chunksRef.current.length === 0) return;
    if (modeRef.current === 'lecture' && activeLectureRef.current) {
      onMarkPlayed(activeLectureRef.current.id);
    }
    speakChunk(currentChunkIndexRef.current);
  }, [onMarkPlayed, speakChunk]);

  const pause = useCallback(() => {
    cancelSpeech();
    setStatus('paused');
    statusRef.current = 'paused';
    persistCurrentProgress(true);
  }, [cancelSpeech, persistCurrentProgress]);

  const stop = useCallback(() => {
    cancelSpeech();
    setStatus('idle');
    statusRef.current = 'idle';
    setCurrentChunkIndex(0);
    currentChunkIndexRef.current = 0;
    setElapsed1x(0);
    elapsed1xRef.current = 0;
    setActiveCharOffset(0);
    if (modeRef.current === 'lecture' && activeLectureRef.current) {
      onSaveProgress(activeLectureRef.current.id, 0, 0);
    }
  }, [cancelSpeech, onSaveProgress]);

  const seekToSeconds = useCallback(
    (targetWallSeconds: number) => {
      const total1x = parsedData.totalDuration1x;
      if (total1x <= 0 || chunksRef.current.length === 0) return;

      const clampedWall = Math.max(0, Math.min(targetWallSeconds, total1x / speedRef.current));
      const target1x = clampedWall * speedRef.current;
      const targetIdx = findChunkAtTime1x(chunksRef.current, target1x);
      const targetChunk = chunksRef.current[targetIdx];

      const wasPlaying = statusRef.current === 'playing';
      setCurrentChunkIndex(targetIdx);
      currentChunkIndexRef.current = targetIdx;
      setElapsed1x(targetChunk ? targetChunk.startTime1x : target1x);
      elapsed1xRef.current = targetChunk ? targetChunk.startTime1x : target1x;
      setActiveCharOffset(targetChunk ? targetChunk.startChar : 0);

      if (wasPlaying) {
        speakChunk(targetIdx);
      } else {
        persistCurrentProgress(true);
      }
    },
    [parsedData.totalDuration1x, persistCurrentProgress, speakChunk]
  );

  const skipBySeconds = useCallback(
    (deltaWallSeconds: number) => {
      const currentWall = elapsed1xRef.current / speedRef.current;
      seekToSeconds(currentWall + deltaWallSeconds);
    },
    [seekToSeconds]
  );

  const setSpeed = useCallback(
    (newSpeed: PlaybackSpeed) => {
      setSpeedState(newSpeed);
      speedRef.current = newSpeed;
      if (audioElRef.current) {
        audioElRef.current.playbackRate = newSpeed;
        return;
      }
      if (statusRef.current === 'playing') {
        speakChunk(currentChunkIndexRef.current);
      }
    },
    [speakChunk]
  );

  const setVoiceURI = useCallback(
    (uri: string) => {
      setSelectedVoiceURIState(uri);
      voiceURIRef.current = uri;
      if (statusRef.current === 'playing' && prefsRef.current.ttsEngine === 'browser') {
        speakChunk(currentChunkIndexRef.current);
      }
    },
    [speakChunk]
  );

  const playFromChar = useCallback(
    (lecture: Lecture, charOffset: number) => {
      const isDifferent = activeLectureRef.current?.id !== lecture.id || modeRef.current !== 'lecture';
      if (isDifferent) {
        savedLectureSnapshotRef.current = null;
        setMode('lecture');
        modeRef.current = 'lecture';
        setIsSinhalaMode(false);
        isSinhalaModeRef.current = false;
        setSinhalaText(null);
        setSelectionText(null);
        setActiveLecture(lecture);
        activeLectureRef.current = lecture;
        const parsed = parseLectureText(lecture.content);
        chunksRef.current = parsed.chunks;
      }
      const targetIdx = findChunkAtChar(chunksRef.current, charOffset);
      onMarkPlayed(lecture.id);
      speakChunk(targetIdx);
    },
    [onMarkPlayed, speakChunk]
  );

  const playSelection = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (modeRef.current === 'lecture' && activeLectureRef.current) {
        savedLectureSnapshotRef.current = {
          lecture: activeLectureRef.current,
          chunkIndex: currentChunkIndexRef.current,
          elapsed1x: elapsed1xRef.current,
        };
        persistCurrentProgress(true);
      }

      cancelSpeech();
      setMode('selection');
      modeRef.current = 'selection';
      setIsSinhalaMode(false);
      isSinhalaModeRef.current = false;
      setSinhalaText(null);
      setSelectionText(trimmed);

      const parsed = parseLectureText(trimmed);
      chunksRef.current = parsed.chunks;
      setCurrentChunkIndex(0);
      currentChunkIndexRef.current = 0;
      setElapsed1x(0);
      elapsed1xRef.current = 0;
      setActiveCharOffset(0);

      if (parsed.chunks.length > 0) {
        speakChunk(0);
      }
    },
    [cancelSpeech, persistCurrentProgress, speakChunk]
  );

  const playInSinhala = useCallback(
    async (englishText: string) => {
      const trimmed = englishText.trim();
      if (!trimmed) return;

      if (modeRef.current === 'lecture' && activeLectureRef.current) {
        savedLectureSnapshotRef.current = {
          lecture: activeLectureRef.current,
          chunkIndex: currentChunkIndexRef.current,
          elapsed1x: elapsed1xRef.current,
        };
        persistCurrentProgress(true);
      }

      cancelSpeech();
      const token = sessionTokenRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setError(null);
      setMode('selection');
      modeRef.current = 'selection';
      setIsSinhalaMode(true);
      isSinhalaModeRef.current = true;
      setSelectionText(trimmed);
      setSinhalaText(null);
      setIsTranslatingSinhala(true);
      setStatus('idle');
      statusRef.current = 'idle';

      try {
        const translated = await translateToSinhala(trimmed, controller.signal);
        if (sessionTokenRef.current !== token) return;

        setIsTranslatingSinhala(false);
        setSinhalaText(translated);

        const built = buildSinhalaSpeechChunks(translated);
        chunksRef.current = built.chunks;
        setCurrentChunkIndex(0);
        currentChunkIndexRef.current = 0;
        setElapsed1x(0);
        elapsed1xRef.current = 0;
        setActiveCharOffset(0);

        if (built.chunks.length > 0) {
          speakChunk(0);
        }
      } catch (err) {
        if (sessionTokenRef.current !== token) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsTranslatingSinhala(false);
        setError(
          err instanceof Error
            ? `Sinhala translation error: ${err.message}`
            : 'Unable to translate text to Sinhala.'
        );
      }
    },
    [cancelSpeech, persistCurrentProgress, speakChunk]
  );

  const returnToFullLecture = useCallback(
    (autoPlay = false) => {
      const snapshot = savedLectureSnapshotRef.current;
      const targetLecture = snapshot?.lecture || activeLectureRef.current;
      if (!targetLecture) return;

      cancelSpeech();
      setMode('lecture');
      modeRef.current = 'lecture';
      setIsSinhalaMode(false);
      isSinhalaModeRef.current = false;
      setSinhalaText(null);
      setSelectionText(null);
      setActiveLecture(targetLecture);
      activeLectureRef.current = targetLecture;

      const parsed = parseLectureText(targetLecture.content);
      chunksRef.current = parsed.chunks;

      const idx = snapshot ? Math.min(snapshot.chunkIndex, Math.max(0, parsed.chunks.length - 1)) : 0;
      const chunk = parsed.chunks[idx];
      const pos1x = snapshot ? snapshot.elapsed1x : chunk ? chunk.startTime1x : 0;

      setCurrentChunkIndex(idx);
      currentChunkIndexRef.current = idx;
      setElapsed1x(pos1x);
      elapsed1xRef.current = pos1x;
      setActiveCharOffset(chunk ? chunk.startChar : 0);
      savedLectureSnapshotRef.current = null;

      if (autoPlay && parsed.chunks.length > 0) {
        speakChunk(idx);
      } else {
        setStatus('paused');
        statusRef.current = 'paused';
      }
    },
    [cancelSpeech, speakChunk]
  );

  const totalSeconds = parsedData.totalDuration1x / speed;
  const elapsedSeconds = Math.min(totalSeconds, elapsed1x / speed);
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const activeChunk = parsedData.chunks[currentChunkIndex] ?? null;
  const hasSinhalaVoice = useMemo(() => Boolean(findSinhalaBrowserVoice(voices)), [voices]);

  return {
    isSupported,
    isBuffering,
    status,
    mode,
    isSinhalaMode,
    isTranslatingSinhala,
    sinhalaText,
    hasSinhalaVoice,
    activeLecture,
    selectionText,
    speed,
    voices,
    selectedVoiceURI,
    currentChunkIndex,
    activeChunk,
    activeCharOffset,
    elapsedSeconds,
    totalSeconds,
    remainingSeconds,
    paragraphs: parsedData.paragraphs,
    chunks: parsedData.chunks,
    error,
    loadLecture,
    play,
    pause,
    stop,
    seekToSeconds,
    skipBySeconds,
    setSpeed,
    setVoiceURI,
    playFromChar,
    playSelection,
    playInSinhala,
    returnToFullLecture,
    syncActiveLecture: (updated: Lecture) => {
      if (activeLectureRef.current?.id === updated.id) {
        setActiveLecture(updated);
        activeLectureRef.current = updated;
      }
    },
  };
}
