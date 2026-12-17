import type { ClienixUser, ClientRecord, DocPreviewKind } from '../types/clienix.ts';

export const LEGAL_ENTITIES = [
  { code: '1', label: 'فردي' },
  { code: '2', label: 'توصية بسيطة' },
  { code: '3', label: 'تضامن' },
  { code: '4', label: 'شركة واقع' },
  { code: '5', label: 'واقع ورثة' },
  { code: '6', label: 'ذات مسؤولية محدودة' },
  { code: '7', label: 'شخص واحد' },
  { code: '8', label: 'توصية بالأسهم' },
  { code: '9', label: 'مساهمة' },
] as const;

export const PORTAL_DEFS = [
  { key: 'tax', label: 'منظومة الضرائب العامة', shortLabel: 'الضرائب العامة' },
  { key: 'sab', label: 'منظومة الساب', shortLabel: 'الساب (SAP)' },
  { key: 'einvoice', label: 'منظومة الفاتورة الإلكترونية', shortLabel: 'الفاتورة الإلكترونية' },
] as const;

export const REPORT_CATEGORIES = [
  {
    key: 'tax',
    label: 'تقارير الضرائب',
    desc: 'متابعة المأمورية والفحص الضريبي والإقرارات وما تم من إجراءات',
  },
  {
    key: 'register',
    label: 'تقارير السجل',
    desc: 'تسجيل وتجديد وتعديل بيانات السجل التجاري والمتابعة',
  },
  {
    key: 'chamber',
    label: 'تقارير الغرفة',
    desc: 'شهادات واشتراكات الغرفة التجارية والمزاولة',
  },
  {
    key: 'insurance',
    label: 'تقارير التأمينات',
    desc: 'استمارات التأمينات الاجتماعية والمعاينات والموقف التأميني',
  },
  {
    key: 'inventory',
    label: 'تقارير الحصر',
    desc: 'محاضر الحصر والمعاينة الميدانية وملاحظات المندوب',
  },
] as const;

export function normalizeDigits(str: unknown): string {
  return String(str ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizeArabicSearch(str: unknown): string {
  return normalizeDigits(str)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatLegalEntityLabel(val: unknown): string {
  const clean = normalizeDigits(val).trim();
  if (!clean) return '';
  const byCode = LEGAL_ENTITIES.find((e) => e.code === clean);
  if (byCode) return byCode.label;
  const codeMatch = clean.match(/^([1-9])(?:\D|$)/);
  if (codeMatch) {
    const found = LEGAL_ENTITIES.find((e) => e.code === codeMatch[1]);
    if (found) return found.label;
  }
  const byLabel = LEGAL_ENTITIES.find((e) => e.label === clean);
  return byLabel ? byLabel.label : clean;
}

export function canViewField(
  user: Pick<
    ClienixUser,
    | 'role'
    | 'can_view_phone'
    | 'can_view_national_id'
    | 'can_view_tax_number'
    | 'can_view_commercial_register'
    | 'can_view_address'
    | 'can_view_tax_office'
    | 'can_view_portals'
    | 'can_view_reports'
  > | null,
  fieldKey:
    | 'phone'
    | 'national_id'
    | 'tax_number'
    | 'commercial_register'
    | 'address'
    | 'tax_office'
    | 'portals'
    | 'reports'
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const key = `can_view_${fieldKey}` as const;
  return Boolean(user[key]);
}

export function maskClientRecord(client: ClientRecord, user: ClienixUser | null): ClientRecord {
  if (!user || user.role === 'admin') return client;
  return {
    ...client,
    phone: user.can_view_phone ? client.phone : 'محجوب',
    national_id: user.can_view_national_id ? client.national_id : 'محجوب',
    tax_number: user.can_view_tax_number ? client.tax_number : 'محجوب',
    commercial_register: user.can_view_commercial_register ? client.commercial_register : 'محجوب',
    address: user.can_view_address ? client.address : 'محجوب',
    tax_office: user.can_view_tax_office ? client.tax_office : 'محجوب',
  };
}

export function detectDocType(filePath: string): {
  ext: string;
  kind: DocPreviewKind;
  mime: string;
  badgeLabel: string;
} {
  const clean = String(filePath || '').split(/[?#]/)[0];
  const lastDot = clean.lastIndexOf('.');
  const ext = lastDot >= 0 ? clean.slice(lastDot).toLowerCase() : '';

  if (ext === '.pdf') {
    return { ext, kind: 'pdf', mime: 'application/pdf', badgeLabel: 'PDF' };
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return { ext, kind: 'image', mime: 'image/jpeg', badgeLabel: 'JPG' };
  }
  if (ext === '.png') {
    return { ext, kind: 'image', mime: 'image/png', badgeLabel: 'PNG' };
  }
  if (ext === '.webp') {
    return { ext, kind: 'image', mime: 'image/webp', badgeLabel: 'WEBP' };
  }
  if (ext === '.gif') {
    return { ext, kind: 'image', mime: 'image/gif', badgeLabel: 'GIF' };
  }
  if (ext === '.svg') {
    return { ext, kind: 'image', mime: 'image/svg+xml', badgeLabel: 'SVG' };
  }
  if (ext === '.bmp') {
    return { ext, kind: 'image', mime: 'image/bmp', badgeLabel: 'BMP' };
  }
  if (ext === '.txt' || ext === '.csv' || ext === '.log' || ext === '.json' || ext === '.xml') {
    return {
      ext,
      kind: 'text',
      mime: ext === '.csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
      badgeLabel: ext.slice(1).toUpperCase(),
    };
  }
  if (ext === '.xlsx' || ext === '.xls' || ext === '.xlsm' || ext === '.xlsb') {
    return {
      ext,
      kind: 'office',
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      badgeLabel: 'XLSX',
    };
  }
  if (ext === '.docx' || ext === '.doc' || ext === '.docm' || ext === '.rtf') {
    return {
      ext,
      kind: 'office',
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      badgeLabel: 'DOCX',
    };
  }
  return {
    ext: ext || '.bin',
    kind: 'other',
    mime: 'application/octet-stream',
    badgeLabel: ext ? ext.slice(1).toUpperCase().slice(0, 5) : 'FILE',
  };
}

export function extractFileName(filePath: string): string {
  const parts = String(filePath || '').split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : 'document';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}
