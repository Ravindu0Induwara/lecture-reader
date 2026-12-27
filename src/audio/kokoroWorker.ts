import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';

// Prevent multi-threaded WASM worker-spawning hangs when COOP/COEP headers are absent (e.g. GitHub Pages)
env.allowLocalModels = false;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
}

let ttsPromise: Promise<KokoroTTS> | null = null;

async function getTTS(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      self.postMessage({
        type: 'progress',
        progress: 1,
        status: 'Loading AI voice (q8 WASM, one-time)...',
      });
      const instance = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (ev: { status?: string; progress?: number; file?: string }) => {
          if (typeof ev.progress === 'number') {
            self.postMessage({
              type: 'progress',
              progress: Math.max(1, Math.round(ev.progress)),
              status: ev.file ? `Downloading ${ev.file}` : 'Downloading AI voice model...',
            });
          }
        },
      });
      self.postMessage({ type: 'progress', progress: 100, status: 'AI voice model ready' });
      return instance;
    })().catch((err) => {
      ttsPromise = null;
      throw err;
    });
  }
  return ttsPromise;
}

self.onmessage = async (
  event: MessageEvent<{ type?: 'warmup'; id: number; text: string; voice: string }>
) => {
  const { type, id, text, voice } = event.data;
  if (type === 'warmup') {
    getTTS().catch(() => {});
    return;
  }

  try {
    const tts = await getTTS();
    self.postMessage({ type: 'progress', progress: 100, status: 'Synthesizing speech...' });
    // Generate at 0.94x speed for clearer, more articulate lecturer-style pronunciation
    const rawAudio = await tts.generate(text, {
      voice: (voice || 'af_heart') as keyof typeof tts.voices,
      speed: 0.94,
    });
    const blob = rawAudio.toBlob();
    self.postMessage({ type: 'result', id, blob });
  } catch (err) {
    self.postMessage({
      type: 'error',
      id,
      message: err instanceof Error ? err.message : 'Failed to generate AI voice.',
    });
  }
};
