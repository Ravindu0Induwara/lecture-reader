export type PlaybackSpeed = number;

export const PLAYBACK_SPEEDS: number[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export interface Subject {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface Subfolder {
  id: string;
  subjectId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface Lecture {
  id: string;
  subjectId: string;
  folderId?: string | null;
  title: string;
  lectureNumber?: string;
  description?: string;
  content: string;
  lastPositionChar: number;
  lastPositionSeconds: number;
  estimatedDurationSeconds: number;
  lastOpenedAt: number | null;
  lastPlayedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export type TTSEngineType = 'browser' | 'kokoro-browser' | 'openai' | 'elevenlabs' | 'local';

export interface UserPreferences {
  id: 'default';
  playbackSpeed: PlaybackSpeed;
  voiceURI: string | null;
  theme: 'light' | 'dark';
  fontSize: number;
  lineHeight: number;
  fontFamily: 'sans' | 'serif';
  autoScroll: boolean;
  ttsEngine: TTSEngineType;
  kokoroVoice: string;
  openaiApiKey: string;
  openaiVoice: string;
  openaiModel: 'gpt-4o-mini-tts' | 'tts-1' | 'tts-1-hd';
  elevenlabsApiKey: string;
  elevenlabsVoiceId: string;
  localTtsUrl: string;
  localTtsVoice: string;
}

export type AppView = 'dashboard' | 'library' | 'editor' | 'reader';

export interface TextChunk {
  index: number;
  paragraphIndex: number;
  isHeading?: boolean;
  isParagraphEnd?: boolean;
  text: string;
  startChar: number;
  endChar: number;
  /** Canonical start time at 1.0x speed (seconds) */
  startTime1x: number;
  /** Canonical duration at 1.0x speed (seconds) */
  duration1x: number;
}

export interface ParsedParagraph {
  index: number;
  isHeading: boolean;
  headingLevel: 1 | 2 | 3 | 0;
  text: string;
  rawText: string;
  startChar: number;
  endChar: number;
  chunks: TextChunk[];
}
