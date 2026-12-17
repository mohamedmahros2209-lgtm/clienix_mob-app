import React, { useState } from 'react';
import { Database, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import type { ClienixUser, ConnectionStatus } from '../types/clienix.ts';
import { getServerBaseUrl, isNativeApp, loginApi } from '../lib/api.ts';
import { ClienixMark } from './ClienixMark.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface LoginViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  connectionStatus: ConnectionStatus;
  onOpenConnectionModal: () => void;
  onLoggedIn: (token: string, user: ClienixUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  theme,
  onToggleTheme,
  connectionStatus,
  onOpenConnectionModal,
  onLoggedIn,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await loginApi(username, password);
      onLoggedIn(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] bg-[#eef4fb] dark:bg-[#061226]">
      {/* Architectural Desktop Showcase Panel */}
      <section className="hidden lg:flex items-center justify-center p-12 bg-gradient-to-br from-[#040f24] via-[#071934] to-[#0b2349] text-white border-l border-sky-300/15">
        <div className="w-full max-w-xl space-y-6">
          <div className="flex items-center gap-3.5">
            <ClienixMark size="lg" />
            <div>
              <div className="text-2xl font-extrabold tracking-wider">CLIENIX</div>
              <div className="text-xs text-sky-300 tracking-wide">Mobile Read-Only Client Viewer</div>
            </div>
          </div>

          <h1 className="text-3xl font-extrabold leading-snug text-balance">
            نافذة عرض ومشاركة ملفات العملاء من الموبايل مباشرة
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            اتصال مباشر وآمن بنفس قاعدة بيانات نسخة المكتب عبر Tailscale VPN — استعراض بيانات العملاء، المجلدات، المنظومة الإلكترونية، والتقارير مع فتح المستندات وتنزيلها ومشاركتها عبر واتساب بدون أي تعديل أو رفع من الهاتف.
          </p>

          <div className="border-t border-sky-200/15 divide-y divide-sky-200/15">
            <div className="py-4 flex items-start gap-3.5">
              <span className="font-mono-num text-xs font-bold text-sky-400 pt-1" dir="ltr">01</span>
              <div>
                <div className="text-sm font-bold text-white">عرض كامل بصلاحيات المكتب</div>
                <div className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  نفس اسم المستخدم وكلمة المرور ونفس صلاحيات إظهار أو حجب الحقول والملفات الفرعية.
                </div>
              </div>
            </div>
            <div className="py-4 flex items-start gap-3.5">
              <span className="font-mono-num text-xs font-bold text-sky-400 pt-1" dir="ltr">02</span>
              <div>
                <div className="text-sm font-bold text-white">فتح المستندات ومشاركتها فورًا</div>
                <div className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  معاينة PDF والصور والملفات النصية داخل الهاتف مع زر تنزيل ومشاركة مباشرة على واتساب.
                </div>
              </div>
            </div>
            <div className="py-4 flex items-start gap-3.5">
              <span className="font-mono-num text-xs font-bold text-sky-400 pt-1" dir="ltr">03</span>
              <div>
                <div className="text-sm font-bold text-white">تصفح محمي للقراءة فقط</div>
                <div className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  لا توجد أي أزرار رفع أو حذف أو تعديل لضمان سلامة قاعدة بيانات المكتب.
                </div>
              </div>
            </div>
          </div>

          <div className="text-xs text-sky-200/80 flex items-center gap-2.5">
            <span>Android &amp; iOS PWA</span>
            <span aria-hidden="true">·</span>
            <span>PostgreSQL 17 / 18 via Tailscale</span>
          </div>
        </div>
      </section>

      {/* Mobile & Desktop Login Form Pane */}
      <main className="relative flex flex-col items-center justify-center px-4 py-16 sm:px-8">
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 text-slate-700 dark:text-sky-200 text-xs font-semibold shadow-sm cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'نهاري' : 'ليلي'}</span>
          </button>
        </div>

        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col items-center lg:items-start text-center lg:text-right mb-6">
            <div className="lg:hidden mb-3">
              <ClienixMark size="lg" />
            </div>
            <h2 className="text-xl font-extrabold text-[#071934] dark:text-white">
              تسجيل الدخول — CLIENIX
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">
              نافذة العرض والمشاركة عبر الموبايل (للقراءة فقط)
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                اسم المستخدم
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="أدخل اسم المستخدم..."
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور..."
                  className="w-full min-h-[44px] pl-11 pr-3.5 rounded-xl bg-white dark:bg-[#102548] border border-slate-300 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-1 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-sky-600 dark:text-slate-300 cursor-pointer"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'جاري التحقق والدخول...' : 'دخول للعرض'}
            </button>
          </form>

          {isNativeApp() && !getServerBaseUrl() && (
            <div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200 space-y-1.5">
              <div>لتسجيل الدخول من تطبيق الموبايل، أدخل أولاً عنوان خادم المكتب عبر Tailscale.</div>
              <button
                type="button"
                onClick={onOpenConnectionModal}
                className="text-sky-700 dark:text-sky-300 font-bold underline underline-offset-2 cursor-pointer"
              >
                فتح إعداد السيرفر الآن ←
              </button>
            </div>
          )}

          {connectionStatus.mode === 'demo' && (!isNativeApp() || Boolean(getServerBaseUrl())) && (
            <div className="mt-4 rounded-xl bg-slate-50 dark:bg-[#11274a] border border-slate-200 dark:border-sky-900/50 p-3 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 flex-wrap">
              <span>
                بيانات المعاينة التجريبية: <strong className="font-mono-num text-[#071934] dark:text-white" dir="ltr">admin / 123456</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setUsername('admin');
                  setPassword('123456');
                }}
                className="text-sky-600 dark:text-sky-400 font-bold underline underline-offset-2 cursor-pointer"
              >
                تعبئة تلقائية
              </button>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-sky-900/40 flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onOpenConnectionModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#16305c] border border-slate-200 dark:border-sky-800/60 text-xs font-semibold text-[#071934] dark:text-white inline-flex items-center gap-2 hover:border-sky-500 cursor-pointer"
            >
              <Database className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>إعداد السيرفر (Tailscale)</span>
            </button>

            <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
              {connectionStatus.mode === 'postgres'
                ? connectionStatus.connected
                  ? `متصل · ${connectionStatus.hostLabel}`
                  : `غير متصل · ${connectionStatus.hostLabel}`
                : 'معاينة تجريبية'}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
