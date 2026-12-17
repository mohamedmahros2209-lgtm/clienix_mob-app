import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'تثبيت' : 'تثبيت التطبيق على الموبايل'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-sky-300/60 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-100 text-xs sm:text-sm font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{compact ? 'تثبيت iOS' : 'تثبيت على iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-6 shadow-xl">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 id="ios-install-title" className="text-lg font-bold text-[#071934] dark:text-white">
                  تثبيت CLIENIX على iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق نافذة التثبيت"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed list-decimal list-inside">
                <li>
                  افتح هذا الرابط من متصفح <strong className="text-[#071934] dark:text-white">Safari</strong>.
                </li>
                <li className="flex items-center gap-2 flex-wrap">
                  <span>1. اضغط على زر</span>
                  <span className="inline-flex items-center gap-1 font-bold text-sky-600 dark:text-sky-400">
                    <Share className="w-4 h-4" /> المشاركة
                  </span>
                  <span>في شريط Safari بالأسفل.</span>
                </li>
                <li>
                  اختر <strong className="text-[#071934] dark:text-white">إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0b2247] dark:bg-sky-600 text-white font-semibold text-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
