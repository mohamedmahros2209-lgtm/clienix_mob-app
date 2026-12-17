import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  MessageCircle,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DocumentItem } from '../types/clienix.ts';
import { fetchDocumentBlobApi } from '../lib/api.ts';
import {
  buildWhatsAppShareUrl,
  detectDocType,
  extractFileName,
  formatFileSize,
} from '../lib/clienix-core.ts';
import { downloadDocumentFile, shareDocumentFile } from '../lib/file-actions.ts';

interface DocumentViewerModalProps {
  doc: DocumentItem;
  clientName?: string;
  onClose: () => void;
}

declare global {
  interface Window {
    pdfjsLib?: {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument: (src: { data: Uint8Array }) => {
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{
            getViewport: (opts: { scale: number }) => { width: number; height: number };
            render: (ctx: {
              canvasContext: CanvasRenderingContext2D;
              viewport: { width: number; height: number };
            }) => { promise: Promise<void> };
          }>;
        }>;
      };
    };
  }
}

let pdfScriptPromise: Promise<void> | null = null;
function ensurePdfJs(): Promise<NonNullable<Window['pdfjsLib']>> {
  if (!pdfScriptPromise) {
    pdfScriptPromise = new Promise((resolve, reject) => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js';
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = '/vendor/pdfjs/pdf.min.js';
      script.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js';
          resolve();
        } else {
          reject(new Error('تعذر تهيئة عارض PDF.'));
        }
      };
      script.onerror = () => reject(new Error('تعذر تحميل مكتبة عرض PDF.'));
      document.head.appendChild(script);
    });
  }
  return pdfScriptPromise.then(() => window.pdfjsLib!);
}

function decodeTextBuffer(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('windows-1256').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  doc,
  clientName,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blobData, setBlobData] = useState<{
    blob: Blob;
    url: string;
    filename: string;
    mime: string;
    kind: string;
    size: number;
    pdfBytes?: Uint8Array;
  } | null>(null);
  const [textContent, setTextContent] = useState('');
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState('');
  const pdfContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    async function load() {
      setLoading(true);
      setError('');
      setNotice('');
      setBlobData(null);
      setTextContent('');
      setPdfPageCount(0);
      try {
        const res = await fetchDocumentBlobApi(doc.id, false);
        if (!active) return;
        createdUrl = URL.createObjectURL(res.blob);
        const fallbackMeta = detectDocType(doc.file_path);
        const filename = res.filename || extractFileName(doc.file_path);
        const kind = res.kind || fallbackMeta.kind;

        let pdfBytes: Uint8Array | undefined;
        if (kind === 'text') {
          const buf = new Uint8Array(await res.blob.arrayBuffer());
          if (!active) return;
          setTextContent(decodeTextBuffer(buf));
        } else if (kind === 'pdf') {
          pdfBytes = new Uint8Array(await res.blob.arrayBuffer());
          if (!active) return;
        }

        setBlobData({
          blob: res.blob,
          url: createdUrl,
          filename,
          mime: res.mime || fallbackMeta.mime,
          kind,
          size: res.blob.size,
          pdfBytes,
        });
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر فتح الملف.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
      if (createdUrl) {
        try {
          URL.revokeObjectURL(createdUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [doc.id, doc.file_path]);

  // Render PDF pages onto canvases whenever loading completes or zoom changes
  useEffect(() => {
    let cancelled = false;
    async function renderPdf() {
      if (loading || !blobData || blobData.kind !== 'pdf' || !blobData.pdfBytes || !pdfContainerRef.current) {
        return;
      }
      try {
        const pdfjs = await ensurePdfJs();
        const pdf = await pdfjs.getDocument({ data: blobData.pdfBytes.slice() }).promise;
        if (cancelled || !pdfContainerRef.current) return;
        setPdfPageCount(pdf.numPages);
        const container = pdfContainerRef.current;
        container.innerHTML = '';

        const containerWidth = Math.max(260, container.clientWidth - 16);
        const dpr = Math.min(2, window.devicePixelRatio || 1);

        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNo);
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min(3.5, Math.max(0.6, (containerWidth / base.width) * zoom * dpr));
          const viewport = page.getViewport({ scale });

          const wrapper = document.createElement('div');
          wrapper.className = 'w-full flex flex-col items-center gap-1.5';

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
          canvas.style.maxWidth = '100%';
          canvas.style.height = 'auto';
          canvas.className = 'rounded-lg bg-white shadow-sm border border-slate-200';

          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport }).promise;
          }
          wrapper.appendChild(canvas);

          if (pdf.numPages > 1) {
            const label = document.createElement('span');
            label.className = 'text-xs font-mono-num text-slate-500 dark:text-slate-400';
            label.textContent = `صفحة ${pageNo} / ${pdf.numPages}`;
            wrapper.appendChild(label);
          }

          container.appendChild(wrapper);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'تعذر عرض صفحات PDF.');
        }
      }
    }
    void renderPdf();
    return () => {
      cancelled = true;
    };
  }, [loading, blobData, zoom]);

  const handleDownload = async () => {
    if (!blobData) return;
    try {
      const res = await downloadDocumentFile(blobData.blob, blobData.filename);
      if (res.notice) setNotice(res.notice);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'تعذر تنزيل الملف.');
    }
  };

  const handleNativeShare = async () => {
    if (!blobData) return;
    const shareText = `${doc.doc_title}${clientName ? ` — ${clientName}` : ''}`;
    try {
      const res = await shareDocumentFile({
        blob: blobData.blob,
        filename: blobData.filename,
        mime: blobData.mime,
        title: doc.doc_title,
        text: shareText,
      });
      if (res.notice) setNotice(res.notice);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'تعذر مشاركة الملف.');
    }
  };

  const whatsappUrl = buildWhatsAppShareUrl(
    `مستند من CLIENIX:\n${doc.doc_title}${clientName ? `\nالعميل: ${clientName}` : ''}${doc.doc_date ? `\nالتاريخ: ${doc.doc_date}` : ''}`
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#eef4fb] dark:bg-[#061226]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewer-doc-title"
    >
      {/* Viewer Top Bar */}
      <header className="shrink-0 h-14 px-3 sm:px-5 bg-[#071934] text-white border-b border-sky-300/20 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق عارض المستند"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 id="viewer-doc-title" className="text-sm font-bold truncate">
              {doc.doc_title}
            </h2>
            <div className="text-[11px] text-sky-200/80 truncate font-mono-num">
              {blobData ? `${blobData.filename} · ${formatFileSize(blobData.size)}` : extractFileName(doc.file_path)}
              {pdfPageCount > 1 ? ` · ${pdfPageCount} صفحة` : ''}
            </div>
          </div>
        </div>

        {(blobData?.kind === 'pdf' || blobData?.kind === 'image') && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))))}
              aria-label="تصغير العرض"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono-num px-1.5" dir="ltr">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(1))))}
              aria-label="تكبير العرض"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Main Preview Canvas Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6">
        {loading && (
          <div className="max-w-lg mx-auto my-12 rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
            جاري تحميل المستند من السيرفر...
          </div>
        )}

        {!loading && error && (
          <div className="max-w-lg mx-auto my-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 p-6 text-center text-sm font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {!loading && !error && blobData && (
          <div className="max-w-4xl mx-auto">
            {blobData.kind === 'pdf' && (
              <div ref={pdfContainerRef} className="space-y-4 flex flex-col items-center" />
            )}

            {blobData.kind === 'image' && (
              <div className="flex justify-center">
                <img
                  src={blobData.url}
                  alt={doc.doc_title}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                  className="max-w-full rounded-xl shadow-sm border border-slate-200 dark:border-sky-900/50 bg-white transition-transform"
                />
              </div>
            )}

            {blobData.kind === 'text' && (
              <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-6 shadow-sm overflow-x-auto">
                <pre dir="auto" className="text-xs sm:text-sm leading-relaxed text-[#071934] dark:text-slate-100 whitespace-pre-wrap font-mono-num">
                  {textContent}
                </pre>
              </div>
            )}

            {(blobData.kind === 'office' || blobData.kind === 'other') && (
              <div className="max-w-md mx-auto my-8 rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-6 text-center space-y-3 shadow-sm">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <FileSpreadsheet className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-[#071934] dark:text-white">
                  {blobData.filename}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
                  هذا الملف ({formatFileSize(blobData.size)}) جاهز للتنزيل أو الإرسال مباشرة عبر واتساب أو فتحه بتطبيقات الأوفيس على موبايلك.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notice toast inside viewer */}
      {notice && (
        <div className="mx-auto mb-2 px-4 py-2 rounded-xl bg-[#0b2247] text-white text-xs font-semibold shadow-md">
          {notice}
        </div>
      )}

      {/* Thumb-Zone Action Footer */}
      {blobData && (
        <footer className="shrink-0 bg-white/95 dark:bg-[#0d1f3d]/95 backdrop-blur-md border-t border-slate-200 dark:border-sky-900/50 px-3 sm:px-6 py-3 pb-safe">
          <div className="max-w-4xl mx-auto grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>مشاركة الملف (واتساب / غيره)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownload()}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>تنزيل الملف</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="col-span-2 sm:col-span-1 min-h-[44px] px-4 py-2 rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>رسالة واتساب سريعة</span>
            </a>
          </div>
        </footer>
      )}
    </div>
  );
};
