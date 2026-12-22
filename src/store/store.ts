/**
 * Local-first persistence for personal learning data.
 * Everything is stored in localStorage under one versioned key and can be
 * exported/imported as JSON (Settings → Backup).
 */
import { useSyncExternalStore } from 'react';
import type { Values } from '../calc/types';

export interface Bookmark {
  id: string;
  kind: 'chapter' | 'section' | 'formula' | 'calculator' | 'troubleshooting' | 'simulator';
  path: string;
  title: string;
  at: number;
}

export interface CalcHistoryEntry {
  id: string;
  calcId: string;
  title: string;
  values: Values;
  summary: string;
  at: number;
}

export interface SavedConfig {
  id: string;
  calcId: string;
  name: string;
  values: Values;
  at: number;
}

export interface UserData {
  version: 1;
  completed: Record<string, number>;
  bookmarks: Bookmark[];
  notes: Record<string, { text: string; updatedAt: number }>;
  recent: { chapterId: string; at: number }[];
  quizResults: Record<string, { score: number; total: number; at: number }[]>;
  /** Leitner boxes: key `${chapterId}:${index}` */
  flashcards: Record<string, { box: number; due: number }>;
  exercisesDone: Record<string, number>;
  calcHistory: CalcHistoryEntry[];
  savedConfigs: SavedConfig[];
  revisionSessions: { at: number; cards: number; correct: number }[];
}

export const STORAGE_KEY = 'visionlab:data:v1';
export const THEME_KEY = 'visionlab:theme';

export const emptyData = (): UserData => ({
  version: 1,
  completed: {},
  bookmarks: [],
  notes: {},
  recent: [],
  quizResults: {},
  flashcards: {},
  exercisesDone: {},
  calcHistory: [],
  savedConfigs: [],
  revisionSessions: [],
});

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function sanitize(raw: unknown): UserData {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<UserData>;
  const obj = <T,>(v: unknown, d: T): T => (v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : d);
  const arr = <T,>(v: unknown, d: T[]): T[] => (Array.isArray(v) ? (v as T[]) : d);
  return {
    version: 1,
    completed: obj(r.completed, base.completed),
    bookmarks: arr(r.bookmarks, base.bookmarks),
    notes: obj(r.notes, base.notes),
    recent: arr(r.recent, base.recent),
    quizResults: obj(r.quizResults, base.quizResults),
    flashcards: obj(r.flashcards, base.flashcards),
    exercisesDone: obj(r.exercisesDone, base.exercisesDone),
    calcHistory: arr(r.calcHistory, base.calcHistory),
    savedConfigs: arr(r.savedConfigs, base.savedConfigs),
    revisionSessions: arr(r.revisionSessions, base.revisionSessions),
  };
}

function load(): UserData {
  const s = safeGet(STORAGE_KEY);
  if (!s) return emptyData();
  try {
    return sanitize(JSON.parse(s));
  } catch {
    return emptyData();
  }
}

let state: UserData = load();
let persistError = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function getData(): UserData {
  return state;
}

export function update(fn: (d: UserData) => UserData) {
  state = fn(state);
  persistError = !safeSet(STORAGE_KEY, JSON.stringify(state));
  emit();
}

export function hasPersistError() {
  return persistError;
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      state = load();
      emit();
    }
  });
}

export function useData<T>(selector: (d: UserData) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

/* ------------------------------- actions ------------------------------ */

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const actions = {
  toggleComplete(chapterId: string) {
    update((d) => {
      const completed = { ...d.completed };
      if (completed[chapterId]) delete completed[chapterId];
      else completed[chapterId] = Date.now();
      return { ...d, completed };
    });
  },
  visit(chapterId: string) {
    update((d) => ({ ...d, recent: [{ chapterId, at: Date.now() }, ...d.recent.filter((r) => r.chapterId !== chapterId)].slice(0, 20) }));
  },
  toggleBookmark(b: Omit<Bookmark, 'at'>) {
    update((d) => {
      const exists = d.bookmarks.some((x) => x.id === b.id);
      return { ...d, bookmarks: exists ? d.bookmarks.filter((x) => x.id !== b.id) : [{ ...b, at: Date.now() }, ...d.bookmarks] };
    });
  },
  setNote(key: string, text: string) {
    update((d) => {
      const notes = { ...d.notes };
      if (text.trim() === '') delete notes[key];
      else notes[key] = { text, updatedAt: Date.now() };
      return { ...d, notes };
    });
  },
  recordQuiz(key: string, score: number, total: number) {
    update((d) => ({ ...d, quizResults: { ...d.quizResults, [key]: [...(d.quizResults[key] ?? []), { score, total, at: Date.now() }].slice(-20) } }));
  },
  reviewCard(key: string, correct: boolean) {
    // Leitner: box 0..4, intervals in days
    const intervals = [0, 1, 3, 7, 21];
    update((d) => {
      const cur = d.flashcards[key] ?? { box: 0, due: 0 };
      const box = correct ? Math.min(4, cur.box + 1) : 0;
      return { ...d, flashcards: { ...d.flashcards, [key]: { box, due: Date.now() + intervals[box] * 86400000 } } };
    });
  },
  recordRevision(cards: number, correct: number) {
    update((d) => ({ ...d, revisionSessions: [...d.revisionSessions, { at: Date.now(), cards, correct }].slice(-100) }));
  },
  toggleExercise(key: string) {
    update((d) => {
      const e = { ...d.exercisesDone };
      if (e[key]) delete e[key];
      else e[key] = Date.now();
      return { ...d, exercisesDone: e };
    });
  },
  addHistory(entry: Omit<CalcHistoryEntry, 'id' | 'at'>) {
    update((d) => ({ ...d, calcHistory: [{ ...entry, id: uid(), at: Date.now() }, ...d.calcHistory].slice(0, 200) }));
  },
  clearHistory() {
    update((d) => ({ ...d, calcHistory: [] }));
  },
  saveConfig(calcId: string, name: string, values: Values) {
    update((d) => ({ ...d, savedConfigs: [{ id: uid(), calcId, name, values, at: Date.now() }, ...d.savedConfigs] }));
  },
  deleteConfig(id: string) {
    update((d) => ({ ...d, savedConfigs: d.savedConfigs.filter((c) => c.id !== id) }));
  },
  importData(raw: unknown, mode: 'replace' | 'merge') {
    const incoming = sanitize(raw);
    update((d) => {
      if (mode === 'replace') return incoming;
      const byId = <T extends { id: string }>(a: T[], b: T[]) => [...new Map([...a, ...b].map((x) => [x.id, x])).values()];
      const quiz = { ...d.quizResults };
      for (const [k, v] of Object.entries(incoming.quizResults)) quiz[k] = [...(quiz[k] ?? []), ...v].slice(-20);
      const notes = { ...d.notes };
      for (const [k, v] of Object.entries(incoming.notes)) if (!notes[k] || notes[k].updatedAt < v.updatedAt) notes[k] = v;
      return {
        version: 1,
        completed: { ...d.completed, ...incoming.completed },
        bookmarks: byId(d.bookmarks, incoming.bookmarks),
        notes,
        recent: [...incoming.recent, ...d.recent].filter((r, i, a) => a.findIndex((x) => x.chapterId === r.chapterId) === i).slice(0, 20),
        quizResults: quiz,
        flashcards: { ...d.flashcards, ...incoming.flashcards },
        exercisesDone: { ...d.exercisesDone, ...incoming.exercisesDone },
        calcHistory: byId(d.calcHistory, incoming.calcHistory).sort((a, b) => b.at - a.at).slice(0, 200),
        savedConfigs: byId(d.savedConfigs, incoming.savedConfigs),
        revisionSessions: [...d.revisionSessions, ...incoming.revisionSessions].slice(-100),
      };
    });
  },
  reset() {
    update(() => emptyData());
  },
};

export function exportJSON(): string {
  return JSON.stringify({ app: 'VisionLab', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function parseBackup(text: string): unknown {
  const parsed = JSON.parse(text);
  if (parsed && typeof parsed === 'object' && 'data' in parsed) return (parsed as { data: unknown }).data;
  return parsed;
}

export function getTheme(): 'light' | 'dark' {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}
export function setTheme(t: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', t === 'dark');
  safeSet(THEME_KEY, t);
}
