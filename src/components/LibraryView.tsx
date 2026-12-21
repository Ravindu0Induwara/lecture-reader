import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  CornerDownRight,
  Edit3,
  Folder,
  FolderInput,
  FolderPlus,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Lecture, Subfolder, Subject } from '../types/lecture';
import { formatTime } from '../utils/textParser';
import { getSubjectColor } from '../utils/subjectColors';

type SortOption = 'recent' | 'alpha';

interface LibraryViewProps {
  subjects: Subject[];
  subfolders: Subfolder[];
  lectures: Lecture[];
  selectedSubjectId: string | null;
  selectedFolderId: string | null;
  activeLectureId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
  onSelectFolder: (subjectId: string, folderId: string | null) => void;
  onCreateSubject: (name: string) => Promise<void>;
  onRenameSubject: (subjectId: string, newName: string) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onCreateSubfolder: (subjectId: string, name: string) => Promise<void>;
  onRenameSubfolder: (folderId: string, newName: string) => Promise<void>;
  onDeleteSubfolder: (folderId: string) => Promise<void>;
  onMoveLecture: (lectureId: string, targetSubjectId: string, targetFolderId: string | null) => Promise<void>;
  onAddLecture: (subjectId?: string | null, folderId?: string | null) => void;
  onOpenLecture: (lecture: Lecture) => void;
  onPlayLecture: (lecture: Lecture) => void;
  onEditLecture: (lecture: Lecture) => void;
  onRenameLecture: (lectureId: string, newTitle: string) => Promise<void>;
  onDeleteLecture: (lectureId: string) => Promise<void>;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  subjects,
  subfolders,
  lectures,
  selectedSubjectId,
  selectedFolderId,
  activeLectureId,
  onSelectSubject,
  onSelectFolder,
  onCreateSubject,
  onRenameSubject,
  onDeleteSubject,
  onCreateSubfolder,
  onRenameSubfolder,
  onDeleteSubfolder,
  onMoveLecture,
  onAddLecture,
  onOpenLecture,
  onPlayLecture,
  onEditLecture,
  onRenameLecture,
  onDeleteLecture,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('alpha');

  const [isCreatingSubject, setIsCreatingSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');

  const [creatingSubfolderForSubjectId, setCreatingSubfolderForSubjectId] = useState<string | null>(null);
  const [newSubfolderName, setNewSubfolderName] = useState('');

  const [renamingSubjectId, setRenamingSubjectId] = useState<string | null>(null);
  const [renameSubjectValue, setRenameSubjectValue] = useState('');

  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState('');

  const [renamingLectureId, setRenamingLectureId] = useState<string | null>(null);
  const [renameLectureValue, setRenameLectureValue] = useState('');

  const [movingLectureId, setMovingLectureId] = useState<string | null>(null);

  const [confirmDeleteSubjectId, setConfirmDeleteSubjectId] = useState<string | null>(null);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [confirmDeleteLectureId, setConfirmDeleteLectureId] = useState<string | null>(null);

  const [expandedSubjectIds, setExpandedSubjectIds] = useState<Set<string>>(() =>
    selectedSubjectId ? new Set([selectedSubjectId]) : new Set()
  );

  useEffect(() => {
    if (selectedSubjectId) {
      setExpandedSubjectIds((prev) => {
        if (prev.has(selectedSubjectId)) return prev;
        const next = new Set(prev);
        next.add(selectedSubjectId);
        return next;
      });
    }
  }, [selectedSubjectId]);

  const toggleSubjectExpanded = (subjectId: string) => {
    setExpandedSubjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(subjectId)) {
        next.delete(subjectId);
      } else {
        next.add(subjectId);
      }
      return next;
    });
  };

  const anySubjectExpanded = expandedSubjectIds.size > 0;

  const handleToggleAllSubjects = () => {
    if (anySubjectExpanded) {
      setExpandedSubjectIds(new Set());
    } else {
      setExpandedSubjectIds(new Set(subjects.map((s) => s.id)));
    }
  };

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const folderMap = useMemo(() => {
    const map = new Map<string, Subfolder>();
    subfolders.forEach((f) => map.set(f.id, f));
    return map;
  }, [subfolders]);

  const subfoldersBySubject = useMemo(() => {
    const map = new Map<string, Subfolder[]>();
    subfolders.forEach((f) => {
      const list = map.get(f.subjectId) || [];
      list.push(f);
      map.set(f.subjectId, list);
    });
    return map;
  }, [subfolders]);

  const lectureCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    lectures.forEach((l) => map.set(l.subjectId, (map.get(l.subjectId) || 0) + 1));
    return map;
  }, [lectures]);

  const lectureCountByFolder = useMemo(() => {
    const map = new Map<string, number>();
    lectures.forEach((l) => {
      if (l.folderId) {
        map.set(l.folderId, (map.get(l.folderId) || 0) + 1);
      }
    });
    return map;
  }, [lectures]);

  const filteredLectures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = lectures.filter((l) => {
      if (selectedSubjectId && l.subjectId !== selectedSubjectId) return false;
      if (selectedFolderId && l.folderId !== selectedFolderId) return false;
      if (!q) return true;
      const subjName = subjectMap.get(l.subjectId)?.name.toLowerCase() || '';
      const folderName = l.folderId ? folderMap.get(l.folderId)?.name.toLowerCase() || '' : '';
      return (
        l.title.toLowerCase().includes(q) ||
        (l.lectureNumber?.toLowerCase().includes(q) ?? false) ||
        (l.description?.toLowerCase().includes(q) ?? false) ||
        subjName.includes(q) ||
        folderName.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha') {
        const labelA = `${a.lectureNumber || ''} ${a.title}`.trim();
        const labelB = `${b.lectureNumber || ''} ${b.title}`.trim();
        return labelA.localeCompare(labelB, undefined, { numeric: true, sensitivity: 'base' });
      }
      return b.createdAt - a.createdAt;
    });
  }, [lectures, selectedSubjectId, selectedFolderId, searchQuery, sortBy, subjectMap, folderMap]);

  const selectedSubject = selectedSubjectId ? subjectMap.get(selectedSubjectId) : null;
  const selectedFolder = selectedFolderId ? folderMap.get(selectedFolderId) : null;

  const handleCreateSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    await onCreateSubject(newSubjectName.trim());
    setNewSubjectName('');
    setIsCreatingSubject(false);
  };

  const handleCreateSubfolderSubmit = async (e: React.FormEvent, subjectId: string) => {
    e.preventDefault();
    if (!newSubfolderName.trim()) return;
    await onCreateSubfolder(subjectId, newSubfolderName.trim());
    setNewSubfolderName('');
    setCreatingSubfolderForSubjectId(null);
  };

  const handleRenameSubjectSubmit = async (subjectId: string) => {
    if (renameSubjectValue.trim()) {
      await onRenameSubject(subjectId, renameSubjectValue.trim());
    }
    setRenamingSubjectId(null);
  };

  const handleRenameFolderSubmit = async (folderId: string) => {
    if (renameFolderValue.trim()) {
      await onRenameSubfolder(folderId, renameFolderValue.trim());
    }
    setRenamingFolderId(null);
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
            Organize your lecture notes into subjects and subfolders, and move notes between them.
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
            onClick={() => onAddLecture(selectedSubjectId, selectedFolderId)}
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
        {/* Left Subject & Subfolder Tree */}
        <aside className="space-y-2 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between px-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Subject Folders
              </h2>
              {subfolders.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllSubjects}
                  title={anySubjectExpanded ? 'Minimize all subject folders' : 'Expand all subject folders'}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {anySubjectExpanded ? (
                    <>
                      <ChevronsDownUp className="h-3.5 w-3.5" />
                      Minimize all
                    </>
                  ) : (
                    <>
                      <ChevronsUpDown className="h-3.5 w-3.5" />
                      Expand all
                    </>
                  )}
                </button>
              )}
            </div>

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
                const isSelected = selectedSubjectId === subj.id && selectedFolderId === null;
                const isSubjectActive = selectedSubjectId === subj.id;
                const isRenaming = renamingSubjectId === subj.id;
                const isConfirmingDelete = confirmDeleteSubjectId === subj.id;
                const subjectFolders = subfoldersBySubject.get(subj.id) || [];
                const isExpanded =
                  expandedSubjectIds.has(subj.id) || creatingSubfolderForSubjectId === subj.id;

                return (
                  <div key={subj.id} className="space-y-0.5">
                    <div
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
                        <div className="flex items-center justify-between px-2 py-2">
                          {subjectFolders.length > 0 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSubjectExpanded(subj.id);
                              }}
                              title={isExpanded ? 'Minimize subfolders' : 'Expand subfolders'}
                              aria-label={isExpanded ? 'Minimize subfolders' : 'Expand subfolders'}
                              className="mr-1 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="mr-1 w-4.5 shrink-0" />
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              onSelectSubject(subj.id);
                              setExpandedSubjectIds((prev) => {
                                const next = new Set(prev);
                                next.add(subj.id);
                                return next;
                              });
                            }}
                            className={`flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium ${
                              isSelected || isSubjectActive
                                ? 'text-indigo-700 dark:text-indigo-300'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color.dot}`} />
                            <span className="truncate">{subj.name}</span>
                          </button>

                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCreatingSubfolderForSubjectId(subj.id);
                                setNewSubfolderName('');
                              }}
                              title="Add subfolder inside this subject"
                              className="rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-indigo-100 hover:text-indigo-700 group-hover:opacity-100 dark:hover:bg-indigo-950 dark:hover:text-indigo-300"
                            >
                              <FolderPlus className="h-3.5 w-3.5" />
                            </button>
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

                    {/* Inline New Subfolder Form */}
                    {creatingSubfolderForSubjectId === subj.id && (
                      <form
                        onSubmit={(e) => handleCreateSubfolderSubmit(e, subj.id)}
                        className="ml-5 flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-1.5 dark:border-indigo-900 dark:bg-indigo-950/40"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={newSubfolderName}
                          onChange={(e) => setNewSubfolderName(e.target.value)}
                          placeholder="Subfolder name..."
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-indigo-600 px-2 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          Add
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreatingSubfolderForSubjectId(null)}
                          className="rounded-lg p-1 text-slate-400 hover:text-slate-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    )}

                    {/* Subfolders List */}
                    {isExpanded && subjectFolders.length > 0 && (
                      <div className="ml-5 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                        {subjectFolders.map((folder) => {
                          const folderCount = lectureCountByFolder.get(folder.id) || 0;
                          const isFolderSelected =
                            selectedSubjectId === subj.id && selectedFolderId === folder.id;
                          const isFolderRenaming = renamingFolderId === folder.id;
                          const isFolderConfirmDelete = confirmDeleteFolderId === folder.id;

                          return (
                            <div
                              key={folder.id}
                              className={`group rounded-lg transition ${
                                isFolderSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              {isFolderRenaming ? (
                                <div className="flex items-center gap-1 p-1">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={renameFolderValue}
                                    onChange={(e) => setRenameFolderValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleRenameFolderSubmit(folder.id);
                                      if (e.key === 'Escape') setRenamingFolderId(null);
                                    }}
                                    className="min-w-0 flex-1 rounded border border-indigo-400 bg-white px-2 py-0.5 text-xs outline-none dark:bg-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleRenameFolderSubmit(folder.id)}
                                    className="p-1 text-emerald-600"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingFolderId(null)}
                                    className="p-1 text-slate-400"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : isFolderConfirmDelete ? (
                                <div className="flex items-center justify-between gap-1 p-1.5 text-[11px]">
                                  <span className="text-rose-600 dark:text-rose-400">
                                    Remove subfolder?
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onDeleteSubfolder(folder.id);
                                        setConfirmDeleteFolderId(null);
                                      }}
                                      className="rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white"
                                    >
                                      Yes
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteFolderId(null)}
                                      className="rounded px-1.5 py-0.5 text-slate-500"
                                    >
                                      No
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onSelectFolder(subj.id, folder.id)}
                                    className={`flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium ${
                                      isFolderSelected
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : 'text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    <CornerDownRight className="h-3 w-3 shrink-0 opacity-60" />
                                    <span className="truncate">{folder.name}</span>
                                  </button>

                                  <div className="flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingFolderId(folder.id);
                                        setRenameFolderValue(folder.name);
                                      }}
                                      title="Rename subfolder"
                                      className="rounded p-0.5 text-slate-400 opacity-0 transition hover:text-slate-700 group-hover:opacity-100 dark:hover:text-slate-200"
                                    >
                                      <Edit3 className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteFolderId(folder.id)}
                                      title="Delete subfolder (notes stay in subject)"
                                      className="rounded p-0.5 text-slate-400 opacity-0 transition hover:text-rose-600 group-hover:opacity-100 dark:hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                    <span className="ml-1 text-[11px] text-slate-400">
                                      {folderCount}
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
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
          {/* Active Subject / Subfolder Breadcrumb + Add Subfolder Shortcut */}
          {selectedSubject && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => onSelectSubject(selectedSubject.id)}
                  className="font-semibold hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  {selectedSubject.name}
                </button>
                {selectedFolder && (
                  <>
                    <span className="text-slate-400">/</span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {selectedFolder.name}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatingSubfolderForSubjectId(selectedSubject.id);
                  setNewSubfolderName('');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-indigo-950 dark:hover:text-indigo-300"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                New Subfolder
              </button>
            </div>
          )}

          {/* Search & Sort Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  selectedFolder
                    ? `Search in ${selectedFolder.name}...`
                    : selectedSubject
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
                Add lecture notes or move existing notes into this folder.
              </p>
              <button
                type="button"
                onClick={() => onAddLecture(selectedSubjectId, selectedFolderId)}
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
                const folder = lecture.folderId ? folderMap.get(lecture.folderId) : null;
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
                const isMoving = movingLectureId === lecture.id;
                const isConfirmingDelete = confirmDeleteLectureId === lecture.id;
                const currentMoveValue = lecture.folderId
                  ? `folder:${lecture.subjectId}:${lecture.folderId}`
                  : `subject:${lecture.subjectId}`;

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
                          {folder && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              <Folder className="h-3 w-3" />
                              {folder.name}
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

                        {/* Inline Move Selector */}
                        {isMoving && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2 dark:border-indigo-900 dark:bg-indigo-950/40">
                            <span className="text-xs font-medium text-indigo-800 dark:text-indigo-300">
                              Move to:
                            </span>
                            <select
                              aria-label="Move lecture to subject or subfolder"
                              value={currentMoveValue}
                              onChange={async (e) => {
                                const val = e.target.value;
                                const parts = val.split(':');
                                if (parts[0] === 'folder') {
                                  await onMoveLecture(lecture.id, parts[1], parts[2]);
                                } else {
                                  await onMoveLecture(lecture.id, parts[1], null);
                                }
                                setMovingLectureId(null);
                              }}
                              className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {subjects.map((s) => {
                                const sFolders = subfoldersBySubject.get(s.id) || [];
                                return (
                                  <optgroup key={s.id} label={s.name}>
                                    <option value={`subject:${s.id}`}>
                                      {s.name} (Root)
                                    </option>
                                    {sFolders.map((f) => (
                                      <option key={f.id} value={`folder:${s.id}:${f.id}`}>
                                        {s.name} / {f.name}
                                      </option>
                                    ))}
                                  </optgroup>
                                );
                              })}
                            </select>
                            <button
                              type="button"
                              onClick={() => setMovingLectureId(null)}
                              className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-white/60 dark:text-slate-300"
                            >
                              Done
                            </button>
                          </div>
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
                          onClick={() => setMovingLectureId(isMoving ? null : lecture.id)}
                          title="Move to another subject or subfolder"
                          className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition ${
                            isMoving
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <FolderInput className="h-3.5 w-3.5" />
                          Move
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
