import { KokoroTTS } from 'kokoro-js';

let ttsPromise: Promise<KokoroTTS> | null = null;

async function getTTS(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      self.postMessage({ type: 'progress', progress: 0, status: 'Downloading AI voice model (one-time)...' });
      const instance = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (ev: { status?: string; progress?: number; file?: string }) => {
          if (typeof ev.progress === 'number') {
            self.postMessage({
              type: 'progress',
              progress: Math.round(ev.progress),
              status: ev.file ? `Loading ${ev.file}` : 'Downloading model...',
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
