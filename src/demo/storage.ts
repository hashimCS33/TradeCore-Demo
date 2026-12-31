/** Each visitor's private copy of the demo, kept in this browser only. */
import { baghdadDate, DB_VERSION, type DemoDb } from './engine';
import { createSeed } from './seed';

const DB_KEY = 'tradecore-demo:db';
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

/** Always read from storage, so two open tabs never overwrite each other's changes. */
export function loadDb(now: number): DemoDb {
  const saved = parseDb(read(DB_KEY));
  if (saved && (saved.touched || saved.seededOn === baghdadDate(now))) return saved;
  const seed = createSeed(now);
  saveDb(seed);
  return seed;
}

export function resetDb(): void {
  erase(DB_KEY);
}

export const loadSession = () => read(SESSION_KEY);
export function saveSession(email: string | null): void {
  if (email) write(SESSION_KEY, email);
  else erase(SESSION_KEY);
}
