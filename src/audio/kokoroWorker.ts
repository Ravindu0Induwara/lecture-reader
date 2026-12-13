import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';

// Prevent multi-threaded WASM worker-spawning hangs when COOP/COEP headers are absent (e.g. GitHub Pages)
env.allowLocalModels = false;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
}

let ttsPromise: Promise<KokoroTTS> | null = null;

async function detectDevice(): Promise<{ device: 'webgpu' | 'wasm'; dtype: 'fp32' | 'q8' }> {
  try {
    const nav = self.navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown | null> } };
    if (nav.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return { device: 'webgpu', dtype: 'fp32' };
    }
  } catch {
    // Fallback to WASM
  }
  return { device: 'wasm', dtype: 'q8' };
}

async function getTTS(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      const { device, dtype } = await detectDevice();
      self.postMessage({
        type: 'progress',
        progress: 1,
        status: `Loading AI voice (${device.toUpperCase()}, one-time)...`,
      });
      const instance = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype,
        device,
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

self.onmessage = async (event: MessageEvent<{ id: number; text: string; voice: string }>) => {
  const { id, text, voice } = event.data;
  try {
    const tts = await getTTS();
    self.postMessage({ type: 'progress', progress: 100, status: 'Synthesizing speech...' });
    const rawAudio = await tts.generate(text, {
      voice: (voice || 'af_heart') as keyof typeof tts.voices,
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
