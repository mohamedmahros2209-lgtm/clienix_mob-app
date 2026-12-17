import { Capacitor } from '@capacitor/core';
import type {
  ClientRecord,
  ClientReport,
  ClienixUser,
  ConnectionStatus,
  CustomColumnDef,
  DocumentItem,
  FolderNode,
  PortalEntry,
  ReminderItem,
  ReportCategorySummary,
} from '../types/clienix.ts';

const SERVER_URL_STORAGE_KEY = 'clienix_server_url';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('صيغة عنوان الخادم غير صحيحة. مثال: http://100.x.x.x:3000');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('يجب أن يبدأ العنوان بـ http:// أو https://');
  }
  return parsed.origin;
}

export function getServerBaseUrl(): string {
  try {
    const saved = localStorage.getItem(SERVER_URL_STORAGE_KEY) || '';
    return saved ? normalizeServerUrl(saved) : '';
  } catch {
    return '';
  }
}

export function setServerBaseUrl(rawUrl: string): string {
  const normalized = normalizeServerUrl(rawUrl);
  try {
    if (normalized) {
      localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function apiUrl(endpoint: string): string {
  const base = getServerBaseUrl();
  return base ? `${base}${endpoint}` : endpoint;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(apiUrl(url), { ...init, headers });
  const data = await res.json().catch(() => ({ ok: false, error: 'استجابة غير صالحة من الخادم.' }));
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || data?.message || `خطأ في الاتصال (${res.status})`);
  }
  return data as T;
}

export async function testServerBridgeUrlApi(rawUrl: string): Promise<{
  ok: boolean;
  baseUrl: string;
  status?: ConnectionStatus;
  message: string;
}> {
  const baseUrl = normalizeServerUrl(rawUrl);
  if (!baseUrl) {
    throw new Error('أدخل عنوان خادم المكتب على Tailscale أولاً.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${baseUrl}/api/health`, { signal: controller.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.status) {
      throw new Error('الخادم رد باستجابة غير متوقعة. تأكد من تشغيل CLIENIX Bridge على المنفذ الصحيح.');
    }
    const status = data.status as ConnectionStatus;
    return {
      ok: true,
      baseUrl,
      status,
      message:
        status.mode === 'postgres'
          ? `تم الوصول للخادم بنجاح (قاعدة البيانات: ${status.dbname} على ${status.hostLabel})`
          : 'تم الوصول للخادم بنجاح (يعمل بوضع المعاينة التجريبية حالياً).',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('انتهت مهلة الاتصال. تأكد من تشغيل Tailscale على الجهازين وفتح المنفذ 3000 في جدار الحماية.');
    }
    throw new Error(
      err instanceof Error
        ? err.message
        : 'تعذر الوصول إلى خادم المكتب. تأكد من تشغيل Tailscale و start-office-server.bat.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHealth(): Promise<{ ok: boolean; status: ConnectionStatus }> {
  return apiFetch('/api/health');
}

export interface PgConnectionPayload {
  mode?: 'postgres' | 'demo';
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  sslmode: string;
  archiveDir: string;
  dataDir: string;
}

export async function testPgConnectionApi(cfg: PgConnectionPayload): Promise<{
  ok: boolean;
  message: string;
  clientsCount?: number;
  archiveReadable?: boolean;
}> {
  if (isNativeApp() && !getServerBaseUrl()) {
    throw new Error('أدخل رابط خادم المكتب عبر Tailscale بالأعلى واضغط «اختبار وحفظ الرابط» أولاً.');
  }
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(apiUrl('/api/connection/test'), {
    method: 'POST',
    headers,
    body: JSON.stringify(cfg),
  });
  return res.json();
}

export async function configureConnectionApi(cfg: PgConnectionPayload): Promise<{
  ok: boolean;
  status: ConnectionStatus;
  message?: string;
}> {
  if (isNativeApp() && !getServerBaseUrl()) {
    throw new Error('أدخل رابط خادم المكتب عبر Tailscale بالأعلى واضغط «اختبار وحفظ الرابط» أولاً.');
  }
  return apiFetch('/api/connection/configure', {
    method: 'POST',
    body: JSON.stringify(cfg),
  });
}

export async function loginApi(
  username: string,
  password: string
): Promise<{ ok: boolean; token: string; user: ClienixUser }> {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchClientsApi(archived: boolean): Promise<{
  ok: boolean;
  clients: ClientRecord[];
  active_total: number;
  archived_total: number;
  custom_columns: CustomColumnDef[];
}> {
  return apiFetch(`/api/clients?archived=${archived ? '1' : '0'}`);
}

export async function fetchClientDetailsApi(clientId: number): Promise<{
  ok: boolean;
  client: ClientRecord;
}> {
  return apiFetch(`/api/clients/${clientId}`);
}

export async function fetchFoldersApi(clientId: number): Promise<{
  ok: boolean;
  folders: FolderNode[];
}> {
  return apiFetch(`/api/clients/${clientId}/folders`);
}

export async function fetchFolderDocumentsApi(clientId: number, folderId: number): Promise<{
  ok: boolean;
  documents: DocumentItem[];
}> {
  return apiFetch(`/api/clients/${clientId}/documents?folderId=${folderId}`);
}

export async function fetchPortalsApi(clientId: number): Promise<{
  ok: boolean;
  portals: PortalEntry[];
}> {
  return apiFetch(`/api/clients/${clientId}/portals`);
}

export async function fetchClientReportsApi(
  clientId: number,
  category = ''
): Promise<{
  ok: boolean;
  reports: ClientReport[];
  summary: Record<string, ReportCategorySummary>;
}> {
  const q = category ? `?category=${encodeURIComponent(category)}` : '';
  return apiFetch(`/api/clients/${clientId}/reports${q}`);
}

export async function fetchClientRemindersApi(clientId: number): Promise<{
  ok: boolean;
  reminders: ReminderItem[];
}> {
  return apiFetch(`/api/clients/${clientId}/reminders`);
}

export async function fetchUpcomingRemindersApi(): Promise<{
  ok: boolean;
  reminders: ReminderItem[];
}> {
  return apiFetch('/api/reminders/upcoming');
}

export async function searchDocumentsApi(q: string): Promise<{
  ok: boolean;
  results: DocumentItem[];
}> {
  return apiFetch(`/api/documents/search?q=${encodeURIComponent(q)}`);
}

export async function fetchDocumentBlobApi(
  docId: number,
  download = false
): Promise<{ blob: Blob; filename: string; mime: string; kind: string }> {
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(apiUrl(`/api/documents/${docId}/file?download=${download ? '1' : '0'}`), {
    headers,
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new Error(errJson?.error || `تعذر تحميل الملف (${res.status})`);
  }
  const blob = await res.blob();
  const rawName = res.headers.get('X-Doc-Filename') || 'document';
  let filename = 'document';
  try {
    filename = decodeURIComponent(rawName);
  } catch {
    filename = rawName;
  }
  const kind = res.headers.get('X-Doc-Kind') || 'other';
  const mime = res.headers.get('Content-Type') || blob.type || 'application/octet-stream';
  return { blob, filename, mime, kind };
}
