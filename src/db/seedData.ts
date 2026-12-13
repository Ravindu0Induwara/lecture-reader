import {
  SUBJECT_COLORS,
  clearAllSubjectsAndLectures,
  generateId,
  getAllLectures,
  getAllSubfolders,
  getAllSubjects,
  saveSubfolder,
  saveSubject,
} from './database';
import type { Lecture, Subfolder, Subject } from '../types/lecture';

const SEEDED_FLAG_KEY = 'lecture_reader_seeded_v2';
const SUBFOLDERS_SEEDED_FLAG_KEY = 'lecture_reader_default_subfolders_v1';

export const DEFAULT_SUBFOLDER_NAMES = ['2024', '2025', '2026', 'Lectures'];

const USER_SUBJECT_NAMES = [
  'Mobile Application Development',
  'Software Quality Assurance',
  'Computer Security',
  'Research Methods and Technical Writing',
  'Advanced Mobile Technologies',
  'Distributed Networks',
  'System Administration',
];

export async function seedInitialDataIfEmpty(): Promise<{
  subjects: Subject[];
  lectures: Lecture[];
}> {
  if (localStorage.getItem(SEEDED_FLAG_KEY) === 'true') {
    const [existingSubjects, existingLectures] = await Promise.all([
      getAllSubjects(),
      getAllLectures(),
    ]);
    return { subjects: existingSubjects, lectures: existingLectures };
  }

  // Clear previous sample data and seed the user's 7 subjects with no lecture notes
  await clearAllSubjectsAndLectures();

  const now = Date.now();
  const subjects: Subject[] = USER_SUBJECT_NAMES.map((name, idx) => ({
    id: generateId('subj'),
    name,
    color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
    createdAt: now + idx,
    updatedAt: now + idx,
  }));

  for (const s of subjects) {
    await saveSubject(s);
  }

  localStorage.setItem(SEEDED_FLAG_KEY, 'true');

  return {
    subjects: subjects.sort((a, b) => a.name.localeCompare(b.name)),
    lectures: [],
  };
}

export async function ensureDefaultSubfolders(subjects: Subject[]): Promise<Subfolder[]> {
  const existingFolders = await getAllSubfolders();
  if (localStorage.getItem(SUBFOLDERS_SEEDED_FLAG_KEY) === 'true') {
    return existingFolders;
  }

  const now = Date.now();
  const created: Subfolder[] = [];

  for (const subj of subjects) {
    const subjFolders = existingFolders.filter((f) => f.subjectId === subj.id);
    for (let i = 0; i < DEFAULT_SUBFOLDER_NAMES.length; i++) {
      const name = DEFAULT_SUBFOLDER_NAMES[i];
      const alreadyExists = subjFolders.some(
        (f) => f.name.toLowerCase() === name.toLowerCase()
      );
      if (!alreadyExists) {
        const folder: Subfolder = {
          id: generateId('fld'),
          subjectId: subj.id,
          name,
          createdAt: now + i,
          updatedAt: now + i,
        };
        await saveSubfolder(folder);
        created.push(folder);
      }
    }
  }

  localStorage.setItem(SUBFOLDERS_SEEDED_FLAG_KEY, 'true');
  return [...existingFolders, ...created].sort((a, b) => a.name.localeCompare(b.name));
}
