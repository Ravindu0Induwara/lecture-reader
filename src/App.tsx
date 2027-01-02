import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  FolderOpen,
  Headphones,
  LayoutDashboard,
  MessageSquarePlus,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTTSEngine } from './audio/useTTSEngine';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { ChatGPTPromptModal } from './components/ChatGPTPromptModal';
import { DashboardView } from './components/DashboardView';
import { LectureEditorView, type LectureFormValues } from './components/LectureEditorView';
import { LibraryView } from './components/LibraryView';
import { ReadingView } from './components/ReadingView';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import {
  DEFAULT_PREFERENCES,
  SUBJECT_COLORS,
  clearAllSubjectsAndLectures,
  deleteLectureById,
  deleteSubfolderById,
  deleteSubjectAndLectures,
  generateId,
  getPreferences,
  saveLecture,
  savePreferences,
  saveSubfolder,
  saveSubject,
} from './db/database';
import {
  DEFAULT_SUBFOLDER_NAMES,
  ensureDefaultSubfolders,
  seedInitialDataIfEmpty,
} from './db/seedData';
import type {
  AppView,
  Lecture,
  PlaybackSpeed,
  Subfolder,
  Subject,
  UserPreferences,
} from './types/lecture';
import { estimateLectureDuration1x } from './utils/textParser';

export function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subfolders, setSubfolders] = useState<Subfolder[]>([]);
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);

  const [currentView, setCurrentView] = useState<AppView>('dashboard');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [readingLectureId, setReadingLectureId] = useState<string | null>(null);
  const [editingLecture, setEditingLecture] = useState<Lecture | null>(null);
  const [editorDefaultSubjectId, setEditorDefaultSubjectId] = useState<string | null>(null);
  const [editorDefaultFolderId, setEditorDefaultFolderId] = useState<string | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isChatGPTModalOpen, setIsChatGPTModalOpen] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Request persistent storage so browser doesn't auto-evict IndexedDB notes or cached AI models
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  // Load IndexedDB data and preferences on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [{ subjects: loadedSubjects, lectures: loadedLectures }, loadedPrefs] =
          await Promise.all([seedInitialDataIfEmpty(), getPreferences()]);
        const loadedSubfolders = await ensureDefaultSubfolders(loadedSubjects);
        if (!mounted) return;
        setSubjects(loadedSubjects);
        setSubfolders(loadedSubfolders);
        setLectures(loadedLectures);
        setPreferences(loadedPrefs);
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Apply dark mode class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
  }, [preferences.theme]);

  const updatePreferences = useCallback((partial: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...partial };
      savePreferences(next).catch(console.error);
      return next;
    });
  }, []);

  const handleSaveProgress = useCallback(
    (lectureId: string, charOffset: number, positionSeconds1x: number) => {
      setLectures((prev) =>
        prev.map((l) => {
          if (l.id !== lectureId) return l;
          const updated: Lecture = {
            ...l,
            lastPositionChar: charOffset,
            lastPositionSeconds: positionSeconds1x,
            updatedAt: Date.now(),
          };
          saveLecture(updated).catch(console.error);
          return updated;
        })
      );
    },
    []
  );

  const handleMarkPlayed = useCallback((lectureId: string) => {
    const now = Date.now();
    setLectures((prev) =>
      prev.map((l) => {
        if (l.id !== lectureId) return l;
        const updated: Lecture = {
          ...l,
          lastPlayedAt: now,
          lastOpenedAt: l.lastOpenedAt || now,
        };
        saveLecture(updated).catch(console.error);
        return updated;
      })
    );
  }, []);

  const tts = useTTSEngine({
    preferences,
    onSaveProgress: handleSaveProgress,
    onMarkPlayed: handleMarkPlayed,
  });

  const handleSpeedChange = useCallback(
    (newSpeed: PlaybackSpeed) => {
      tts.setSpeed(newSpeed);
      updatePreferences({ playbackSpeed: newSpeed });
    },
    [tts, updatePreferences]
  );

  const handleVoiceChange = useCallback(
    (uri: string) => {
      tts.setVoiceURI(uri);
      updatePreferences({ voiceURI: uri });
    },
    [tts, updatePreferences]
  );

  const markLectureOpened = useCallback((lecture: Lecture): Lecture => {
    const now = Date.now();
    const updated: Lecture = { ...lecture, lastOpenedAt: now };
    setLectures((prev) => prev.map((l) => (l.id === lecture.id ? updated : l)));
    saveLecture(updated).catch(console.error);
    return updated;
  }, []);

  const handleOpenLecture = useCallback(
    (lecture: Lecture) => {
      const updated = markLectureOpened(lecture);
      setReadingLectureId(updated.id);
      setCurrentView('reader');
      if (tts.status === 'idle') {
        tts.loadLecture(updated, false);
      }
    },
    [markLectureOpened, tts]
  );

  const handlePlayLecture = useCallback(
    (lecture: Lecture) => {
      const updated = markLectureOpened(lecture);
      setReadingLectureId(updated.id);
      if (tts.activeLecture?.id === updated.id && tts.mode === 'lecture') {
        if (tts.status === 'playing') {
          tts.pause();
        } else {
          tts.play();
        }
      } else {
        tts.loadLecture(updated, true);
      }
    },
    [markLectureOpened, tts]
  );

  const handleOpenAddEditor = useCallback(
    (defaultSubjId: string | null = null, defaultFldId: string | null = null) => {
      setEditingLecture(null);
      setEditorDefaultSubjectId(defaultSubjId);
      setEditorDefaultFolderId(defaultFldId);
      setCurrentView('editor');
    },
    []
  );

  const handleOpenEditEditor = useCallback((lecture: Lecture) => {
    setEditingLecture(lecture);
    setEditorDefaultSubjectId(lecture.subjectId);
    setEditorDefaultFolderId(lecture.folderId ?? null);
    setCurrentView('editor');
  }, []);

  const handleCreateSubject = useCallback(
    async (name: string): Promise<Subject> => {
      const existing = subjects.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
      if (existing) return existing;

      const now = Date.now();
      const newSubj: Subject = {
        id: generateId('subj'),
        name: name.trim(),
        color: SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length],
        createdAt: now,
        updatedAt: now,
      };
      await saveSubject(newSubj);
      const defaultFolders: Subfolder[] = DEFAULT_SUBFOLDER_NAMES.map((fName, idx) => ({
        id: generateId('fld'),
        subjectId: newSubj.id,
        name: fName,
        createdAt: now + idx,
        updatedAt: now + idx,
      }));
      for (const f of defaultFolders) {
        await saveSubfolder(f);
      }
      setSubjects((prev) => [...prev, newSubj].sort((a, b) => a.name.localeCompare(b.name)));
      setSubfolders((prev) =>
        [...prev, ...defaultFolders].sort((a, b) => a.name.localeCompare(b.name))
      );
      return newSubj;
    },
    [subjects]
  );

  const handleRenameSubject = useCallback(async (subjectId: string, newName: string) => {
    setSubjects((prev) =>
      prev
        .map((s) => {
          if (s.id !== subjectId) return s;
          const updated = { ...s, name: newName, updatedAt: Date.now() };
          saveSubject(updated).catch(console.error);
          return updated;
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  }, []);

  const handleDeleteSubject = useCallback(
    async (subjectId: string) => {
      if (tts.activeLecture?.subjectId === subjectId) {
        tts.stop();
      }
      await deleteSubjectAndLectures(subjectId);
      setSubjects((prev) => prev.filter((s) => s.id !== subjectId));
      setSubfolders((prev) => prev.filter((f) => f.subjectId !== subjectId));
      setLectures((prev) => prev.filter((l) => l.subjectId !== subjectId));
      if (selectedSubjectId === subjectId) {
        setSelectedSubjectId(null);
        setSelectedFolderId(null);
      }
    },
    [selectedSubjectId, tts]
  );

  const handleCreateSubfolder = useCallback(async (subjectId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = Date.now();
    const folder: Subfolder = {
      id: generateId('fld'),
      subjectId,
      name: trimmed,
      createdAt: now,
      updatedAt: now,
    };
    await saveSubfolder(folder);
    setSubfolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
  }, []);

  const handleRenameSubfolder = useCallback(async (folderId: string, newName: string) => {
    setSubfolders((prev) =>
      prev
        .map((f) => {
          if (f.id !== folderId) return f;
          const updated = { ...f, name: newName, updatedAt: Date.now() };
          saveSubfolder(updated).catch(console.error);
          return updated;
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  }, []);

  const handleDeleteSubfolder = useCallback(
    async (folderId: string) => {
      await deleteSubfolderById(folderId);
      setSubfolders((prev) => prev.filter((f) => f.id !== folderId));
      setLectures((prev) =>
        prev.map((l) => (l.folderId === folderId ? { ...l, folderId: null } : l))
      );
      if (selectedFolderId === folderId) {
        setSelectedFolderId(null);
      }
    },
    [selectedFolderId]
  );

  const handleMoveLecture = useCallback(
    async (lectureId: string, targetSubjectId: string, targetFolderId: string | null) => {
      setLectures((prev) =>
        prev.map((l) => {
          if (l.id !== lectureId) return l;
          const updated: Lecture = {
            ...l,
            subjectId: targetSubjectId,
            folderId: targetFolderId,
            updatedAt: Date.now(),
          };
          saveLecture(updated).catch(console.error);
          tts.syncActiveLecture(updated);
          return updated;
        })
      );
    },
    [tts]
  );

  const handleSaveLectureForm = useCallback(
    async (values: LectureFormValues, startReading: boolean) => {
      const subject = await handleCreateSubject(values.subjectName);
      const now = Date.now();
      const duration = estimateLectureDuration1x(values.content);

      let saved: Lecture;
      if (editingLecture) {
        saved = {
          ...editingLecture,
          subjectId: subject.id,
          folderId: values.folderId,
          title: values.title,
          lectureNumber: values.lectureNumber || undefined,
          description: values.description || undefined,
          content: values.content,
          estimatedDurationSeconds: duration,
          lastOpenedAt: startReading ? now : editingLecture.lastOpenedAt,
          updatedAt: now,
        };
        await saveLecture(saved);
        setLectures((prev) => prev.map((l) => (l.id === saved.id ? saved : l)));
      } else {
        saved = {
          id: generateId('lec'),
          subjectId: subject.id,
          folderId: values.folderId,
          title: values.title,
          lectureNumber: values.lectureNumber || undefined,
          description: values.description || undefined,
          content: values.content,
          lastPositionChar: 0,
          lastPositionSeconds: 0,
          estimatedDurationSeconds: duration,
          lastOpenedAt: startReading ? now : null,
          lastPlayedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        await saveLecture(saved);
        setLectures((prev) => [saved, ...prev]);
      }

      setEditingLecture(null);
      if (startReading) {
        setReadingLectureId(saved.id);
        setCurrentView('reader');
        tts.loadLecture(saved, true);
      } else {
        if (tts.activeLecture?.id === saved.id) {
          tts.loadLecture(saved, false);
        }
        setSelectedSubjectId(subject.id);
        setCurrentView('library');
      }
    },
    [editingLecture, handleCreateSubject, tts]
  );

  const handleRenameLecture = useCallback(
    async (lectureId: string, newTitle: string) => {
      setLectures((prev) =>
        prev.map((l) => {
          if (l.id !== lectureId) return l;
          const updated = { ...l, title: newTitle, updatedAt: Date.now() };
          saveLecture(updated).catch(console.error);
          tts.syncActiveLecture(updated);
          return updated;
        })
      );
    },
    [tts]
  );

  const handleDeleteLecture = useCallback(
    async (lectureId: string) => {
      if (tts.activeLecture?.id === lectureId) {
        tts.stop();
      }
      await deleteLectureById(lectureId);
      setLectures((prev) => prev.filter((l) => l.id !== lectureId));
      if (readingLectureId === lectureId) {
        setReadingLectureId(null);
        setCurrentView('library');
      }
    },
    [readingLectureId, tts]
  );

  const handleExportBackup = useCallback(() => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      subjects,
      subfolders,
      lectures,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lecture-reader-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [subjects, subfolders, lectures]);

  const handleImportBackup = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text) as {
          subjects?: Subject[];
          subfolders?: Subfolder[];
          lectures?: Lecture[];
        };
        const importedSubjects = Array.isArray(data.subjects) ? data.subjects : [];
        const importedFolders = Array.isArray(data.subfolders) ? data.subfolders : [];
        const importedLectures = Array.isArray(data.lectures) ? data.lectures : [];

        // 1. Merge subjects by ID or normalized name (prevents duplicate subjects across devices/resets)
        const subjectIdMap = new Map<string, string>();
        const mergedSubjects = [...subjects];
        const subjectByName = new Map<string, Subject>();
        mergedSubjects.forEach((s) => subjectByName.set(s.name.trim().toLowerCase(), s));

        for (const s of importedSubjects) {
          const normName = s.name.trim().toLowerCase();
          const existing =
            mergedSubjects.find((ex) => ex.id === s.id) || subjectByName.get(normName);
          if (existing) {
            subjectIdMap.set(s.id, existing.id);
          } else {
            await saveSubject(s);
            mergedSubjects.push(s);
            subjectByName.set(normName, s);
            subjectIdMap.set(s.id, s.id);
          }
        }

        // 2. Merge subfolders by ID or (remapped subjectId + normalized name)
        const folderIdMap = new Map<string, string>();
        const mergedFolders = [...subfolders];

        for (const f of importedFolders) {
          const targetSubjectId = subjectIdMap.get(f.subjectId) || f.subjectId;
          const normName = f.name.trim().toLowerCase();
          const existing = mergedFolders.find(
            (ex) =>
              ex.id === f.id ||
              (ex.subjectId === targetSubjectId && ex.name.trim().toLowerCase() === normName)
          );
          if (existing) {
            folderIdMap.set(f.id, existing.id);
          } else {
            const remappedFolder: Subfolder = { ...f, subjectId: targetSubjectId };
            await saveSubfolder(remappedFolder);
            mergedFolders.push(remappedFolder);
            folderIdMap.set(f.id, remappedFolder.id);
          }
        }

        // 3. Merge lectures using remapped subjectId & folderId, deduplicating by ID or title+number
        const mergedLectures = [...lectures];
        for (const l of importedLectures) {
          const targetSubjectId = subjectIdMap.get(l.subjectId) || l.subjectId;
          const targetFolderId = l.folderId ? folderIdMap.get(l.folderId) || l.folderId : null;
          const remappedLecture: Lecture = {
            ...l,
            subjectId: targetSubjectId,
            folderId: targetFolderId,
          };

          const existingIdx = mergedLectures.findIndex(
            (ex) =>
              ex.id === remappedLecture.id ||
              (ex.subjectId === targetSubjectId &&
                ex.title.trim().toLowerCase() === remappedLecture.title.trim().toLowerCase() &&
                (ex.lectureNumber || '').trim().toLowerCase() ===
                  (remappedLecture.lectureNumber || '').trim().toLowerCase())
          );

          if (existingIdx >= 0) {
            const existing = mergedLectures[existingIdx];
            const updated: Lecture = {
              ...remappedLecture,
              id: existing.id,
              lastPositionChar: Math.max(existing.lastPositionChar, remappedLecture.lastPositionChar),
              lastPositionSeconds: Math.max(
                existing.lastPositionSeconds,
                remappedLecture.lastPositionSeconds
              ),
            };
            await saveLecture(updated);
            mergedLectures[existingIdx] = updated;
          } else {
            await saveLecture(remappedLecture);
            mergedLectures.push(remappedLecture);
          }
        }

        setSubjects(mergedSubjects.sort((a, b) => a.name.localeCompare(b.name)));
        setSubfolders(mergedFolders.sort((a, b) => a.name.localeCompare(b.name)));
        setLectures(mergedLectures);
      } catch {
        alert('Invalid backup file. Please select a valid Lecture Reader .json backup.');
      }
    },
    [subjects, subfolders, lectures]
  );

  const handleClearAllData = useCallback(async () => {
    tts.stop();
    await clearAllSubjectsAndLectures();
    setSubjects([]);
    setSubfolders([]);
    setLectures([]);
    setSelectedSubjectId(null);
    setSelectedFolderId(null);
    setReadingLectureId(null);
    setConfirmClearAll(false);
    setCurrentView('dashboard');
  }, [tts]);

  const readingLecture = useMemo(() => {
    if (readingLectureId) {
      return lectures.find((l) => l.id === readingLectureId) || null;
    }
    return tts.activeLecture || lectures[0] || null;
  }, [readingLectureId, lectures, tts.activeLecture]);

  const activePlayerSubject = useMemo(
    () => subjects.find((s) => s.id === tts.activeLecture?.subjectId),
    [subjects, tts.activeLecture]
  );

  const readingSubject = useMemo(
    () => subjects.find((s) => s.id === readingLecture?.subjectId),
    [subjects, readingLecture]
  );

  const hasActivePlayer = Boolean(tts.activeLecture || tts.mode === 'selection');

  // Global keyboard shortcuts for playback (Space = Play/Pause, ArrowLeft/Right = -/+ 15s)
  useEffect(() => {
    if (!hasActivePlayer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (tts.status === 'playing') {
          tts.pause();
        } else {
          tts.play();
        }
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        tts.skipBySeconds(-15);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        tts.skipBySeconds(15);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasActivePlayer, tts]);

  const activeVoiceLabel = useMemo(() => {
    if (preferences.ttsEngine === 'kokoro-browser') {
      const shortName = preferences.kokoroVoice.split('_')[1] || preferences.kokoroVoice;
      return `AI · ${shortName.charAt(0).toUpperCase() + shortName.slice(1)}`;
    }
    if (preferences.ttsEngine === 'openai') return `OpenAI · ${preferences.openaiVoice}`;
    if (preferences.ttsEngine === 'elevenlabs') return 'ElevenLabs';
    if (preferences.ttsEngine === 'local') return `Kokoro · ${preferences.localTtsVoice}`;
    return 'Voice Models';
  }, [preferences]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading Lecture Reader...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-900 transition-colors dark:text-slate-100">
      {/* Desktop Floating Liquid Glass Sidebar */}
      <aside className="liquid-glass fixed bottom-4 left-4 top-4 z-30 hidden w-64 flex-col rounded-3xl px-4 py-5 md:flex">
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-md shadow-indigo-500/25">
            <Headphones className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Lecture Reader
            </span>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Study Audio Player
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleOpenAddEditor(null)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          Add Lecture Notes
        </button>

        <button
          type="button"
          onClick={() => setIsChatGPTModalOpen(true)}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
        >
          <MessageSquarePlus className="h-4 w-4" />
          Open ChatGPT Prompts
        </button>

        <nav className="mt-5 flex-1 space-y-1">
          <button
            type="button"
            onClick={() => setCurrentView('dashboard')}
            className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
              currentView === 'dashboard'
                ? 'bg-white/85 text-indigo-700 shadow-sm ring-1 ring-white/80 dark:bg-white/12 dark:text-white dark:ring-white/15'
                : 'text-slate-600 hover:bg-white/45 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </button>

          <button
            type="button"
            onClick={() => setCurrentView('library')}
            className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
              currentView === 'library'
                ? 'bg-white/85 text-indigo-700 shadow-sm ring-1 ring-white/80 dark:bg-white/12 dark:text-white dark:ring-white/15'
                : 'text-slate-600 hover:bg-white/45 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white'
            }`}
          >
            <FolderOpen className="h-4 w-4" />
            Subjects & Library
          </button>

          {readingLecture && (
            <button
              type="button"
              onClick={() => setCurrentView('reader')}
              className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                currentView === 'reader'
                  ? 'bg-white/85 text-indigo-700 shadow-sm ring-1 ring-white/80 dark:bg-white/12 dark:text-white dark:ring-white/15'
                  : 'text-slate-600 hover:bg-white/45 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span className="truncate">Reading View</span>
            </button>
          )}
        </nav>

        <div className="space-y-1.5 border-t border-slate-200/60 pt-3.5 dark:border-white/10">
          <div className="flex items-center gap-1.5 pb-0.5">
            <button
              type="button"
              onClick={handleExportBackup}
              title="Export all subjects and lectures to a backup file"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/60 bg-white/45 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white/75 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/12"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </button>
            <label
              title="Restore subjects and lectures from a backup file"
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/60 bg-white/45 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white/75 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/12"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </label>
          </div>
          {confirmClearAll ? (
            <div className="flex items-center justify-between gap-1.5 rounded-xl border border-rose-300/70 bg-rose-50/80 px-2.5 py-1.5 text-xs dark:border-rose-800/60 dark:bg-rose-950/50">
              <span className="font-medium text-rose-700 dark:text-rose-300">Clear all?</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleClearAllData}
                  className="rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg px-2 py-0.5 text-[11px] text-slate-600 hover:bg-white/60 dark:text-slate-300"
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              disabled={subjects.length === 0 && lectures.length === 0}
              title="Remove all subjects, subfolders, and lecture notes"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200/70 bg-rose-50/40 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-100/70 disabled:opacity-40 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400 dark:hover:bg-rose-950/60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Data
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsVoiceModalOpen(true)}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-indigo-600 transition hover:bg-white/50 dark:text-indigo-300 dark:hover:bg-white/10"
          >
            <span className="truncate">{activeVoiceLabel}</span>
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() =>
              updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
            }
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-white/50 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <span>{preferences.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            {preferences.theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-500" />
            )}
          </button>

          <div className="mt-1 border-t border-slate-200/60 px-3 pt-2.5 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
            Developed by{' '}
            <a
              href="https://github.com/Ravindu0Induwara"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-700 transition hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-400"
            >
              Ravindu Induwara
            </a>
          </div>
        </div>
      </aside>

      {/* Mobile Floating Liquid Glass Top Header */}
      <header className="liquid-glass sticky top-2 z-30 mx-3 mt-2 flex items-center justify-between rounded-2xl px-4 py-2.5 md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Headphones className="h-4 w-4" />
          </div>
          <span className="text-base font-bold text-slate-900 dark:text-white">
            Lecture Reader
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsChatGPTModalOpen(true)}
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2 text-emerald-700 dark:text-emerald-300"
            aria-label="ChatGPT Prompts"
            title="Open ChatGPT Prompts"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsVoiceModalOpen(true)}
            className="rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-indigo-600 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-400"
            aria-label="Voice models"
            title="Voice models"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
            }
            className="rounded-lg border border-slate-200 p-2 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            aria-label="Toggle theme"
          >
            {preferences.theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleOpenAddEditor(null)}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className={`px-4 py-6 sm:px-6 lg:px-8 md:ml-72 ${
          hasActivePlayer ? 'pb-52 md:pb-32' : 'pb-24 md:pb-12'
        }`}
      >
        {currentView === 'dashboard' && (
          <DashboardView
            subjects={subjects}
            lectures={lectures}
            activeLectureId={tts.activeLecture?.id || null}
            onAddLecture={() => handleOpenAddEditor(null)}
            onOpenLecture={handleOpenLecture}
            onPlayLecture={handlePlayLecture}
            onOpenSubject={(subjId) => {
              setSelectedSubjectId(subjId);
              setSelectedFolderId(null);
              setCurrentView('library');
            }}
          />
        )}

        {currentView === 'library' && (
          <LibraryView
            subjects={subjects}
            subfolders={subfolders}
            lectures={lectures}
            selectedSubjectId={selectedSubjectId}
            selectedFolderId={selectedFolderId}
            activeLectureId={tts.activeLecture?.id || null}
            onSelectSubject={(subjId) => {
              setSelectedSubjectId(subjId);
              setSelectedFolderId(null);
            }}
            onSelectFolder={(subjId, fldId) => {
              setSelectedSubjectId(subjId);
              setSelectedFolderId(fldId);
            }}
            onCreateSubject={async (name) => {
              await handleCreateSubject(name);
            }}
            onRenameSubject={handleRenameSubject}
            onDeleteSubject={handleDeleteSubject}
            onCreateSubfolder={handleCreateSubfolder}
            onRenameSubfolder={handleRenameSubfolder}
            onDeleteSubfolder={handleDeleteSubfolder}
            onMoveLecture={handleMoveLecture}
            onAddLecture={(subjId, fldId) => handleOpenAddEditor(subjId ?? null, fldId ?? null)}
            onOpenLecture={handleOpenLecture}
            onPlayLecture={handlePlayLecture}
            onEditLecture={handleOpenEditEditor}
            onRenameLecture={handleRenameLecture}
            onDeleteLecture={handleDeleteLecture}
          />
        )}

        {currentView === 'editor' && (
          <LectureEditorView
            subjects={subjects}
            subfolders={subfolders}
            editingLecture={editingLecture}
            defaultSubjectId={editorDefaultSubjectId}
            defaultFolderId={editorDefaultFolderId}
            onSave={handleSaveLectureForm}
            onCancel={() => setCurrentView(editingLecture ? 'library' : 'dashboard')}
          />
        )}

        {currentView === 'reader' && readingLecture && (
          <ReadingView
            lecture={readingLecture}
            subject={readingSubject}
            preferences={preferences}
            status={tts.status}
            mode={tts.mode}
            isCurrentLectureLoaded={tts.activeLecture?.id === readingLecture.id}
            activeChunk={tts.activeChunk}
            selectionText={tts.selectionText}
            isSinhalaMode={tts.isSinhalaMode}
            isTranslatingSinhala={tts.isTranslatingSinhala}
            sinhalaText={tts.sinhalaText}
            onBack={() => setCurrentView('library')}
            onEdit={handleOpenEditEditor}
            onUpdatePreferences={updatePreferences}
            onPlayLecture={() => handlePlayLecture(readingLecture)}
            onPause={tts.pause}
            onStop={tts.stop}
            onPlayFromParagraph={(charOffset) => tts.playFromChar(readingLecture, charOffset)}
            onPlaySelection={(text) => tts.playSelection(text)}
            onPlayInSinhala={(text) => tts.playInSinhala(text)}
            onReturnToFullLecture={() => tts.returnToFullLecture(true)}
          />
        )}

        <footer className="mx-auto mt-10 max-w-6xl space-y-3 border-t border-slate-200/70 pt-4 text-center text-xs text-slate-400 dark:border-slate-800/80 dark:text-slate-500">
          <div className="flex flex-wrap items-center justify-center gap-2 md:hidden">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/60 bg-white/65 px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-white/90 dark:border-white/10 dark:bg-white/10 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/60 bg-white/65 px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-white/90 dark:border-white/10 dark:bg-white/10 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" />
              Restore
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </label>
            {confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs dark:border-rose-800 dark:bg-rose-950/60">
                <span className="font-medium text-rose-700 dark:text-rose-300">Clear all?</span>
                <button
                  type="button"
                  onClick={handleClearAllData}
                  className="rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                disabled={subjects.length === 0 && lectures.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-600 shadow-xs transition disabled:opacity-40 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </button>
            )}
          </div>
          <div>
            Lecture Reader — Developed by{' '}
            <a
              href="https://github.com/Ravindu0Induwara"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-600 transition hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400"
            >
              Ravindu Induwara
            </a>
          </div>
        </footer>
      </main>

      {/* Persistent Audio Player Bar */}
      <AudioPlayerBar
        status={tts.status}
        isBuffering={tts.isBuffering}
        mode={tts.mode}
        isSinhalaMode={tts.isSinhalaMode}
        activeLecture={tts.activeLecture}
        subject={activePlayerSubject}
        ttsEngine={preferences.ttsEngine}
        activeVoiceLabel={activeVoiceLabel}
        speed={tts.speed}
        voices={tts.voices}
        selectedVoiceURI={tts.selectedVoiceURI}
        elapsedSeconds={tts.elapsedSeconds}
        totalSeconds={tts.totalSeconds}
        error={tts.error}
        isSupported={tts.isSupported}
        onPlay={tts.play}
        onPause={tts.pause}
        onStop={tts.stop}
        onSkipBackward={() => tts.skipBySeconds(-15)}
        onSkipForward={() => tts.skipBySeconds(15)}
        onSeek={tts.seekToSeconds}
        onSpeedChange={handleSpeedChange}
        onVoiceChange={handleVoiceChange}
        onOpenVoiceSettings={() => setIsVoiceModalOpen(true)}
        onUseFreeAIVoice={() => {
          updatePreferences({ ttsEngine: 'kokoro-browser' });
        }}
        onUseBrowserVoice={() => {
          updatePreferences({ ttsEngine: 'browser' });
          window.setTimeout(() => tts.play(), 50);
        }}
        onReturnToLecture={() => tts.returnToFullLecture(true)}
        onOpenReader={() => {
          if (tts.activeLecture) {
            setReadingLectureId(tts.activeLecture.id);
            setCurrentView('reader');
          }
        }}
      />

      <VoiceSettingsModal
        isOpen={isVoiceModalOpen}
        preferences={preferences}
        browserVoices={tts.voices}
        selectedBrowserVoiceURI={tts.selectedVoiceURI}
        onClose={() => setIsVoiceModalOpen(false)}
        onUpdatePreferences={updatePreferences}
        onSelectBrowserVoice={handleVoiceChange}
      />

      <ChatGPTPromptModal
        isOpen={isChatGPTModalOpen}
        onClose={() => setIsChatGPTModalOpen(false)}
      />

      {/* Mobile Floating Liquid Glass Bottom Navigation */}
      <nav className="liquid-glass-strong fixed bottom-2 left-3 right-3 z-40 flex h-14 items-center justify-around rounded-2xl px-2 md:hidden">
        <button
          type="button"
          onClick={() => setCurrentView('dashboard')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition ${
            currentView === 'dashboard'
              ? 'bg-white/75 text-indigo-600 shadow-xs dark:bg-white/12 dark:text-white'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          Dashboard
        </button>

        <button
          type="button"
          onClick={() => setCurrentView('library')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition ${
            currentView === 'library'
              ? 'bg-white/75 text-indigo-600 shadow-xs dark:bg-white/12 dark:text-white'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <FolderOpen className="h-4 w-4" />
          Subjects
        </button>

        <button
          type="button"
          onClick={() => handleOpenAddEditor(null)}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition ${
            currentView === 'editor'
              ? 'bg-white/75 text-indigo-600 shadow-xs dark:bg-white/12 dark:text-white'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Plus className="h-4 w-4" />
          Add Notes
        </button>

        {readingLecture && (
          <button
            type="button"
            onClick={() => setCurrentView('reader')}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition ${
              currentView === 'reader'
                ? 'bg-white/75 text-indigo-600 shadow-xs dark:bg-white/12 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Reader
          </button>
        )}
      </nav>
    </div>
  );
}

export default App;
