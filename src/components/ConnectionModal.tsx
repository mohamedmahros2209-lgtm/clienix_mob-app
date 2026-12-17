import React, { useState } from 'react';
import { CheckCircle2, Database, Globe, Server, X } from 'lucide-react';
import type { ConnectionStatus } from '../types/clienix.ts';
import {
  configureConnectionApi,
  getServerBaseUrl,
  isNativeApp,
  setServerBaseUrl,
  testPgConnectionApi,
  testServerBridgeUrlApi,
} from '../lib/api.ts';

interface ConnectionModalProps {
  status: ConnectionStatus;
  canEditConfig: boolean;
  onClose: () => void;
  onUpdated: (next: ConnectionStatus) => void;
}

export const ConnectionModal: React.FC<ConnectionModalProps> = ({
  status,
  canEditConfig,
  onClose,
  onUpdated,
}) => {
  const nativeMode = isNativeApp();
  const [serverUrl, setServerUrl] = useState(() => getServerBaseUrl());
  const [savedBridgeUrl, setSavedBridgeUrl] = useState(() => getServerBaseUrl());
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlFeedback, setUrlFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [host, setHost] = useState(
    status.mode === 'postgres' ? status.hostLabel : '127.0.0.1'
  );
  const [port, setPort] = useState(String(status.port || 5432));
  const [database, setDatabase] = useState(
    status.mode === 'postgres' ? status.dbname : 'clienix'
  );
  const [user, setUser] = useState('clienix_app');
  const [password, setPassword] = useState('');
  const [sslmode, setSslmode] = useState('prefer');
  const [archiveDir, setArchiveDir] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const pgFormEnabled = canEditConfig && (!nativeMode || Boolean(savedBridgeUrl));

  const handleTestAndSaveServerUrl = async () => {
    setUrlBusy(true);
    setUrlFeedback(null);
    try {
      const res = await testServerBridgeUrlApi(serverUrl);
      setServerBaseUrl(res.baseUrl);
      setServerUrl(res.baseUrl);
      setSavedBridgeUrl(res.baseUrl);
      setUrlFeedback({ ok: true, text: res.message });
      if (res.status) {
        onUpdated(res.status);
      }
    } catch (err) {
      setUrlFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر الوصول للخادم.',
      });
    } finally {
      setUrlBusy(false);
    }
  };

  const handleClearServerUrl = () => {
    setServerBaseUrl('');
    setServerUrl('');
    setSavedBridgeUrl('');
    setUrlFeedback({ ok: true, text: 'تم مسح الرابط المحفوظ.' });
  };

  const buildPayload = () => ({
    mode: 'postgres' as const,
    host: host.trim(),
    port: Number.parseInt(port, 10) || 5432,
    database: database.trim() || 'clienix',
    user: user.trim() || 'clienix_app',
    password,
    sslmode,
    archiveDir: archiveDir.trim(),
    dataDir: '',
  });

  const handleTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await testPgConnectionApi(buildPayload());
      setFeedback({ ok: Boolean(res.ok), text: res.message || (res.ok ? 'تم الاتصال بنجاح.' : 'فشل الاتصال.') });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر اختبار الاتصال.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await configureConnectionApi(buildPayload());
      onUpdated(res.status);
      onClose();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر حفظ إعدادات الاتصال.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchDemo = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await configureConnectionApi({
        mode: 'demo',
        host: '',
        port: 5432,
        database: '',
        user: '',
        password: '',
        sslmode: 'prefer',
        archiveDir: '',
        dataDir: '',
      });
      onUpdated(res.status);
      onClose();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر التبديل لوضع المعاينة.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conn-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-sky-900/40">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
            <h2 id="conn-modal-title" className="text-base sm:text-lg font-bold text-[#071934] dark:text-white">
              إعداد الاتصال بقاعدة البيانات (Tailscale VPN)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إعدادات الاتصال"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section 1: Office Bridge Server URL (essential when installed as Android APK) */}
        <div className="mb-4 rounded-xl bg-slate-50 dark:bg-[#11274a] border border-slate-200 dark:border-sky-800/60 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="office-server-url" className="text-xs font-bold text-[#071934] dark:text-white flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>رابط خادم المكتب عبر Tailscale {nativeMode ? '(مطلوب أولاً)' : '(اختياري للتطبيق المثبت)'}</span>
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="office-server-url"
              type="url"
              dir="ltr"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://100.x.x.x:3000"
              disabled={urlBusy}
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#0d1f3d] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white font-mono-num focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => void handleTestAndSaveServerUrl()}
              disabled={urlBusy || !serverUrl.trim()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b2247] dark:bg-sky-600 hover:opacity-95 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              {urlBusy ? 'جاري الفحص...' : 'اختبار وحفظ الرابط'}
            </button>
          </div>
          {serverUrl && !nativeMode && (
            <button
              type="button"
              onClick={handleClearServerUrl}
              className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              إلغاء الرابط واستخدام الخادم الحالي
            </button>
          )}
          {urlFeedback && (
            <div
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                urlFeedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              {urlFeedback.text}
            </div>
          )}
        </div>

        <div className="mb-4 rounded-xl bg-sky-50 dark:bg-[#11274a] border border-sky-200/80 dark:border-sky-800/60 p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200 space-y-1.5">
          <div className="flex items-center gap-1.5 font-bold text-[#0b2247] dark:text-sky-300">
            <Server className="w-4 h-4 shrink-0" />
            <span>خطوات الربط عبر Tailscale من تطبيق الموبايل:</span>
          </div>
          <p>
            1. شغّل Tailscale على جهاز المكتب ثم افتح <span dir="ltr" className="font-mono-num font-semibold">start-office-server.bat</span> ليظهر لك رابط السيرفر.
          </p>
          <p>
            2. شغّل تطبيق Tailscale على الهاتف وأدخل رابط المكتب بالأعلى مثل <span dir="ltr" className="font-mono-num font-semibold">http://100.x.x.x:3000</span> ثم اضغط اختبار وحفظ.
          </p>
        </div>

        {nativeMode && !savedBridgeUrl && (
          <div className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
            أدخل رابط خادم المكتب (<span dir="ltr" className="font-mono-num">http://100.x.x.x:3000</span>) واضغط «اختبار وحفظ الرابط» أولاً قبل إعداد أو فحص قاعدة PostgreSQL.
          </div>
        )}

        {!canEditConfig && (
          <div className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
            الخادم مربوط حالياً بقاعدة PostgreSQL. تعديل إعدادات قاعدة البيانات متاح فقط لحساب المدير العام (admin) بعد تسجيل الدخول.
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pg-host" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                عنوان قاعدة البيانات (غالباً 127.0.0.1 أو Tailscale IP)
              </label>
              <input
                id="pg-host"
                type="text"
                dir="ltr"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="127.0.0.1 أو 100.x.x.x"
                disabled={!pgFormEnabled || busy}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white font-mono-num focus:outline-none focus:border-sky-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="pg-port" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                المنفذ (Port)
              </label>
              <input
                id="pg-port"
                type="number"
                dir="ltr"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                disabled={!pgFormEnabled || busy}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white font-mono-num focus:outline-none focus:border-sky-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="pg-db" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                اسم قاعدة البيانات
              </label>
              <input
                id="pg-db"
                type="text"
                dir="ltr"
                value={database}
                onChange={(e) => setDatabase(e.target.value)}
                disabled={!pgFormEnabled || busy}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white font-mono-num focus:outline-none focus:border-sky-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="pg-user" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                اسم مستخدم PostgreSQL
              </label>
              <input
                id="pg-user"
                type="text"
                dir="ltr"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                disabled={!pgFormEnabled || busy}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white font-mono-num focus:outline-none focus:border-sky-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="pg-pass" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                كلمة مرور PostgreSQL
              </label>
              <input
                id="pg-pass"
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                disabled={!pgFormEnabled || busy}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white focus:outline-none focus:border-sky-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="pg-ssl" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                وضع التشفير (SSL)
              </label>
              <select
                id="pg-ssl"
                dir="ltr"
                value={sslmode}
                onChange={(e) => setSslmode(e.target.value)}
                disabled={!pgFormEnabled || busy}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white focus:outline-none focus:border-sky-500 disabled:opacity-50"
              >
                <option value="prefer">prefer</option>
                <option value="require">require</option>
                <option value="disable">disable</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pg-archive" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              مسار مجلد الأرشيف أو المجلد المشترك (Archive / Shared Folder) على السيرفر
            </label>
            <input
              id="pg-archive"
              type="text"
              dir="ltr"
              value={archiveDir}
              onChange={(e) => setArchiveDir(e.target.value)}
              placeholder="C:\CLIENIX\Archive أو \\SERVER\SharedFolder"
              disabled={!pgFormEnabled || busy}
              className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white font-mono-num focus:outline-none focus:border-sky-500 disabled:opacity-50"
            />
          </div>

          {feedback && (
            <div
              className={`rounded-xl p-3 text-xs font-semibold flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
              }`}
            >
              {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-sky-900/40">
            {status.mode === 'postgres' && !status.envConfigured && pgFormEnabled ? (
              <button
                type="button"
                onClick={() => void handleSwitchDemo()}
                disabled={busy}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-sky-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                وضع المعاينة التجريبي
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={!pgFormEnabled || busy}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#16305c] border border-slate-300 dark:border-sky-800 text-xs sm:text-sm font-semibold text-[#071934] dark:text-white hover:bg-slate-200 dark:hover:bg-sky-900/60 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'جاري الاختبار...' : 'اختبار الاتصال'}
              </button>
              <button
                type="submit"
                disabled={!pgFormEnabled || busy}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                حفظ والربط
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
