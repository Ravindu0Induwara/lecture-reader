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
    const isMobile = /iPhone|iPad|iPod|Android/i.test(self.navigator.userAgent || '');
    const nav = self.navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown | null> } };
    if (!isMobile && nav.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return { device: 'webgpu', dtype: 'fp32' };
    }
  } catch {
    // Fallback to WASM
  }
  return { device: 'wasm', dtype: 'q8' };
}

async function loadModelWithConfig(
  device: 'webgpu' | 'wasm',
  dtype: 'fp32' | 'q8'
): Promise<KokoroTTS> {
  self.postMessage({
    type: 'progress',
    progress: 1,
    status: `Loading AI voice (${device.toUpperCase()})...`,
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
}

async function getTTS(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      const { device, dtype } = await detectDevice();
      try {
        return await loadModelWithConfig(device, dtype);
      } catch (err) {
        if (device === 'webgpu') {
          // Automatic fallback to q8 WASM if WebGPU fails on this GPU
          return await loadModelWithConfig('wasm', 'q8');
        }
        throw err;
      }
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
