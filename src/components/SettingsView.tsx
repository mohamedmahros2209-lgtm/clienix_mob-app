import React from 'react';
import { Database, LogOut, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import type { ClienixUser, ConnectionStatus } from '../types/clienix.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SettingsViewProps {
  user: ClienixUser;
  theme: 'light' | 'dark';
  connectionStatus: ConnectionStatus;
  onToggleTheme: () => void;
  onOpenConnectionModal: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  theme,
  connectionStatus,
  onToggleTheme,
  onOpenConnectionModal,
  onLogout,
}) => {
  const permItems = [
    { label: 'عرض الهاتف', allowed: user.role === 'admin' || user.can_view_phone },
    { label: 'عرض الرقم القومي', allowed: user.role === 'admin' || user.can_view_national_id },
    { label: 'عرض التسجيل الضريبي', allowed: user.role === 'admin' || user.can_view_tax_number },
    { label: 'عرض السجل التجاري', allowed: user.role === 'admin' || user.can_view_commercial_register },
    { label: 'عرض العنوان', allowed: user.role === 'admin' || user.can_view_address },
    { label: 'عرض المأمورية', allowed: user.role === 'admin' || user.can_view_tax_office },
    { label: 'عرض المنظومة الإلكترونية', allowed: user.role === 'admin' || user.can_view_portals },
    { label: 'عرض التقارير', allowed: user.role === 'admin' || user.can_view_reports },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm">
        <h1 className="text-lg sm:text-xl font-extrabold text-[#071934] dark:text-white">
          الإعدادات والربط مع قاعدة المكتب
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
          التحكم في الاتصال عبر Tailscale VPN وتثبيت التطبيق على Android و iOS
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Connection Status Card */}
        <section className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#071934] dark:text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>حالة قاعدة البيانات (PostgreSQL)</span>
            </h2>
            <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
              {connectionStatus.mode === 'postgres'
                ? connectionStatus.connected
                  ? 'متصل'
                  : 'غير متصل'
                : 'معاينة تجريبية'}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#102548] border border-slate-200 dark:border-sky-900/50 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">الخادم</span>
              <span className="font-mono-num font-bold text-[#071934] dark:text-white" dir="ltr">
                {connectionStatus.mode === 'postgres'
                  ? `${connectionStatus.hostLabel}:${connectionStatus.port}`
                  : 'Demo Store'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">القاعدة</span>
              <span className="font-mono-num font-bold text-[#071934] dark:text-white" dir="ltr">
                {connectionStatus.mode === 'postgres' ? connectionStatus.dbname : 'demo'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">مجلد الأرشيف (Archive)</span>
              <span className="font-bold text-[#071934] dark:text-white">
                {connectionStatus.mode === 'postgres'
                  ? connectionStatus.archiveConfigured
                    ? 'مهيأ'
                    : 'غير محدد'
                  : 'مرفقات تجريبية'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenConnectionModal}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            إعداد / تعديل اتصال Tailscale VPN
          </button>
        </section>

        {/* Appearance & Mobile Install Card */}
        <section className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-extrabold text-[#071934] dark:text-white flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>المظهر وتطبيق الموبايل</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-xs sm:text-sm font-bold text-[#071934] dark:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}</span>
            </button>

            <PWAInstallButton />
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
            على Android: افتح الموقع من Chrome واضغط تثبيت. على iPhone أو iPad: افتح من Safari ثم المشاركة ← إضافة إلى الشاشة الرئيسية.
          </p>
        </section>
      </div>

      {/* User & Read-Only Permissions Summary */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#071934] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>الحساب الحالي وصلاحيات العرض</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
              المستخدم: <strong className="font-mono-num">{user.username}</strong> · الدور:{' '}
              {user.role === 'admin' ? 'مدير عام' : 'مستخدم'} · وضع القراءة فقط مفعّل على الموبايل
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {permItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl bg-slate-50 dark:bg-[#102548] border border-slate-200 dark:border-sky-900/50 px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="text-slate-700 dark:text-slate-200">{item.label}</span>
              <span
                className={`font-bold ${
                  item.allowed
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {item.allowed ? 'مسموح' : 'محجوب'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
