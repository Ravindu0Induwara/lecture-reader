import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Key, Loader2, Server, Sparkles, Volume2, X } from 'lucide-react';
import type { TTSEngineType, UserPreferences } from '../types/lecture';
import {
  ELEVENLABS_DEFAULT_VOICES,
  LOCAL_KOKORO_VOICES,
  OPENAI_VOICES,
  type VoiceOption,
  fetchElevenLabsVoices,
  isNaturalBrowserVoice,
  subscribeKokoroProgress,
  synthesizeNeuralAudio,
} from '../audio/neuralTTS';

interface VoiceSettingsModalProps {
  isOpen: boolean;
  preferences: UserPreferences;
  browserVoices: SpeechSynthesisVoice[];
  selectedBrowserVoiceURI: string | null;
  onClose: () => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onSelectBrowserVoice: (uri: string) => void;
}

const PRIMARY_ENGINES: Array<{
  id: TTSEngineType;
  label: string;
  badge: string;
  summary: string;
}> = [
  {
    id: 'browser',
    label: 'Browser Voices',
    badge: 'Instant · Free',
    summary: 'Starts immediately with zero wait. Best with Edge "Natural" or Google voices.',
  },
  {
    id: 'kokoro-browser',
    label: 'AI Voices (Kokoro)',
    badge: 'Studio · Slower',
    summary: 'Lifelike neural voices in your browser. Takes a few seconds per sentence on CPU.',
  },
];

const ADVANCED_ENGINES: Array<{
  id: TTSEngineType;
  label: string;
  badge: string;
  summary: string;
}> = [
  {
    id: 'openai',
    label: 'OpenAI Neural',
    badge: 'API Key',
    summary: 'Requires your own OpenAI API key.',
  },
  {
    id: 'elevenlabs',
    label: 'ElevenLabs',
    badge: 'API Key',
    summary: 'Requires your own ElevenLabs API key.',
  },
  {
    id: 'local',
    label: 'Local Server',
    badge: 'Self-Hosted',
    summary: 'Connect to a local Kokoro-FastAPI server.',
  },
];

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  preferences,
  browserVoices,
  selectedBrowserVoiceURI,
  onClose,
  onUpdatePreferences,
  onSelectBrowserVoice,
}) => {
  const [elevenVoices, setElevenVoices] = useState<VoiceOption[]>(ELEVENLABS_DEFAULT_VOICES);
  const [loadingEleven, setLoadingEleven] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'error'>('idle');
  const [testError, setTestError] = useState<string | null>(null);
  const [kokoroProgress, setKokoroProgress] = useState<{ progress: number; status: string } | null>(
    null
  );
  const [showAdvanced, setShowAdvanced] = useState(
    preferences.ttsEngine === 'openai' ||
      preferences.ttsEngine === 'elevenlabs' ||
      preferences.ttsEngine === 'local'
  );

  useEffect(() => {
    return subscribeKokoroProgress((info) => {
      setKokoroProgress(info.progress >= 100 ? null : info);
    });
  }, []);

  if (!isOpen) return null;

  const naturalCount = browserVoices.filter(isNaturalBrowserVoice).length;

  const handleLoadElevenVoices = async () => {
    if (!preferences.elevenlabsApiKey.trim()) {
      setTestError('Enter your ElevenLabs API key first.');
      return;
    }
    setLoadingEleven(true);
    setTestError(null);
    try {
      const list = await fetchElevenLabsVoices(preferences.elevenlabsApiKey);
      if (list.length > 0) {
        setElevenVoices(list);
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Could not load voices.');
    } finally {
      setLoadingEleven(false);
    }
  };

  const handleTestVoice = async () => {
    const sample =
      'Welcome to Lecture Reader. This is how your study notes will sound during playback.';
    setTestError(null);

    if (preferences.ttsEngine === 'browser') {
      if (!('speechSynthesis' in window)) {
        setTestError('Browser Speech Synthesis is not supported here.');
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(sample);
      const match = browserVoices.find((v) => v.voiceURI === selectedBrowserVoiceURI);
      if (match) u.voice = match;
      u.rate = preferences.playbackSpeed;
      window.speechSynthesis.speak(u);
      return;
    }

    setTestStatus('testing');
    try {
      const url = await synthesizeNeuralAudio(sample, preferences);
      const audio = new Audio(url);
      audio.playbackRate = preferences.playbackSpeed;
      audio.preservesPitch = true;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setTestStatus('idle');
      };
      await audio.play();
      setTestStatus('idle');
    } catch (err) {
      setTestStatus('error');
      setTestError(err instanceof Error ? err.message : 'Failed to test neural voice.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-3.5 w-3.5" />
              Voice & Audio Engine
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              Choose Realistic Voice Model
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              API keys are stored only in your browser's local IndexedDB.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Primary Free Engines */}
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {PRIMARY_ENGINES.map((eng) => {
            const active = preferences.ttsEngine === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => {
                  setTestError(null);
                  onUpdatePreferences({ ttsEngine: eng.id });
                }}
                className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30 dark:border-indigo-500 dark:bg-indigo-950/50'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {eng.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {eng.badge}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {eng.summary}
                </p>
              </button>
            );
          })}
        </div>

        {/* Collapsible Advanced / API Key Engines */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Advanced (OpenAI / ElevenLabs / Local Server)
          </button>

          {showAdvanced && (
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {ADVANCED_ENGINES.map((eng) => {
                const active = preferences.ttsEngine === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => {
                      setTestError(null);
                      onUpdatePreferences({ ttsEngine: eng.id });
                    }}
                    className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/50'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {eng.label}
                      </span>
                      <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        {eng.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {eng.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Engine-Specific Configuration */}
        <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          {preferences.ttsEngine === 'kokoro-browser' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  AI Voice (No API Key Needed)
                </label>
                <select
                  value={preferences.kokoroVoice}
                  onChange={(e) => onUpdatePreferences({ kokoroVoice: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {LOCAL_KOKORO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.description}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Runs the <strong>Kokoro-82M</strong> neural voice model directly in your browser.
                The first time you press <strong>Test Voice</strong> or <strong>Play</strong>, it
                downloads the ~86 MB model once and caches it locally.
              </p>
              {kokoroProgress && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs text-indigo-600 dark:text-indigo-400">
                    <span className="truncate">{kokoroProgress.status}</span>
                    <span className="font-semibold">{kokoroProgress.progress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${kokoroProgress.progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {preferences.ttsEngine === 'browser' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Select Browser Voice ({browserVoices.length} available, {naturalCount} natural)
                </label>
              </div>
              <select
                value={selectedBrowserVoiceURI || ''}
                onChange={(e) => onSelectBrowserVoice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {browserVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {isNaturalBrowserVoice(v) ? '★ Natural — ' : ''}
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                <strong>Tip for free human-like voices:</strong> Opening this app in{' '}
                <strong>Microsoft Edge</strong> unlocks built-in{' '}
                <em>Microsoft Online (Natural)</em> voices (e.g., Aria, Jenny, Guy) at no cost.
                Alternatively, pick <strong>OpenAI Neural</strong>, <strong>ElevenLabs</strong>, or{' '}
                <strong>Local Kokoro TTS</strong> above.
              </p>
            </div>
          )}

          {preferences.ttsEngine === 'openai' && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Key className="h-3.5 w-3.5 text-indigo-500" />
                  OpenAI API Key
                </label>
                <input
                  type="password"
                  value={preferences.openaiApiKey}
                  onChange={(e) => onUpdatePreferences({ openaiApiKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Voice
                  </label>
                  <select
                    value={preferences.openaiVoice}
                    onChange={(e) => onUpdatePreferences({ openaiVoice: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {OPENAI_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.description}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Model Quality
                  </label>
                  <select
                    value={preferences.openaiModel}
                    onChange={(e) =>
                      onUpdatePreferences({
                        openaiModel: e.target.value as UserPreferences['openaiModel'],
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="gpt-4o-mini-tts">gpt-4o-mini-tts (Most expressive)</option>
                    <option value="tts-1-hd">tts-1-hd (High definition)</option>
                    <option value="tts-1">tts-1 (Fastest)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {preferences.ttsEngine === 'elevenlabs' && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Key className="h-3.5 w-3.5 text-indigo-500" />
                  ElevenLabs API Key
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={preferences.elevenlabsApiKey}
                    onChange={(e) => onUpdatePreferences({ elevenlabsApiKey: e.target.value })}
                    placeholder="xi-..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleLoadElevenVoices}
                    disabled={loadingEleven}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {loadingEleven ? 'Loading...' : 'Sync Voices'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Voice
                </label>
                <select
                  value={preferences.elevenlabsVoiceId}
                  onChange={(e) => onUpdatePreferences({ elevenlabsVoiceId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {elevenVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.description ? `(${v.description})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {preferences.ttsEngine === 'local' && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Server className="h-3.5 w-3.5 text-indigo-500" />
                  Local Endpoint URL (OpenAI-compatible / Kokoro-FastAPI)
                </label>
                <input
                  type="url"
                  value={preferences.localTtsUrl}
                  onChange={(e) => onUpdatePreferences({ localTtsUrl: e.target.value })}
                  placeholder="http://localhost:8880/v1/audio/speech"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Kokoro Voice
                </label>
                <select
                  value={preferences.localTtsVoice}
                  onChange={(e) => onUpdatePreferences({ localTtsVoice: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {LOCAL_KOKORO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.description}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {testError && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/60 dark:text-rose-300">
            {testError}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTestVoice}
            disabled={testStatus === 'testing'}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300"
          >
            {testStatus === 'testing' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
            Test Voice
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
