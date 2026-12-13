import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  Clock,
  Edit3,
  Folder,
  FolderPlus,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Lecture, Subject } from '../types/lecture';
import { formatTime } from '../utils/textParser';
import { getSubjectColor } from '../utils/subjectColors';

type SortOption = 'recent' | 'alpha';

interface LibraryViewProps {
  subjects: Subject[];
  lectures: Lecture[];
  selectedSubjectId: string | null;
  activeLectureId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
  onCreateSubject: (name: string) => Promise<void>;
  onRenameSubject: (subjectId: string, newName: string) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onAddLecture: (subjectId?: string | null) => void;
  onOpenLecture: (lecture: Lecture) => void;
  onPlayLecture: (lecture: Lecture) => void;
  onEditLecture: (lecture: Lecture) => void;
  onRenameLecture: (lectureId: string, newTitle: string) => Promise<void>;
  onDeleteLecture: (lectureId: string) => Promise<void>;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  subjects,
  lectures,
  selectedSubjectId,
  activeLectureId,
  onSelectSubject,
  onCreateSubject,
  onRenameSubject,
  onDeleteSubject,
  onAddLecture,
  onOpenLecture,
  onPlayLecture,
  onEditLecture,
  onRenameLecture,
  onDeleteLecture,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  const [isCreatingSubject, setIsCreatingSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');

  const [renamingSubjectId, setRenamingSubjectId] = useState<string | null>(null);
  const [renameSubjectValue, setRenameSubjectValue] = useState('');

  const [renamingLectureId, setRenamingLectureId] = useState<string | null>(null);
  const [renameLectureValue, setRenameLectureValue] = useState('');

  const [confirmDeleteSubjectId, setConfirmDeleteSubjectId] = useState<string | null>(null);
  const [confirmDeleteLectureId, setConfirmDeleteLectureId] = useState<string | null>(null);

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const lectureCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    lectures.forEach((l) => map.set(l.subjectId, (map.get(l.subjectId) || 0) + 1));
    return map;
  }, [lectures]);

  const filteredLectures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = lectures.filter((l) => {
      if (selectedSubjectId && l.subjectId !== selectedSubjectId) return false;
      if (!q) return true;
      const subjName = subjectMap.get(l.subjectId)?.name.toLowerCase() || '';
      return (
        l.title.toLowerCase().includes(q) ||
        (l.lectureNumber?.toLowerCase().includes(q) ?? false) ||
        (l.description?.toLowerCase().includes(q) ?? false) ||
        subjName.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha') {
        const labelA = `${a.lectureNumber || ''} ${a.title}`.trim();
        const labelB = `${b.lectureNumber || ''} ${b.title}`.trim();
        return labelA.localeCompare(labelB);
      }
      return b.createdAt - a.createdAt;
    });
  }, [lectures, selectedSubjectId, searchQuery, sortBy, subjectMap]);

  const selectedSubject = selectedSubjectId ? subjectMap.get(selectedSubjectId) : null;

  const handleCreateSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    await onCreateSubject(newSubjectName.trim());
    setNewSubjectName('');
    setIsCreatingSubject(false);
  };

  const handleRenameSubjectSubmit = async (subjectId: string) => {
    if (renameSubjectValue.trim()) {
      await onRenameSubject(subjectId, renameSubjectValue.trim());
    }
    setRenamingSubjectId(null);
  };

  const handleRenameLectureSubmit = async (lectureId: string) => {
    if (renameLectureValue.trim()) {
      await onRenameLecture(lectureId, renameLectureValue.trim());
    }
    setRenamingLectureId(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Subjects & Library
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organize your lecture notes by subject folder.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreatingSubject(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FolderPlus className="h-4 w-4 text-indigo-500" />
            New Subject
          </button>
          <button
            type="button"
            onClick={() => onAddLecture(selectedSubjectId)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
          >
            <Plus className="h-4 w-4" />
            Add Lecture
          </button>
        </div>
      </div>

      {/* Inline Create Subject Form */}
      {isCreatingSubject && (
        <form
          onSubmit={handleCreateSubjectSubmit}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900 dark:bg-indigo-950/40"
        >
          <input
            type="text"
            autoFocus
            value={newSubjectName}
            onChange={(e) => setNewSubjectName(e.target.value)}
            placeholder="Enter new subject name (e.g., Operating Systems)"
            className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingSubject(false);
              setNewSubjectName('');
            }}
            className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white/60 dark:text-slate-300"
          >
            Cancel
          </button>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Subject Folder List */}
        <aside className="space-y-2 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Subject Folders
            </h2>

            <button
              type="button"
              onClick={() => onSelectSubject(null)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                selectedSubjectId === null
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                  : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Folder className="h-4 w-4" />
                All Subjects
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                {lectures.length}
              </span>
            </button>

            <div className="mt-1 space-y-1">
              {subjects.map((subj) => {
                const count = lectureCountBySubject.get(subj.id) || 0;
                const color = getSubjectColor(subj.color);
                const isSelected = selectedSubjectId === subj.id;
                const isRenaming = renamingSubjectId === subj.id;
                const isConfirmingDelete = confirmDeleteSubjectId === subj.id;

                return (
                  <div
                    key={subj.id}
                    className={`group rounded-xl transition ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/60'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex items-center gap-1.5 p-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={renameSubjectValue}
                          onChange={(e) => setRenameSubjectValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameSubjectSubmit(subj.id);
                            if (e.key === 'Escape') setRenamingSubjectId(null);
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-indigo-400 bg-white px-2.5 py-1 text-sm outline-none dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameSubjectSubmit(subj.id)}
                          className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                          title="Save name"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingSubjectId(null)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : isConfirmingDelete ? (
                      <div className="flex items-center justify-between gap-2 p-2 text-xs">
                        <span className="text-rose-600 dark:text-rose-400">
                          Delete folder & {count} lectures?
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteSubject(subj.id);
                              setConfirmDeleteSubjectId(null);
                            }}
                            className="rounded-lg bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-700"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSubjectId(null)}
                            className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between px-3 py-2">
                        <button
                          type="button"
                          onClick={() => onSelectSubject(subj.id)}
                          className={`flex min-w-0 flex-1 items-center gap-2.5 text-left text-sm font-medium ${
                            isSelected
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color.dot}`} />
                          <span className="truncate">{subj.name}</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingSubjectId(subj.id);
                              setRenameSubjectValue(subj.name);
                            }}
                            title="Rename subject"
                            className="rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSubjectId(subj.id)}
                            title="Delete subject"
                            className="rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-rose-100 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            {count}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Lecture List */}
        <div className="space-y-4 lg:col-span-8">
          {/* Search & Sort Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  selectedSubject
                    ? `Search in ${selectedSubject.name}...`
                    : 'Search all lectures...'
                }
                className="w-full rounded-xl border border-slate-200/80 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-xs outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="h-4 w-4 text-slate-400" />
              <select
                aria-label="Sort lectures"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 shadow-xs outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="recent">Recently Added</option>
                <option value="alpha">Alphabetical (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Lecture Cards */}
          {filteredLectures.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No lectures found
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Add lecture notes to start building your study audio library.
              </p>
              <button
                type="button"
                onClick={() => onAddLecture(selectedSubjectId)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Lecture Notes
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLectures.map((lecture) => {
                const subject = subjectMap.get(lecture.subjectId);
                const color = getSubjectColor(subject?.color);
                const progress =
                  lecture.estimatedDurationSeconds > 0
                    ? Math.min(
                        100,
                        Math.round((lecture.lastPositionSeconds / lecture.estimatedDurationSeconds) * 100)
                      )
                    : 0;
                const isActive = lecture.id === activeLectureId;
                const isRenaming = renamingLectureId === lecture.id;
                const isConfirmingDelete = confirmDeleteLectureId === lecture.id;

                return (
                  <div
                    key={lecture.id}
                    className={`rounded-2xl border bg-white p-4 shadow-xs transition hover:shadow-md dark:bg-slate-900 ${
                      isActive
                        ? 'border-indigo-400 ring-1 ring-indigo-400/40 dark:border-indigo-500'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-2">
                          {subject && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${color.badge}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                              {subject.name}
                            </span>
                          )}
                          {lecture.lectureNumber && (
                            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                              {lecture.lectureNumber}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <Clock className="h-3 w-3" />
                            {formatTime(lecture.estimatedDurationSeconds)}
                          </span>
                        </div>

                        {isRenaming ? (
                          <div className="my-1 flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={renameLectureValue}
                              onChange={(e) => setRenameLectureValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameLectureSubmit(lecture.id);
                                if (e.key === 'Escape') setRenamingLectureId(null);
                              }}
                              className="flex-1 rounded-lg border border-indigo-400 bg-slate-50 px-3 py-1.5 text-sm font-semibold outline-none dark:bg-slate-800 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleRenameLectureSubmit(lecture.id)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingLectureId(null)}
                              className="rounded-lg px-2 py-1.5 text-xs text-slate-500"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenLecture(lecture)}
                            className="text-left focus:outline-none"
                          >
                            <h3 className="text-base font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400">
                              {lecture.title}
                            </h3>
                          </button>
                        )}

                        {lecture.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {lecture.description}
                          </p>
                        )}

                        {progress > 0 && (
                          <div className="mt-3 flex items-center gap-2.5">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {progress}%
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPlayLecture(lecture)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {progress > 0 ? 'Resume' : 'Listen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenLecture(lecture)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Read
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingLectureId(lecture.id);
                            setRenameLectureValue(lecture.title);
                          }}
                          title="Rename lecture"
                          className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditLecture(lecture)}
                          className="rounded-xl px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          Edit Notes
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1 rounded-xl bg-rose-50 px-2 py-1 dark:bg-rose-950/60">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteLecture(lecture.id);
                                setConfirmDeleteLectureId(null);
                              }}
                              className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLectureId(null)}
                              className="text-xs text-slate-500"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLectureId(lecture.id)}
                            title="Delete lecture"
                            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
