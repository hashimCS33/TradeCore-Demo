/**
 * The interface in two languages. Arabic is the source text and doubles as the lookup key, so a
 * string without a translation is a type error. English is a separate chunk that Arabic visitors never download.
 */
import { useSyncExternalStore } from 'react';

export type Lang = 'ar' | 'en';
type English = typeof import('@/i18n/en');
export type MessageKey = keyof English['messages'];

const LANG_KEY = 'tradecore-demo:lang';

let lang: Lang = 'ar';
let messages: English['messages'] | null = null;
let toEnglish = new Map<string, string>();
let toArabic = new Map<string, string>();
const listeners = new Set<() => void>();

/**
 * `{0}` is the first argument. `{0|one|many}` picks a word by it.
 * Call it while rendering, never at module level, so switching language takes effect at once.
 */
export function t(key: MessageKey, ...args: ReadonlyArray<string | number>): string {
  const text: string = lang === 'en' && messages ? messages[key] : key;
  if (args.length === 0) return text;
  return text.replace(/\{(\d)(?:\|([^|}]*)\|([^}]*))?\}/g, (_match, index: string, one?: string, many?: string) => {
    const value = String(args[Number(index)]);
    return one === undefined ? value : value === '1' ? one : many!;
  });
}

/**
 * Records are stored in Arabic. These two translate the sample names (and ledger descriptions such as
 * «فاتورة بيع INV-1») on the way out and back; anything the visitor typed passes through unchanged.
 */
export function sampleText(value: string): string {
  if (lang === 'ar') return value;
  const whole = toEnglish.get(value);
  if (whole !== undefined) return whole;
  const [, description, reference] = /^(.+) (\S+)$/.exec(value) ?? [];
  const translated = description && /^[A-Z]+-/.test(reference!) ? toEnglish.get(description) : undefined;
  return translated === undefined ? value : `${translated} ${reference}`;
}
export const storedText = (value: string): string => (lang === 'ar' ? value : (toArabic.get(value.trim()) ?? value));

export const getLang = (): Lang => lang;
export const useLang = (): Lang =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, getLang);

/** Short dates, as `toLocaleDateString` expects them. */
export const dateLocale = () => (lang === 'ar' ? 'ar-IQ' : 'en-GB');

async function apply(next: Lang): Promise<void> {
  if (next === 'en' && !messages) {
    const english = await import('@/i18n/en');
    messages = english.messages;
    toEnglish = new Map(Object.entries(english.sample));
    toArabic = new Map(Object.entries(english.sample).map(([ar, en]) => [en, ar]));
  }
  lang = next;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  document.title = t('نسخة تجريبية | TradeCore — نظام إدارة الجملة والمخازن | تطوير CodeHash');
  listeners.forEach((listener) => listener());
}

/** Rejects when the English text cannot be downloaded; the current language then stays. */
export async function setLang(next: Lang): Promise<void> {
  await apply(next);
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

/** Runs before the first render, so the page never flashes in the other language. */
export async function startLang(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANG_KEY);
  } catch {
    // Storage is blocked: start in Arabic.
  }
  window.addEventListener('storage', (event) => {
    if (event.key === LANG_KEY && (event.newValue === 'ar' || event.newValue === 'en')) void apply(event.newValue).catch(() => undefined);
  });
  if (saved === 'en') await apply('en').catch(() => undefined);
}
