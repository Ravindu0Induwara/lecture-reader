import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  FolderOpen,
  Headphones,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Lecture, Subject } from '../types/lecture';
import { formatTime } from '../utils/textParser';
import { getSubjectColor } from '../utils/subjectColors';

interface DashboardViewProps {
  subjects: Subject[];
  lectures: Lecture[];
  activeLectureId: string | null;
  onAddLecture: () => void;
  onOpenLecture: (lecture: Lecture) => void;
  onPlayLecture: (lecture: Lecture) => void;
  onOpenSubject: (subjectId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  subjects,
  lectures,
  activeLectureId,
  onAddLecture,
  onOpenLecture,
  onPlayLecture,
  onOpenSubject,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const lectureCountBySubject = useMemo(() => {
    const counts = new Map<string, number>();
    lectures.forEach((l) => {
      counts.set(l.subjectId, (counts.get(l.subjectId) || 0) + 1);
    });
    return counts;
  }, [lectures]);

  const recentlyPlayed = useMemo(
    () =>
      [...lectures]
        .filter((l) => l.lastPlayedAt !== null)
        .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
        .slice(0, 4),
    [lectures]
  );

  const recentlyOpened = useMemo(
    () =>
      [...lectures]
        .filter((l) => l.lastOpenedAt !== null)
        .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0))
        .slice(0, 4),
    [lectures]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return lectures.filter((l) => {
      const subj = subjectMap.get(l.subjectId)?.name.toLowerCase() || '';
      return (
        l.title.toLowerCase().includes(q) ||
        (l.lectureNumber?.toLowerCase().includes(q) ?? false) ||
        (l.description?.toLowerCase().includes(q) ?? false) ||
        subj.includes(q) ||
        l.content.toLowerCase().includes(q)
      );
    });
  }, [lectures, searchQuery, subjectMap]);

  const renderLectureCard = (lecture: Lecture, showProgress = true) => {
    const subject = subjectMap.get(lecture.subjectId);
    const color = getSubjectColor(subject?.color);
    const progress =
      lecture.estimatedDurationSeconds > 0
        ? Math.min(100, Math.round((lecture.lastPositionSeconds / lecture.estimatedDurationSeconds) * 100))
        : 0;
    const isActive = lecture.id === activeLectureId;

    return (
      <div
        key={lecture.id}
        className={`group flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition hover:shadow-md dark:bg-slate-900 ${
          isActive
            ? 'border-indigo-400 ring-1 ring-indigo-400/40 dark:border-indigo-500'
            : 'border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            {subject ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${color.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                {subject.name}
              </span>
            ) : (
              <span />
            )}
            <span className="inline-flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
              <Clock className="h-3 w-3" />
              {formatTime(lecture.estimatedDurationSeconds)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenLecture(lecture)}
            className="text-left focus:outline-none"
          >
            {lecture.lectureNumber && (
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                {lecture.lectureNumber}
              </p>
            )}
            <h3 className="mt-0.5 line-clamp-1 text-base font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
              {lecture.title}
            </h3>
            {lecture.description && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {lecture.description}
              </p>
            )}
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          {showProgress && progress > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{progress}% listened</span>
                <span>{formatTime(Math.max(0, lecture.estimatedDurationSeconds - lecture.lastPositionSeconds))} left</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenLecture(lecture)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Read
            </button>
            <button
              type="button"
              onClick={() => onPlayLecture(lecture)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {progress > 0 ? 'Resume' : 'Listen'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header & Prominent CTA */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Personal Study Audio Player
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Lecture Reader
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Turn your study notes into a focused audiobook experience.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddLecture}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] dark:bg-indigo-500 dark:hover:bg-indigo-600"
        >
          <Plus className="h-4 w-4" />
          Add Lecture Notes
        </button>
      </div>

      {/* Search Bar & Quick Stats */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="relative lg:col-span-6">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved lectures by title, subject, or content..."
            className="h-full min-h-[48px] w-full rounded-2xl border border-slate-200/80 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-3 gap-3 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
              Total Lectures
            </div>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{lectures.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Layers className="h-3.5 w-3.5 text-emerald-500" />
              Subjects
            </div>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{subjects.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Headphones className="h-3.5 w-3.5 text-amber-500" />
              Recently Played
            </div>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{recentlyPlayed.length}</p>
          </div>
        </div>
      </div>

      {/* Search Results */}
      {searchQuery.trim() !== '' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Search Results ({searchResults.length})
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Clear search
            </button>
          </div>
          {searchResults.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
              No lectures matched "{searchQuery}".
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {searchResults.map((l) => renderLectureCard(l))}
            </div>
          )}
        </section>
      )}

      {/* All Subjects (Main Primary Section) */}
      {searchQuery.trim() === '' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
              <FolderOpen className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              All Subjects
            </h2>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}
            </span>
          </div>
          {subjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
              No subjects yet. Click "Add Lecture Notes" to create your first subject and lecture.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((subject) => {
                const count = lectureCountBySubject.get(subject.id) || 0;
                const color = getSubjectColor(subject.color);
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => onOpenSubject(subject.id)}
                    className={`group flex items-center justify-between rounded-2xl border border-slate-200/80 border-l-4 ${color.border} bg-white p-5 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900`}
                  >
                    <div className="min-w-0 pr-3">
                      <h3 className="truncate text-base font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                        {subject.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {count} {count === 1 ? 'lecture' : 'lectures'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${color.badge}`}
                    >
                      Open
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Recently Played Lectures */}
      {searchQuery.trim() === '' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
              <Headphones className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Recently Played Lectures
            </h2>
          </div>
          {recentlyPlayed.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
              You haven't played any lectures yet. Pick one above to start listening!
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recentlyPlayed.map((l) => renderLectureCard(l, true))}
            </div>
          )}
        </section>
      )}

      {/* Recently Opened Lectures */}
      {searchQuery.trim() === '' && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
            <BookOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Recently Opened Lectures
          </h2>
          {recentlyOpened.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
              Open any lecture to read and track it here.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recentlyOpened.map((l) => renderLectureCard(l, true))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
