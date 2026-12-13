import {
  SUBJECT_COLORS,
  clearAllSubjectsAndLectures,
  generateId,
  getAllLectures,
  getAllSubjects,
  saveSubject,
} from './database';
import type { Lecture, Subject } from '../types/lecture';

const SEEDED_FLAG_KEY = 'lecture_reader_seeded_v2';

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
