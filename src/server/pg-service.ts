import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import type {
  ClientFile,
  ClientRecord,
  ClientReport,
  ClienixUser,
  ConnectionStatus,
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
import {
  resolveArchiveCandidatePaths,
  verifyClienixPassword,
} from './crypto.ts';

export interface PgRuntimeConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  sslmode: string;
  archiveDir: string;
  dataDir: string;
}

const RUNTIME_CONFIG_FILE = path.resolve(process.cwd(), '.clienix-runtime.json');

let activeConfig: PgRuntimeConfig | null = null;
let activePool: Pool | null = null;
let lastPgError = '';

function cleanDirInput(raw?: string): string {
  return String(raw || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function loadPgConfigFromEnv(): PgRuntimeConfig | null {
  const host = (process.env.PGHOST || '').trim();
  if (!host) return null;
  return {
    host,
    port: Number.parseInt(process.env.PGPORT || '5432', 10) || 5432,
    database: (process.env.PGDATABASE || 'clienix').trim(),
    user: (process.env.PGUSER || 'clienix_app').trim(),
    password: process.env.PGPASSWORD || '',
    sslmode: (process.env.PGSSLMODE || 'prefer').trim(),
    archiveDir: cleanDirInput(process.env.CLIENIX_ARCHIVE_DIR),
    dataDir: cleanDirInput(process.env.CLIENIX_DATA_DIR),
  };
}

async function loadSavedRuntimeConfig(): Promise<PgRuntimeConfig | null> {
  try {
    const raw = await fs.readFile(RUNTIME_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PgRuntimeConfig>;
    if (!parsed || typeof parsed.host !== 'string' || !parsed.host.trim()) return null;
    return {
      host: parsed.host.trim(),
      port: Number(parsed.port) || 5432,
      database: String(parsed.database || 'clienix').trim(),
      user: String(parsed.user || 'clienix_app').trim(),
      password: String(parsed.password || ''),
      sslmode: String(parsed.sslmode || 'prefer').trim(),
      archiveDir: cleanDirInput(parsed.archiveDir),
      dataDir: cleanDirInput(parsed.dataDir),
    };
  } catch {
    return null;
  }
}

async function persistRuntimeConfig(cfg: PgRuntimeConfig | null): Promise<void> {
  if (isEnvPgConfigured()) return;
  try {
    if (!cfg) {
      await fs.unlink(RUNTIME_CONFIG_FILE).catch(() => {});
      return;
    }
    await fs.writeFile(RUNTIME_CONFIG_FILE, JSON.stringify(cfg, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // non-fatal if filesystem is read-only
  }
}

function buildPool(cfg: PgRuntimeConfig): Pool {
  const sslOption =
    cfg.sslmode === 'require'
      ? { rejectUnauthorized: false }
      : cfg.sslmode === 'verify-full'
      ? true
      : false;

  return new Pool({
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    ssl: sslOption,
    connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 30000,
    max: 10,
  });
}

export async function initPgFromEnv(): Promise<void> {
  const envCfg = loadPgConfigFromEnv();
  const initialCfg = envCfg ?? (await loadSavedRuntimeConfig());
  if (!initialCfg) return;
  activeConfig = initialCfg;
  activePool = buildPool(initialCfg);
  try {
    await activePool.query('SELECT 1');
    lastPgError = '';
  } catch (err) {
    lastPgError = err instanceof Error ? err.message : 'تعذر الاتصال بقاعدة PostgreSQL.';
  }
}

export async function testPgConnection(cfg: PgRuntimeConfig): Promise<{
  ok: boolean;
  message: string;
  tablesCount?: number;
  clientsCount?: number;
  archiveReadable?: boolean;
}> {
  const normalizedCfg: PgRuntimeConfig = {
    ...cfg,
    archiveDir: cleanDirInput(cfg.archiveDir),
    dataDir: cleanDirInput(cfg.dataDir),
  };
  const testPool = buildPool(normalizedCfg);
  try {
    const res = await testPool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users','clients','client_files','folders','documents','client_portals','client_reports')`
    );
    const tablesCount = Number.parseInt(res.rows[0]?.cnt || '0', 10);
    if (tablesCount < 5) {
      return {
        ok: false,
        tablesCount,
        message: 'تم الاتصال بالخادم لكن جداول CLIENIX غير مكتملة في هذه القاعدة.',
      };
    }
    const cRes = await testPool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM clients');
    const clientsCount = Number.parseInt(cRes.rows[0]?.cnt || '0', 10);

    const checkDir = normalizedCfg.archiveDir || (normalizedCfg.dataDir ? path.join(normalizedCfg.dataDir, 'Archive') : '');
    let archiveReadable = false;
    if (checkDir) {
      try {
        const st = await fs.stat(checkDir);
        archiveReadable = st.isDirectory();
      } catch {
        archiveReadable = false;
      }
    }

    const archiveNote = !checkDir
      ? ' — تنبيه: لم تدخل مسار المجلد المشترك/الأرشيف بعد (لن تفتح الملفات بدونه).'
      : archiveReadable
      ? ' — المجلد المشترك/الأرشيف جاهز للقراءة.'
      : ` — تنبيه: السيرفر لا يستطيع الوصول إلى المسار (${checkDir})، تأكد من كتابته كما يظهر على جهاز السيرفر.`;

    return {
      ok: true,
      tablesCount,
      clientsCount,
      archiveReadable,
      message: `تم الاتصال بنجاح بقاعدة (${normalizedCfg.database}) — عدد العملاء: ${clientsCount}${archiveNote}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'فشل الاتصال بخادم PostgreSQL.',
    };
  } finally {
    await testPool.end().catch(() => {});
  }
}

export async function applyPgConfig(cfg: PgRuntimeConfig | null): Promise<ConnectionStatus> {
  if (activePool) {
    await activePool.end().catch(() => {});
    activePool = null;
  }
  const normalizedCfg = cfg
    ? {
        ...cfg,
        archiveDir: cleanDirInput(cfg.archiveDir),
        dataDir: cleanDirInput(cfg.dataDir),
      }
    : null;

  activeConfig = normalizedCfg;
  lastPgError = '';
  await persistRuntimeConfig(normalizedCfg);

  if (!normalizedCfg) {
    return getConnectionStatus();
  }

  activePool = buildPool(normalizedCfg);
  try {
    await activePool.query('SELECT 1');
    lastPgError = '';
  } catch (err) {
    lastPgError = err instanceof Error ? err.message : 'تعذر الاتصال بخادم PostgreSQL.';
  }
  return getConnectionStatus();
}

export function isPgConfigured(): boolean {
  return Boolean(activePool && activeConfig);
}

export function isEnvPgConfigured(): boolean {
  return Boolean((process.env.PGHOST || '').trim());
}

export async function getConnectionStatus(): Promise<ConnectionStatus> {
  if (!activePool || !activeConfig) {
    return {
      mode: 'demo',
      connected: true,
      hostLabel: 'وضع المعاينة التجريبي',
      port: 5432,
      dbname: 'demo_preview',
      archiveConfigured: true,
      envConfigured: isEnvPgConfigured(),
    };
  }

  let connected = false;
  try {
    await activePool.query('SELECT 1');
    connected = true;
    lastPgError = '';
  } catch (err) {
    connected = false;
    lastPgError = err instanceof Error ? err.message : 'انقطع الاتصال بخادم PostgreSQL.';
  }

  return {
    mode: 'postgres',
    connected,
    hostLabel: activeConfig.host,
    port: activeConfig.port,
    dbname: activeConfig.database,
    archiveConfigured: Boolean(activeConfig.archiveDir || activeConfig.dataDir),
    envConfigured: isEnvPgConfigured(),
    lastError: lastPgError || undefined,
  };
}

function requirePool(): Pool {
  if (!activePool) throw new Error('PostgreSQL pool is not configured');
  return activePool;
}

function mapUserRow(r: Record<string, unknown>): ClienixUser {
  return {
    id: Number(r.id),
    username: String(r.username),
    role: String(r.role || 'user'),
    client_scope: String(r.client_scope || 'all'),
    is_active: Number(r.is_active ?? 1) !== 0,
    can_add: Number(r.can_add ?? 0) !== 0,
    can_edit: Number(r.can_edit ?? 0) !== 0,
    can_delete: Number(r.can_delete ?? 0) !== 0,
    can_upload: Number(r.can_upload ?? 0) !== 0,
    can_view_phone: Number(r.can_view_phone ?? 1) !== 0,
    can_view_national_id: Number(r.can_view_national_id ?? 1) !== 0,
    can_view_tax_number: Number(r.can_view_tax_number ?? 1) !== 0,
    can_view_commercial_register: Number(r.can_view_commercial_register ?? 1) !== 0,
    can_view_address: Number(r.can_view_address ?? 1) !== 0,
    can_view_tax_office: Number(r.can_view_tax_office ?? 1) !== 0,
    can_view_portals: Number(r.can_view_portals ?? 1) !== 0,
    can_view_reports: Number(r.can_view_reports ?? 1) !== 0,
    avatar_b64: String(r.avatar_b64 || ''),
  };
}

export async function pgVerifyUser(username: string, password: string): Promise<ClienixUser | null> {
  const pool = requirePool();
  const res = await pool.query(
    `SELECT id, username, password_hash, role, can_add, can_edit, can_delete, can_upload, client_scope, is_active,
            COALESCE(can_view_phone, 1) AS can_view_phone,
            COALESCE(can_view_national_id, 1) AS can_view_national_id,
            COALESCE(can_view_tax_number, 1) AS can_view_tax_number,
            COALESCE(can_view_commercial_register, 1) AS can_view_commercial_register,
            COALESCE(can_view_address, 1) AS can_view_address,
            COALESCE(can_view_tax_office, 1) AS can_view_tax_office,
            COALESCE(can_view_portals, 1) AS can_view_portals,
            COALESCE(can_view_reports, 1) AS can_view_reports,
            COALESCE(avatar_b64, '') AS avatar_b64
       FROM users
      WHERE LOWER(username) = LOWER($1)
      LIMIT 1`,
    [username.trim()]
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  if (Number(row.is_active ?? 1) === 0) return null;
  if (!verifyClienixPassword(password, String(row.password_hash || ''))) return null;
  return mapUserRow(row);
}

export async function pgGetUserById(uid: number): Promise<ClienixUser | null> {
  const pool = requirePool();
  const res = await pool.query(
    `SELECT id, username, role, can_add, can_edit, can_delete, can_upload, client_scope, is_active,
            COALESCE(can_view_phone, 1) AS can_view_phone,
            COALESCE(can_view_national_id, 1) AS can_view_national_id,
            COALESCE(can_view_tax_number, 1) AS can_view_tax_number,
            COALESCE(can_view_commercial_register, 1) AS can_view_commercial_register,
            COALESCE(can_view_address, 1) AS can_view_address,
            COALESCE(can_view_tax_office, 1) AS can_view_tax_office,
            COALESCE(can_view_portals, 1) AS can_view_portals,
            COALESCE(can_view_reports, 1) AS can_view_reports,
            COALESCE(avatar_b64, '') AS avatar_b64
       FROM users
      WHERE id = $1 AND is_active = 1
      LIMIT 1`,
    [uid]
  );
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0]);
}

async function getAccessSets(user: ClienixUser): Promise<{
  restricted: boolean;
  deniedFileIds: Set<number>;
  deniedFolderIds: Set<number>;
}> {
  const pool = requirePool();
  const restricted = user.role !== 'admin' && user.client_scope === 'selected';
  const deniedFileIds = new Set<number>();
  const deniedFolderIds = new Set<number>();

  if (!restricted) {
    return { restricted: false, deniedFileIds, deniedFolderIds };
  }

  const allowedRes = await pool.query<{ file_id: number; client_id: number }>(
    `SELECT ucf.file_id, cf.client_id
       FROM user_client_files ucf
       JOIN client_files cf ON cf.id = ucf.file_id
      WHERE ucf.user_id = $1`,
    [user.id]
  );

  if (allowedRes.rows.length > 0) {
    const allowedFiles = new Set<number>(allowedRes.rows.map((r) => Number(r.file_id)));
    const limitedClients = new Set<number>(allowedRes.rows.map((r) => Number(r.client_id)));
    const allFiles = await pool.query<{ id: number; client_id: number }>('SELECT id, client_id FROM client_files');
    for (const f of allFiles.rows) {
      if (limitedClients.has(Number(f.client_id)) && !allowedFiles.has(Number(f.id))) {
        deniedFileIds.add(Number(f.id));
      }
    }
  }

  if (deniedFileIds.size > 0) {
    const primRes = await pool.query<{ id: number; client_id: number }>(
      'SELECT id, client_id FROM client_files WHERE is_primary = 1'
    );
    const primaryByClient = new Map<number, number>();
    for (const r of primRes.rows) {
      primaryByClient.set(Number(r.client_id), Number(r.id));
    }

    const folderRes = await pool.query<{
      id: number;
      client_id: number;
      parent_id: number | null;
      file_id: number | null;
    }>('SELECT id, client_id, parent_id, file_id FROM folders');

    const pending: Array<{ id: number; parent: number }> = [];
    for (const f of folderRes.rows) {
      const fid = Number(f.id);
      let fileId = Number(f.file_id || 0);
      if (fileId <= 0) {
        fileId = primaryByClient.get(Number(f.client_id)) || 0;
      }
      if (deniedFileIds.has(fileId)) {
        deniedFolderIds.add(fid);
      } else {
        pending.push({ id: fid, parent: Number(f.parent_id || 0) });
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const p of pending) {
        if (p.parent > 0 && deniedFolderIds.has(p.parent) && !deniedFolderIds.has(p.id)) {
          deniedFolderIds.add(p.id);
          changed = true;
        }
      }
    }
  }

  return { restricted, deniedFileIds, deniedFolderIds };
}

async function canActorAccessClient(user: ClienixUser, clientId: number): Promise<boolean> {
  if (user.role === 'admin' || user.client_scope !== 'selected') return true;
  const pool = requirePool();
  const res = await pool.query(
    'SELECT 1 FROM user_clients WHERE user_id = $1 AND client_id = $2 LIMIT 1',
    [user.id, clientId]
  );
  return res.rows.length > 0;
}

export async function pgListClients(archived: boolean, user: ClienixUser) {
  const pool = requirePool();
  const { restricted, deniedFileIds, deniedFolderIds } = await getAccessSets(user);

  const clientSql = restricted
    ? `SELECT c.* FROM clients c
        WHERE c.archived = $1
          AND c.id IN (SELECT client_id FROM user_clients WHERE user_id = $2)
        ORDER BY c.display_order ASC, c.id ASC`
    : `SELECT c.* FROM clients c WHERE c.archived = $1 ORDER BY c.display_order ASC, c.id ASC`;

  const clientRows = (
    await pool.query(clientSql, restricted ? [archived ? 1 : 0, user.id] : [archived ? 1 : 0])
  ).rows;

  const customCols = (
    await pool.query<CustomColumnDef>(
      'SELECT id, field_key, label, sort_order FROM custom_client_fields ORDER BY sort_order ASC, id ASC'
    )
  ).rows;

  const customVals = (
    await pool.query<{ client_id: number; field_key: string; field_value: string }>(
      'SELECT client_id, field_key, field_value FROM client_custom_values'
    )
  ).rows;

  const allFiles = (
    await pool.query<ClientFile>(
      'SELECT id, client_id, file_number, file_sub, label, is_hidden, is_primary, sort_order FROM client_files ORDER BY is_primary DESC, sort_order ASC, id ASC'
    )
  ).rows;

  const deniedFoldersArr = Array.from(deniedFolderIds);
  const docsRows = (
    await pool.query<{ client_id: number; folder_id: number | null }>(
      `SELECT client_id, folder_id FROM documents WHERE COALESCE(is_deleted, 0) = 0`
    )
  ).rows;

  const primaryDeniedClients = new Set<number>();
  if (deniedFileIds.size > 0) {
    for (const f of allFiles) {
      if (Number(f.is_primary) === 1 && deniedFileIds.has(Number(f.id))) {
        primaryDeniedClients.add(Number(f.client_id));
      }
    }
  }

  const docCountByClient = new Map<number, number>();
  for (const d of docsRows) {
    const cid = Number(d.client_id);
    const fid = d.folder_id ? Number(d.folder_id) : 0;
    if (fid > 0 && deniedFoldersArr.includes(fid)) continue;
    if (fid === 0 && primaryDeniedClients.has(cid)) continue;
    docCountByClient.set(cid, (docCountByClient.get(cid) || 0) + 1);
  }

  const remRows = (
    await pool.query<{ client_id: number; cnt: string }>(
      'SELECT client_id, COUNT(*)::text AS cnt FROM reminders WHERE done = 0 GROUP BY client_id'
    )
  ).rows;
  const remMap = new Map<number, number>(remRows.map((r) => [Number(r.client_id), Number(r.cnt)]));

  const customMap = new Map<number, Record<string, string>>();
  for (const cv of customVals) {
    const cid = Number(cv.client_id);
    const obj = customMap.get(cid) || {};
    obj[cv.field_key] = cv.field_value;
    customMap.set(cid, obj);
  }

  const filesMap = new Map<number, ClientFile[]>();
  for (const f of allFiles) {
    if (deniedFileIds.has(Number(f.id))) continue;
    const cid = Number(f.client_id);
    const arr = filesMap.get(cid) || [];
    arr.push(f);
    filesMap.set(cid, arr);
  }

  const countFor = async (archFlag: number): Promise<number> => {
    const q = restricted
      ? 'SELECT COUNT(*)::text AS cnt FROM clients WHERE archived = $1 AND id IN (SELECT client_id FROM user_clients WHERE user_id = $2)'
      : 'SELECT COUNT(*)::text AS cnt FROM clients WHERE archived = $1';
    const r = await pool.query<{ cnt: string }>(q, restricted ? [archFlag, user.id] : [archFlag]);
    return Number(r.rows[0]?.cnt || 0);
  };

  const clients: ClientRecord[] = clientRows.map((row) => {
    const cid = Number(row.id);
    const visibleFiles = filesMap.get(cid) || [];
    const base: ClientRecord = {
      id: cid,
      client_name: String(row.client_name || ''),
      file_number: String(row.file_number || ''),
      file_sub: String(row.file_sub || ''),
      tax_number: String(row.tax_number || ''),
      commercial_register: String(row.commercial_register || ''),
      national_id: String(row.national_id || ''),
      activity: String(row.activity || ''),
      phone: String(row.phone || ''),
      contact_person: String(row.contact_person || ''),
      address: String(row.address || ''),
      tax_office: String(row.tax_office || ''),
      legal_entity: String(row.legal_entity || ''),
      notes: String(row.notes || ''),
      archived: Number(row.archived || 0),
      is_vat: Number(row.is_vat || 0),
      is_withholding: Number(row.is_withholding || 0),
      display_order: Number(row.display_order || 0),
      docs_count: docCountByClient.get(cid) || 0,
      open_reminders: remMap.get(cid) || 0,
      files: visibleFiles,
      custom_fields: customMap.get(cid) || {},
      has_restricted_files: primaryDeniedClients.has(cid),
    };
    if (primaryDeniedClients.has(cid)) {
      if (visibleFiles.length > 0) {
        base.file_number = visibleFiles[0].file_number;
        base.file_sub = visibleFiles[0].file_sub;
      } else {
        base.file_number = '—';
        base.file_sub = '';
      }
    }
    return maskClientRecord(base, user);
  });

  const [active_total, archived_total] = await Promise.all([countFor(0), countFor(1)]);
  return { clients, active_total, archived_total, custom_columns: customCols };
}

export async function pgGetClientDetails(clientId: number, user: ClienixUser): Promise<ClientRecord | null> {
  if (!(await canActorAccessClient(user, clientId))) return null;
  const pool = requirePool();
  const cRes = await pool.query('SELECT * FROM clients WHERE id = $1 LIMIT 1', [clientId]);
  if (cRes.rows.length === 0) return null;
  const row = cRes.rows[0];

  const { deniedFileIds, deniedFolderIds } = await getAccessSets(user);
  const filesRes = await pool.query<ClientFile & { docs_count: string }>(
    `SELECT cf.*,
            (SELECT COUNT(*)::text FROM documents d LEFT JOIN folders fl ON fl.id = d.folder_id
              WHERE d.client_id = cf.client_id AND COALESCE(d.is_deleted, 0) = 0
                AND (COALESCE(fl.file_id, 0) = cf.id OR (cf.is_primary = 1 AND (d.folder_id IS NULL OR COALESCE(fl.file_id, 0) = 0)))
            ) AS docs_count
       FROM client_files cf
      WHERE cf.client_id = $1
      ORDER BY cf.is_primary DESC, cf.sort_order ASC, cf.id ASC`,
    [clientId]
  );

  let primaryDenied = false;
  let hasRestrictedFiles = false;
  const files: ClientFile[] = [];
  for (const f of filesRes.rows) {
    if (deniedFileIds.has(Number(f.id))) {
      hasRestrictedFiles = true;
      if (Number(f.is_primary) === 1) primaryDenied = true;
      continue;
    }
    files.push({ ...f, docs_count: Number(f.docs_count || 0) });
  }

  const cvRows = (
    await pool.query<{ field_key: string; field_value: string }>(
      'SELECT field_key, field_value FROM client_custom_values WHERE client_id = $1',
      [clientId]
    )
  ).rows;
  const custom_fields: Record<string, string> = {};
  for (const cv of cvRows) custom_fields[cv.field_key] = cv.field_value;

  const docsRows = (
    await pool.query<{ folder_id: number | null }>(
      'SELECT folder_id FROM documents WHERE client_id = $1 AND COALESCE(is_deleted, 0) = 0',
      [clientId]
    )
  ).rows;
  let docsTotal = 0;
  for (const d of docsRows) {
    const fid = d.folder_id ? Number(d.folder_id) : 0;
    if (fid > 0 && deniedFolderIds.has(fid)) continue;
    if (fid === 0 && primaryDenied) continue;
    docsTotal += 1;
  }

  const base: ClientRecord = {
    id: Number(row.id),
    client_name: String(row.client_name || ''),
    file_number: String(row.file_number || ''),
    file_sub: String(row.file_sub || ''),
    tax_number: String(row.tax_number || ''),
    commercial_register: String(row.commercial_register || ''),
    national_id: String(row.national_id || ''),
    activity: String(row.activity || ''),
    phone: String(row.phone || ''),
    contact_person: String(row.contact_person || ''),
    address: String(row.address || ''),
    tax_office: String(row.tax_office || ''),
    legal_entity: String(row.legal_entity || ''),
    notes: String(row.notes || ''),
    archived: Number(row.archived || 0),
    is_vat: Number(row.is_vat || 0),
    is_withholding: Number(row.is_withholding || 0),
    display_order: Number(row.display_order || 0),
    files,
    custom_fields,
    docs_total: docsTotal,
    has_restricted_files: hasRestrictedFiles,
  };

  if (primaryDenied) {
    if (files.length > 0) {
      base.file_number = files[0].file_number;
      base.file_sub = files[0].file_sub;
    } else {
      base.file_number = '—';
      base.file_sub = '';
    }
  }
  return maskClientRecord(base, user);
}

export async function pgListFolders(clientId: number, user: ClienixUser): Promise<FolderNode[]> {
  if (!(await canActorAccessClient(user, clientId))) return [];
  const pool = requirePool();
  const { deniedFolderIds } = await getAccessSets(user);

  const res = await pool.query<
    FolderNode & { docs_count: string; subfolders_count: string }
  >(
    `SELECT fl.*,
            (SELECT COUNT(*)::text FROM documents d WHERE d.folder_id = fl.id AND COALESCE(d.is_deleted, 0) = 0) AS docs_count,
            (SELECT COUNT(*)::text FROM folders sf WHERE sf.parent_id = fl.id) AS subfolders_count
       FROM folders fl
      WHERE fl.client_id = $1
      ORDER BY fl.id ASC`,
    [clientId]
  );

  return res.rows
    .filter((f) => !deniedFolderIds.has(Number(f.id)))
    .map((f) => ({
      ...f,
      id: Number(f.id),
      client_id: Number(f.client_id),
      parent_id: f.parent_id ? Number(f.parent_id) : null,
      file_id: f.file_id ? Number(f.file_id) : null,
      docs_count: Number(f.docs_count || 0),
      subfolders_count: Number(f.subfolders_count || 0),
    }));
}

export async function pgListDocuments(
  clientId: number,
  folderId: number,
  user: ClienixUser
): Promise<DocumentItem[]> {
  if (!(await canActorAccessClient(user, clientId))) return [];
  const { deniedFileIds, deniedFolderIds } = await getAccessSets(user);
  if (folderId > 0 && deniedFolderIds.has(folderId)) return [];

  const pool = requirePool();
  if (folderId <= 0 && deniedFileIds.size > 0) {
    const pf = await pool.query<{ id: number }>(
      'SELECT id FROM client_files WHERE client_id = $1 AND is_primary = 1 LIMIT 1',
      [clientId]
    );
    if (pf.rows.length > 0 && deniedFileIds.has(Number(pf.rows[0].id))) return [];
  }

  const sql =
    folderId > 0
      ? `SELECT id, client_id, doc_title, doc_year, COALESCE(doc_date, '') AS doc_date, file_path, uploaded_at, folder_id
           FROM documents
          WHERE client_id = $1 AND COALESCE(is_deleted, 0) = 0 AND folder_id = $2
          ORDER BY COALESCE(NULLIF(doc_date, ''), doc_year) DESC, id DESC`
      : `SELECT id, client_id, doc_title, doc_year, COALESCE(doc_date, '') AS doc_date, file_path, uploaded_at, folder_id
           FROM documents
          WHERE client_id = $1 AND COALESCE(is_deleted, 0) = 0 AND folder_id IS NULL
          ORDER BY COALESCE(NULLIF(doc_date, ''), doc_year) DESC, id DESC`;

  const res = await pool.query<DocumentItem>(sql, folderId > 0 ? [clientId, folderId] : [clientId]);
  return res.rows.map((d) => {
    const meta = detectDocType(d.file_path);
    return {
      ...d,
      id: Number(d.id),
      client_id: Number(d.client_id),
      folder_id: d.folder_id ? Number(d.folder_id) : null,
      kind: meta.kind,
      ext: meta.ext,
      mime: meta.mime,
    };
  });
}

export async function pgSearchDocuments(query: string, user: ClienixUser): Promise<DocumentItem[]> {
  const pool = requirePool();
  const { restricted, deniedFileIds, deniedFolderIds } = await getAccessSets(user);
  const rawTrim = query.trim();

  let sql = `SELECT d.id, d.client_id, c.client_name, c.file_number, d.doc_title, d.doc_year,
                    COALESCE(d.doc_date, '') AS doc_date, d.file_path, d.uploaded_at, d.folder_id,
                    COALESCE(idx.normalized_text, '') AS indexed_text
               FROM documents d
               JOIN clients c ON c.id = d.client_id
               LEFT JOIN document_text_index idx ON idx.doc_id = d.id
              WHERE COALESCE(d.is_deleted, 0) = 0 `;

  const params: unknown[] = [];
  if (rawTrim) {
    params.push(`%${rawTrim.toLowerCase()}%`);
    sql += `AND (LOWER(d.doc_title) LIKE $1 OR LOWER(d.file_path) LIKE $1 OR LOWER(c.client_name) LIKE $1 OR LOWER(COALESCE(idx.normalized_text,'')) LIKE $1) `;
  }
  if (restricted) {
    params.push(user.id);
    sql += `AND d.client_id IN (SELECT client_id FROM user_clients WHERE user_id = $${params.length}) `;
  }
  sql += 'ORDER BY d.id DESC LIMIT 200';

  const res = await pool.query<DocumentItem & { indexed_text: string }>(sql, params);

  const primDeniedClients = new Set<number>();
  if (deniedFileIds.size > 0) {
    const pfRows = await pool.query<{ id: number; client_id: number }>(
      'SELECT id, client_id FROM client_files WHERE is_primary = 1'
    );
    for (const pf of pfRows.rows) {
      if (deniedFileIds.has(Number(pf.id))) primDeniedClients.add(Number(pf.client_id));
    }
  }

  const normQuery = normalizeArabicSearch(rawTrim);

  return res.rows
    .filter((r) => {
      const fid = r.folder_id ? Number(r.folder_id) : 0;
      if (fid > 0 && deniedFolderIds.has(fid)) return false;
      if (fid === 0 && primDeniedClients.has(Number(r.client_id))) return false;
      if (!normQuery) return true;
      const hay = normalizeArabicSearch(
        `${r.doc_title} ${r.file_path} ${r.client_name || ''} ${r.indexed_text || ''}`
      );
      return hay.includes(normQuery);
    })
    .slice(0, 120)
    .map(({ indexed_text: _it, ...d }) => {
      const meta = detectDocType(d.file_path);
      return {
        ...d,
        id: Number(d.id),
        client_id: Number(d.client_id),
        folder_id: d.folder_id ? Number(d.folder_id) : null,
        kind: meta.kind,
        ext: meta.ext,
        mime: meta.mime,
      };
    });
}

export async function pgGetDocumentFile(
  docId: number,
  user: ClienixUser
): Promise<{
  ok: true;
  filename: string;
  mime: string;
  kind: string;
  buffer: Buffer;
} | {
  ok: false;
  status: number;
  error: string;
}> {
  const pool = requirePool();
  const res = await pool.query<{
    id: number;
    client_id: number;
    folder_id: number | null;
    file_path: string;
    is_deleted: number;
  }>(
    'SELECT id, client_id, folder_id, file_path, COALESCE(is_deleted, 0) AS is_deleted FROM documents WHERE id = $1 LIMIT 1',
    [docId]
  );
  if (res.rows.length === 0 || Number(res.rows[0].is_deleted) !== 0) {
    return { ok: false, status: 404, error: 'المستند غير موجود.' };
  }

  const row = res.rows[0];
  const cid = Number(row.client_id);
  if (!(await canActorAccessClient(user, cid))) {
    return { ok: false, status: 403, error: 'ليست لديك صلاحية الاطلاع على هذا المستند.' };
  }

  const { deniedFileIds, deniedFolderIds } = await getAccessSets(user);
  const fid = row.folder_id ? Number(row.folder_id) : 0;
  if (fid > 0 && deniedFolderIds.has(fid)) {
    return { ok: false, status: 403, error: 'ليست لديك صلاحية الاطلاع على هذا المجلد.' };
  }
  if (fid === 0 && deniedFileIds.size > 0) {
    const pf = await pool.query<{ id: number }>(
      'SELECT id FROM client_files WHERE client_id = $1 AND is_primary = 1 LIMIT 1',
      [cid]
    );
    if (pf.rows.length > 0 && deniedFileIds.has(Number(pf.rows[0].id))) {
      return { ok: false, status: 403, error: 'ليست لديك صلاحية الاطلاع على هذا الملف.' };
    }
  }

  const rawArchive = cleanDirInput(activeConfig?.archiveDir);
  const dataDir = cleanDirInput(activeConfig?.dataDir);
  const archiveDir = rawArchive || (dataDir ? path.join(dataDir, 'Archive') : '');
  if (!archiveDir) {
    return {
      ok: false,
      status: 503,
      error: 'مسار مجلد الأرشيف / المجلد المشترك (CLIENIX_ARCHIVE_DIR) غير مضبوط على الخادم لقراءة الملفات.',
    };
  }

  const candidates = resolveArchiveCandidatePaths(row.file_path, archiveDir, dataDir);
  if (candidates.length === 0) {
    console.warn(`[CLIENIX Archive] Blocked/unmatched path for doc #${docId}: db="${row.file_path}", archiveDir="${archiveDir}"`);
    return {
      ok: false,
      status: 403,
      error: 'مسار الملف خارج مجلد الأرشيف المصرّح به — تأكد من مطابقة مسار المجلد المشترك في الإعدادات.',
    };
  }

  let permissionDenied = false;
  for (const absPath of candidates) {
    try {
      const buffer = await fs.readFile(absPath);
      const meta = detectDocType(row.file_path);
      return {
        ok: true,
        filename: extractFileName(row.file_path),
        mime: meta.mime,
        kind: meta.kind,
        buffer,
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EACCES' || code === 'EPERM') {
        permissionDenied = true;
      }
    }
  }

  console.warn(
    `[CLIENIX Archive] File missing for doc #${docId}. db_file_path="${row.file_path}", archiveDir="${archiveDir}", dataDir="${dataDir}", tried=${JSON.stringify(candidates)}`
  );

  if (permissionDenied) {
    return {
      ok: false,
      status: 403,
      error: 'تم رفض صلاحية قراءة الملف من المجلد المشترك على السيرفر (تأكد من صلاحيات المشاركة).',
    };
  }

  return {
    ok: false,
    status: 404,
    error: 'الملف غير موجود على قرص السيرفر في المسار المضبوط — تأكد من مسار المجلد المشترك (Archive / Data) في إعدادات السيرفر أو ملف .env.',
  };
}

export async function pgListPortals(clientId: number, user: ClienixUser): Promise<PortalEntry[] | null> {
  if (!(await canActorAccessClient(user, clientId))) return [];
  if (user.role !== 'admin' && !user.can_view_portals) return null;
  const pool = requirePool();
  const res = await pool.query<PortalEntry>(
    'SELECT id, client_id, portal_key, portal_user, portal_password, gmail_email, gmail_password, notes, updated_at FROM client_portals WHERE client_id = $1 ORDER BY id ASC',
    [clientId]
  );
  return res.rows;
}

export async function pgListClientReports(
  clientId: number,
  category: string,
  user: ClienixUser
): Promise<{ reports: ClientReport[]; summary: Record<string, ReportCategorySummary> } | null> {
  if (!(await canActorAccessClient(user, clientId))) return { reports: [], summary: {} };
  if (user.role !== 'admin' && !user.can_view_reports) return null;

  const pool = requirePool();
  const allRows = (
    await pool.query<ClientReport>(
      `SELECT id, client_id, category, report_title, report_body, created_by, created_at, updated_by, updated_at
         FROM client_reports
        WHERE client_id = $1
        ORDER BY id DESC`,
      [clientId]
    )
  ).rows;

  const summary: Record<string, ReportCategorySummary> = {};
  for (const rep of allRows) {
    if (!summary[rep.category]) {
      summary[rep.category] = {
        count: 0,
        latest_created_by: rep.created_by,
        latest_created_at: rep.created_at,
        latest_title: rep.report_title,
        latest_preview: String(rep.report_body || '').slice(0, 80),
      };
    }
    summary[rep.category].count += 1;
  }

  const reports = category ? allRows.filter((r) => r.category === category) : allRows;
  return { reports, summary };
}

export async function pgListReminders(clientId: number | null, user: ClienixUser): Promise<ReminderItem[]> {
  const pool = requirePool();
  const restricted = user.role !== 'admin' && user.client_scope === 'selected';

  if (clientId) {
    if (!(await canActorAccessClient(user, clientId))) return [];
    const res = await pool.query<ReminderItem>(
      `SELECT r.id, r.client_id, c.client_name, c.file_number, r.title, r.due_date, r.done, r.created_at
         FROM reminders r
         JOIN clients c ON c.id = r.client_id
        WHERE r.client_id = $1
        ORDER BY r.done ASC, r.due_date ASC, r.id DESC`,
      [clientId]
    );
    return res.rows;
  }

  const sql = restricted
    ? `SELECT r.id, r.client_id, c.client_name, c.file_number, r.title, r.due_date, r.done, r.created_at
         FROM reminders r
         JOIN clients c ON c.id = r.client_id
        WHERE r.done = 0 AND r.client_id IN (SELECT client_id FROM user_clients WHERE user_id = $1)
        ORDER BY r.due_date ASC, r.id DESC
        LIMIT 100`
    : `SELECT r.id, r.client_id, c.client_name, c.file_number, r.title, r.due_date, r.done, r.created_at
         FROM reminders r
         JOIN clients c ON c.id = r.client_id
        WHERE r.done = 0
        ORDER BY r.due_date ASC, r.id DESC
        LIMIT 100`;

  const res = await pool.query<ReminderItem>(sql, restricted ? [user.id] : []);
  return res.rows;
}
