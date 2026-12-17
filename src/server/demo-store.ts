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
  detectDocType,
  extractFileName,
  maskClientRecord,
  normalizeArabicSearch,
} from '../lib/clienix-core.ts';
import { hashPasswordPbkdf2, verifyClienixPassword } from './crypto.ts';

interface InternalDemoUser extends ClienixUser {
  password_hash: string;
  allowedClientIds?: number[];
}

function buildValidSamplePdf(title: string, lines: string[]): Buffer {
  const escapedLines = lines
    .map((ln, idx) => {
      const safe = ln.replace(/[()\\]/g, (c) => `\\${c}`);
      return `BT /F1 13 Tf 50 ${720 - idx * 24} Td (${safe}) Tj ET`;
    })
    .join('\n');
  const safeTitle = title.replace(/[()\\]/g, (c) => `\\${c}`);
  const contentStream = `BT /F1 18 Tf 50 765 Td (${safeTitle}) Tj ET\n${escapedLines}\n`;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }
  const xrefStart = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, 'utf8');
}

function buildSampleSvgImage(label: string, code: string): Buffer {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="580" viewBox="0 0 900 580">
  <rect width="900" height="580" fill="#f8fbff" />
  <rect x="28" y="28" width="844" height="524" rx="22" fill="#ffffff" stroke="#0284c7" stroke-width="3" />
  <rect x="28" y="28" width="844" height="96" rx="22" fill="#0b2247" />
  <text x="450" y="88" font-family="sans-serif" font-size="30" font-weight="bold" fill="#ffffff" text-anchor="middle">${label}</text>
  <text x="450" y="220" font-family="sans-serif" font-size="24" fill="#071934" text-anchor="middle">Egyptian Tax Authority - Preview Document</text>
  <text x="450" y="290" font-family="monospace" font-size="36" font-weight="bold" fill="#0284c7" text-anchor="middle">${code}</text>
  <rect x="180" y="350" width="540" height="120" rx="14" fill="#eef4fb" stroke="#c5dcf3" />
  <text x="450" y="405" font-family="sans-serif" font-size="20" fill="#334155" text-anchor="middle">CLIENIX Mobile Read-Only Preview Sample</text>
  <text x="450" y="440" font-family="sans-serif" font-size="18" fill="#64748b" text-anchor="middle">Ready for Download &amp; WhatsApp Share</text>
</svg>`;
  return Buffer.from(svg, 'utf8');
}

const DEMO_USERS: InternalDemoUser[] = [
  {
    id: 1,
    username: 'admin',
    password_hash: hashPasswordPbkdf2('123456'),
    role: 'admin',
    client_scope: 'all',
    is_active: true,
    can_add: true,
    can_edit: true,
    can_delete: true,
    can_upload: true,
    can_view_phone: true,
    can_view_national_id: true,
    can_view_tax_number: true,
    can_view_commercial_register: true,
    can_view_address: true,
    can_view_tax_office: true,
    can_view_portals: true,
    can_view_reports: true,
  },
  {
    id: 2,
    username: 'accountant',
    password_hash: hashPasswordPbkdf2('123456'),
    role: 'user',
    client_scope: 'selected',
    is_active: true,
    can_add: false,
    can_edit: false,
    can_delete: false,
    can_upload: false,
    can_view_phone: true,
    can_view_national_id: false,
    can_view_tax_number: true,
    can_view_commercial_register: true,
    can_view_address: true,
    can_view_tax_office: true,
    can_view_portals: false,
    can_view_reports: true,
    allowedClientIds: [1, 2],
  },
];

const DEMO_CUSTOM_COLUMNS: CustomColumnDef[] = [
  { id: 1, field_key: 'auditor_name', label: 'المحاسب المسؤول', sort_order: 1 },
];

const DEMO_CLIENTS: ClientRecord[] = [
  {
    id: 1,
    client_name: 'شركة النور للتجارة والتوريدات',
    file_number: '571',
    file_sub: '1',
    tax_number: '312-445-890',
    commercial_register: '98412',
    national_id: '28405120102341',
    activity: 'تجارة وتوريدات عامة',
    phone: '01012345678',
    contact_person: 'أ. محمود عبد الرحمن',
    address: '14 شارع التحرير، الدقي، الجيزة',
    tax_office: 'مأمورية ضرائب الدقي',
    legal_entity: 'ذات مسؤولية محدودة',
    notes: 'ملف منتظم في تقديم الإقرارات الشهرية.',
    archived: 0,
    is_vat: 1,
    is_withholding: 1,
    display_order: 1,
    custom_fields: { auditor_name: 'أ. كريم حسن' },
  },
  {
    id: 2,
    client_name: 'مؤسسة الدلتا للمقاولات الحديثة',
    file_number: '612',
    file_sub: '',
    tax_number: '409-118-224',
    commercial_register: '45201',
    national_id: '27911031200894',
    activity: 'مقاولات وإنشاءات معمارية',
    phone: '01122334455',
    contact_person: 'م. طارق السعيد',
    address: '28 شارع عباس العقاد، مدينة نصر، القاهرة',
    tax_office: 'مأمورية ضرائب مدينة نصر أول',
    legal_entity: 'فردي',
    notes: 'يخضع لخصم وتحصيل تحت حساب الضريبة.',
    archived: 0,
    is_vat: 1,
    is_withholding: 1,
    display_order: 2,
    custom_fields: { auditor_name: 'أ. سلمى عادل' },
  },
  {
    id: 3,
    client_name: 'شركة الرواد للاستيراد والتصدير',
    file_number: '488',
    file_sub: '2',
    tax_number: '551-770-319',
    commercial_register: '77109',
    national_id: '29001150104412',
    activity: 'استيراد قطع غيار ومعدات',
    phone: '01288990011',
    contact_person: 'أ. هاني فوزي',
    address: '5 شارع فؤاد، محطة الرمل، الإسكندرية',
    tax_office: 'مأمورية ضرائب الشركات المساهمة',
    legal_entity: 'مساهمة',
    notes: 'مراجعة شهادة القيمة المضافة ربع سنويًا.',
    archived: 0,
    is_vat: 1,
    is_withholding: 0,
    display_order: 3,
    custom_fields: { auditor_name: 'أ. كريم حسن' },
  },
  {
    id: 4,
    client_name: 'مصنع الأمل للصناعات الغذائية',
    file_number: '305',
    file_sub: '',
    tax_number: '204-882-915',
    commercial_register: '19344',
    national_id: '26808201401129',
    activity: 'تصنيع وتعبئة مواد غذائية',
    phone: '01099887766',
    contact_person: 'أ. حسام مصطفى',
    address: 'المنطقة الصناعية الثالثة، العاشر من رمضان',
    tax_office: 'مأمورية ضرائب العاشر من رمضان',
    legal_entity: 'تضامن',
    notes: 'ملف محفوظ للأرشيف السنوي.',
    archived: 1,
    is_vat: 1,
    is_withholding: 1,
    display_order: 4,
    custom_fields: { auditor_name: 'أ. سلمى عادل' },
  },
];

const DEMO_FILES: ClientFile[] = [
  { id: 1, client_id: 1, file_number: '571', file_sub: '1', label: 'الملف الأساسي - التجارة', is_hidden: 0, is_primary: 1, sort_order: 1 },
  { id: 2, client_id: 1, file_number: '571', file_sub: '2', label: 'فرع المعادي', is_hidden: 0, is_primary: 0, sort_order: 2 },
  { id: 3, client_id: 2, file_number: '612', file_sub: '', label: 'الملف الأساسي', is_hidden: 0, is_primary: 1, sort_order: 1 },
  { id: 4, client_id: 3, file_number: '488', file_sub: '2', label: 'الملف الأساسي', is_hidden: 0, is_primary: 1, sort_order: 1 },
  { id: 5, client_id: 4, file_number: '305', file_sub: '', label: 'الملف الأساسي', is_hidden: 0, is_primary: 1, sort_order: 1 },
];

const DEMO_FOLDERS: FolderNode[] = [
  { id: 101, client_id: 1, parent_id: null, file_id: 1, folder_name: 'البطاقة الضريبية والسجل التجاري' },
  { id: 102, client_id: 1, parent_id: null, file_id: 1, folder_name: 'الإقرارات الضريبية' },
  { id: 103, client_id: 1, parent_id: 102, file_id: 1, folder_name: 'إقرارات القيمة المضافة 2025' },
  { id: 104, client_id: 1, parent_id: null, file_id: 2, folder_name: 'تراخيص فرع المعادي' },
  { id: 201, client_id: 2, parent_id: null, file_id: 3, folder_name: 'عقود المقاولات والمستخلصات' },
  { id: 202, client_id: 2, parent_id: null, file_id: 3, folder_name: 'التأمينات الاجتماعية' },
  { id: 301, client_id: 3, parent_id: null, file_id: 4, folder_name: 'شهادات الاستيراد والبطاقة الضريبية' },
  { id: 401, client_id: 4, parent_id: null, file_id: 5, folder_name: 'أرشيف الميزانيات 2024' },
];

const DEMO_DOCS: Array<DocumentItem & { content: Buffer; indexedText?: string }> = [
  {
    id: 1001,
    client_id: 1,
    folder_id: 101,
    doc_title: 'صورة البطاقة الضريبية السارية',
    doc_year: '2025',
    doc_date: '2025-03-14',
    file_path: 'Archive/571_1/tax_card_2025.pdf',
    uploaded_at: '2025-03-15 11:20:00',
    content: buildValidSamplePdf('CLIENIX Sample Tax Card', [
      'Client: Al-Noor Trading Co.',
      'Tax Registration: 312-445-890',
      'File No: 571 / 1',
      'Tax Office: Dokki Tax Office',
      'Issue Date: 2025-03-14',
    ]),
    indexedText: 'بطاقة ضريبية شركة النور للتجارة والتوريدات 312-445-890 مأمورية الدقي',
  },
  {
    id: 1002,
    client_id: 1,
    folder_id: 101,
    doc_title: 'مستخرج السجل التجاري الحديث',
    doc_year: '2025',
    doc_date: '2025-04-02',
    file_path: 'Archive/571_1/commercial_register.svg',
    uploaded_at: '2025-04-02 14:10:00',
    content: buildSampleSvgImage('Commercial Register Extract', 'CR: 98412 | Tax: 312-445-890'),
    indexedText: 'مستخرج السجل التجاري 98412 شركة النور',
  },
  {
    id: 1003,
    client_id: 1,
    folder_id: 103,
    doc_title: 'ملخص إقرار القيمة المضافة - الربع الأول',
    doc_year: '2025',
    doc_date: '2025-04-20',
    file_path: 'Archive/571_1/vat_q1_2025.csv',
    uploaded_at: '2025-04-21 09:45:00',
    content: Buffer.from(
      '\uFEFFالشهر,المبيعات,ضريبة القيمة المضافة,المدخلات,صافي الضريبة\nيناير 2025,450000,63000,28000,35000\nفبراير 2025,520000,72800,31500,41300\nمارس 2025,610000,85400,40200,45200\n',
      'utf8'
    ),
    indexedText: 'إقرار القيمة المضافة الربع الأول 2025 مبيعات صافي الضريبة',
  },
  {
    id: 1004,
    client_id: 1,
    folder_id: 104,
    doc_title: 'ترخيص مزاولة النشاط - فرع المعادي',
    doc_year: '2025',
    doc_date: '2025-02-10',
    file_path: 'Archive/571_2/maadi_license.pdf',
    uploaded_at: '2025-02-11 10:05:00',
    content: buildValidSamplePdf('Branch License - Maadi', [
      'Client: Al-Noor Trading Co. (Maadi Branch)',
      'Sub File: 571 / 2',
      'Status: Active',
    ]),
    indexedText: 'ترخيص فرع المعادي شركة النور 571',
  },
  {
    id: 1005,
    client_id: 2,
    folder_id: 201,
    doc_title: 'عقد مقاولات مشروع التجمع الخامس',
    doc_year: '2025',
    doc_date: '2025-05-08',
    file_path: 'Archive/612/contract_new_cairo.pdf',
    uploaded_at: '2025-05-09 16:30:00',
    content: buildValidSamplePdf('Contract - Fifth Settlement', [
      'Client: Delta Modern Contracting',
      'Tax Number: 409-118-224',
      'File Number: 612',
    ]),
    indexedText: 'عقد مقاولات التجمع الخامس مؤسسة الدلتا 612',
  },
  {
    id: 1006,
    client_id: 2,
    folder_id: 202,
    doc_title: 'شهادة السداد التأميني رقم 401',
    doc_year: '2025',
    doc_date: '2025-06-01',
    file_path: 'Archive/612/insurance_cert.txt',
    uploaded_at: '2025-06-01 12:15:00',
    content: Buffer.from(
      'الهيئة القومية للتأمين الاجتماعي\nاسم المنشأة: مؤسسة الدلتا للمقاولات الحديثة\nرقم الملف: 612\nالموقف التأميني: منتظم والسداد حتى يونيو 2025\n',
      'utf8'
    ),
    indexedText: 'شهادة السداد التأميني الهيئة القومية للتأمين الاجتماعي الدلتا',
  },
  {
    id: 1007,
    client_id: 3,
    folder_id: 301,
    doc_title: 'سجل المستوردين وشهادة التسجيل',
    doc_year: '2025',
    doc_date: '2025-01-25',
    file_path: 'Archive/488_2/importers_registry.pdf',
    uploaded_at: '2025-01-26 11:00:00',
    content: buildValidSamplePdf('Importers Registry Certificate', [
      'Client: Al-Rowad Import & Export',
      'Tax Number: 551-770-319',
      'File No: 488 / 2',
    ]),
    indexedText: 'سجل المستوردين شركة الرواد للاستيراد والتصدير 488',
  },
  {
    id: 1008,
    client_id: 4,
    folder_id: 401,
    doc_title: 'ميزانية العام المالي 2024 المعتمدة',
    doc_year: '2024',
    doc_date: '2024-12-31',
    file_path: 'Archive/305/financial_statement_2024.xlsx',
    uploaded_at: '2025-03-30 15:40:00',
    content: Buffer.from('PK\x03\x04CLIENIX-DEMO-XLSX-PLACEHOLDER', 'utf8'),
    indexedText: 'ميزانية العام المالي 2024 مصنع الأمل للصناعات الغذائية',
  },
];

const DEMO_PORTALS: PortalEntry[] = [
  {
    id: 1,
    client_id: 1,
    portal_key: 'tax',
    portal_user: 'alnoor_tax_312',
    portal_password: 'TaxPortal#2025',
    gmail_email: 'alnoor.tax@example.com',
    gmail_password: 'MailPass#991',
    notes: 'بوابة الضرائب المميكنة',
    updated_at: '2025-04-01 10:00:00',
  },
  {
    id: 2,
    client_id: 1,
    portal_key: 'einvoice',
    portal_user: 'einv_312445890',
    portal_password: 'Einv#2025@Token',
    gmail_email: 'einvoice.alnoor@example.com',
    gmail_password: 'EinvMail#2025',
    notes: 'تفعيل الختم الإلكتروني حتى ديسمبر',
    updated_at: '2025-04-12 13:20:00',
  },
  {
    id: 3,
    client_id: 2,
    portal_key: 'sab',
    portal_user: 'delta_sap_612',
    portal_password: 'DeltaSab@2025',
    gmail_email: 'delta.contract@example.com',
    gmail_password: 'DeltaMail#12',
    notes: 'حساب منظومة الساب',
    updated_at: '2025-05-05 09:30:00',
  },
];

const DEMO_REPORTS: ClientReport[] = [
  {
    id: 1,
    client_id: 1,
    category: 'tax',
    report_title: 'حضور جلسة الفحص التقديري لعام 2023',
    report_body:
      'تم حضور الجلسة بمأمورية ضرائب الدقي وتقديم فواتير المشتريات والمبيعات المعتمدة، وتم تحديد جلسة استكمال بعد أسبوعين.',
    created_by: 'admin',
    created_at: '2025-05-12 13:15:00',
    updated_by: '',
    updated_at: '',
  },
  {
    id: 2,
    client_id: 1,
    category: 'register',
    report_title: 'تجديد القيد في السجل التجاري',
    report_body: 'تم استخراج مستخرج رسمي محدث بالسجل التجاري وإرفاقه داخل مجلد السجل التجاري.',
    created_by: 'accountant',
    created_at: '2025-04-02 14:30:00',
    updated_by: '',
    updated_at: '',
  },
  {
    id: 3,
    client_id: 2,
    category: 'insurance',
    report_title: 'سداد الاشتراكات الشهرية للعمالة',
    report_body: 'تم سداد الحافظة التأمينية واستخراج شهادة السداد لمستخلص التجمع الخامس.',
    created_by: 'admin',
    created_at: '2025-06-01 12:30:00',
    updated_by: '',
    updated_at: '',
  },
];

const DEMO_REMINDERS: ReminderItem[] = [
  {
    id: 1,
    client_id: 1,
    title: 'تقديم إقرار القيمة المضافة الشهري',
    due_date: '2026-12-28',
    done: 0,
    created_at: '2026-12-01 09:00:00',
  },
  {
    id: 2,
    client_id: 2,
    title: 'تجديد شهادة التأمينات الاجتماعية لمشروع التجمع',
    due_date: '2026-12-22',
    done: 0,
    created_at: '2026-12-05 11:00:00',
  },
  {
    id: 3,
    client_id: 3,
    title: 'مراجعة تجديد الختم الإلكتروني للفاتورة',
    due_date: '2027-01-10',
    done: 0,
    created_at: '2026-12-10 15:00:00',
  },
];

function stripSecret(u: InternalDemoUser): ClienixUser {
  const { password_hash: _ph, allowedClientIds: _ac, ...clean } = u;
  return clean;
}

function canUserAccessClient(user: InternalDemoUser, clientId: number): boolean {
  if (user.role === 'admin' || user.client_scope !== 'selected') return true;
  return Boolean(user.allowedClientIds?.includes(clientId));
}

export function demoVerifyUser(username: string, password: string): ClienixUser | null {
  const u = DEMO_USERS.find((x) => x.username.toLowerCase() === username.trim().toLowerCase());
  if (!u || !u.is_active) return null;
  if (!verifyClienixPassword(password, u.password_hash)) return null;
  return stripSecret(u);
}

export function demoGetUserById(uid: number): ClienixUser | null {
  const u = DEMO_USERS.find((x) => x.id === uid && x.is_active);
  return u ? stripSecret(u) : null;
}

export function demoListClients(archived: boolean, actorUsername: string) {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor) return { clients: [], active_total: 0, archived_total: 0, custom_columns: DEMO_CUSTOM_COLUMNS };

  const accessible = DEMO_CLIENTS.filter((c) => canUserAccessClient(actor, c.id));
  const active_total = accessible.filter((c) => c.archived === 0).length;
  const archived_total = accessible.filter((c) => c.archived === 1).length;

  const clients = accessible
    .filter((c) => (archived ? c.archived === 1 : c.archived === 0))
    .map((c) => {
      const files = DEMO_FILES.filter((f) => f.client_id === c.id);
      const docs_count = DEMO_DOCS.filter((d) => d.client_id === c.id).length;
      const open_reminders = DEMO_REMINDERS.filter((r) => r.client_id === c.id && r.done === 0).length;
      return maskClientRecord(
        {
          ...c,
          files,
          docs_count,
          open_reminders,
          has_restricted_files: false,
        },
        stripSecret(actor)
      );
    });

  return { clients, active_total, archived_total, custom_columns: DEMO_CUSTOM_COLUMNS };
}

export function demoGetClientDetails(clientId: number, actorUsername: string): ClientRecord | null {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor || !canUserAccessClient(actor, clientId)) return null;
  const client = DEMO_CLIENTS.find((c) => c.id === clientId);
  if (!client) return null;

  const files = DEMO_FILES.filter((f) => f.client_id === clientId).map((f) => {
    const count = DEMO_DOCS.filter((d) => {
      const fld = DEMO_FOLDERS.find((fl) => fl.id === d.folder_id);
      return d.client_id === clientId && ((fld?.file_id ?? 0) === f.id || (f.is_primary === 1 && !fld?.file_id));
    }).length;
    return { ...f, docs_count: count };
  });

  const docs_total = DEMO_DOCS.filter((d) => d.client_id === clientId).length;
  return maskClientRecord(
    {
      ...client,
      files,
      docs_count: docs_total,
      docs_total,
      has_restricted_files: false,
    },
    stripSecret(actor)
  );
}

export function demoListFolders(clientId: number, actorUsername: string): FolderNode[] {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor || !canUserAccessClient(actor, clientId)) return [];
  return DEMO_FOLDERS.filter((f) => f.client_id === clientId).map((f) => ({
    ...f,
    docs_count: DEMO_DOCS.filter((d) => d.folder_id === f.id).length,
    subfolders_count: DEMO_FOLDERS.filter((sf) => sf.parent_id === f.id).length,
  }));
}

export function demoListDocuments(clientId: number, folderId: number, actorUsername: string): DocumentItem[] {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor || !canUserAccessClient(actor, clientId)) return [];
  return DEMO_DOCS.filter((d) => d.client_id === clientId && (folderId > 0 ? d.folder_id === folderId : !d.folder_id)).map(
    ({ content: _c, indexedText: _it, ...doc }) => {
      const meta = detectDocType(doc.file_path);
      return { ...doc, kind: meta.kind, ext: meta.ext, mime: meta.mime };
    }
  );
}

export function demoSearchDocuments(query: string, actorUsername: string): DocumentItem[] {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor) return [];
  const norm = normalizeArabicSearch(query);
  return DEMO_DOCS.filter((d) => canUserAccessClient(actor, d.client_id))
    .filter((d) => {
      if (!norm) return true;
      const client = DEMO_CLIENTS.find((c) => c.id === d.client_id);
      const hay = normalizeArabicSearch(
        `${d.doc_title} ${d.file_path} ${client?.client_name ?? ''} ${client?.file_number ?? ''} ${d.indexedText ?? ''}`
      );
      return hay.includes(norm);
    })
    .map(({ content: _c, indexedText: _it, ...doc }) => {
      const client = DEMO_CLIENTS.find((c) => c.id === doc.client_id);
      const meta = detectDocType(doc.file_path);
      return {
        ...doc,
        client_name: client?.client_name ?? '',
        file_number: client?.file_number ?? '',
        kind: meta.kind,
        ext: meta.ext,
        mime: meta.mime,
      };
    });
}

export function demoGetDocumentFile(
  docId: number,
  actorUsername: string
): { filename: string; mime: string; kind: string; buffer: Buffer } | null {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor) return null;
  const doc = DEMO_DOCS.find((d) => d.id === docId);
  if (!doc || !canUserAccessClient(actor, doc.client_id)) return null;
  const meta = detectDocType(doc.file_path);
  return {
    filename: extractFileName(doc.file_path),
    mime: meta.mime,
    kind: meta.kind,
    buffer: doc.content,
  };
}

export function demoListPortals(clientId: number, actorUsername: string): PortalEntry[] | null {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor || !canUserAccessClient(actor, clientId)) return [];
  if (actor.role !== 'admin' && !actor.can_view_portals) return null;
  return DEMO_PORTALS.filter((p) => p.client_id === clientId);
}

export function demoListClientReports(
  clientId: number,
  category: string,
  actorUsername: string
): { reports: ClientReport[]; summary: Record<string, ReportCategorySummary> } | null {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor || !canUserAccessClient(actor, clientId)) return { reports: [], summary: {} };
  if (actor.role !== 'admin' && !actor.can_view_reports) return null;

  const clientReps = DEMO_REPORTS.filter((r) => r.client_id === clientId);
  const summary: Record<string, ReportCategorySummary> = {};
  for (const rep of clientReps) {
    if (!summary[rep.category]) {
      summary[rep.category] = {
        count: 0,
        latest_created_by: rep.created_by,
        latest_created_at: rep.created_at,
        latest_title: rep.report_title,
        latest_preview: rep.report_body.slice(0, 80),
      };
    }
    summary[rep.category].count += 1;
  }

  const reports = category ? clientReps.filter((r) => r.category === category) : clientReps;
  return { reports, summary };
}

export function demoListReminders(clientId: number | null, actorUsername: string): ReminderItem[] {
  const actor = DEMO_USERS.find((u) => u.username === actorUsername);
  if (!actor) return [];
  return DEMO_REMINDERS.filter((r) => canUserAccessClient(actor, r.client_id))
    .filter((r) => (clientId ? r.client_id === clientId : r.done === 0))
    .map((r) => {
      const c = DEMO_CLIENTS.find((x) => x.id === r.client_id);
      return { ...r, client_name: c?.client_name ?? '', file_number: c?.file_number ?? '' };
    });
}
