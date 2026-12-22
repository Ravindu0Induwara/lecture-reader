import type { ParsedParagraph, TextChunk } from '../types/lecture';

const CHARS_PER_SECOND_1X = 14.5;
const MIN_CHUNK_DURATION_1X = 0.6;
const MAX_CHUNK_LENGTH = 220;

export function cleanPastedLectureText(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');

  const cleanedLines = normalized
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      // Remove standalone markdown citation/image links like [PPT - ...](https://...) or [linkedin.com](https://...)
      if (/^\[[^\]]+\]\(https?:\/\/[^)]+\)$/i.test(trimmed)) {
        return '';
      }
      // Replace inline markdown links [label](url) -> label
      let out = line.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1');
      // Remove any remaining bare URLs
      out = out.replace(/https?:\/\/\S+/gi, '');
      // Strip markdown bold/italic/code symbols
      out = out.replace(/\*\*([^*]+)\*\*/g, '$1');
      out = out.replace(/__([^_]+)__/g, '$1');
      out = out.replace(/`([^`]+)`/g, '$1');
      out = out.replace(/^\s*[-•*]\s+/, '');
      // Normalize fancy quotes/dashes spacing
      out = out.replace(/[ \t]+/g, ' ').trimEnd();
      return out;
    });

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Only expand acronyms/abbreviations that TTS engines commonly misread as words
// (e.g., QOS -> "course", PRI -> "pre", IoT -> "yot", DoS -> "doss").
// Standard acronyms like UI, API, iOS, CPU, HTTP, TCP, DNS, AI, etc. are already
// pronounced naturally by TTS engines and should be left untouched.
const PRONUNCIATION_OVERRIDES: Record<string, string> = {
  // Mixed-case & uppercase ambiguous acronyms (case-sensitive keys)
  QOS: 'Q O S',
  QoS: 'Q O S',
  Qos: 'Q O S',
  qos: 'Q O S',
  QoE: 'Q O E',
  QOE: 'Q O E',
  PRI: 'P R I',
  Pri: 'P R I',
  BRI: 'B R I',
  Bri: 'B R I',
  IOT: 'I O T',
  IoT: 'I O T',
  Iot: 'I O T',
  IIoT: 'I I O T',
  DOS: 'D O S',
  DoS: 'D O S',
  DDoS: 'D D O S',
  DDOS: 'D D O S',
  VoIP: 'V O I P',
  VOIP: 'V O I P',
  PoE: 'P O E',
  POE: 'P O E',
  SoC: 'S O C',
  SOC: 'S O C',
  MitM: 'M I T M',
  MiTM: 'M I T M',
  MITM: 'M I T M',
  SaaS: 'S A A S',
  SAAS: 'S A A S',
  PaaS: 'P A A S',
  PAAS: 'P A A S',
  IaaS: 'I A A S',
  IAAS: 'I A A S',
  IOS: 'iOS',
  WiFi: 'Wi-Fi',
  WIFI: 'Wi-Fi',
  OSI: 'O S I',
  ACL: 'A C L',
  BGP: 'B G P',
  OSPF: 'O S P F',
  EIGRP: 'E I G R P',
  ISDN: 'I S D N',
  SNMP: 'S N M P',
  SMTP: 'S M T P',
  ICMP: 'I C M P',
  CIDR: 'C I D R',
  MTU: 'M T U',
  TTL: 'T T L',
  SYN: 'S Y N',
  ACK: 'A C K',
  ARP: 'A R P',
  RARP: 'R A R P',
  SLA: 'S L A',
  MIB: 'M I B',
  OID: 'O I D',
  VLAN: 'V LAN',
  WLAN: 'W LAN',
  NAT: 'N A T',
  PAT: 'P A T',
  GUI: 'G U I',
  CLI: 'C L I',
  URI: 'U R I',
  API: 'A P I',
  SDK: 'S D K',
  IDE: 'I D E',
  SQL: 'S Q L',
  SSH: 'S S H',
  SSL: 'S S L',
  TLS: 'T L S',
  MFA: 'M F A',
  OTP: 'O T P',
  PIN: 'pin',
  IPv4: 'I P v 4',
  IPv6: 'I P v 6',
  macOS: 'mac O S',
};

function expandAcronymsForSpeech(text: string): string {
  // 1. Expand common academic/technical abbreviations & units for natural lecturer speech
  let out = text
    .replace(/\be\.g\.(?:,)?/gi, 'for example,')
    .replace(/\bi\.e\.(?:,)?/gi, 'that is,')
    .replace(/\betc\./gi, 'et cetera')
    .replace(/\bvs\.?(?=\s|$)/gi, 'versus')
    .replace(/(\d+(?:\.\d+)?)\s*Gbps\b/g, '$1 gigabits per second')
    .replace(/(\d+(?:\.\d+)?)\s*Mbps\b/g, '$1 megabits per second')
    .replace(/(\d+(?:\.\d+)?)\s*Kbps\b/gi, '$1 kilobits per second')
    .replace(/(\d+(?:\.\d+)?)\s*GHz\b/g, '$1 gigahertz')
    .replace(/(\d+(?:\.\d+)?)\s*MHz\b/g, '$1 megahertz')
    .replace(/(\d+(?:\.\d+)?)\s*kHz\b/gi, '$1 kilohertz')
    .replace(/(\d+(?:\.\d+)?)\s*ms\b/g, '$1 milliseconds')
    .replace(/(\d+(?:\.\d+)?)\s*TB\b/g, '$1 terabytes')
    .replace(/(\d+(?:\.\d+)?)\s*GB\b/g, '$1 gigabytes')
    .replace(/(\d+(?:\.\d+)?)\s*MB\b/g, '$1 megabytes')
    .replace(/(\d+(?:\.\d+)?)\s*KB\b/g, '$1 kilobytes');

  // 2. Replace specific ambiguous acronyms with smooth space-separated letters (no commas)
  out = out.replace(/(?<![A-Za-z0-9])[A-Za-z0-9]{2,8}(?![A-Za-z0-9])/g, (token) => {
    if (Object.prototype.hasOwnProperty.call(PRONUNCIATION_OVERRIDES, token)) {
      return PRONUNCIATION_OVERRIDES[token];
    }
    return token;
  });

  // 3. Replace pluralized overrides & common plural uppercase acronyms (e.g., APIs -> A P I's, IPs -> I P's, VMs -> V M's)
  const PLURAL_WORD_SKIP = new Set([
    'AS', 'IS', 'US', 'HIS', 'WAS', 'HAS', 'YES', 'THIS', 'THUS', 'PLUS', 'LESS', 'LOSS',
    'PASS', 'MASS', 'CLASS', 'GLASS', 'CROSS', 'PRESS', 'DRESS', 'STRESS', 'ACCESS',
    'PROCESS', 'SUCCESS', 'ADDRESS', 'EXPRESS', 'PROGRESS', 'STATUS', 'SYSTEMS', 'NOTES',
    'MARKS', 'STEPS', 'FILES', 'CODES', 'USERS', 'HOSTS', 'PORTS', 'LINKS', 'NODES', 'KEYS',
    'BITS', 'BYTES', 'PARTS', 'UNITS', 'WEEKS', 'TESTS', 'EXAMS', 'PAGES', 'CASES', 'RAM',
    'ROM', 'PIN', 'SIM', 'BIOS', 'JSON', 'YAML', 'GIF', 'RAID', 'PING',
  ]);

  out = out.replace(/(?<![A-Za-z0-9])([A-Za-z]{2,6})s(?![A-Za-z0-9])/g, (full, base: string) => {
    if (Object.prototype.hasOwnProperty.call(PRONUNCIATION_OVERRIDES, base)) {
      return `${PRONUNCIATION_OVERRIDES[base]}'s`;
    }
    if (/^[A-Z]{2,5}$/.test(base) && !PLURAL_WORD_SKIP.has(base)) {
      return `${base.split('').join(' ')}'s`;
    }
    return full;
  });

  return out;
}

export function sanitizeForSpeech(text: string): string {
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`~^|\\<>[\]{}]/g, ' ')
    .replace(/[–—]/g, ', ')
    .replace(/&/g, ' and ')
    // Smooth lecturer pause on leading list numbers ("1. Check" -> "1, Check")
    .replace(/^(\d{1,3})\.\s+/, '$1, ')
    // Smooth pause after colons introducing explanations
    .replace(/:\s+/g, ', ')
    .replace(/\s*\/\s*/g, ' slash ')
    .replace(/\s+/g, ' ')
    .trim();

  return expandAcronymsForSpeech(cleaned)
    .replace(/,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateChunkDuration1x(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const charDuration = trimmed.length / CHARS_PER_SECOND_1X;
  const pauseBonus = /[.!?]$/.test(trimmed) ? 0.28 : /[,;:]$/.test(trimmed) ? 0.14 : 0.08;
  return Math.max(MIN_CHUNK_DURATION_1X, charDuration + pauseBonus);
}

function splitLongSentence(sentence: string, baseOffset: number): Array<{ text: string; startChar: number; endChar: number }> {
  if (sentence.length <= MAX_CHUNK_LENGTH) {
    return [{ text: sentence, startChar: baseOffset, endChar: baseOffset + sentence.length }];
  }

  const results: Array<{ text: string; startChar: number; endChar: number }> = [];
  let cursor = 0;

  while (cursor < sentence.length) {
    if (sentence.length - cursor <= MAX_CHUNK_LENGTH) {
      const slice = sentence.slice(cursor);
      if (slice.trim()) {
        results.push({
          text: slice,
          startChar: baseOffset + cursor,
          endChar: baseOffset + sentence.length,
        });
      }
      break;
    }

    const windowEnd = cursor + MAX_CHUNK_LENGTH;
    const windowText = sentence.slice(cursor, windowEnd);

    // Prefer splitting at clause punctuation, then whitespace
    let splitRel = Math.max(
      windowText.lastIndexOf('; '),
      windowText.lastIndexOf(', '),
      windowText.lastIndexOf(' - '),
      windowText.lastIndexOf(': ')
    );
    if (splitRel > 40) {
      splitRel += 2;
    } else {
      const lastSpace = windowText.lastIndexOf(' ');
      splitRel = lastSpace > 30 ? lastSpace + 1 : MAX_CHUNK_LENGTH;
    }

    const slice = sentence.slice(cursor, cursor + splitRel);
    if (slice.trim()) {
      results.push({
        text: slice,
        startChar: baseOffset + cursor,
        endChar: baseOffset + cursor + splitRel,
      });
    }
    cursor += splitRel;
  }

  return results;
}

function splitIntoSentences(text: string, paragraphStartChar: number): Array<{ text: string; startChar: number; endChar: number }> {
  // Match sentence-like segments preserving exact character offsets
  const sentenceRegex = /[^.!?\n]+(?:[.!?]+(?=\s|$)|$|\n)/g;
  const initialSegments: Array<{ text: string; startChar: number; endChar: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = sentenceRegex.exec(text)) !== null) {
    const seg = match[0];
    if (!seg.trim()) continue;
    initialSegments.push({
      text: seg,
      startChar: paragraphStartChar + match.index,
      endChar: paragraphStartChar + match.index + seg.length,
    });
  }

  // Merge false sentence breaks on numbered list prefixes ("1.") and abbreviations ("e.g.", "i.e.", "vs.", "etc.")
  const rawSegments: Array<{ text: string; startChar: number; endChar: number }> = [];
  const noBreakSuffix = /(?:^|\s)(?:\d{1,3}|[a-z]|e\.g|i\.e|etc|vs|Dr|Prof|Mr|Mrs|Ms|Fig|No|Vol|approx)\.$/i;

  for (const seg of initialSegments) {
    const prev = rawSegments[rawSegments.length - 1];
    if (prev && noBreakSuffix.test(prev.text.trim())) {
      prev.text = `${prev.text}${seg.text}`;
      prev.endChar = seg.endChar;
    } else {
      rawSegments.push({ ...seg });
    }
  }

  if (rawSegments.length === 0 && text.trim()) {
    rawSegments.push({
      text,
      startChar: paragraphStartChar,
      endChar: paragraphStartChar + text.length,
    });
  }

  const finalSegments: Array<{ text: string; startChar: number; endChar: number }> = [];
  for (const seg of rawSegments) {
    finalSegments.push(...splitLongSentence(seg.text, seg.startChar));
  }
  return finalSegments;
}

function detectHeading(line: string): { isHeading: boolean; level: 1 | 2 | 3 | 0; cleanText: string } {
  const trimmed = line.trim();
  if (trimmed.startsWith('### ')) {
    return { isHeading: true, level: 3, cleanText: trimmed.slice(4).trim() };
  }
  if (trimmed.startsWith('## ')) {
    return { isHeading: true, level: 2, cleanText: trimmed.slice(3).trim() };
  }
  if (trimmed.startsWith('# ')) {
    return { isHeading: true, level: 1, cleanText: trimmed.slice(2).trim() };
  }
  // Heuristic: short standalone line without terminal period that looks like a section header
  if (
    trimmed.length > 0 &&
    trimmed.length <= 75 &&
    !trimmed.endsWith('.') &&
    !trimmed.endsWith(',') &&
    !trimmed.endsWith(';') &&
    !trimmed.startsWith('- ') &&
    !trimmed.startsWith('• ') &&
    (/^(Part|Module|Chapter|Section|Unit|Topic|Lesson|\d+\.)\b/i.test(trimmed) ||
      /^[A-Z0-9][A-Za-z0-9\s:&/–-]{2,60}$/.test(trimmed))
  ) {
    return { isHeading: true, level: 2, cleanText: trimmed };
  }
  return { isHeading: false, level: 0, cleanText: trimmed };
}

export function parseLectureText(content: string): {
  paragraphs: ParsedParagraph[];
  chunks: TextChunk[];
  totalDuration1x: number;
} {
  const normalized = content.replace(/\r\n/g, '\n');
  const paragraphs: ParsedParagraph[] = [];
  const allChunks: TextChunk[] = [];

  // Split by one or more blank lines, tracking exact character offsets
  const blockRegex = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g;
  let match: RegExpExecArray | null;
  let pIndex = 0;
  let chunkIndex = 0;
  let runningTime1x = 0;

  while ((match = blockRegex.exec(normalized)) !== null) {
    const rawBlock = match[0];
    const startChar = match.index;
    const endChar = startChar + rawBlock.length;

    if (!rawBlock.trim()) continue;

    // If a block has a single-line heading followed by body lines, keep heading detection for single-line blocks
    const isSingleLine = !rawBlock.includes('\n');
    const headingInfo = isSingleLine
      ? detectHeading(rawBlock)
      : { isHeading: false, level: 0 as const, cleanText: rawBlock.trim() };

    const sentenceSegments = splitIntoSentences(
      headingInfo.isHeading ? headingInfo.cleanText : rawBlock,
      headingInfo.isHeading ? startChar + rawBlock.indexOf(headingInfo.cleanText) : startChar
    );

    const paragraphChunks: TextChunk[] = [];
    for (let sIdx = 0; sIdx < sentenceSegments.length; sIdx++) {
      const seg = sentenceSegments[sIdx];
      const cleanSpeakable = seg.text.replace(/^#{1,3}\s+/, '').trim();
      if (!cleanSpeakable) continue;
      const duration1x = estimateChunkDuration1x(cleanSpeakable);
      const chunk: TextChunk = {
        index: chunkIndex++,
        paragraphIndex: pIndex,
        isHeading: headingInfo.isHeading,
        isParagraphEnd: sIdx === sentenceSegments.length - 1,
        text: cleanSpeakable,
        startChar: seg.startChar,
        endChar: seg.endChar,
        startTime1x: runningTime1x,
        duration1x,
      };
      runningTime1x += duration1x;
      paragraphChunks.push(chunk);
      allChunks.push(chunk);
    }

    paragraphs.push({
      index: pIndex++,
      isHeading: headingInfo.isHeading,
      headingLevel: headingInfo.level,
      text: headingInfo.cleanText,
      rawText: rawBlock,
      startChar,
      endChar,
      chunks: paragraphChunks,
    });
  }

  return {
    paragraphs,
    chunks: allChunks,
    totalDuration1x: runningTime1x,
  };
}

export function estimateLectureDuration1x(content: string): number {
  return parseLectureText(content).totalDuration1x;
}

export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function findChunkAtTime1x(chunks: TextChunk[], time1x: number): number {
  if (chunks.length === 0) return 0;
  if (time1x <= 0) return 0;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (time1x < chunk.startTime1x + chunk.duration1x) {
      return i;
    }
  }
  return chunks.length - 1;
}

export function findChunkAtChar(chunks: TextChunk[], charOffset: number): number {
  if (chunks.length === 0) return 0;
  for (let i = 0; i < chunks.length; i++) {
    if (charOffset <= chunks[i].endChar) {
      return i;
    }
  }
  return 0;
}

export interface ExtractedLectureMetadata {
  subjectName?: string;
  lectureNumber?: string;
  title?: string;
  description?: string;
}

export function extractLectureMetadata(
  rawText: string,
  subjectNames: string[]
): ExtractedLectureMetadata {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return {};

  const result: ExtractedLectureMetadata = {};
  const headerText = lines.slice(0, 12).join('\n').toLowerCase();

  // 1. Match existing subject name if mentioned in the top lines
  for (const subj of subjectNames) {
    if (headerText.includes(subj.toLowerCase())) {
      result.subjectName = subj;
      break;
    }
  }

  // 2. Detect Lecture / Week / Module / Chapter / Question number
  const numRegex =
    /\b((?:Lecture|Lec|Week|Module|Chapter|Unit|Session|Part|Question)\s*#?\s*\d{1,3}(?:\s*\([a-z0-9]+\))?)\b/i;
  let titleCandidateLineIdx = -1;

  for (let i = 0; i < Math.min(6, lines.length); i++) {
    const cleanLine = lines[i].replace(/^#{1,6}\s*/, '').trim();
    const numMatch = cleanLine.match(numRegex);
    if (numMatch && !result.lectureNumber) {
      const rawNum = numMatch[1].replace(/\s+/g, ' ').replace(/#/g, '').trim();
      result.lectureNumber = rawNum.charAt(0).toUpperCase() + rawNum.slice(1);

      // Check if the rest of the same line contains the lecture title (e.g. "Question 1 (d) – Firewall and IoT Security [6 Marks]")
      const remainder = cleanLine
        .replace(numMatch[0], '')
        .replace(/\[\s*\d+\s*marks?\s*\]/gi, '')
        .replace(/^[\s:–—-]+/, '')
        .trim();
      if (remainder.length >= 3 && remainder.length <= 100 && !result.title) {
        result.title = remainder;
        titleCandidateLineIdx = i;
      }
      break;
    }
  }

  // 3. Detect Lecture Title if not already extracted from the number line
  if (!result.title) {
    for (let i = 0; i < Math.min(8, lines.length); i++) {
      const line = lines[i];
      const stripped = line
        .replace(/^#{1,6}\s*/, '')
        .replace(/^(?:Title|Topic|Subject)\s*:\s*/i, '')
        .trim();

      if (!stripped) continue;
      // Skip lines that are just the lecture number or matched subject name
      if (result.lectureNumber && stripped.toLowerCase() === result.lectureNumber.toLowerCase()) {
        continue;
      }
      if (result.subjectName && stripped.toLowerCase() === result.subjectName.toLowerCase()) {
        continue;
      }
      if (stripped.length >= 3 && stripped.length <= 110) {
        result.title = stripped.replace(/[.]+$/, '').trim();
        titleCandidateLineIdx = i;
        break;
      }
    }
  }

  // 4. Detect Description (explicit label or first body sentence after title)
  for (let i = 0; i < Math.min(12, lines.length); i++) {
    const descMatch = lines[i].match(/^(?:Description|Overview|Summary|Objectives?)\s*:\s*(.+)$/i);
    if (descMatch && descMatch[1].trim()) {
      result.description = descMatch[1].trim().slice(0, 180);
      break;
    }
  }

  if (!result.description) {
    const startSearch = Math.max(0, titleCandidateLineIdx + 1);
    for (let i = startSearch; i < lines.length; i++) {
      const candidate = lines[i].replace(/^#{1,6}\s*/, '').replace(/^[-•*]\s*/, '').trim();
      if (
        candidate.length >= 25 &&
        (!result.lectureNumber || candidate.toLowerCase() !== result.lectureNumber.toLowerCase()) &&
        (!result.title || candidate.toLowerCase() !== result.title.toLowerCase())
      ) {
        const firstSentence = candidate.split(/(?<=[.!?])\s+/)[0] || candidate;
        result.description =
          firstSentence.length > 160
            ? `${firstSentence.slice(0, 157).trimEnd()}...`
            : firstSentence;
        break;
      }
    }
  }

  return result;
}
