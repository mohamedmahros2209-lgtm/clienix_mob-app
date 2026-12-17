import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronLeft,
  ClipboardList,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Globe,
  MessageCircle,
  Share2,
  User,
} from 'lucide-react';
import type {
  ClientFile,
  ClientRecord,
  ClientReport,
  ClienixUser,
  CustomColumnDef,
  DocumentItem,
  FolderNode,
  PortalEntry,
  ReminderItem,
  ReportCategorySummary,
} from '../types/clienix.ts';
import {
  fetchClientDetailsApi,
  fetchClientRemindersApi,
  fetchClientReportsApi,
  fetchDocumentBlobApi,
  fetchFolderDocumentsApi,
  fetchFoldersApi,
  fetchPortalsApi,
} from '../lib/api.ts';
import {
  REPORT_CATEGORIES,
  PORTAL_DEFS,
  buildWhatsAppShareUrl,
  canViewField,
  detectDocType,
  extractFileName,
  formatLegalEntityLabel,
} from '../lib/clienix-core.ts';
import { downloadDocumentFile, shareDocumentFile } from '../lib/file-actions.ts';

interface ClientDetailViewProps {
  clientId: number;
  user: ClienixUser;
  customColumns: CustomColumnDef[];
  onBack: () => void;
  onOpenDoc: (doc: DocumentItem, clientName: string) => void;
}

type DetailTab = 'overview' | 'folders' | 'portals' | 'reports' | 'reminders';

export const ClientDetailView: React.FC<ClientDetailViewProps> = ({
  clientId,
  user,
  customColumns,
  onBack,
  onOpenDoc,
}) => {
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');

  // Sub-files & Folders state
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [folders, setFolders] = useState<FolderNode[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [currentFolderId, setCurrentFolderId] = useState<number | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  // Portals state
  const [portals, setPortals] = useState<PortalEntry[]>([]);
  const [portalsLoading, setPortalsLoading] = useState(false);
  const [portalsError, setPortalsError] = useState('');
  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState('');

  // Reports state
  const [reports, setReports] = useState<ClientReport[]>([]);
  const [reportsSummary, setReportsSummary] = useState<Record<string, ReportCategorySummary>>({});
  const [selectedReportCategory, setSelectedReportCategory] = useState<string>('tax');
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState('');

  // Reminders state
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [remindersLoading, setRemindersLoading] = useState(false);

  // Quick share / download notice
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [actionNotice, setActionNotice] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setActiveTab('overview');
      setCurrentFolderId(null);
      setDocuments([]);
      setPortals([]);
      setReports([]);
      setReminders([]);
      try {
        const res = await fetchClientDetailsApi(clientId);
        if (!active) return;
        setClient(res.client);
        const files = res.client.files || [];
        const primary = files.find((f) => f.is_primary === 1) || files[0] || null;
        setSelectedFileId(primary ? primary.id : null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات العميل.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [clientId]);

  // Load folders when switching to folders tab
  useEffect(() => {
    if (activeTab !== 'folders' || !client) return;
    let active = true;
    async function loadFolders() {
      setFoldersLoading(true);
      try {
        const res = await fetchFoldersApi(clientId);
        if (!active) return;
        setFolders(res.folders);
      } catch {
        // leave existing
      } finally {
        if (active) setFoldersLoading(false);
      }
    }
    void loadFolders();
    return () => {
      active = false;
    };
  }, [activeTab, client, clientId]);

  // Load documents when currentFolderId changes
  useEffect(() => {
    if (activeTab !== 'folders' || !currentFolderId) {
      setDocuments([]);
      return;
    }
    let active = true;
    async function loadDocs() {
      setDocsLoading(true);
      try {
        const res = await fetchFolderDocumentsApi(clientId, currentFolderId!);
        if (!active) return;
        setDocuments(res.documents);
      } catch {
        if (active) setDocuments([]);
      } finally {
        if (active) setDocsLoading(false);
      }
    }
    void loadDocs();
    return () => {
      active = false;
    };
  }, [activeTab, clientId, currentFolderId]);

  // Load portals on tab activation
  useEffect(() => {
    if (activeTab !== 'portals' || !canViewField(user, 'portals')) return;
    let active = true;
    async function loadPortals() {
      setPortalsLoading(true);
      setPortalsError('');
      try {
        const res = await fetchPortalsApi(clientId);
        if (!active) return;
        setPortals(res.portals);
      } catch (err) {
        if (!active) return;
        setPortalsError(err instanceof Error ? err.message : 'تعذر تحميل بيانات المنظومة.');
      } finally {
        if (active) setPortalsLoading(false);
      }
    }
    void loadPortals();
    return () => {
      active = false;
    };
  }, [activeTab, clientId, user]);

  // Load reports on tab activation
  useEffect(() => {
    if (activeTab !== 'reports' || !canViewField(user, 'reports')) return;
    let active = true;
    async function loadReports() {
      setReportsLoading(true);
      setReportsError('');
      try {
        const res = await fetchClientReportsApi(clientId);
        if (!active) return;
        setReports(res.reports);
        setReportsSummary(res.summary || {});
      } catch (err) {
        if (!active) return;
        setReportsError(err instanceof Error ? err.message : 'تعذر تحميل التقارير.');
      } finally {
        if (active) setReportsLoading(false);
      }
    }
    void loadReports();
    return () => {
      active = false;
    };
  }, [activeTab, clientId, user]);

  // Load reminders on tab activation
  useEffect(() => {
    if (activeTab !== 'reminders') return;
    let active = true;
    async function loadReminders() {
      setRemindersLoading(true);
      try {
        const res = await fetchClientRemindersApi(clientId);
        if (!active) return;
        setReminders(res.reminders);
      } catch {
        if (active) setReminders([]);
      } finally {
        if (active) setRemindersLoading(false);
      }
    }
    void loadReminders();
    return () => {
      active = false;
    };
  }, [activeTab, clientId]);

  const folderMap = useMemo(() => {
    const map = new Map<number, FolderNode>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const breadcrumbs = useMemo(() => {
    const chain: FolderNode[] = [];
    let cursor = currentFolderId ? folderMap.get(currentFolderId) : undefined;
    const seen = new Set<number>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor);
      cursor = cursor.parent_id ? folderMap.get(cursor.parent_id) : undefined;
    }
    return chain;
  }, [currentFolderId, folderMap]);

  const visibleFolders = useMemo(() => {
    if (currentFolderId !== null) {
      return folders.filter((f) => f.parent_id === currentFolderId);
    }
    // Root folders for selected sub-file (or all root folders if client has <= 1 file or folder has no file_id)
    const filesCount = (client?.files || []).length;
    return folders.filter((f) => {
      if (f.parent_id !== null) return false;
      if (filesCount > 1 && selectedFileId !== null && f.file_id !== null) {
        return f.file_id === selectedFileId;
      }
      return true;
    });
  }, [folders, currentFolderId, selectedFileId, client?.files]);

  const currentFolder = currentFolderId ? folderMap.get(currentFolderId) || null : null;

  const filteredReports = useMemo(() => {
    return reports.filter((r) => r.category === selectedReportCategory);
  }, [reports, selectedReportCategory]);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleQuickDownload = async (doc: DocumentItem) => {
    setActionBusyId(doc.id);
    setActionNotice('');
    try {
      const res = await fetchDocumentBlobApi(doc.id, true);
      const filename = res.filename || extractFileName(doc.file_path);
      const out = await downloadDocumentFile(res.blob, filename);
      if (out.notice) setActionNotice(out.notice);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : 'تعذر تنزيل الملف.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleQuickShare = async (doc: DocumentItem) => {
    setActionBusyId(doc.id);
    setActionNotice('');
    try {
      const res = await fetchDocumentBlobApi(doc.id, false);
      const filename = res.filename || extractFileName(doc.file_path);
      const text = `${doc.doc_title}${client ? ` — ${client.client_name}` : ''}`;
      const out = await shareDocumentFile({
        blob: res.blob,
        filename,
        mime: res.mime,
        title: doc.doc_title,
        text,
      });
      if (out.notice) setActionNotice(out.notice);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : 'تعذر مشاركة الملف.');
    } finally {
      setActionBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-300">
        جاري فتح ملف العميل...
      </div>
    );
  }

  if (error || !client) {
    return (
      <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-6 text-center space-y-3">
        <div className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error || 'تعذر تحميل بيانات العميل.'}
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0b2247] text-white text-xs font-bold cursor-pointer"
        >
          العودة لقائمة العملاء
        </button>
      </div>
    );
  }

  const fileCode = `${client.file_number}${client.file_sub ? `/${client.file_sub}` : ''}`;
  const legalLabel = formatLegalEntityLabel(client.legal_entity);
  const filesList: ClientFile[] = client.files || [];

  const tabs: { id: DetailTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: 'overview', label: 'البيانات', icon: <User className="w-4 h-4" />, visible: true },
    { id: 'folders', label: 'المجلدات والملفات', icon: <Folder className="w-4 h-4" />, visible: true },
    {
      id: 'portals',
      label: 'المنظومة',
      icon: <Globe className="w-4 h-4" />,
      visible: canViewField(user, 'portals'),
    },
    {
      id: 'reports',
      label: 'التقارير',
      icon: <ClipboardList className="w-4 h-4" />,
      visible: canViewField(user, 'reports'),
    },
    { id: 'reminders', label: 'التذكيرات', icon: <Bell className="w-4 h-4" />, visible: true },
  ];

  const shareSummaryText = `بيانات عميل من CLIENIX:\nالاسم: ${client.client_name}\nرقم الملف: ${fileCode}${
    canViewField(user, 'tax_number') && client.tax_number ? `\nالتسجيل الضريبي: ${client.tax_number}` : ''
  }${client.activity ? `\nالنشاط: ${client.activity}` : ''}`;

  return (
    <div className="space-y-4">
      {/* Top Client Header Banner */}
      <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="العودة إلى قائمة العملاء"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-[#071934] dark:text-white hover:border-sky-500 shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#071934] dark:text-white">
                  {client.client_name}
                </h1>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-300 mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                <span className="font-mono-num font-bold text-sky-700 dark:text-sky-300" dir="ltr">
                  ملف {fileCode}
                </span>
                {legalLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{legalLabel}</span>
                  </>
                )}
                {client.archived === 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">قائمة الحفظ</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{Number(client.docs_count ?? client.docs_total ?? 0)} مستند</span>
              </div>
            </div>
          </div>

          <a
            href={buildWhatsAppShareUrl(shareSummaryText)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>مشاركة بيانات العميل</span>
          </a>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {tabs
            .filter((t) => t.visible)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#0b2247] dark:bg-sky-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-[#102548] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-sky-900/40'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <InfoField
              label="التسجيل الضريبي"
              value={canViewField(user, 'tax_number') ? client.tax_number : 'محجوب'}
              mono
              canCopy={canViewField(user, 'tax_number') && Boolean(client.tax_number)}
              copied={copiedKey === 'tax_number'}
              onCopy={() => void handleCopy('tax_number', client.tax_number)}
            />
            <InfoField
              label="السجل التجاري"
              value={canViewField(user, 'commercial_register') ? client.commercial_register : 'محجوب'}
              mono
              canCopy={canViewField(user, 'commercial_register') && Boolean(client.commercial_register)}
              copied={copiedKey === 'commercial_register'}
              onCopy={() => void handleCopy('commercial_register', client.commercial_register)}
            />
            <InfoField
              label="الرقم القومي"
              value={canViewField(user, 'national_id') ? client.national_id : 'محجوب'}
              mono
              canCopy={canViewField(user, 'national_id') && Boolean(client.national_id)}
              copied={copiedKey === 'national_id'}
              onCopy={() => void handleCopy('national_id', client.national_id)}
            />
            <InfoField label="النشاط" value={client.activity} />
            <InfoField
              label="المأمورية المختصة"
              value={canViewField(user, 'tax_office') ? client.tax_office : 'محجوب'}
            />
            <InfoField label="الكيان القانوني" value={legalLabel} />
            <InfoField
              label="رقم الهاتف"
              value={canViewField(user, 'phone') ? client.phone : 'محجوب'}
              mono
              canCopy={canViewField(user, 'phone') && Boolean(client.phone)}
              copied={copiedKey === 'phone'}
              onCopy={() => void handleCopy('phone', client.phone)}
            />
            <InfoField label="الشخص المسؤول" value={client.contact_person} />
            <InfoField
              label="العنوان"
              value={canViewField(user, 'address') ? client.address : 'محجوب'}
            />
            <InfoField
              label="التزامات الضرائب"
              value={`${client.is_vat ? 'قيمة مضافة' : 'غير خاضع ق.م'} · ${
                client.is_withholding ? 'خصم وتحصيل' : 'بدون خصم وتحصيل'
              }`}
            />
            {customColumns.map((col) => (
              <InfoField
                key={col.field_key}
                label={col.label}
                value={client.custom_fields?.[col.field_key] || ''}
              />
            ))}
          </div>

          {client.notes && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                ملاحظات الملف
              </div>
              <p className="text-sm text-[#071934] dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                {client.notes}
              </p>
            </div>
          )}

          {filesList.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#071934] dark:text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>ملفات العميل ({filesList.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('folders')}
                  className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  فتح المجلدات ←
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filesList.map((f) => {
                  const code = `${f.file_number}${f.file_sub ? `/${f.file_sub}` : ''}`;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setSelectedFileId(f.id);
                        setCurrentFolderId(null);
                        setActiveTab('folders');
                      }}
                      className="min-h-[52px] text-right rounded-xl bg-slate-50 dark:bg-[#102548] border border-slate-200 dark:border-sky-900/50 px-3.5 py-2.5 flex items-center justify-between gap-2 hover:border-sky-500 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#071934] dark:text-white truncate">
                          {f.label || `ملف ${code}`}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-300" dir="ltr">
                          {code} · {Number(f.docs_count || 0)} مستند
                        </div>
                      </div>
                      <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Folders & Documents */}
      {activeTab === 'folders' && (
        <div className="space-y-4">
          {filesList.length > 1 && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-3 shadow-sm flex items-center gap-2 overflow-x-auto">
              {filesList.map((f) => {
                const code = `${f.file_number}${f.file_sub ? `/${f.file_sub}` : ''}`;
                const active = selectedFileId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setSelectedFileId(f.id);
                      setCurrentFolderId(null);
                    }}
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 dark:bg-[#102548] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {f.label || `ملف ${code}`} ({code})
                  </button>
                );
              })}
            </div>
          )}

          {/* Breadcrumb navigation */}
          <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 px-4 py-3 shadow-sm flex items-center flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setCurrentFolderId(null)}
              className={`min-h-[36px] px-2.5 rounded-lg font-bold cursor-pointer ${
                currentFolderId === null
                  ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              المجلدات الرئيسية
            </button>
            {breadcrumbs.map((b, idx) => (
              <React.Fragment key={b.id}>
                <span className="text-slate-400">/</span>
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(b.id)}
                  className={`min-h-[36px] px-2.5 rounded-lg font-bold cursor-pointer ${
                    idx === breadcrumbs.length - 1
                      ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {b.folder_name}
                </button>
              </React.Fragment>
            ))}
          </div>

          {actionNotice && (
            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 px-4 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200">
              {actionNotice}
            </div>
          )}

          {foldersLoading ? (
            <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500">
              جاري تحميل المجلدات...
            </div>
          ) : (
            <>
              {/* Subfolders Grid */}
              {visibleFolders.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {visibleFolders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setCurrentFolderId(folder.id)}
                      className="min-h-[60px] text-right rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 shadow-sm hover:border-sky-500 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Folder className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#071934] dark:text-white truncate">
                            {folder.folder_name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                            {Number(folder.docs_count || 0)} مستند
                            {Number(folder.subfolders_count || 0) > 0
                              ? ` · ${folder.subfolders_count} مجلد فرعي`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {/* Documents inside selected folder */}
              {currentFolder && (
                <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#071934] dark:text-white">
                      مستندات مجلد: {currentFolder.folder_name}
                    </h3>
                    <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      {documents.length} ملف
                    </span>
                  </div>

                  {docsLoading ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      جاري تحميل المستندات...
                    </div>
                  ) : documents.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      لا توجد مستندات داخل هذا المجلد حالياً.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-sky-900/40">
                      {documents.map((doc) => {
                        const meta = detectDocType(doc.file_path);
                        const busy = actionBusyId === doc.id;
                        return (
                          <div
                            key={doc.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDoc(doc, client.client_name)}
                              className="min-w-0 flex-1 text-right flex items-center gap-3 group cursor-pointer"
                            >
                              <span className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0 text-[11px] font-extrabold font-mono-num">
                                {meta.badgeLabel}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-[#071934] dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 truncate">
                                  {doc.doc_title}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num flex items-center flex-wrap gap-x-2">
                                  <span>{extractFileName(doc.file_path)}</span>
                                  {doc.doc_date && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span dir="ltr">{doc.doc_date}</span>
                                    </>
                                  )}
                                  {doc.doc_year && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{doc.doc_year}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => onOpenDoc(doc, client.client_name)}
                                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>عرض</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleQuickShare(doc)}
                                aria-label={`مشاركة ${doc.doc_title}`}
                                className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                                <span>مشاركة</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleQuickDownload(doc)}
                                aria-label={`تنزيل ${doc.doc_title}`}
                                className="min-h-[42px] min-w-[42px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#102548] border border-slate-200 dark:border-sky-800/70 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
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
              )}

              {visibleFolders.length === 0 && !currentFolder && (
                <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500 dark:text-slate-300">
                  لا توجد مجلدات مسجلة لهذا الملف حتى الآن.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 3: Portals (Read-Only with Show/Hide & Copy) */}
      {activeTab === 'portals' && (
        <div className="space-y-3">
          {portalsLoading && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500">
              جاري تحميل بيانات المنظومة الإلكترونية...
            </div>
          )}
          {portalsError && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {portalsError}
            </div>
          )}
          {!portalsLoading && !portalsError && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {PORTAL_DEFS.map((def) => {
                const entry = portals.find((p) => p.portal_key === def.key);
                const pwKey = `${def.key}_pw`;
                const gmKey = `${def.key}_gm`;
                return (
                  <div
                    key={def.key}
                    className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-3"
                  >
                    <h3 className="text-sm font-extrabold text-[#071934] dark:text-white border-b border-slate-100 dark:border-sky-900/40 pb-2.5">
                      {def.label}
                    </h3>

                    {!entry ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                        لا توجد بيانات مسجلة لهذه المنظومة.
                      </p>
                    ) : (
                      <div className="space-y-2.5 text-xs">
                        <SecretRow
                          label="اسم المستخدم / الكود"
                          value={entry.portal_user}
                          secret={false}
                          revealed
                          copied={copiedKey === `${def.key}_u`}
                          onCopy={() => void handleCopy(`${def.key}_u`, entry.portal_user)}
                        />
                        <SecretRow
                          label="كلمة المرور"
                          value={entry.portal_password}
                          secret
                          revealed={Boolean(visibleSecrets[pwKey])}
                          onToggleReveal={() =>
                            setVisibleSecrets((s) => ({ ...s, [pwKey]: !s[pwKey] }))
                          }
                          copied={copiedKey === pwKey}
                          onCopy={() => void handleCopy(pwKey, entry.portal_password)}
                        />
                        {entry.gmail_email && (
                          <SecretRow
                            label="البريد المرتبط (Gmail)"
                            value={entry.gmail_email}
                            secret={false}
                            revealed
                            copied={copiedKey === `${def.key}_ge`}
                            onCopy={() => void handleCopy(`${def.key}_ge`, entry.gmail_email)}
                          />
                        )}
                        {entry.gmail_password && (
                          <SecretRow
                            label="كلمة مرور البريد"
                            value={entry.gmail_password}
                            secret
                            revealed={Boolean(visibleSecrets[gmKey])}
                            onToggleReveal={() =>
                              setVisibleSecrets((s) => ({ ...s, [gmKey]: !s[gmKey] }))
                            }
                            copied={copiedKey === gmKey}
                            onCopy={() => void handleCopy(gmKey, entry.gmail_password)}
                          />
                        )}
                        {entry.notes && (
                          <div className="rounded-xl bg-slate-50 dark:bg-[#102548] p-2.5 text-slate-600 dark:text-slate-300 leading-relaxed">
                            {entry.notes}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: 5-Category Reports (Read-Only) */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {REPORT_CATEGORIES.map((cat) => {
              const sum = reportsSummary[cat.key];
              const active = selectedReportCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedReportCategory(cat.key)}
                  className={`min-h-[68px] text-right rounded-2xl border p-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0b2247] dark:bg-sky-600 border-[#0b2247] dark:border-sky-600 text-white shadow-sm'
                      : 'bg-white dark:bg-[#0d1f3d] border-slate-200 dark:border-sky-900/50 text-[#071934] dark:text-white hover:border-sky-500'
                  }`}
                >
                  <div className="text-xs font-extrabold">{cat.label}</div>
                  <div
                    className={`text-[11px] font-mono-num mt-1 ${
                      active ? 'text-sky-200' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {Number(sum?.count || 0)} تقرير
                  </div>
                </button>
              );
            })}
          </div>

          {reportsLoading && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500">
              جاري تحميل التقارير...
            </div>
          )}

          {reportsError && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {reportsError}
            </div>
          )}

          {!reportsLoading && !reportsError && (
            <div className="space-y-3">
              {filteredReports.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-8 text-center text-sm text-slate-500 dark:text-slate-300">
                  لا توجد تقارير مسجلة في هذا التصنيف.
                </div>
              ) : (
                filteredReports.map((rep) => (
                  <article
                    key={rep.id}
                    className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#071934] dark:text-white">
                        {rep.report_title}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        {rep.updated_by || rep.created_by} ·{' '}
                        {String(rep.updated_at || rep.created_at).slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {rep.report_body}
                    </p>
                  </article>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Client Reminders (Read-Only) */}
      {activeTab === 'reminders' && (
        <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-4 sm:p-5 shadow-sm">
          {remindersLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">جاري تحميل التذكيرات...</div>
          ) : reminders.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-300">
              لا توجد تذكيرات مسجلة لهذا العميل.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-sky-900/40">
              {reminders.map((rem) => (
                <div key={rem.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div
                      className={`text-sm font-bold ${
                        rem.done
                          ? 'line-through text-slate-400'
                          : 'text-[#071934] dark:text-white'
                      }`}
                    >
                      {rem.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5" dir="ltr">
                      {rem.due_date}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold ${
                      rem.done
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {rem.done ? 'مكتمل' : 'قائم'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface InfoFieldProps {
  label: string;
  value: string;
  mono?: boolean;
  canCopy?: boolean;
  copied?: boolean;
  onCopy?: () => void;
}

const InfoField: React.FC<InfoFieldProps> = ({
  label,
  value,
  mono = false,
  canCopy = false,
  copied = false,
  onCopy,
}) => (
  <div className="rounded-2xl bg-white dark:bg-[#0d1f3d] border border-slate-200 dark:border-sky-900/50 p-3.5 shadow-sm flex items-center justify-between gap-2">
    <div className="min-w-0">
      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</div>
      <div
        dir={mono ? 'ltr' : 'auto'}
        className={`text-sm font-bold text-[#071934] dark:text-white mt-0.5 break-words ${
          mono ? 'font-mono-num text-right' : ''
        }`}
      >
        {value || '—'}
      </div>
    </div>
    {canCopy && onCopy && (
      <button
        type="button"
        onClick={onCopy}
        aria-label={`نسخ ${label}`}
        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-50 dark:bg-[#102548] text-slate-500 hover:text-sky-600 shrink-0 cursor-pointer"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
      </button>
    )}
  </div>
);

interface SecretRowProps {
  label: string;
  value: string;
  secret: boolean;
  revealed: boolean;
  copied: boolean;
  onToggleReveal?: () => void;
  onCopy: () => void;
}

const SecretRow: React.FC<SecretRowProps> = ({
  label,
  value,
  secret,
  revealed,
  copied,
  onToggleReveal,
  onCopy,
}) => (
  <div className="rounded-xl bg-slate-50 dark:bg-[#102548] border border-slate-200 dark:border-sky-900/50 px-3 py-2 flex items-center justify-between gap-2">
    <div className="min-w-0 flex-1">
      <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="font-mono-num font-bold text-[#071934] dark:text-white truncate mt-0.5" dir="ltr">
        {value ? (secret && !revealed ? '••••••••' : value) : '—'}
      </div>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      {secret && onToggleReveal && value && (
        <button
          type="button"
          onClick={onToggleReveal}
          aria-label={revealed ? `إخفاء ${label}` : `إظهار ${label}`}
          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-sky-600 cursor-pointer"
        >
          {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      )}
      {value && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={`نسخ ${label}`}
          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-sky-600 cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
        </button>
      )}
    </div>
  </div>
);
