import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ClienixUser } from './src/types/clienix.ts';
import { signSessionToken, verifySessionToken } from './src/server/crypto.ts';
import {
  demoGetClientDetails,
  demoGetDocumentFile,
  demoGetUserById,
  demoListClientReports,
  demoListClients,
  demoListFolders,
  demoListPortals,
  demoListReminders,
  demoListDocuments,
  demoSearchDocuments,
  demoVerifyUser,
} from './src/server/demo-store.ts';
import {
  applyPgConfig,
  getConnectionStatus,
  initPgFromEnv,
  isEnvPgConfigured,
  isPgConfigured,
  pgGetClientDetails,
  pgGetDocumentFile,
  pgGetUserById,
  pgListClientReports,
  pgListClients,
  pgListDocuments,
  pgListFolders,
  pgListPortals,
  pgListReminders,
  pgSearchDocuments,
  pgVerifyUser,
  testPgConnection,
  type PgRuntimeConfig,
} from './src/server/pg-service.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthedRequest extends Request {
  clxUser?: ClienixUser;
}

async function resolveAuthedUser(req: Request): Promise<ClienixUser | null> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (isPgConfigured()) {
    return pgGetUserById(payload.uid);
  }
  return demoGetUserById(payload.uid);
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const user = await resolveAuthedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'يرجى تسجيل الدخول للمتابعة.' });
      return;
    }
    req.clxUser = user;
    next();
  } catch {
    res.status(500).json({ ok: false, error: 'تعذر التحقق من الجلسة.' });
  }
}

function parsePgBody(body: Record<string, unknown>): PgRuntimeConfig | null {
  const host = String(body.host ?? '').trim();
  const port = Number.parseInt(String(body.port ?? '5432'), 10);
  const database = String(body.database ?? 'clienix').trim();
  const user = String(body.user ?? 'clienix_app').trim();
  const password = String(body.password ?? '');
  const sslmode = String(body.sslmode ?? 'prefer').trim();
  const archiveDir = String(body.archiveDir ?? '').trim();
  const dataDir = String(body.dataDir ?? '').trim();

  if (!host || host.length > 255) return null;
  if (!Number.isFinite(port) || port < 1 || port > 65535) return null;
  if (!database || !user) return null;

  return { host, port, database, user, password, sslmode, archiveDir, dataDir };
}

async function startServer() {
  await initPgFromEnv();

  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Expose-Headers', 'X-Doc-Filename, X-Doc-Kind, Content-Disposition');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Connection & Health status (non-sensitive summary only)
  app.get('/api/health', async (_req, res) => {
    const status = await getConnectionStatus();
    res.json({ ok: true, status });
  });

  // Test PostgreSQL (Tailscale / Office) connection
  app.post('/api/connection/test', async (req, res) => {
    try {
      const authed = await resolveAuthedUser(req);
      if ((isPgConfigured() || isEnvPgConfigured()) && (!authed || authed.role !== 'admin')) {
        res.status(403).json({ ok: false, error: 'تعديل أو اختبار اتصال الشبكة متاح للمدير العام فقط.' });
        return;
      }
      const cfg = parsePgBody((req.body ?? {}) as Record<string, unknown>);
      if (!cfg) {
        res.status(400).json({ ok: false, error: 'أدخل عنوان السيرفر والمنفذ واسم القاعدة والمستخدم بشكل صحيح.' });
        return;
      }
      const result = await testPgConnection(cfg);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'فشل اختبار الاتصال.',
      });
    }
  });

  // Apply runtime connection (PostgreSQL over Tailscale / Office or Demo mode)
  app.post('/api/connection/configure', async (req, res) => {
    try {
      const authed = await resolveAuthedUser(req);
      if ((isPgConfigured() || isEnvPgConfigured()) && (!authed || authed.role !== 'admin')) {
        res.status(403).json({ ok: false, error: 'تغيير إعدادات قاعدة البيانات متاح للمدير العام فقط.' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      const mode = String(body.mode ?? 'postgres');
      if (mode === 'demo') {
        if (isEnvPgConfigured()) {
          res.status(400).json({ ok: false, error: 'الخادم مرتبط عبر متغيرات البيئة بقاعدة PostgreSQL.' });
          return;
        }
        const status = await applyPgConfig(null);
        res.json({ ok: true, status });
        return;
      }
      const cfg = parsePgBody(body);
      if (!cfg) {
        res.status(400).json({ ok: false, error: 'بيانات الاتصال بقاعدة PostgreSQL غير مكتملة.' });
        return;
      }
      const test = await testPgConnection(cfg);
      if (!test.ok) {
        res.status(400).json({ ok: false, error: test.message });
        return;
      }
      const status = await applyPgConfig(cfg);
      res.json({ ok: true, status, message: test.message });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر حفظ إعدادات الاتصال.',
      });
    }
  });

  // Login using exact CLIENIX PBKDF2-SHA256 / SHA-256 user verification
  app.post('/api/auth/login', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const username = String(body.username ?? '').trim();
      const password = String(body.password ?? '');
      if (!username || !password) {
        res.status(400).json({ ok: false, error: 'أدخل اسم المستخدم وكلمة المرور.' });
        return;
      }

      const user = isPgConfigured()
        ? await pgVerifyUser(username, password)
        : demoVerifyUser(username, password);

      if (!user) {
        res.status(401).json({ ok: false, error: 'بيانات الدخول غير صحيحة أو الحساب معطّل.' });
        return;
      }

      const token = signSessionToken({
        uid: user.id,
        username: user.username,
        role: user.role,
      });

      res.json({ ok: true, token, user });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر تسجيل الدخول حالياً.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ ok: true, user: req.clxUser });
  });

  // Read-only Clients list
  app.get('/api/clients', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const archived = String(req.query.archived ?? '0') === '1';
      const data = isPgConfigured()
        ? await pgListClients(archived, user)
        : demoListClients(archived, user.username);
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر جلب قائمة العملاء.',
      });
    }
  });

  // Read-only Client details
  app.get('/api/clients/:id', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const clientId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(clientId) || clientId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف العميل غير صالح.' });
        return;
      }
      const client = isPgConfigured()
        ? await pgGetClientDetails(clientId, user)
        : demoGetClientDetails(clientId, user.username);
      if (!client) {
        res.status(404).json({ ok: false, error: 'العميل غير موجود أو غير مصرّح لك بالاطلاع عليه.' });
        return;
      }
      res.json({ ok: true, client });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر جلب بيانات العميل.',
      });
    }
  });

  // Read-only Client folders
  app.get('/api/clients/:id/folders', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const clientId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(clientId) || clientId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف العميل غير صالح.' });
        return;
      }
      const folders = isPgConfigured()
        ? await pgListFolders(clientId, user)
        : demoListFolders(clientId, user.username);
      res.json({ ok: true, folders });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر جلب المجلدات.' });
    }
  });

  // Read-only Folder documents
  app.get('/api/clients/:id/documents', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const clientId = Number.parseInt(req.params.id, 10);
      const folderId = Number.parseInt(String(req.query.folderId ?? '0'), 10) || 0;
      if (!Number.isFinite(clientId) || clientId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف العميل غير صالح.' });
        return;
      }
      const documents = isPgConfigured()
        ? await pgListDocuments(clientId, folderId, user)
        : demoListDocuments(clientId, folderId, user.username);
      res.json({ ok: true, documents });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر جلب المستندات.' });
    }
  });

  // Read-only Portals
  app.get('/api/clients/:id/portals', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const clientId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(clientId) || clientId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف العميل غير صالح.' });
        return;
      }
      const portals = isPgConfigured()
        ? await pgListPortals(clientId, user)
        : demoListPortals(clientId, user.username);
      if (portals === null) {
        res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الاطلاع على بيانات المنظومة.' });
        return;
      }
      res.json({ ok: true, portals });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر جلب بيانات المنظومة.' });
    }
  });

  // Read-only Client Reports
  app.get('/api/clients/:id/reports', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const clientId = Number.parseInt(req.params.id, 10);
      const category = String(req.query.category ?? '').trim();
      if (!Number.isFinite(clientId) || clientId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف العميل غير صالح.' });
        return;
      }
      const data = isPgConfigured()
        ? await pgListClientReports(clientId, category, user)
        : demoListClientReports(clientId, category, user.username);
      if (data === null) {
        res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الاطلاع على تقارير العميل.' });
        return;
      }
      res.json({ ok: true, ...data });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر جلب تقارير العميل.' });
    }
  });

  // Read-only Client Reminders
  app.get('/api/clients/:id/reminders', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const clientId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(clientId) || clientId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف العميل غير صالح.' });
        return;
      }
      const reminders = isPgConfigured()
        ? await pgListReminders(clientId, user)
        : demoListReminders(clientId, user.username);
      res.json({ ok: true, reminders });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر جلب المواعيد.' });
    }
  });

  // Read-only Global Document Search
  app.get('/api/documents/search', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const q = String(req.query.q ?? '').slice(0, 120);
      const results = isPgConfigured()
        ? await pgSearchDocuments(q, user)
        : demoSearchDocuments(q, user.username);
      res.json({ ok: true, results });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر البحث في المستندات.' });
    }
  });

  // Read-only File Preview / Download / Share stream
  app.get('/api/documents/:id/file', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const docId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(docId) || docId <= 0) {
        res.status(400).json({ ok: false, error: 'معرّف المستند غير صالح.' });
        return;
      }

      const fileRes = isPgConfigured()
        ? await pgGetDocumentFile(docId, user)
        : (() => {
            const d = demoGetDocumentFile(docId, user.username);
            return d
              ? { ok: true as const, ...d }
              : { ok: false as const, status: 404, error: 'المستند غير موجود.' };
          })();

      if (!fileRes.ok) {
        res.status(fileRes.status).json({ ok: false, error: fileRes.error });
        return;
      }

      const isDownload = String(req.query.download ?? '0') === '1';
      const encodedName = encodeURIComponent(fileRes.filename);
      res.setHeader('Content-Type', fileRes.mime);
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename*=UTF-8''${encodedName}`
      );
      res.setHeader('X-Doc-Filename', encodedName);
      res.setHeader('X-Doc-Kind', fileRes.kind);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(fileRes.buffer);
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر قراءة الملف.' });
    }
  });

  // Read-only Upcoming Reminders
  app.get('/api/reminders/upcoming', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.clxUser!;
      const reminders = isPgConfigured()
        ? await pgListReminders(null, user)
        : demoListReminders(null, user.username);
      res.json({ ok: true, reminders });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر جلب التنبيهات.' });
    }
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`CLIENIX Mobile View-Only Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CLIENIX server:', err);
  process.exit(1);
});
