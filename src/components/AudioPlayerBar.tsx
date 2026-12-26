import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Square,
  Undo2,
  Volume2,
} from 'lucide-react';
import {
  type Lecture,
  type PlaybackSpeed,
  type Subject,
  type TTSEngineType,
} from '../types/lecture';
import type { PlayerMode, PlayerStatus } from '../audio/useTTSEngine';
import { isNaturalBrowserVoice, subscribeKokoroProgress } from '../audio/neuralTTS';
import { formatTime } from '../utils/textParser';

interface AudioPlayerBarProps {
  status: PlayerStatus;
  isBuffering: boolean;
  mode: PlayerMode;
  isSinhalaMode?: boolean;
  activeLecture: Lecture | null;
  subject?: Subject;
  ttsEngine: TTSEngineType;
  activeVoiceLabel: string;
  speed: PlaybackSpeed;
  voices: SpeechSynthesisVoice[];
  selectedVoiceURI: string | null;
  elapsedSeconds: number;
  totalSeconds: number;
  error: string | null;
  isSupported: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onSkipBackward: () => void;
  onSkipForward: () => void;
  onSeek: (seconds: number) => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onVoiceChange: (uri: string) => void;
  onOpenVoiceSettings: () => void;
  onUseFreeAIVoice: () => void;
  onUseBrowserVoice: () => void;
  onReturnToLecture: () => void;
  onOpenReader: () => void;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  status,
  isBuffering,
  mode,
  isSinhalaMode = false,
  activeLecture,
  subject,
  ttsEngine,
  activeVoiceLabel,
  speed,
  voices,
  selectedVoiceURI,
  elapsedSeconds,
  totalSeconds,
  error,
  isSupported,
  onPlay,
  onPause,
  onStop,
  onSkipBackward,
  onSkipForward,
  onSeek,
  onSpeedChange,
  onVoiceChange,
  onOpenVoiceSettings,
  onUseFreeAIVoice,
  onUseBrowserVoice,
  onReturnToLecture,
  onOpenReader,
}) => {
  const [draggingValue, setDraggingValue] = useState<number | null>(null);
  const [kokoroStatus, setKokoroStatus] = useState<{ progress: number; status: string } | null>(
    null
  );

  useEffect(() => {
    return subscribeKokoroProgress((info) => {
      setKokoroStatus(info.progress >= 100 ? null : info);
    });
  }, []);

  if (!activeLecture && mode !== 'selection') {
    return null;
  }

  const displayElapsed = draggingValue !== null ? draggingValue : elapsedSeconds;
  const displayRemaining = Math.max(0, totalSeconds - displayElapsed);
  const progressPercent = totalSeconds > 0 ? Math.min(100, (displayElapsed / totalSeconds) * 100) : 0;

  return (
    <div className="liquid-glass-strong fixed bottom-18 left-3 right-3 z-40 overflow-hidden rounded-3xl transition-all md:bottom-4 md:left-72 md:right-6">
      {isBuffering && ttsEngine === 'kokoro-browser' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-4 py-1.5 text-xs text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/70 dark:text-indigo-200">
          <div className="flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span>
              {kokoroStatus
                ? `${kokoroStatus.status} (${kokoroStatus.progress}%)`
                : 'Generating realistic AI speech...'}
            </span>
          </div>
          <button
            type="button"
            onClick={onUseBrowserVoice}
            className="rounded-lg border border-indigo-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300"
          >
            Play Instantly with Browser Voice
          </button>
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-1.5 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/60 dark:text-rose-300">
          <span>{error}</span>
          {ttsEngine !== 'kokoro-browser' && (
            <button
              type="button"
              onClick={onUseFreeAIVoice}
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
            >
              Switch to Free AI Voice
            </button>
          )}
        </div>
      )}

      {!isSupported && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/60 dark:text-amber-300">
          Web Speech API is unavailable in this browser. Try Chrome, Edge, or Safari for audio playback.
        </div>
      )}

      {/* Draggable progress bar at top edge of player */}
      <div className="group relative flex h-1.5 w-full cursor-pointer items-center bg-slate-200/60 dark:bg-white/10">
        <div
          className="pointer-events-none h-full bg-gradient-to-r from-indigo-500 via-blue-500 to-sky-400 transition-all duration-100"
          style={{ width: `${progressPercent}%` }}
        />
        <input
          type="range"
          aria-label="Playback progress"
          min={0}
          max={Math.max(1, totalSeconds)}
          step={0.5}
          value={displayElapsed}
          onChange={(e) => setDraggingValue(Number(e.target.value))}
          onPointerUp={(e) => {
            const val = Number((e.target as HTMLInputElement).value);
            setDraggingValue(null);
            onSeek(val);
          }}
          onKeyUp={(e) => {
            const val = Number((e.target as HTMLInputElement).value);
            setDraggingValue(null);
            onSeek(val);
          }}
          onBlur={() => {
            if (draggingValue !== null) {
              const val = draggingValue;
              setDraggingValue(null);
              onSeek(val);
            }
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>

      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-3 py-2.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        {/* Left: Track / Lecture Info */}
        <div className="flex min-w-0 items-center justify-between gap-3 lg:w-1/3">
          <button
            type="button"
            onClick={onOpenReader}
            className="flex min-w-0 items-center gap-3 text-left group"
            title="Open Reading View"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-400 dark:group-hover:bg-indigo-900/70">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {mode === 'selection' ? (
                  isSinhalaMode ? (
                    <span className="inline-flex items-center rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                      සිංහල · Sinhala
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                      Selection
                    </span>
                  )
                ) : (
                  subject && (
                    <span className="truncate text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      {subject.name}
                    </span>
                  )
                )}
              </div>
              <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                {mode === 'selection'
                  ? isSinhalaMode
                    ? 'Sinhala Concept Explanation'
                    : 'Selected Text Excerpt'
                  : activeLecture?.lectureNumber
                  ? `${activeLecture.lectureNumber} – ${activeLecture.title}`
                  : activeLecture?.title}
              </p>
            </div>
          </button>

          {mode === 'selection' && (
            <button
              type="button"
              onClick={onReturnToLecture}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Return to Lecture</span>
            </button>
          )}
        </div>

        {/* Center: Main Transport Controls + Time */}
        <div className="flex items-center justify-between gap-2 sm:justify-center sm:gap-4">
          <span className="w-12 text-right font-mono text-xs text-slate-500 dark:text-slate-400">
            {formatTime(displayElapsed)}
          </span>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onSkipBackward}
              title="Back 15 seconds"
              aria-label="Backward 15 seconds"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="absolute text-[8px] font-bold leading-none pt-0.5">15</span>
            </button>

            {isBuffering ? (
              <button
                type="button"
                onClick={onPause}
                title="Generating realistic voice..."
                aria-label="Generating audio"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/30"
              >
                <Loader2 className="h-5 w-5 animate-spin" />
              </button>
            ) : status === 'playing' ? (
              <button
                type="button"
                onClick={onPause}
                title="Pause"
                aria-label="Pause"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/30 transition hover:brightness-110 active:scale-95"
              >
                <Pause className="h-5 w-5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onPlay}
                title="Play"
                aria-label="Play"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/30 transition hover:brightness-110 active:scale-95"
              >
                <Play className="h-5 w-5 translate-x-0.5 fill-current" />
              </button>
            )}

            <button
              type="button"
              onClick={onStop}
              title="Stop"
              aria-label="Stop"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-rose-400"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onSkipForward}
              title="Forward 15 seconds"
              aria-label="Forward 15 seconds"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCw className="h-4 w-4" />
              <span className="absolute text-[8px] font-bold leading-none pt-0.5">15</span>
            </button>
          </div>

          <span className="w-14 font-mono text-xs text-slate-500 dark:text-slate-400">
            -{formatTime(displayRemaining)}
          </span>
        </div>

        {/* Right: Speed & Voice Controls */}
        <div className="flex flex-wrap items-center justify-end gap-2 lg:w-1/3">
          <div
            className="flex items-center gap-2 rounded-full border border-white/60 bg-white/55 px-3 py-1.5 backdrop-blur-md dark:border-white/10 dark:bg-white/10"
            title="Drag to adjust playback speed (click number to reset to 1x)"
          >
            <button
              type="button"
              onClick={() => onSpeedChange(1)}
              className="w-10 text-left font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {speed.toFixed(2).replace(/\.00$/, '')}x
            </button>
            <input
              type="range"
              aria-label="Playback speed"
              min={0.5}
              max={2.5}
              step={0.05}
              value={speed}
              onChange={(e) => onSpeedChange(Number(e.target.value) as PlaybackSpeed)}
              className="h-1.5 w-20 cursor-pointer accent-indigo-600 dark:accent-indigo-400"
            />
          </div>

          {ttsEngine === 'browser' && voices.length > 0 && (
            <div className="flex min-w-0 max-w-[170px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800">
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
              <select
                aria-label="Select voice"
                value={selectedVoiceURI || ''}
                onChange={(e) => onVoiceChange(e.target.value)}
                className="w-full truncate bg-transparent text-xs text-slate-700 outline-none dark:text-slate-200"
              >
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI} className="dark:bg-slate-900">
                    {isNaturalBrowserVoice(v) ? '★ ' : ''}
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenVoiceSettings}
            title="Configure realistic AI & browser voice models"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="max-w-[110px] truncate">{activeVoiceLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
