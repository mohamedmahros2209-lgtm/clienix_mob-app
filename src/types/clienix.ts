export interface UserViewPerms {
  can_view_phone: boolean;
  can_view_national_id: boolean;
  can_view_tax_number: boolean;
  can_view_commercial_register: boolean;
  can_view_address: boolean;
  can_view_tax_office: boolean;
  can_view_portals: boolean;
  can_view_reports: boolean;
}

export interface ClienixUser extends UserViewPerms {
  id: number;
  username: string;
  role: 'admin' | 'manager' | 'user' | string;
  client_scope: 'all' | 'selected' | string;
  is_active: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_upload: boolean;
  avatar_b64?: string;
}

export interface ClientFile {
  id: number;
  client_id: number;
  file_number: string;
  file_sub: string;
  label: string;
  is_hidden: number;
  is_primary: number;
  sort_order?: number;
  docs_count?: number;
}

export interface ClientRecord {
  id: number;
  client_name: string;
  file_number: string;
  file_sub: string;
  tax_number: string;
  commercial_register: string;
  national_id: string;
  activity: string;
  phone: string;
  contact_person: string;
  address: string;
  tax_office: string;
  legal_entity: string;
  notes: string;
  archived: number;
  is_vat: number;
  is_withholding: number;
  display_order: number;
  docs_count?: number;
  docs_total?: number;
  open_reminders?: number;
  files?: ClientFile[];
  has_restricted_files?: boolean;
  custom_fields?: Record<string, string>;
}

export interface CustomColumnDef {
  id?: number;
  field_key: string;
  label: string;
  sort_order?: number;
}

export interface FolderNode {
  id: number;
  client_id: number;
  parent_id: number | null;
  file_id: number | null;
  folder_name: string;
  created_at?: string;
  docs_count?: number;
  subfolders_count?: number;
}

export type DocPreviewKind = 'pdf' | 'image' | 'text' | 'office' | 'other';

export interface DocumentItem {
  id: number;
  client_id: number;
  client_name?: string;
  file_number?: string;
  doc_title: string;
  doc_year: string;
  doc_date: string;
  file_path: string;
  uploaded_at: string;
  folder_id: number | null;
  kind?: DocPreviewKind;
  ext?: string;
  mime?: string;
}

export interface PortalEntry {
  id?: number;
  client_id: number;
  portal_key: 'tax' | 'sab' | 'einvoice' | string;
  portal_user: string;
  portal_password: string;
  gmail_email: string;
  gmail_password: string;
  notes?: string;
  updated_at?: string;
}

export interface ClientReport {
  id: number;
  client_id: number;
  category: 'tax' | 'register' | 'chamber' | 'insurance' | 'inventory' | string;
  report_title: string;
  report_body: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

export interface ReportCategorySummary {
  count: number;
  latest_created_by?: string;
  latest_created_at?: string;
  latest_title?: string;
  latest_preview?: string;
}

export interface ReminderItem {
  id: number;
  client_id: number;
  client_name?: string;
  file_number?: string;
  title: string;
  due_date: string;
  done: number;
  created_at?: string;
}

export interface ConnectionStatus {
  mode: 'postgres' | 'demo';
  connected: boolean;
  hostLabel: string;
  port: number;
  dbname: string;
  archiveConfigured: boolean;
  envConfigured: boolean;
  lastError?: string;
}
