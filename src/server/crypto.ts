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

export function resolveArchiveFilePath(
  rawFilePath: string,
  archiveDir: string,
  dataDir?: string
): string | null {
  if (!rawFilePath || !archiveDir) return null;

  const normalizedRel = rawFilePath.replace(/\\/g, '/').trim();
  const resolvedArchive = path.resolve(archiveDir);
  const resolvedData = dataDir ? path.resolve(dataDir) : null;

  const isInside = (candidate: string, root: string): boolean => {
    const normRoot = root.endsWith(path.sep) ? root : root + path.sep;
    return candidate.startsWith(normRoot);
  };

  // Detect Windows absolute path (e.g. C:\CLIENIX\Archive\...) or POSIX absolute path
  const isWinAbs = /^[a-zA-Z]:[\\/]/.test(rawFilePath) || rawFilePath.startsWith('\\\\');
  const isPosixAbs = normalizedRel.startsWith('/');

  if (isWinAbs || isPosixAbs) {
    // Check direct containment first (same OS / same root)
    const direct = path.resolve(rawFilePath);
    if (isInside(direct, resolvedArchive) || (resolvedData && isInside(direct, resolvedData))) {
      return direct;
    }
    // If stored as an absolute desktop path containing /Archive/, re-root safely inside resolvedArchive
    const marker = '/archive/';
    const lower = normalizedRel.toLowerCase();
    const idx = lower.lastIndexOf(marker);
    if (idx !== -1) {
      const sub = normalizedRel.slice(idx + marker.length);
      const candidate = path.resolve(resolvedArchive, ...sub.split('/').filter(Boolean));
      if (isInside(candidate, resolvedArchive)) return candidate;
    }
    return null;
  }

  // Relative path: may be "Archive/client/..." or "client/..."
  const segments = normalizedRel.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0) return null;

  if (resolvedData) {
    const candidateData = path.resolve(resolvedData, ...segments);
    if (isInside(candidateData, resolvedData)) {
      return candidateData;
    }
  }

  const withoutLeadingArchive =
    segments[0].toLowerCase() === 'archive' ? segments.slice(1) : segments;
  if (withoutLeadingArchive.length === 0) return null;

  const candidateArchive = path.resolve(resolvedArchive, ...withoutLeadingArchive);
  if (!isInside(candidateArchive, resolvedArchive)) return null;
  return candidateArchive;
}
