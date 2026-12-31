/** Each visitor's private copy of the demo, kept in this browser only. */
import { useSyncExternalStore } from 'react';
import { baghdadDate, DB_VERSION, emptyDb, type DemoDb } from './engine';
import { createSeed } from './seed';

/** How the visitor chose to start: with the sample business, or with an empty one. */
export type DemoMode = 'seeded' | 'scratch';

const DB_KEY = 'tradecore-demo:db';
const MODE_KEY = 'tradecore-demo:mode';
const SESSION_KEY = 'tradecore-demo:session';

// Used when the browser refuses storage (blocked cookies, some private modes): the demo still works,
// but only until the page is closed. DemoBar tells the visitor so.
const memory = new Map<string, string>();
let persistent = true;
try {
  localStorage.setItem('tradecore-demo:probe', '1');
  localStorage.removeItem('tradecore-demo:probe');
} catch {
  persistent = false;
}
export const isPersistent = () => persistent;

const read = (key: string) => (persistent ? localStorage.getItem(key) : (memory.get(key) ?? null));
const write = (key: string, value: string) => {
  if (persistent) localStorage.setItem(key, value);
  else memory.set(key, value);
};
const erase = (key: string) => {
  if (persistent) localStorage.removeItem(key);
  else memory.delete(key);
};

/** Throws when the browser's storage quota is full; the previous state is then still intact. */
export function saveDb(db: DemoDb): void {
  write(DB_KEY, JSON.stringify(db));
}

function parseDb(raw: string | null): DemoDb | null {
  if (!raw) return null;
  try {
    const db = JSON.parse(raw) as DemoDb;
    return db.version === DB_VERSION && Array.isArray(db.products) ? db : null;
  } catch {
    return null;
  }
}

const createDb = (mode: DemoMode, now: number) => (mode === 'scratch' ? emptyDb(baghdadDate(now)) : createSeed(now));

/** Null until the visitor chooses how to start, and again after a reset. */
export function getDemoMode(): DemoMode | null {
  const mode = read(MODE_KEY);
  return mode === 'seeded' || mode === 'scratch' ? mode : null;
}

// Work saved before there was a choice of mode was done on the sample data. Keep it.
if (!getDemoMode() && parseDb(read(DB_KEY))?.touched) write(MODE_KEY, 'seeded');

const modeListeners = new Set<() => void>();
const announceMode = () => modeListeners.forEach((listener) => listener());
const subscribeMode = (listener: () => void) => {
  modeListeners.add(listener);
  return () => void modeListeners.delete(listener);
};
export const useDemoMode = () => useSyncExternalStore(subscribeMode, getDemoMode);

/** True for a `storage` event that means another tab reset the demo or started it again. */
export const isModeChange = (event: StorageEvent) => event.key === MODE_KEY || event.key === null;

/** Replaces whatever was stored with a fresh database for the chosen mode. */
export function startDemo(mode: DemoMode, now = Date.now()): void {
  saveDb(createDb(mode, now));
  write(MODE_KEY, mode);
  announceMode();
}

/**
 * Always read from storage, so two open tabs never overwrite each other's changes.
 * Untouched sample data is renewed each day; an empty business stays as the visitor left it.
 */
export function loadDb(mode: DemoMode, now: number): DemoDb {
  const saved = parseDb(read(DB_KEY));
  if (saved && (mode === 'scratch' || saved.touched || saved.seededOn === baghdadDate(now))) return saved;
  const fresh = createDb(mode, now);
  saveDb(fresh);
  return fresh;
}

/** Deletes everything this visitor stored: the data, the chosen mode and the session. */
export function resetDemo(): void {
  erase(DB_KEY);
  erase(SESSION_KEY);
  erase(MODE_KEY);
  announceMode();
}

export const loadSession = () => read(SESSION_KEY);
export function saveSession(email: string | null): void {
  if (email) write(SESSION_KEY, email);
  else erase(SESSION_KEY);
}
