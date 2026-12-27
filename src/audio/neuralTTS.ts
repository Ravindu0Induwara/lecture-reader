import type { TTSEngineType, UserPreferences } from '../types/lecture';

export interface VoiceOption {
  id: string;
  name: string;
  description?: string;
}

export const OPENAI_VOICES: VoiceOption[] = [
  { id: 'nova', name: 'Nova', description: 'Warm, clear female voice (great for lectures)' },
  { id: 'alloy', name: 'Alloy', description: 'Balanced, neutral studio voice' },
  { id: 'ash', name: 'Ash', description: 'Expressive, conversational male voice' },
  { id: 'coral', name: 'Coral', description: 'Bright, natural female voice' },
  { id: 'sage', name: 'Sage', description: 'Calm, articulate narrator voice' },
  { id: 'onyx', name: 'Onyx', description: 'Deep, authoritative male voice' },
  { id: 'shimmer', name: 'Shimmer', description: 'Soft, pleasant female voice' },
  { id: 'echo', name: 'Echo', description: 'Smooth, steady male voice' },
  { id: 'fable', name: 'Fable', description: 'Warm storytelling voice' },
  { id: 'ballad', name: 'Ballad', description: 'Rich, melodic narrator voice' },
];

export const ELEVENLABS_DEFAULT_VOICES: VoiceOption[] = [
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', description: 'Calm, natural American female' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', description: 'Soft, conversational female' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', description: 'Deep, clear male narrator' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', description: 'Well-rounded, expressive male' },
  { id: 'TxGEqnHWrfWFTfGW9XjX', name: 'Josh', description: 'Young, natural male' },
  { id: 'MF3mGyEYCl7XYWbV9V6O', name: 'Elli', description: 'Clear, youthful female' },
];

export const LOCAL_KOKORO_VOICES: VoiceOption[] = [
  { id: 'af_heart', name: 'Heart (US Female)', description: 'Kokoro flagship natural female' },
  { id: 'af_bella', name: 'Bella (US Female)', description: 'Warm, expressive female' },
  { id: 'af_nicole', name: 'Nicole (US Female)', description: 'Calm, clear study narrator' },
  { id: 'am_adam', name: 'Adam (US Male)', description: 'Clear, natural male' },
  { id: 'am_michael', name: 'Michael (US Male)', description: 'Smooth, articulate male' },
  { id: 'bf_emma', name: 'Emma (UK Female)', description: 'Natural British female' },
  { id: 'bm_george', name: 'George (UK Male)', description: 'Natural British male' },
];

export function isNaturalBrowserVoice(voice: SpeechSynthesisVoice): boolean {
  return /natural|neural|online|google|wavenet|studio/i.test(voice.name);
}

export function sortBrowserVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const score = (v: SpeechSynthesisVoice): number => {
    let s = 0;
    if (/natural|neural/i.test(v.name)) s += 100;
    if (/online/i.test(v.name)) s += 50;
    if (/google/i.test(v.name)) s += 40;
    if (v.lang.startsWith('en')) s += 20;
    if (!v.localService) s += 10;
    if (v.default) s += 5;
    return s;
  };

  return [...voices].sort((a, b) => {
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export async function fetchElevenLabsVoices(apiKey: string): Promise<VoiceOption[]> {
  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey.trim() },
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs error (${res.status}): Check your API key.`);
  }
  const data = (await res.json()) as {
    voices?: Array<{ voice_id: string; name: string; labels?: Record<string, string> }>;
  };
  return (data.voices || []).map((v) => ({
    id: v.voice_id,
    name: v.name,
    description: v.labels ? Object.values(v.labels).slice(0, 2).join(', ') : undefined,
  }));
}

export function buildAudioCacheKey(engine: TTSEngineType, prefs: UserPreferences, text: string): string {
  switch (engine) {
    case 'kokoro-browser':
      return `kokoro-browser:${prefs.kokoroVoice}:${text}`;
    case 'openai':
      return `openai:${prefs.openaiModel}:${prefs.openaiVoice}:${text}`;
    case 'elevenlabs':
      return `elevenlabs:${prefs.elevenlabsVoiceId}:${text}`;
    case 'local':
      return `local:${prefs.localTtsUrl}:${prefs.localTtsVoice}:${text}`;
    default:
      return `browser:${text}`;
  }
}

let kokoroWorker: Worker | null = null;
let kokoroRequestId = 0;
const kokoroPending = new Map<
  number,
  { resolve: (blob: Blob) => void; reject: (err: Error) => void }
>();
const kokoroProgressListeners = new Set<(info: { progress: number; status: string }) => void>();

export function subscribeKokoroProgress(
  listener: (info: { progress: number; status: string }) => void
): () => void {
  kokoroProgressListeners.add(listener);
  return () => {
    kokoroProgressListeners.delete(listener);
  };
}

function getKokoroWorker(): Worker {
  if (!kokoroWorker) {
    kokoroWorker = new Worker(new URL('./kokoroWorker.ts', import.meta.url), {
      type: 'module',
    });
    kokoroWorker.onmessage = (
      event: MessageEvent<
        | { type: 'progress'; progress: number; status: string }
        | { type: 'result'; id: number; blob: Blob }
        | { type: 'error'; id: number; message: string }
      >
    ) => {
      const msg = event.data;
      if (msg.type === 'progress') {
        kokoroProgressListeners.forEach((fn) =>
          fn({ progress: msg.progress, status: msg.status })
        );
        return;
      }
      const pending = kokoroPending.get(msg.id);
      if (!pending) return;
      kokoroPending.delete(msg.id);
      if (msg.type === 'result') {
        pending.resolve(msg.blob);
      } else {
        pending.reject(new Error(msg.message));
      }
    };
    kokoroWorker.onerror = () => {
      kokoroPending.forEach((p) =>
        p.reject(new Error('AI voice worker encountered an error.'))
      );
      kokoroPending.clear();
      kokoroWorker?.terminate();
      kokoroWorker = null;
    };
  }
  return kokoroWorker;
}

function generateKokoroInWorker(
  text: string,
  voice: string,
  signal?: AbortSignal
): Promise<Blob> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  const worker = getKokoroWorker();
  const id = ++kokoroRequestId;

  return new Promise<Blob>((resolve, reject) => {
    const onAbort = () => {
      kokoroPending.delete(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    kokoroPending.set(id, {
      resolve: (blob) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(blob);
      },
      reject: (err) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
    });

    worker.postMessage({ id, text, voice });
  });
}

export function warmupKokoroInBackground(): void {
  try {
    const worker = getKokoroWorker();
    worker.postMessage({ type: 'warmup', id: 0, text: '', voice: 'af_heart' });
  } catch {
    // Ignore background warmup errors
  }
}

export async function synthesizeNeuralAudio(
  text: string,
  prefs: UserPreferences,
  signal?: AbortSignal
): Promise<string> {
  if (prefs.ttsEngine === 'kokoro-browser') {
    const blob = await generateKokoroInWorker(text, prefs.kokoroVoice || 'af_heart', signal);
    return URL.createObjectURL(blob);
  }
  if (prefs.ttsEngine === 'openai') {
    if (!prefs.openaiApiKey.trim()) {
      throw new Error('OpenAI API key is missing. Open Voice Settings to add your key.');
    }
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${prefs.openaiApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: prefs.openaiModel || 'gpt-4o-mini-tts',
        input: text,
        voice: prefs.openaiVoice || 'nova',
        response_format: 'mp3',
      }),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenAI TTS error (${res.status}): ${errText || res.statusText}`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  if (prefs.ttsEngine === 'elevenlabs') {
    if (!prefs.elevenlabsApiKey.trim()) {
      throw new Error('ElevenLabs API key is missing. Open Voice Settings to add your key.');
    }
    const voiceId = prefs.elevenlabsVoiceId || ELEVENLABS_DEFAULT_VOICES[0].id;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': prefs.elevenlabsApiKey.trim(),
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_flash_v2_5',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`ElevenLabs TTS error (${res.status}): ${errText || res.statusText}`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  if (prefs.ttsEngine === 'local') {
    const endpoint = prefs.localTtsUrl.trim() || 'http://localhost:8880/v1/audio/speech';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'kokoro',
        input: text,
        voice: prefs.localTtsVoice || 'af_heart',
        response_format: 'mp3',
      }),
      signal,
    }).catch(() => {
      throw new Error(
        `Cannot reach local TTS server at ${endpoint}. Make sure Kokoro-FastAPI (or compatible server) is running.`
      );
    });
    if (!res.ok) {
      throw new Error(`Local TTS error (${res.status}): ${res.statusText}`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  throw new Error('Unsupported neural TTS engine.');
}
