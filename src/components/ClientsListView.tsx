import React, { useMemo, useState } from 'react';
import { ChevronLeft, FileText, FolderOpen, Search, SlidersHorizontal, X } from 'lucide-react';
import type { ClientRecord, ClienixUser } from '../types/clienix.ts';
import {
  canViewField,
  formatLegalEntityLabel,
  normalizeArabicSearch,
  normalizeDigits,
} from '../lib/clienix-core.ts';

interface ClientsListViewProps {
  title: string;
  archived: boolean;
  clients: ClientRecord[];
  activeTotal: number;
  archivedTotal: number;
  loading: boolean;
  error: string;
  user: ClienixUser;
  onSelectClient: (clientId: number) => void;
  onSwitchMode: (archived: boolean) => void;
  onRetry: () => void;
}

export const ClientsListView: React.FC<ClientsListViewProps> = ({
  title,
  archived,
  clients,
  activeTotal,
  archivedTotal,
  loading,
  error,
  user,
  onSelectClient,
  onSwitchMode,
  onRetry,
}) => {
  const [quickQuery, setQuickQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [nameFilter, setNameFilter] = useState('');
  const [taxFilter, setTaxFilter] = useState('');
  const [fileFilter, setFileFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState('');

  const filteredClients = useMemo(() => {
    const q = normalizeArabicSearch(quickQuery);
    const fn = normalizeArabicSearch(nameFilter);
    const ft = normalizeDigits(taxFilter).trim();
    const ff = normalizeDigits(fileFilter).trim();
    const fa = normalizeArabicSearch(activityFilter);

    return clients.filter((c) => {
      if (q) {
        const subFilesStr = (c.files || [])
          .map((f) => `${f.file_number} ${f.file_sub} ${f.label}`)
          .join(' ');
        const hay = normalizeArabicSearch(
          `${c.client_name} ${c.file_number} ${c.file_sub} ${c.tax_number} ${c.activity} ${c.tax_office} ${subFilesStr}`
        );
        if (!hay.includes(q)) return false;
      }
      if (fn && !normalizeArabicSearch(c.client_name).includes(fn)) return false;
      if (ft && !normalizeDigits(c.tax_number).includes(ft)) return false;
      if (ff) {
        const matchesMain = normalizeDigits(c.file_number).includes(ff);
        const matchesSub = (c.files || []).some((f) =>
          normalizeDigits(f.file_number).includes(ff)
        );
        if (!matchesMain && !matchesSub) return false;
      }
      if (fa && !normalizeArabicSearch(c.activity).includes(fa)) return false;
      return true;
    });
  }, [clients, quickQuery, nameFilter, taxFilter, fileFilter, activityFilter]);

  const hasFilters = Boolean(quickQuery || nameFilter || taxFilter || fileFilter || activityFilter);

  const clearFilters = () => {
    setQuickQuery('');
    setNameFilter('');
    setTaxFilter('');
    setFileFilter('');
    setActivityFilter('');
  };

  return (
    <div className="space-y-4">
      {/* Compact Header & Segmented Switcher */}
      <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#071934] dark:text-white">
              {title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 tabular-nums">
              المعروض: {filteredClients.length} من {clients.length} · النشطين: {activeTotal} · المحفوظين: {archivedTotal}
            </p>
          </div>

          <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#102548] border border-slate-200 dark:border-sky-900/40">
            <button
              type="button"
              onClick={() => onSwitchMode(false)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !archived
                  ? 'bg-white dark:bg-sky-600 text-[#071934] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#071934] dark:hover:text-white'
              }`}
            >
              العملاء النشطين ({activeTotal})
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode(true)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                archived
                  ? 'bg-white dark:bg-sky-600 text-[#071934] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#071934] dark:hover:text-white'
              }`}
            >
              قائمة الحفظ ({archivedTotal})
            </button>
          </div>
        </div>

        {/* Search & Advanced 4-Field Filter Toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              aria-label="بحث سريع في العملاء"
              placeholder="ابحث بالاسم أو رقم الملف أو الضريبي أو النشاط..."
              className="w-full min-h-[44px] pr-10 pl-3.5 rounded-xl bg-slate-50 dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label="تصفية متقدمة للعملاء"
            className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              filtersOpen
                ? 'bg-sky-600 border-sky-600 text-white'
                : 'bg-slate-50 dark:bg-[#102548] border-slate-200 dark:border-sky-800/70 text-slate-700 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">بحث مفصّل</span>
          </button>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              aria-label="مسح البحث"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-sky-800/70 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {filtersOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-sky-900/40">
            <div>
              <label htmlFor="flt-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                اسم العميل
              </label>
              <input
                id="flt-name"
                type="text"
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
                placeholder="اسم العميل..."
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-xs text-[#071934] dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="flt-tax" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                التسجيل الضريبي
              </label>
              <input
                id="flt-tax"
                type="text"
                dir="ltr"
                value={taxFilter}
                onChange={(e) => setTaxFilter(e.target.value)}
                placeholder="312-445..."
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-xs text-[#071934] dark:text-white font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="flt-file" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                رقم الملف / الفصل
              </label>
              <input
                id="flt-file"
                type="text"
                dir="ltr"
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                placeholder="571"
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-xs text-[#071934] dark:text-white font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="flt-act" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                النشاط
              </label>
              <input
                id="flt-act"
                type="text"
                value={activityFilter}
                onChange={(e) => setActivityFilter(e.target.value)}
                placeholder="تجارة، مقاولات..."
                className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-xs text-[#071934] dark:text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Loading / Error / Empty States */}
      {loading && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-300">
          جاري تحميل بيانات العملاء...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-6 text-center space-y-3">
          <div className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {!loading && !error && filteredClients.length === 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-10 text-center text-sm text-slate-500 dark:text-slate-300">
          لا توجد نتائج مطابقة للبحث الحالي.
        </div>
      )}

      {/* Mobile Card List (Touch-first >= 44px hitboxes, zero-pill clean metadata) */}
      {!loading && !error && filteredClients.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:hidden gap-3">
            {filteredClients.map((client) => {
              const fileCode = `${client.file_number}${client.file_sub ? `/${client.file_sub}` : ''}`;
              const legal = formatLegalEntityLabel(client.legal_entity);
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => onSelectClient(client.id)}
                  className="w-full text-right rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 shadow-sm hover:border-sky-500 active:scale-[0.99] transition-all flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="text-sm font-extrabold text-[#071934] dark:text-white truncate">
                      {client.client_name}
                    </div>
                    <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-300">
                      <span className="font-mono-num font-semibold text-sky-700 dark:text-sky-300" dir="ltr">
                        ملف {fileCode}
                      </span>
                      {canViewField(user, 'tax_number') && client.tax_number && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num" dir="ltr">{client.tax_number}</span>
                        </>
                      )}
                      {legal && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{legal}</span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center flex-wrap gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      {client.activity && <span className="truncate max-w-[200px]">{client.activity}</span>}
                      {client.activity && <span aria-hidden="true">·</span>}
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        {Number(client.docs_count || 0)} مستند
                      </span>
                    </div>
                  </div>
                  <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Desktop Multi-Column Table */}
          <div className="hidden lg:block rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#132544] border-b border-slate-200 dark:border-sky-900/50 text-xs font-bold text-slate-600 dark:text-slate-200">
                    <th className="text-right py-3.5 px-4">اسم العميل</th>
                    <th className="text-center py-3.5 px-3">رقم الملف</th>
                    {canViewField(user, 'tax_number') && (
                      <th className="text-center py-3.5 px-3">التسجيل الضريبي</th>
                    )}
                    {canViewField(user, 'tax_office') && (
                      <th className="text-right py-3.5 px-3">المأمورية</th>
                    )}
                    <th className="text-right py-3.5 px-3">الكيان القانوني</th>
                    <th className="text-right py-3.5 px-3">النشاط</th>
                    {canViewField(user, 'phone') && (
                      <th className="text-center py-3.5 px-3">الهاتف</th>
                    )}
                    <th className="text-center py-3.5 px-3">المستندات</th>
                    <th className="text-center py-3.5 px-3">فتح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-sky-900/30">
                  {filteredClients.map((client) => {
                    const fileCode = `${client.file_number}${client.file_sub ? `/${client.file_sub}` : ''}`;
                    return (
                      <tr
                        key={client.id}
                        className="hover:bg-sky-50/60 dark:hover:bg-sky-900/20 transition-colors"
                      >
                        <td className="py-3 px-4 font-bold text-[#071934] dark:text-white">
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id)}
                            className="text-right hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                          >
                            {client.client_name}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center font-mono-num text-sky-700 dark:text-sky-300 font-semibold" dir="ltr">
                          {fileCode}
                        </td>
                        {canViewField(user, 'tax_number') && (
                          <td className="py-3 px-3 text-center font-mono-num text-slate-700 dark:text-slate-200" dir="ltr">
                            {client.tax_number || '—'}
                          </td>
                        )}
                        {canViewField(user, 'tax_office') && (
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                            {client.tax_office || '—'}
                          </td>
                        )}
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          {formatLegalEntityLabel(client.legal_entity) || '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-[200px] truncate">
                          {client.activity || '—'}
                        </td>
                        {canViewField(user, 'phone') && (
                          <td className="py-3 px-3 text-center font-mono-num text-slate-600 dark:text-slate-300" dir="ltr">
                            {client.phone || '—'}
                          </td>
                        )}
                        <td className="py-3 px-3 text-center font-mono-num font-bold text-slate-700 dark:text-slate-200">
                          {Number(client.docs_count || 0)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id)}
                            aria-label={`فتح ملف ${client.client_name}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>عرض</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
