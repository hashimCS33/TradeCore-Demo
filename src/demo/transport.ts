/**
 * Answers every API call from the browser's own storage. There is no network fallback:
 * an unknown path gets a 404 from the demo engine.
 */
import type { AuthUserDto } from '@/lib/apiClient';
import { dispatch, Problem, type DemoResult } from './engine';
import { getDemoMode, loadDb, loadSession, saveDb, saveSession } from './storage';
import { DEMO_USERS } from './users';
import { sampleText, storedText, t } from '@/lib/i18n';

const PREFIX = '/api/v1';
const LATENCY_MS = 90; // enough for the app's own loading states to be seen
const CSRF_TOKEN = 'demo';

function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Fields that may hold a sample record's text, in answers and in requests.
const TEXT_FIELDS = new Set([
  'name', 'location', 'contact', 'city', 'uom', 'notes', 'description',
  'customerName', 'customerCity', 'supplierName', 'warehouseName', 'productName', 'tenantName',
]);
const translating = (translate: (value: string) => string) => (key: string, value: unknown) =>
  typeof value === 'string' && TEXT_FIELDS.has(key) ? translate(value) : value;

const currentUser = (): AuthUserDto | undefined => DEMO_USERS.find((u) => u.email === loadSession());

function answer(method: string, path: string, body: any, idempotencyKey?: string): DemoResult {
  if (path === '/auth/csrf') return { status: 200, body: { csrfToken: CSRF_TOKEN } };
  if (path === '/auth/login') {
    const user = DEMO_USERS.find((u) => u.email === body?.email);
    if (!user) throw new Problem(401, t('غير مصرح'), t('اختر أحد حسابات النسخة التجريبية. لا تُدخل بيانات دخول حقيقية هنا.'));
    saveSession(user.email);
    return { status: 200, body: { user, csrfToken: CSRF_TOKEN } };
  }

  const mode = getDemoMode();
  const user = currentUser();
  if (!mode || !user) throw new Problem(401, t('غير مصرح'), t('يرجى الدخول إلى النسخة التجريبية أولاً.'));
  if (path === '/auth/me') return { status: 200, body: user };
  if (path === '/auth/logout') {
    saveSession(null);
    return { status: 204 };
  }

  const now = Date.now();
  const db = loadDb(mode, now);
  const result = dispatch({ db, role: user.role, now, newId }, { method, path, body, idempotencyKey });
  if (method !== 'GET') {
    db.touched = true;
    try {
      saveDb(db);
    } catch {
      throw new Problem(507, t('امتلأت مساحة التخزين'), t('امتلأت مساحة التخزين المتاحة في المتصفح ولم تُحفظ العملية. استخدم «إعادة ضبط التجربة» للبدء من جديد.'));
    }
  }
  return result;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  init.signal?.throwIfAborted();
  const headers = { 'Content-Type': 'application/json' };
  try {
    const { status, body } = answer(
      init.method ?? 'GET',
      path.startsWith(PREFIX) ? path.slice(PREFIX.length) : path,
      typeof init.body === 'string' ? JSON.parse(init.body, translating(storedText)) : undefined,
      new Headers(init.headers).get('Idempotency-Key') ?? undefined,
    );
    return new Response(status === 204 ? null : JSON.stringify(body, translating(sampleText)), { status, headers });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    const { status, title, message: detail, errors } = error;
    return new Response(JSON.stringify({ status, title, detail, errors }), {
      status, headers: { 'Content-Type': 'application/problem+json' },
    });
  }
}
