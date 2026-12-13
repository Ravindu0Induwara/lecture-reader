import type { Lecture, Subfolder, Subject, UserPreferences } from '../types/lecture';

const DB_NAME = 'lecture-reader-db';
const DB_VERSION = 2;

const STORES = {
  SUBJECTS: 'subjects',
  SUBFOLDERS: 'subfolders',
  LECTURES: 'lectures',
  PREFERENCES: 'preferences',
} as const;

export const SUBJECT_COLORS = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'teal',
  'orange',
] as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  id: 'default',
  playbackSpeed: 1,
  voiceURI: null,
  theme: 'light',
  fontSize: 18,
  lineHeight: 1.75,
  fontFamily: 'sans',
  autoScroll: true,
  ttsEngine: 'browser',
  kokoroVoice: 'af_heart',
  openaiApiKey: '',
  openaiVoice: 'nova',
  openaiModel: 'gpt-4o-mini-tts',
  elevenlabsApiKey: '',
  elevenlabsVoiceId: '21m00Tcm4TlvDq8ikWAM',
  localTtsUrl: 'http://localhost:8880/v1/audio/speech',
  localTtsVoice: 'af_heart',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.SUBJECTS)) {
        const subjectStore = db.createObjectStore(STORES.SUBJECTS, { keyPath: 'id' });
        subjectStore.createIndex('name', 'name', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.SUBFOLDERS)) {
        const folderStore = db.createObjectStore(STORES.SUBFOLDERS, { keyPath: 'id' });
        folderStore.createIndex('subjectId', 'subjectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.LECTURES)) {
        const lectureStore = db.createObjectStore(STORES.LECTURES, { keyPath: 'id' });
        lectureStore.createIndex('subjectId', 'subjectId', { unique: false });
        lectureStore.createIndex('lastOpenedAt', 'lastOpenedAt', { unique: false });
        lectureStore.createIndex('lastPlayedAt', 'lastPlayedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.PREFERENCES)) {
        db.createObjectStore(STORES.PREFERENCES, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });

  return dbPromise;
}

function runTransaction<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = operation(store);

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.onerror = () => reject(tx.error);
      })
  );
}

export async function getAllSubjects(): Promise<Subject[]> {
  const subjects = await runTransaction<Subject[]>(STORES.SUBJECTS, 'readonly', (store) =>
    store.getAll()
  );
  return subjects.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveSubject(subject: Subject): Promise<void> {
  await runTransaction(STORES.SUBJECTS, 'readwrite', (store) => store.put(subject));
}

export async function deleteSubjectAndLectures(subjectId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.SUBJECTS, STORES.SUBFOLDERS, STORES.LECTURES], 'readwrite');
    const subjectStore = tx.objectStore(STORES.SUBJECTS);
    const folderStore = tx.objectStore(STORES.SUBFOLDERS);
    const lectureStore = tx.objectStore(STORES.LECTURES);

    const lectureCursorReq = lectureStore.index('subjectId').openCursor(IDBKeyRange.only(subjectId));
    lectureCursorReq.onsuccess = () => {
      const cursor = lectureCursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    const folderCursorReq = folderStore.index('subjectId').openCursor(IDBKeyRange.only(subjectId));
    folderCursorReq.onsuccess = () => {
      const cursor = folderCursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    subjectStore.delete(subjectId);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllSubfolders(): Promise<Subfolder[]> {
  const folders = await runTransaction<Subfolder[]>(STORES.SUBFOLDERS, 'readonly', (store) =>
    store.getAll()
  );
  return folders.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveSubfolder(subfolder: Subfolder): Promise<void> {
  await runTransaction(STORES.SUBFOLDERS, 'readwrite', (store) => store.put(subfolder));
}

export async function deleteSubfolderById(subfolderId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.SUBFOLDERS, STORES.LECTURES], 'readwrite');
    const folderStore = tx.objectStore(STORES.SUBFOLDERS);
    const lectureStore = tx.objectStore(STORES.LECTURES);

    // Move lectures in this subfolder back to the subject root instead of deleting them
    const cursorReq = lectureStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        const lec = cursor.value as Lecture;
        if (lec.folderId === subfolderId) {
          cursor.update({ ...lec, folderId: null, updatedAt: Date.now() });
        }
        cursor.continue();
      }
    };

    folderStore.delete(subfolderId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllLectures(): Promise<Lecture[]> {
  return runTransaction<Lecture[]>(STORES.LECTURES, 'readonly', (store) => store.getAll());
}

export async function saveLecture(lecture: Lecture): Promise<void> {
  await runTransaction(STORES.LECTURES, 'readwrite', (store) => store.put(lecture));
}

export async function deleteLectureById(lectureId: string): Promise<void> {
  await runTransaction(STORES.LECTURES, 'readwrite', (store) => store.delete(lectureId));
}

export async function clearAllSubjectsAndLectures(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.SUBJECTS, STORES.SUBFOLDERS, STORES.LECTURES], 'readwrite');
    tx.objectStore(STORES.SUBJECTS).clear();
    tx.objectStore(STORES.SUBFOLDERS).clear();
    tx.objectStore(STORES.LECTURES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPreferences(): Promise<UserPreferences> {
  const prefs = await runTransaction<UserPreferences | undefined>(
    STORES.PREFERENCES,
    'readonly',
    (store) => store.get('default')
  );
  return prefs ? { ...DEFAULT_PREFERENCES, ...prefs } : DEFAULT_PREFERENCES;
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  await runTransaction(STORES.PREFERENCES, 'readwrite', (store) => store.put(prefs));
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
