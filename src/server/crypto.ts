import crypto from 'node:crypto';
import path from 'node:path';

export interface SessionPayload {
  uid: number;
  username: string;
  role: string;
  exp: number;
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SECRET;
}

export function hashPasswordPbkdf2(password: string): string {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const dk = crypto.pbkdf2Sync(
    Buffer.from(password, 'utf8'),
    Buffer.from(saltHex, 'hex'),
    100000,
    32,
    'sha256'
  );
  return `pbkdf2_sha256$100000$${saltHex}$${dk.toString('hex')}`;
}

export function verifyClienixPassword(password: string, storedHash: string): boolean {
  if (!storedHash || typeof password !== 'string') return false;
  const prefix = 'pbkdf2_sha256$';
  if (storedHash.startsWith(prefix)) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number.parseInt(parts[1], 10);
    const saltHex = parts[2];
    const expectedHex = parts[3];
    if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 2_000_000) return false;
    if (!/^[0-9a-fA-F]+$/.test(saltHex) || !/^[0-9a-fA-F]+$/.test(expectedHex)) return false;

    const dk = crypto.pbkdf2Sync(
      Buffer.from(password, 'utf8'),
      Buffer.from(saltHex, 'hex'),
      iterations,
      32,
      'sha256'
    );
    const actualBuf = Buffer.from(dk.toString('hex'), 'utf8');
    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  }

  // Legacy SHA-256 hex compatibility from desktop crypto.hpp
  if (/^[0-9a-fA-F]{64}$/.test(storedHash)) {
    const sha = crypto.createHash('sha256').update(password, 'utf8').digest('hex');
    const a = Buffer.from(sha, 'utf8');
    const b = Buffer.from(storedHash.toLowerCase(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  return false;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.uid !== 'number' || typeof parsed.username !== 'string') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isWindowsLikePath(p: string): boolean {
  return process.platform === 'win32' || /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('\\\\') || p.startsWith('//');
}

function normalizePathForCompare(p: string): string {
  const normalized = path.normalize(p).replace(/[\\/]+$/, '');
  return isWindowsLikePath(p) ? normalized.toLowerCase() : normalized;
}

function isInsideRoot(candidate: string, root: string): boolean {
  const c = normalizePathForCompare(candidate);
  const r = normalizePathForCompare(root);
  if (!r) return false;
  const sep = isWindowsLikePath(root) ? (c.includes('\\') ? '\\' : '/') : path.sep;
  const normRoot = r.endsWith('\\') || r.endsWith('/') ? r : `${r}${sep}`;
  const cSlash = c.replace(/\\/g, '/');
  const rSlash = normRoot.replace(/\\/g, '/');
  return cSlash.startsWith(rSlash);
}

export function resolveArchiveCandidatePaths(
  rawFilePath: string,
  archiveDir: string,
  dataDir?: string
): string[] {
  if (!rawFilePath || !archiveDir) return [];

  const normalizedRel = rawFilePath.replace(/\\/g, '/').trim();
  if (!normalizedRel) return [];

  const resolvedArchive = path.resolve(archiveDir);
  const resolvedData = dataDir ? path.resolve(dataDir) : null;
  const nestedArchive =
    path.basename(resolvedArchive).toLowerCase() === 'archive'
      ? null
      : path.resolve(resolvedArchive, 'Archive');

  const candidates: string[] = [];
  const pushIfSafe = (candidate: string, allowedRoot: string) => {
    if (isInsideRoot(candidate, allowedRoot) && !candidates.includes(candidate)) {
      candidates.push(candidate);
    }
  };

  // Detect Windows absolute path (e.g. C:\CLIENIX\Archive\... or \\SERVER\Share\...) or POSIX absolute path
  const isWinDriveAbs = /^[a-zA-Z]:[\\/]/.test(rawFilePath);
  const isUncAbs = rawFilePath.startsWith('\\\\') || normalizedRel.startsWith('//');
  const isPosixAbs = !isUncAbs && normalizedRel.startsWith('/');

  if (isWinDriveAbs || isUncAbs || isPosixAbs) {
    // 1. Direct path if it already lives inside configured archiveDir or dataDir
    const direct = path.resolve(rawFilePath);
    pushIfSafe(direct, resolvedArchive);
    if (resolvedData) pushIfSafe(direct, resolvedData);

    // 2. Re-root ".../Archive/<subpath>" cleanly inside resolvedArchive (and nestedArchive if parent was given)
    const marker = '/archive/';
    const lower = normalizedRel.toLowerCase();
    const idx = lower.lastIndexOf(marker);
    if (idx !== -1) {
      const subParts = normalizedRel.slice(idx + marker.length).split('/').filter(Boolean);
      if (subParts.length > 0 && !subParts.includes('..')) {
        pushIfSafe(path.resolve(resolvedArchive, ...subParts), resolvedArchive);
        if (nestedArchive) {
          pushIfSafe(path.resolve(nestedArchive, ...subParts), resolvedArchive);
        }
      }
    }

    // 3. UNC share path from another PC (e.g. \\SERVER\ShareName\Client\...) -> strip //server/share and re-root inside resolvedArchive
    if (isUncAbs) {
      const uncParts = normalizedRel.replace(/^\/+/, '').split('/').filter(Boolean);
      if (uncParts.length >= 3 && !uncParts.includes('..')) {
        const afterShare = uncParts.slice(2);
        pushIfSafe(path.resolve(resolvedArchive, ...afterShare), resolvedArchive);
        if (afterShare[0].toLowerCase() === 'archive' && afterShare.length > 1) {
          pushIfSafe(path.resolve(resolvedArchive, ...afterShare.slice(1)), resolvedArchive);
        }
        if (nestedArchive) {
          pushIfSafe(path.resolve(nestedArchive, ...afterShare), resolvedArchive);
        }
      }
    }

    return candidates;
  }

  // Relative path: may be "Archive/client/..." or "client/..."
  const segments = normalizedRel.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0 || segments.includes('..')) return [];

  if (resolvedData) {
    pushIfSafe(path.resolve(resolvedData, ...segments), resolvedData);
  }

  if (segments[0].toLowerCase() === 'archive') {
    const withoutArchive = segments.slice(1);
    if (withoutArchive.length > 0) {
      // Standard case: CLIENIX_ARCHIVE_DIR points to ...\Archive
      pushIfSafe(path.resolve(resolvedArchive, ...withoutArchive), resolvedArchive);
    }
    // Parent folder case: user entered parent shared folder (without \Archive) into CLIENIX_ARCHIVE_DIR
    pushIfSafe(path.resolve(resolvedArchive, ...segments), resolvedArchive);
  } else {
    pushIfSafe(path.resolve(resolvedArchive, ...segments), resolvedArchive);
    if (nestedArchive) {
      pushIfSafe(path.resolve(nestedArchive, ...segments), resolvedArchive);
    }
  }

  return candidates;
}

export function resolveArchiveFilePath(
  rawFilePath: string,
  archiveDir: string,
  dataDir?: string
): string | null {
  const candidates = resolveArchiveCandidatePaths(rawFilePath, archiveDir, dataDir);
  return candidates.length > 0 ? candidates[0] : null;
}
