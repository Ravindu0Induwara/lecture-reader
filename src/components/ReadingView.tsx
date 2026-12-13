import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Highlighter,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  Square,
  Sun,
  Type,
  Undo2,
  Volume2,
} from 'lucide-react';
import type { Lecture, Subject, TextChunk, UserPreferences } from '../types/lecture';
import type { PlayerMode, PlayerStatus } from '../audio/useTTSEngine';
import { formatTime, parseLectureText } from '../utils/textParser';
import { getSubjectColor } from '../utils/subjectColors';

interface ReadingViewProps {
  lecture: Lecture;
  subject?: Subject;
  preferences: UserPreferences;
  status: PlayerStatus;
  mode: PlayerMode;
  isCurrentLectureLoaded: boolean;
  activeChunk: TextChunk | null;
  selectionText: string | null;
  onBack: () => void;
  onEdit: (lecture: Lecture) => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onPlayLecture: () => void;
  onPause: () => void;
  onStop: () => void;
  onPlayFromParagraph: (charOffset: number) => void;
  onPlaySelection: (text: string) => void;
  onReturnToFullLecture: () => void;
}

interface SelectionPopover {
  text: string;
  top: number;
  left: number;
}

export const ReadingView: React.FC<ReadingViewProps> = ({
  lecture,
  subject,
  preferences,
  status,
  mode,
  isCurrentLectureLoaded,
  activeChunk,
  selectionText,
  onBack,
  onEdit,
  onUpdatePreferences,
  onPlayLecture,
  onPause,
  onStop,
  onPlayFromParagraph,
  onPlaySelection,
  onReturnToFullLecture,
}) => {
  const articleRef = useRef<HTMLDivElement | null>(null);
  const activeChunkElRef = useRef<HTMLSpanElement | null>(null);
  const [selectionPopover, setSelectionPopover] = useState<SelectionPopover | null>(null);

  const parsed = useMemo(() => parseLectureText(lecture.content), [lecture.content]);
  const color = getSubjectColor(subject?.color);

  // Auto-scroll to currently spoken chunk
  useEffect(() => {
    if (
      preferences.autoScroll &&
      status === 'playing' &&
      mode === 'lecture' &&
      isCurrentLectureLoaded &&
      activeChunkElRef.current
    ) {
      activeChunkElRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeChunk?.index, preferences.autoScroll, status, mode, isCurrentLectureLoaded]);

  // Detect text selection inside the lecture article
  const checkSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !articleRef.current) {
      setSelectionPopover(null);
      return;
    }

    const text = sel.toString().trim();
    if (!text) {
      setSelectionPopover(null);
      return;
    }

    const anchorNode = sel.anchorNode;
    const focusNode = sel.focusNode;
    if (
      !anchorNode ||
      !focusNode ||
      !articleRef.current.contains(anchorNode) ||
      !articleRef.current.contains(focusNode)
    ) {
      setSelectionPopover(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const top = Math.max(72, rect.top - 48);
    const left = Math.min(Math.max(80, rect.left + rect.width / 2), window.innerWidth - 100);

    setSelectionPopover({ text, top, left });
  }, []);

  useEffect(() => {
    let timer: number | null = null;
    const scheduleCheck = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(checkSelection, 80);
    };

    document.addEventListener('mouseup', scheduleCheck);
    document.addEventListener('keyup', scheduleCheck);
    document.addEventListener('selectionchange', scheduleCheck);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('mouseup', scheduleCheck);
      document.removeEventListener('keyup', scheduleCheck);
      document.removeEventListener('selectionchange', scheduleCheck);
    };
  }, [checkSelection]);

  const handleReadSelectionClick = () => {
    if (!selectionPopover) return;
    const chosen = selectionPopover.text;
    window.getSelection()?.removeAllRanges();
    setSelectionPopover(null);
    onPlaySelection(chosen);
  };

  const activeParagraphIndex =
    isCurrentLectureLoaded && mode === 'lecture' && activeChunk ? activeChunk.paragraphIndex : -1;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Top Reader Toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {isCurrentLectureLoaded && status === 'playing' && mode === 'lecture' ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              <Pause className="h-3.5 w-3.5 fill-current" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={onPlayLecture}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {lecture.lastPositionSeconds > 0 ? 'Resume Lecture' : 'Listen to Lecture'}
            </button>
          )}
        </div>

        {/* Typography & Theme Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Font Size */}
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({ fontSize: Math.max(14, preferences.fontSize - 1) })
              }
              title="Decrease font size"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              {preferences.fontSize}px
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({ fontSize: Math.min(24, preferences.fontSize + 1) })
              }
              title="Increase font size"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Line Spacing */}
          <select
            aria-label="Line spacing"
            value={preferences.lineHeight}
            onChange={(e) => onUpdatePreferences({ lineHeight: Number(e.target.value) })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value={1.5}>Compact</option>
            <option value={1.75}>Comfortable</option>
            <option value={2}>Relaxed</option>
          </select>

          {/* Font Family */}
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({
                fontFamily: preferences.fontFamily === 'sans' ? 'serif' : 'sans',
              })
            }
            title="Toggle Sans / Serif font"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Type className="h-3.5 w-3.5" />
            {preferences.fontFamily === 'sans' ? 'Sans' : 'Serif'}
          </button>

          {/* Auto-scroll */}
          <button
            type="button"
            onClick={() => onUpdatePreferences({ autoScroll: !preferences.autoScroll })}
            title="Toggle auto-scroll during playback"
            className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              preferences.autoScroll
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Auto-scroll
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
            }
            title="Toggle Dark / Light mode"
            className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-700 transition hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {preferences.theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-600" />
            )}
          </button>

          {/* Edit Lecture */}
          <button
            type="button"
            onClick={() => onEdit(lecture)}
            title="Edit lecture content"
            className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-700 transition hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Edit3 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Selection Playback Banner */}
      {mode === 'selection' && selectionText && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 dark:border-amber-800/60 dark:bg-amber-950/50">
          <div className="flex min-w-0 items-center gap-2.5">
            <Highlighter className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Reading Selected Text
              </p>
              <p className="truncate text-xs text-amber-700 dark:text-amber-300/80">
                "{selectionText.slice(0, 90)}
                {selectionText.length > 90 ? '…' : ''}"
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {status === 'playing' ? (
              <button
                type="button"
                onClick={onPause}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Pause className="h-3.5 w-3.5 fill-current" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={onPlayLecture}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Play
              </button>
            )}
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
            <button
              type="button"
              onClick={onReturnToFullLecture}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Return to Full Lecture
            </button>
          </div>
        </div>
      )}

      {/* Floating "Read Selection" Action Pill */}
      {selectionPopover && (
        <div
          style={{
            top: `${selectionPopover.top}px`,
            left: `${selectionPopover.left}px`,
            transform: 'translateX(-50%)',
          }}
          className="fixed z-50 animate-in fade-in duration-150"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleReadSelectionClick}
            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg ring-2 ring-white transition hover:bg-indigo-700 dark:ring-slate-900"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Read Selection
          </button>
        </div>
      )}

      {/* Lecture Reading Paper */}
      <article className="rounded-3xl border border-slate-200/80 bg-white px-6 py-8 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:px-12 sm:py-10">
        {/* Lecture Metadata Header */}
        <header className="mb-8 border-b border-slate-100 pb-6 dark:border-slate-800">
          <div className="mb-3 flex flex-wrap items-center gap-2.5">
            {subject && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-medium ${color.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                {subject.name}
              </span>
            )}
            {lecture.lectureNumber && (
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {lecture.lectureNumber}
              </span>
            )}
            <span className="text-xs text-slate-400">
              • Est. {formatTime(lecture.estimatedDurationSeconds)}
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {lecture.title}
          </h1>

          {lecture.description && (
            <p className="mt-2.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              {lecture.description}
            </p>
          )}

          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            Tip: Highlight any text to click <strong>Read Selection</strong>, or hover any paragraph to start listening from that point.
          </p>
        </header>

        {/* Paragraphs & Sentences */}
        <div
          ref={articleRef}
          style={{
            fontSize: `${preferences.fontSize}px`,
            lineHeight: preferences.lineHeight,
          }}
          className={`space-y-5 text-slate-800 dark:text-slate-200 ${
            preferences.fontFamily === 'serif' ? 'font-reading-serif' : ''
          }`}
        >
          {parsed.paragraphs.map((para) => {
            const isParaActive = para.index === activeParagraphIndex;

            const renderChunks = () =>
              para.chunks.map((chunk) => {
                const isChunkActive =
                  isCurrentLectureLoaded &&
                  mode === 'lecture' &&
                  activeChunk?.index === chunk.index;

                return (
                  <span
                    key={chunk.index}
                    ref={isChunkActive ? activeChunkElRef : undefined}
                    className={
                      isChunkActive
                        ? 'rounded bg-indigo-100/90 px-0.5 text-slate-950 transition-colors dark:bg-indigo-500/30 dark:text-white'
                        : undefined
                    }
                  >
                    {chunk.text}{' '}
                  </span>
                );
              });

            const playFromHereBtn = (
              <button
                type="button"
                onClick={() => onPlayFromParagraph(para.startChar)}
                title="Start reading from this paragraph"
                className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500 opacity-70 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 group-hover:opacity-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-indigo-700 dark:hover:bg-indigo-950 dark:hover:text-indigo-300 sm:opacity-0"
              >
                <Play className="h-3 w-3 fill-current" />
                <span className="hidden sm:inline">Play</span>
              </button>
            );

            if (para.isHeading) {
              const HeadingTag = para.headingLevel === 1 ? 'h2' : 'h3';
              const headingSizeClass =
                para.headingLevel === 1
                  ? 'mt-8 text-[1.35em] font-bold text-slate-900 dark:text-white'
                  : 'mt-6 text-[1.15em] font-semibold text-slate-900 dark:text-slate-100';

              return (
                <div
                  key={para.index}
                  className={`group flex items-start justify-between gap-3 rounded-xl transition ${
                    isParaActive ? 'border-l-2 border-indigo-500 pl-3' : ''
                  }`}
                >
                  <HeadingTag className={headingSizeClass}>{renderChunks()}</HeadingTag>
                  {playFromHereBtn}
                </div>
              );
            }

            return (
              <div
                key={para.index}
                className={`group flex items-start justify-between gap-3 rounded-xl transition ${
                  isParaActive ? 'border-l-2 border-indigo-500 pl-3.5' : ''
                }`}
              >
                <p className="flex-1">{renderChunks()}</p>
                {playFromHereBtn}
              </div>
            );
          })}
        </div>
      </article>
    </div>
  );
};
