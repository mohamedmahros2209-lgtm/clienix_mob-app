import React, { useEffect, useState } from 'react';
import { Bell, Calendar, ChevronLeft } from 'lucide-react';
import type { ReminderItem } from '../types/clienix.ts';
import { fetchUpcomingRemindersApi } from '../lib/api.ts';

interface RemindersViewProps {
  onSelectClient: (clientId: number) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({ onSelectClient }) => {
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetchUpcomingRemindersApi();
        if (!active) return;
        setReminders(res.reminders);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر تحميل التذكيرات.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#071934] dark:text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <span>المواعيد والتذكيرات القادمة</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
            عرض المواعيد المفتوحة للعملاء المصرّح لك بهم (للقراءة فقط)
          </p>
        </div>
        <span className="text-xs font-mono-num font-bold text-sky-700 dark:text-sky-300">
          {reminders.length} تذكير
        </span>
      </div>

      {loading && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500">
          جاري تحميل التذكيرات...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!loading && !error && reminders.length === 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500 dark:text-slate-300">
          لا توجد مواعيد أو تذكيرات مفتوحة حالياً.
        </div>
      )}

      {!loading && !error && reminders.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {reminders.map((rem) => {
            const overdue = Boolean(rem.due_date && rem.due_date < todayIso);
            return (
              <button
                key={rem.id}
                type="button"
                onClick={() => onSelectClient(rem.client_id)}
                className="w-full text-right rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 shadow-sm hover:border-sky-500 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-extrabold text-[#071934] dark:text-white truncate">
                    {rem.title}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {rem.client_name || `عميل #${rem.client_id}`}
                    {rem.file_number ? ` · ملف ${rem.file_number}` : ''}
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-mono-num font-bold ${
                      overdue
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-sky-700 dark:text-sky-300'
                    }`}
                    dir="ltr"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{rem.due_date}</span>
                    <span>{overdue ? '(متأخر)' : ''}</span>
                  </div>
                </div>
                <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
