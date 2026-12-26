import type { TextChunk } from '../types/lecture';
import { estimateChunkDuration1x } from './textParser';

const translationCache = new Map<string, string>();

function preprocessEnglishForSinhala(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/```[\s\S]*?```/g, ' (code example) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#*_~^|\\<>[\]{}]/g, ' ')
    .replace(/\be\.g\.(?:,)?/gi, 'for example,')
    .replace(/\bi\.e\.(?:,)?/gi, 'that is,')
    .replace(/\betc\./gi, 'and so on')
    .replace(/\bvs\.?(?=\s|$)/gi, 'versus')
    .replace(/[–—]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitForTranslation(text: string, maxLen = 900): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return [trimmed];

  const parts: string[] = [];
  let cursor = 0;

  while (cursor < trimmed.length) {
    if (trimmed.length - cursor <= maxLen) {
      parts.push(trimmed.slice(cursor).trim());
      break;
    }

    const slice = trimmed.slice(cursor, cursor + maxLen);
    let splitIdx = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('? '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('\n')
    );

    if (splitIdx > 150) {
      splitIdx += 1;
    } else {
      const lastSpace = slice.lastIndexOf(' ');
      splitIdx = lastSpace > 100 ? lastSpace : maxLen;
    }

    parts.push(trimmed.slice(cursor, cursor + splitIdx).trim());
    cursor += splitIdx;
  }

  return parts.filter(Boolean);
}

async function translateChunkGoogle(text: string, signal?: AbortSignal): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=si&dt=t&q=${encodeURIComponent(
    text
  )}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Google Translate HTTP ${res.status}`);
  }
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Unexpected translation response');
  }
  return (data[0] as Array<[string, ...unknown[]]>)
    .map((segment) => (typeof segment?.[0] === 'string' ? segment[0] : ''))
    .join('');
}

async function translateChunkMyMemory(text: string, signal?: AbortSignal): Promise<string> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    text
  )}&langpair=en|si`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`MyMemory HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    responseData?: { translatedText?: string };
  };
  const out = data.responseData?.translatedText?.trim();
  if (!out) {
    throw new Error('Empty translation from MyMemory');
  }
  return out;
}

export async function translateToSinhala(
  englishText: string,
  signal?: AbortSignal
): Promise<string> {
  const prepared = preprocessEnglishForSinhala(englishText);
  if (!prepared) return '';

  const cached = translationCache.get(prepared);
  if (cached) return cached;

  const chunks = splitForTranslation(prepared);
  const translatedParts: string[] = [];

  for (const chunk of chunks) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    let translated = '';
    try {
      translated = await translateChunkGoogle(chunk, signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      translated = await translateChunkMyMemory(chunk, signal);
    }
    translatedParts.push(translated.trim());
  }

  const result = translatedParts.join(' ');
  if (translationCache.size >= 100) {
    const oldest = translationCache.keys().next().value;
    if (oldest) translationCache.delete(oldest);
  }
  translationCache.set(prepared, result);
  return result;
}

const MAX_SINHALA_TTS_CHARS = 160;

/**
 * Splits translated Sinhala text into <= 160-char chunks so Google Sinhala TTS
 * plays every sentence smoothly without hitting URL length limits.
 */
export function buildSinhalaSpeechChunks(sinhalaText: string): {
  chunks: TextChunk[];
  totalDuration1x: number;
} {
  const cleaned = sinhalaText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return { chunks: [], totalDuration1x: 0 };

  const sentences = cleaned.match(/[^.!?।\n]+(?:[.!?।]+(?=\s|$)|$)/g) || [cleaned];
  const segments: string[] = [];

  for (const raw of sentences) {
    let part = raw.trim();
    if (!part) continue;

    while (part.length > MAX_SINHALA_TTS_CHARS) {
      const window = part.slice(0, MAX_SINHALA_TTS_CHARS);
      let splitAt = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '));
      if (splitAt > 40) {
        splitAt += 1;
      } else {
        const lastSpace = window.lastIndexOf(' ');
        splitAt = lastSpace > 30 ? lastSpace : MAX_SINHALA_TTS_CHARS;
      }
      segments.push(part.slice(0, splitAt).trim());
      part = part.slice(splitAt).trim();
    }
    if (part) segments.push(part);
  }

  const chunks: TextChunk[] = [];
  let runningChar = 0;
  let runningTime1x = 0;

  segments.forEach((seg, idx) => {
    const duration1x = estimateChunkDuration1x(seg);
    chunks.push({
      index: idx,
      paragraphIndex: 0,
      text: seg,
      startChar: runningChar,
      endChar: runningChar + seg.length,
      startTime1x: runningTime1x,
      duration1x,
    });
    runningChar += seg.length + 1;
    runningTime1x += duration1x;
  });

  return { chunks, totalDuration1x: runningTime1x };
}

export function buildGoogleSinhalaTTSUrl(text: string): string {
  return `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
    text
  )}&tl=si&client=tw-ob`;
}

export function findSinhalaBrowserVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const sinhalaVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('si'));
  if (sinhalaVoices.length === 0) return null;

  return (
    sinhalaVoices.find((v) => /natural|neural|online|google|thilini|sameera/i.test(v.name)) ||
    sinhalaVoices[0]
  );
}
