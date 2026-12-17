import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  hashPasswordPbkdf2,
  resolveArchiveCandidatePaths,
  resolveArchiveFilePath,
  signSessionToken,
  verifyClienixPassword,
  verifySessionToken,
} from './crypto.ts';

test('verifyClienixPassword matches C++ pbkdf2_sha256 format and legacy sha256', () => {
  const hash = hashPasswordPbkdf2('MySecret#2026');
  assert.ok(hash.startsWith('pbkdf2_sha256$100000$'));
  assert.equal(verifyClienixPassword('MySecret#2026', hash), true);
  assert.equal(verifyClienixPassword('WrongPass', hash), false);

  const legacySha = crypto.createHash('sha256').update('legacy123', 'utf8').digest('hex');
  assert.equal(verifyClienixPassword('legacy123', legacySha), true);
  assert.equal(verifyClienixPassword('nope', legacySha), false);
});

test('session token signing rejects tampered or expired tokens', () => {
  const token = signSessionToken({ uid: 7, username: 'mohamed', role: 'admin' }, 120);
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.uid, 7);
  assert.equal(verified.username, 'mohamed');

  const tampered = token.slice(0, -4) + 'AAAA';
  assert.equal(verifySessionToken(tampered), null);

  const expired = signSessionToken({ uid: 7, username: 'mohamed', role: 'admin' }, -10);
  assert.equal(verifySessionToken(expired), null);
});

test('resolveArchiveFilePath blocks path traversal and confines paths inside archiveDir', () => {
  const archiveDir = path.resolve('/srv/clienix/Archive');
  const dataDir = path.resolve('/srv/clienix');

  const ok1 = resolveArchiveFilePath('Archive\\571\\tax.pdf', archiveDir, dataDir);
  assert.equal(ok1, path.resolve('/srv/clienix/Archive/571/tax.pdf'));

  const ok2 = resolveArchiveFilePath('C:\\CLIENIX\\Data\\Archive\\571\\tax.pdf', archiveDir, dataDir);
  assert.equal(ok2, path.resolve('/srv/clienix/Archive/571/tax.pdf'));

  // Parent shared folder provided as archiveDir without trailing /Archive
  const parentShared = path.resolve('/srv/clienix_shared');
  const okParent = resolveArchiveCandidatePaths('Archive\\571\\tax.pdf', parentShared, '');
  assert.ok(okParent.includes(path.resolve('/srv/clienix_shared/Archive/571/tax.pdf')));
  assert.ok(okParent.includes(path.resolve('/srv/clienix_shared/571/tax.pdf')));

  // UNC shared folder path from another PC re-rooted inside configured archiveDir
  const okUnc = resolveArchiveCandidatePaths('\\\\OFFICE-PC\\SharedDocs\\571\\tax.pdf', parentShared, '');
  assert.ok(okUnc.includes(path.resolve('/srv/clienix_shared/571/tax.pdf')));

  const bad1 = resolveArchiveFilePath('../../etc/passwd', archiveDir, dataDir);
  assert.equal(bad1, null);

  const bad2 = resolveArchiveFilePath('C:\\Windows\\System32\\cmd.exe', archiveDir, dataDir);
  assert.equal(bad2, null);

  const badUnc = resolveArchiveCandidatePaths('\\\\OFFICE-PC\\Share\\..\\..\\Windows\\System32\\cmd.exe', parentShared, '');
  assert.deepEqual(badUnc, []);
});
