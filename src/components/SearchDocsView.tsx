import React, { useEffect, useState } from 'react';
import { Download, FileText, Search, Share2 } from 'lucide-react';
import type { DocumentItem } from '../types/clienix.ts';
import { fetchDocumentBlobApi, searchDocumentsApi } from '../lib/api.ts';
import { detectDocType, extractFileName } from '../lib/clienix-core.ts';
import { downloadDocumentFile, shareDocumentFile } from '../lib/file-actions.ts';

interface SearchDocsViewProps {
  onOpenDoc: (doc: DocumentItem, clientName: string) => void;
  onSelectClient: (clientId: number) => void;
}

export const SearchDocsView: React.FC<SearchDocsViewProps> = ({
  onOpenDoc,
  onSelectClient,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await searchDocumentsApi(query.trim());
        if (!active) return;
        setResults(res.results);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر البحث في المستندات.');
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const handleShare = async (doc: DocumentItem) => {
    setBusyId(doc.id);
    setNotice('');
    try {
      const res = await fetchDocumentBlobApi(doc.id, false);
      const filename = res.filename || extractFileName(doc.file_path);
      const text = `${doc.doc_title}${doc.client_name ? ` — ${doc.client_name}` : ''}`;
      const out = await shareDocumentFile({
        blob: res.blob,
        filename,
        mime: res.mime,
        title: doc.doc_title,
        text,
      });
      if (out.notice) setNotice(out.notice);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'تعذر مشاركة الملف.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (doc: DocumentItem) => {
    setBusyId(doc.id);
    setNotice('');
    try {
      const res = await fetchDocumentBlobApi(doc.id, true);
      const filename = res.filename || extractFileName(doc.file_path);
      const out = await downloadDocumentFile(res.blob, filename);
      if (out.notice) setNotice(out.notice);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'تعذر تنزيل الملف.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#071934] dark:text-white">
            البحث الشامل في المستندات
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
            ابحث باسم المستند أو العميل أو رقم الملف أو السنة لفتح الملف أو مشاركته مباشرة
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="بحث في المستندات"
            placeholder="مثال: بطاقة ضريبية، سجل، إقرار 2025، النور..."
            className="w-full min-h-[46px] pr-10 pl-4 rounded-xl bg-slate-50 dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-sm text-[#071934] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 px-4 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200">
          {notice}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500">
          جاري البحث...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!loading && !error && results.length === 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500 dark:text-slate-300">
          لا توجد مستندات مطابقة للبحث.
        </div>
      )}

      {!loading && !error && results.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 divide-y divide-slate-100 dark:divide-sky-900/40 shadow-sm">
          {results.map((doc) => {
            const meta = detectDocType(doc.file_path);
            const busy = busyId === doc.id;
            return (
              <div
                key={doc.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0 text-[11px] font-extrabold font-mono-num">
                    {meta.badgeLabel}
                  </span>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenDoc(doc, doc.client_name || '')}
                      className="text-right text-sm font-bold text-[#071934] dark:text-white hover:text-sky-600 dark:hover:text-sky-400 truncate block max-w-full cursor-pointer"
                    >
                      {doc.doc_title}
                    </button>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center flex-wrap gap-x-2">
                      {doc.client_name && (
                        <button
                          type="button"
                          onClick={() => onSelectClient(doc.client_id)}
                          className="font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                        >
                          {doc.client_name}
                        </button>
                      )}
                      {doc.file_number && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num" dir="ltr">ملف {doc.file_number}</span>
                        </>
                      )}
                      {doc.doc_date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num" dir="ltr">{doc.doc_date}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenDoc(doc, doc.client_name || '')}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>عرض</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleShare(doc)}
                    aria-label={`مشاركة ${doc.doc_title}`}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownload(doc)}
                    aria-label={`تنزيل ${doc.doc_title}`}
                    className="min-h-[42px] min-w-[42px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
