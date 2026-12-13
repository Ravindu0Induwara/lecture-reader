import React, { useMemo, useState } from 'react';
import { ArrowLeft, Eraser, Play, Save, Sparkles } from 'lucide-react';
import type { Lecture, Subfolder, Subject } from '../types/lecture';
import {
  cleanPastedLectureText,
  extractLectureMetadata,
  formatTime,
} from '../utils/textParser';

export interface LectureFormValues {
  subjectName: string;
  folderId: string | null;
  title: string;
  lectureNumber: string;
  description: string;
  content: string;
}

interface LectureEditorViewProps {
  subjects: Subject[];
  subfolders: Subfolder[];
  editingLecture: Lecture | null;
  defaultSubjectId?: string | null;
  defaultFolderId?: string | null;
  onSave: (values: LectureFormValues, startReading: boolean) => Promise<void>;
  onCancel: () => void;
}

export const LectureEditorView: React.FC<LectureEditorViewProps> = ({
  subjects,
  subfolders,
  editingLecture,
  defaultSubjectId,
  defaultFolderId,
  onSave,
  onCancel,
}) => {
  const initialSubjectName = useMemo(() => {
    const targetId = editingLecture?.subjectId || defaultSubjectId;
    if (!targetId) return '';
    return subjects.find((s) => s.id === targetId)?.name || '';
  }, [editingLecture, defaultSubjectId, subjects]);

  const [subjectName, setSubjectName] = useState(initialSubjectName);
  const [folderId, setFolderId] = useState<string | null>(
    editingLecture?.folderId ?? defaultFolderId ?? null
  );
  const [title, setTitle] = useState(editingLecture?.title || '');
  const [lectureNumber, setLectureNumber] = useState(editingLecture?.lectureNumber || '');
  const [description, setDescription] = useState(editingLecture?.description || '');
  const [content, setContent] = useState(editingLecture?.content || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [content]);

  const estimatedDuration = useMemo(() => {
    const trimmedLen = content.trim().length;
    if (!trimmedLen) return 0;
    return Math.max(1, Math.round(trimmedLen / 14.5));
  }, [content]);

  const matchedSubject = useMemo(
    () => subjects.find((s) => s.name.toLowerCase() === subjectName.trim().toLowerCase()) || null,
    [subjects, subjectName]
  );

  const availableSubfolders = useMemo(() => {
    if (!matchedSubject) return [];
    return subfolders.filter((f) => f.subjectId === matchedSubject.id);
  }, [subfolders, matchedSubject]);

  const effectiveFolderId = availableSubfolders.some((f) => f.id === folderId) ? folderId : null;

  const handleSubmit = async (startReading: boolean) => {
    if (!subjectName.trim()) {
      setFormError('Please enter or select a subject name.');
      return;
    }
    if (!title.trim()) {
      setFormError('Please enter a lecture title.');
      return;
    }
    if (!content.trim()) {
      setFormError('Please paste or type your lecture notes.');
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      await onSave(
        {
          subjectName: subjectName.trim(),
          folderId: effectiveFolderId,
          title: title.trim(),
          lectureNumber: lectureNumber.trim(),
          description: description.trim(),
          content,
        },
        startReading
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearText = () => {
    setContent('');
  };

  const applyAutoFill = (sourceText: string, overwrite = false) => {
    const meta = extractLectureMetadata(
      sourceText,
      subjects.map((s) => s.name)
    );
    if (meta.subjectName && (overwrite || !subjectName.trim())) {
      setSubjectName(meta.subjectName);
    }
    if (meta.lectureNumber && (overwrite || !lectureNumber.trim())) {
      setLectureNumber(meta.lectureNumber);
    }
    if (meta.title && (overwrite || !title.trim())) {
      setTitle(meta.title);
    }
    if (meta.description && (overwrite || !description.trim())) {
      setDescription(meta.description);
    }
  };

  const handleNotesPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted || !pasted.trim()) return;

    e.preventDefault();
    const cleaned = cleanPastedLectureText(pasted);
    const target = e.currentTarget;
    const start = target.selectionStart ?? content.length;
    const end = target.selectionEnd ?? content.length;
    const nextContent = `${content.slice(0, start)}${cleaned}${content.slice(end)}`;

    setContent(nextContent);
    applyAutoFill(cleaned, false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
              {editingLecture ? 'Edit Lecture Notes' : 'Add Lecture Notes'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lectures are automatically organized under their subject folder.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        {formError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
            {formError}
          </div>
        )}

        {/* Subject Name */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
            Subject Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            list="existing-subjects-list"
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
            placeholder="e.g., Network Technology"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
          />
          <datalist id="existing-subjects-list">
            {subjects.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          {subjects.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {subjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubjectName(s.name)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    subjectName.trim().toLowerCase() === s.name.toLowerCase()
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Subfolder (when subject has subfolders) */}
        {availableSubfolders.length > 0 && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Subfolder <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </label>
            <select
              value={effectiveFolderId || ''}
              onChange={(e) => setFolderId(e.target.value || null)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            >
              <option value="">None (Subject Root)</option>
              {availableSubfolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Title & Lecture Number */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Lecture Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Introduction to Networking"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Lecture Number <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              value={lectureNumber}
              onChange={(e) => setLectureNumber(e.target.value)}
              placeholder="e.g., Lecture 01"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
            Lecture Description <span className="text-xs font-normal text-slate-400">(Optional)</span>
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short summary or key topics covered in this lecture"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
          />
        </div>

        {/* Large Text Editor */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Lecture Notes <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              {content.trim() && (
                <button
                  type="button"
                  onClick={() => applyAutoFill(content, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300"
                >
                  <Sparkles className="h-3 w-3" />
                  Auto-fill fields
                </button>
              )}
              <span>{wordCount} words</span>
              <span>Est. {formatTime(estimatedDuration)} at 1x</span>
            </div>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onPaste={handleNotesPaste}
            rows={14}
            placeholder="Paste your lecture notes here. Use blank lines between paragraphs and # or ## for headings..."
            className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
          />
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearText}
              disabled={!content}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Eraser className="h-4 w-4" />
              Clear Text
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              Cancel
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
            >
              <Save className="h-4 w-4" />
              Save Lecture
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSubmit(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Reading
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
