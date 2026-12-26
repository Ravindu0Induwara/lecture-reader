const translationCache = new Map<string, string>();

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
  const trimmed = englishText.trim();
  if (!trimmed) return '';

  const cached = translationCache.get(trimmed);
  if (cached) return cached;

  const chunks = splitForTranslation(trimmed);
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
  translationCache.set(trimmed, result);
  return result;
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
