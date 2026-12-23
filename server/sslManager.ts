import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import tls from 'tls';
import https from 'https';
import net from 'net';
import os from 'os';
import { execFileSync } from 'child_process';
import forge from 'node-forge';

export const ALLOWED_SSL_EXTENSIONS = ['.crt', '.ca-bundle', '.key', '.pem', '.pfx', '.p12', '.cer', '.p7b', '.csr'] as const;

export interface GeneratedKeyRecord {
  id: string;
  domain: string;
  domains: string[];
  keyBits: 2048 | 4096;
  country: string;
  organization: string;
  organizationalUnit?: string;
  locality?: string;
  state?: string;
  keyFileName: string;
  csrFileName: string;
  publicKeySpkiSha256: string;
  createdAt: string;
  csrPem: string;
}

export interface KeyVaultRecord {
  id: string;
  spkiSha256: string;
  spkiShort: string;
  originalFileName: string;
  vaultKeyFileName: string;
  vaultCsrFileName?: string | null;
  domain?: string;
  domains?: string[];
  keyBits?: number;
  source: 'generated' | 'uploaded' | 'deleted-backup' | 'staged';
  createdAt: string;
  lastSeenAt: string;
  csrPem?: string;
}

export interface SslConfigFile {
  pfxPassword?: string;
  lastCsrPem?: string;
  lastCsrDomain?: string;
  lastCsrFileName?: string;
  lastCsrKeyFileName?: string;
  lastCsrKeyBits?: 2048 | 4096;
  lastCsrPublicKeySha256?: string;
  lastCsrCreatedAt?: string;
  generatedKeys?: GeneratedKeyRecord[];
  keyVault?: KeyVaultRecord[];
  updatedAt?: string;
}

export interface UploadedSslFileInfo {
  name: string;
  size: number;
  ext: string;
  mtime: string;
  mtimeMs: number;
  role: 'pfx' | 'key' | 'ca-bundle' | 'cert' | 'unknown';
}

export interface SslValidationReport {
  configuredDomain: string;
  activeMode: 'pfx' | 'pem' | 'incomplete' | 'none';
  canActivate: boolean;
  hasCertificate: boolean;
  hasPrivateKey: boolean;
  keyMatchesCert: boolean;
  matchedGeneratedKeyFile?: string | null;
  certPublicKeySha256?: string | null;
  caChainValid: boolean;
  caChainTrustedToRoot: boolean;
  caChainError: string | null;
  caCertCount: number;
  isSelfSigned: boolean;
  domainMatches: boolean;
  isExpired: boolean;
  notYetValid: boolean;
  daysRemaining: number;
  hasPfxPassword: boolean;
  pfxPasswordValid: boolean | null;
  pfxPasswordRequired: boolean;
  missingFiles: string[];
  validationErrors: string[];
  warnings: string[];
  uploadedFiles: UploadedSslFileInfo[];
  files: {
    certFile: boolean;
    certFileName: string | null;
    caBundleFile: boolean;
    caBundleFileName: string | null;
    privateKeyFile: boolean;
    privateKeyFileName: string | null;
    pfxFile: boolean;
    pfxFileName: string | null;
  };
  extractedDomains: string[];
  certDetails: {
    subject?: string;
    issuer?: string;
    validFrom?: string;
    validTo?: string;
    subjectAltName?: string;
    fingerprint256?: string;
    daysRemaining?: number;
    isExpired?: boolean;
    notYetValid?: boolean;
    extractedDomains?: string[];
    domainMatches?: boolean;
    error?: string;
  } | null;
  secureOptions: https.ServerOptions | null;
}

export interface SslListenerState {
  port443Active: boolean;
  port443Error: string | null;
  port8844Active: boolean;
  port8844HttpsReady: boolean;
  port8844Error: string | null;
  isHttpsActive: boolean;
  lastReloadAt: string | null;
  activeFingerprint: string | null;
}

export function getGeneratedKeysDir(certsDir: string): string {
  return path.join(certsDir, 'generated');
}

export function getSslStagingDir(certsDir: string): string {
  return path.join(certsDir, '.staging');
}

export function getSslBackupDir(certsDir: string): string {
  return path.join(certsDir, '.backup');
}

export function getDeletedBackupDir(certsDir: string): string {
  return path.join(certsDir, '.backup', 'deleted');
}

export function getKeyVaultDir(certsDir: string): string {
  return path.join(certsDir, 'vault');
}

export function getAllKeySearchDirs(certsDir: string, extraDirs: string[] = []): string[] {
  const dirs: string[] = [
    certsDir,
    getKeyVaultDir(certsDir),
    getGeneratedKeysDir(certsDir),
    getDeletedBackupDir(certsDir),
    getSslStagingDir(certsDir),
  ];
  const backupRoot = getSslBackupDir(certsDir);
  if (fs.existsSync(backupRoot)) {
    try {
      const subdirs = fs
        .readdirSync(backupRoot)
        .filter((d) => d.startsWith('backup_'))
        .sort()
        .reverse();
      for (const sd of subdirs) {
        dirs.push(path.join(backupRoot, sd));
      }
    } catch {}
  }
  for (const ex of extraDirs) {
    if (ex && !dirs.includes(ex)) dirs.push(ex);
  }
  return dirs;
}

export function ensureSecureCertsDir(certsDir: string): string {
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(certsDir, 0o700);
  } catch {
    // Ignore on Windows NTFS where POSIX chmod is a no-op
  }
  return certsDir;
}

export function chmodSecureFile(filePath: string): void {
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Ignore on Windows NTFS
  }
}

export function isAllowedSslFileName(fileName: string): boolean {
  const lower = path.basename(String(fileName || '')).toLowerCase();
  return ALLOWED_SSL_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function getSslFileExtension(fileName: string): string {
  const lower = path.basename(String(fileName || '')).toLowerCase();
  if (lower.endsWith('.ca-bundle')) return '.ca-bundle';
  return path.extname(lower);
}

export function sanitizeSslFileName(fileName: string): string {
  return path.basename(String(fileName || '')).replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getConfigPath(certsDir: string): string {
  return path.join(certsDir, '.ssl-config.json');
}

export function readSslConfig(certsDir: string): SslConfigFile {
  try {
    const p = getConfigPath(certsDir);
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed config
  }
  return {};
}

export function writeSslConfig(certsDir: string, updates: Partial<SslConfigFile>): SslConfigFile {
  ensureSecureCertsDir(certsDir);
  const current = readSslConfig(certsDir);
  const next: SslConfigFile = {
    ...current,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  const cfgPath = getConfigPath(certsDir);
  fs.writeFileSync(cfgPath, JSON.stringify(next, null, 2), { encoding: 'utf-8', mode: 0o600 });
  chmodSecureFile(cfgPath);
  return next;
}

function extractPrivateKeySpkiInfo(
  keyBufOrStr: Buffer | string,
  passphrase?: string
): { spkiDer: Buffer; spkiSha256: string; spkiShort: string; keyBits?: number } | null {
  try {
    const rawStr = Buffer.isBuffer(keyBufOrStr) ? keyBufOrStr.toString('utf-8') : String(keyBufOrStr || '');
    const blocks = splitPemBlocks(rawStr, 'PRIVATE_KEY');
    const normalizedBuf = Buffer.from(blocks.length > 0 ? blocks[0] : rawStr, 'utf-8');
    const keyObj = crypto.createPrivateKey({
      key: normalizedBuf,
      passphrase: passphrase || undefined,
    });
    const spkiDer = crypto.createPublicKey(keyObj).export({ type: 'spki', format: 'der' });
    const spkiSha256 = crypto.createHash('sha256').update(spkiDer).digest('hex');
    const keyBits = (keyObj as any)?.asymmetricKeyDetails?.modulusLength;
    return {
      spkiDer,
      spkiSha256,
      spkiShort: spkiSha256.slice(0, 12),
      keyBits: typeof keyBits === 'number' ? keyBits : undefined,
    };
  } catch {
    return null;
  }
}

export function archivePrivateKeyToVault(
  certsDir: string,
  fileName: string,
  keyBufOrStr: Buffer | string,
  options: {
    source?: KeyVaultRecord['source'];
    domain?: string;
    domains?: string[];
    keyBits?: number;
    csrPem?: string;
    passphrase?: string;
  } = {}
): KeyVaultRecord | null {
  try {
    const info = extractPrivateKeySpkiInfo(keyBufOrStr, options.passphrase);
    if (!info) return null;

    ensureSecureCertsDir(certsDir);
    const vaultDir = ensureSecureCertsDir(getKeyVaultDir(certsDir));
    const safeOrig = sanitizeSslFileName(fileName || 'server.key');
    const baseStem = safeOrig.replace(/\.key$/i, '').replace(/\.pem$/i, '') || 'server';
    const vaultKeyFileName = `${baseStem}_${info.spkiShort}.key`;
    const vaultKeyPath = path.join(vaultDir, vaultKeyFileName);

    const rawBuf = Buffer.isBuffer(keyBufOrStr) ? keyBufOrStr : Buffer.from(keyBufOrStr, 'utf-8');
    if (!fs.existsSync(vaultKeyPath)) {
      fs.writeFileSync(vaultKeyPath, rawBuf, { mode: 0o600 });
      chmodSecureFile(vaultKeyPath);
    }

    let vaultCsrFileName: string | null = null;
    if (options.csrPem && options.csrPem.includes('CERTIFICATE REQUEST')) {
      vaultCsrFileName = `${baseStem}_${info.spkiShort}.csr`;
      const vaultCsrPath = path.join(vaultDir, vaultCsrFileName);
      if (!fs.existsSync(vaultCsrPath)) {
        fs.writeFileSync(vaultCsrPath, `${options.csrPem.trim()}\n`, { encoding: 'utf-8', mode: 0o644 });
      }
    }

    const now = new Date().toISOString();
    const cfg = readSslConfig(certsDir);
    const prevList = Array.isArray(cfg.keyVault) ? cfg.keyVault : [];
    const existing = prevList.find((item) => item.spkiSha256 === info.spkiSha256);

    const updatedRecord: KeyVaultRecord = {
      id: existing?.id || `kv_${info.spkiShort}`,
      spkiSha256: info.spkiSha256,
      spkiShort: info.spkiShort,
      originalFileName: existing?.originalFileName || safeOrig,
      vaultKeyFileName: existing?.vaultKeyFileName && fs.existsSync(path.join(vaultDir, existing.vaultKeyFileName))
        ? existing.vaultKeyFileName
        : vaultKeyFileName,
      vaultCsrFileName: existing?.vaultCsrFileName || vaultCsrFileName || null,
      domain: options.domain || existing?.domain,
      domains: options.domains && options.domains.length > 0 ? options.domains : existing?.domains,
      keyBits: options.keyBits || info.keyBits || existing?.keyBits,
      source: existing?.source || options.source || 'uploaded',
      createdAt: existing?.createdAt || now,
      lastSeenAt: now,
      csrPem: options.csrPem || existing?.csrPem,
    };

    const nextList = [
      updatedRecord,
      ...prevList.filter((item) => item.spkiSha256 !== info.spkiSha256),
    ].slice(0, 40);

    writeSslConfig(certsDir, { keyVault: nextList });
    return updatedRecord;
  } catch {
    return null;
  }
}

export interface KeyVaultEntryView {
  id: string;
  spkiSha256: string;
  spkiShort: string;
  originalFileName: string;
  vaultKeyFileName: string;
  domain?: string;
  domains?: string[];
  keyBits?: number;
  source: KeyVaultRecord['source'];
  createdAt: string;
  lastSeenAt: string;
  hasCsr: boolean;
  csrPem?: string;
  matchesCurrentCert: boolean;
  isActiveInCerts: boolean;
}

export function listKeyVaultEntries(
  certsDir: string,
  activeCertSpkiSha256?: string | null
): KeyVaultEntryView[] {
  const activeSpkis = new Set<string>();
  const cfg = readSslConfig(certsDir);
  const passphrase = cfg.pfxPassword || process.env.PFX_PASSWORD || '';

  if (fs.existsSync(certsDir)) {
    try {
      for (const name of fs.readdirSync(certsDir)) {
        if (name.startsWith('.')) continue;
        const lower = name.toLowerCase();
        if (!lower.endsWith('.key') && !lower.endsWith('.pem')) continue;
        const p = path.join(certsDir, name);
        try {
          if (!fs.statSync(p).isFile()) continue;
          const raw = fs.readFileSync(p);
          const info = extractPrivateKeySpkiInfo(raw, passphrase || undefined);
          if (info) {
            activeSpkis.add(info.spkiSha256);
            // Lazily ensure any active key in certs/ is archived in certs/vault/
            const alreadyInConfig = (cfg.keyVault || []).some((k) => k.spkiSha256 === info.spkiSha256);
            if (!alreadyInConfig) {
              archivePrivateKeyToVault(certsDir, name, raw, { source: 'uploaded', passphrase: passphrase || undefined });
            }
          }
        } catch {}
      }
    } catch {}
  }

  // Also sweep certs/generated/ and certs/.backup/deleted/ into vault config if not yet indexed
  for (const extraDir of [getGeneratedKeysDir(certsDir), getDeletedBackupDir(certsDir)]) {
    if (!fs.existsSync(extraDir)) continue;
    try {
      for (const name of fs.readdirSync(extraDir)) {
        if (name.startsWith('.') || !name.toLowerCase().endsWith('.key')) continue;
        const p = path.join(extraDir, name);
        try {
          if (!fs.statSync(p).isFile()) continue;
          const raw = fs.readFileSync(p);
          const info = extractPrivateKeySpkiInfo(raw, passphrase || undefined);
          if (info) {
            const freshCfg = readSslConfig(certsDir);
            const already = (freshCfg.keyVault || []).some((k) => k.spkiSha256 === info.spkiSha256);
            if (!already) {
              archivePrivateKeyToVault(certsDir, name, raw, {
                source: extraDir.includes('generated') ? 'generated' : 'deleted-backup',
                passphrase: passphrase || undefined,
              });
            }
          }
        } catch {}
      }
    } catch {}
  }

  const latestCfg = readSslConfig(certsDir);
  const records = Array.isArray(latestCfg.keyVault) ? latestCfg.keyVault : [];
  const generatedKeys = Array.isArray(latestCfg.generatedKeys) ? latestCfg.generatedKeys : [];

  return records
    .filter((rec) => {
      // Only expose entries whose private key file actually still exists in vault or active/generated dirs
      return getAllKeySearchDirs(certsDir).some((d) => {
        if (!fs.existsSync(d)) return false;
        return (
          fs.existsSync(path.join(d, rec.vaultKeyFileName)) ||
          fs.existsSync(path.join(d, rec.originalFileName))
        );
      });
    })
    .map((rec) => {
      const matchedGen = generatedKeys.find((g) => g.publicKeySpkiSha256 === rec.spkiSha256);
      const csrPem = rec.csrPem || matchedGen?.csrPem;
      return {
        id: rec.id,
        spkiSha256: rec.spkiSha256,
        spkiShort: rec.spkiShort,
        originalFileName: rec.originalFileName,
        vaultKeyFileName: rec.vaultKeyFileName,
        domain: rec.domain || matchedGen?.domain,
        domains: rec.domains || matchedGen?.domains,
        keyBits: rec.keyBits || matchedGen?.keyBits,
        source: rec.source,
        createdAt: rec.createdAt,
        lastSeenAt: rec.lastSeenAt,
        hasCsr: Boolean(csrPem),
        csrPem,
        matchesCurrentCert: Boolean(activeCertSpkiSha256 && rec.spkiSha256 === activeCertSpkiSha256),
        isActiveInCerts: activeSpkis.has(rec.spkiSha256),
      };
    });
}

function splitPemBlocks(rawText: string, headerType: 'CERTIFICATE' | 'PRIVATE_KEY' | 'PKCS7'): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const pattern =
    headerType === 'CERTIFICATE'
      ? /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g
      : headerType === 'PKCS7'
        ? /-----BEGIN PKCS7-----[\s\S]*?-----END PKCS7-----/g
        : /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;
  const matches = normalized.match(pattern);
  return matches ? matches.map((m) => m.trim()) : [];
}

function readAsn1Length(buf: Buffer, offset: number): { length: number; headerBytes: number; indefinite: boolean } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset];
  if (first < 0x80) {
    return { length: first, headerBytes: 1, indefinite: false };
  }
  if (first === 0x80) {
    return { length: 0, headerBytes: 1, indefinite: true };
  }
  const numBytes = first & 0x7f;
  if (numBytes === 0 || numBytes > 4 || offset + 1 + numBytes > buf.length) return null;
  let len = 0;
  for (let i = 0; i < numBytes; i++) {
    len = (len << 8) | buf[offset + 1 + i];
  }
  return { length: len, headerBytes: 1 + numBytes, indefinite: false };
}

export function extractCertsFromPkcs7(rawBuf: Buffer): crypto.X509Certificate[] {
  const results: crypto.X509Certificate[] = [];
  const seenFingerprints = new Set<string>();

  const addCert = (derSlice: Buffer) => {
    try {
      const cert = new crypto.X509Certificate(derSlice);
      if (!seenFingerprints.has(cert.fingerprint256)) {
        seenFingerprints.add(cert.fingerprint256);
        results.push(cert);
      }
    } catch {
      // Not a standalone X.509 certificate
    }
  };

  let derCandidates: Buffer[] = [];
  const text = rawBuf.toString('utf-8');
  const p7Blocks = splitPemBlocks(text, 'PKCS7');
  if (p7Blocks.length > 0) {
    derCandidates = p7Blocks.map((b) =>
      Buffer.from(
        b
          .replace(/-----BEGIN PKCS7-----/g, '')
          .replace(/-----END PKCS7-----/g, '')
          .replace(/\s+/g, ''),
        'base64'
      )
    );
  } else {
    derCandidates = [rawBuf];
  }

  const walk = (buf: Buffer, start: number, end: number, depth: number) => {
    if (depth > 8 || start >= end) return;
    let pos = start;
    while (pos + 2 <= end) {
      const tag = buf[pos];
      if (tag === 0x00 && buf[pos + 1] === 0x00) {
        pos += 2;
        continue;
      }
      const lenInfo = readAsn1Length(buf, pos + 1);
      if (!lenInfo) break;
      const contentStart = pos + 1 + lenInfo.headerBytes;

      if (lenInfo.indefinite) {
        // Scan inside indefinite-length constructed containers (e.g., PKCS7 SignedData / [0])
        if ((tag & 0x20) !== 0) {
          walk(buf, contentStart, end, depth + 1);
        }
        break;
      }

      const contentEnd = contentStart + lenInfo.length;
      if (contentEnd > end || contentEnd <= pos) break;

      if (tag === 0x30) {
        // Test if this SEQUENCE is directly an X.509 Certificate
        const slice = buf.subarray(pos, contentEnd);
        const beforeCount = results.length;
        addCert(slice);
        if (results.length === beforeCount && (tag & 0x20) !== 0) {
          walk(buf, contentStart, contentEnd, depth + 1);
        }
      } else if ((tag & 0x20) !== 0) {
        walk(buf, contentStart, contentEnd, depth + 1);
      } else if (tag === 0x04 && lenInfo.length > 64) {
        // Some wrapped structures store DER inside OCTET STRING
        walk(buf, contentStart, contentEnd, depth + 1);
      }

      pos = contentEnd;
    }
  };

  for (const der of derCandidates) {
    walk(der, 0, der.length, 0);
  }

  return results;
}

function extractDomainsFromX509(x509: crypto.X509Certificate): string[] {
  const extracted: string[] = [];
  const san = x509.subjectAltName || '';
  for (const m of san.matchAll(/DNS:([a-zA-Z0-9*._-]+)/g)) {
    const val = m[1]?.toLowerCase();
    if (val && !extracted.includes(val)) extracted.push(val);
  }
  for (const m of san.matchAll(/IP Address:([0-9a-fA-F.:]+)/g)) {
    const val = m[1]?.toLowerCase();
    if (val && !extracted.includes(val)) extracted.push(val);
  }
  const cnMatch = x509.subject.match(/CN=([^\n,/]+)/i);
  if (cnMatch && cnMatch[1]) {
    const cn = cnMatch[1].trim().toLowerCase();
    if (cn && !extracted.includes(cn)) extracted.unshift(cn);
  }
  return extracted;
}

function checkDomainAgainstX509(x509: crypto.X509Certificate, rawDomain: string): boolean {
  const cleanHost = String(rawDomain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
  if (!cleanHost) return false;
  if (net.isIP(cleanHost) !== 0) {
    return x509.checkIP(cleanHost) !== undefined;
  }
  if (x509.checkHost(cleanHost) !== undefined) return true;
  // Also allow checking www-stripped match ONLY if cert explicitly covers SAN/CN via checkHost
  return false;
}

let cachedRootX509s: crypto.X509Certificate[] | null = null;
function getTrustedRootX509s(): crypto.X509Certificate[] {
  if (cachedRootX509s) return cachedRootX509s;
  const list: crypto.X509Certificate[] = [];
  for (const pem of tls.rootCertificates) {
    try {
      list.push(new crypto.X509Certificate(pem));
    } catch {
      // Ignore individual parse errors
    }
  }
  cachedRootX509s = list;
  return list;
}

function verifyAgainstTrustedRoots(cert: crypto.X509Certificate): boolean {
  const roots = getTrustedRootX509s();
  for (const root of roots) {
    try {
      if (cert.checkIssued(root) && cert.verify(root.publicKey)) {
        const rootExpiry = new Date(root.validTo).getTime();
        if (rootExpiry > Date.now()) {
          return true;
        }
      }
    } catch {
      // Continue searching roots
    }
  }
  return false;
}

function verifyCertificateChain(
  leaf: crypto.X509Certificate,
  intermediates: crypto.X509Certificate[],
  caBundleWasProvided: boolean
): {
  isSelfSigned: boolean;
  caChainValid: boolean;
  caChainTrustedToRoot: boolean;
  caChainError: string | null;
  caCertCount: number;
} {
  let isSelfSigned = false;
  try {
    isSelfSigned = leaf.subject === leaf.issuer && leaf.verify(leaf.publicKey);
  } catch {
    isSelfSigned = false;
  }

  if (isSelfSigned) {
    return {
      isSelfSigned: true,
      caChainValid: false,
      caChainTrustedToRoot: false,
      caChainError: 'الشهادة المرفوعة موقعة ذاتياً (Self-Signed) وليست صادرة من جهة موثوقة (CA).',
      caCertCount: intermediates.length,
    };
  }

  // Check if leaf is directly signed by a built-in trusted root
  if (verifyAgainstTrustedRoots(leaf)) {
    return {
      isSelfSigned: false,
      caChainValid: true,
      caChainTrustedToRoot: true,
      caChainError: null,
      caCertCount: intermediates.length,
    };
  }

  // Walk intermediate chain from leaf upwards
  const used = new Set<number>();
  let current = leaf;
  let steps = 0;
  let chainBrokenByExpiry = false;

  while (steps < 10) {
    steps += 1;
    let nextIdx = -1;
    for (let i = 0; i < intermediates.length; i++) {
      if (used.has(i)) continue;
      const candidate = intermediates[i];
      try {
        if (current.checkIssued(candidate) && current.verify(candidate.publicKey)) {
          nextIdx = i;
          break;
        }
      } catch {
        // Not issuer
      }
    }

    if (nextIdx === -1) break;
    used.add(nextIdx);
    const issuerCert = intermediates[nextIdx];
    const issuerValidTo = new Date(issuerCert.validTo).getTime();
    if (issuerValidTo < Date.now()) {
      chainBrokenByExpiry = true;
    }
    current = issuerCert;

    if (verifyAgainstTrustedRoots(current)) {
      return {
        isSelfSigned: false,
        caChainValid: !chainBrokenByExpiry,
        caChainTrustedToRoot: !chainBrokenByExpiry,
        caChainError: chainBrokenByExpiry
          ? 'إحدى شهادات السلسلة الوسيطة (.ca-bundle) منتهية الصلاحية.'
          : null,
        caCertCount: intermediates.length,
      };
    }

    // If top of bundle is a self-signed root that was included in bundle
    try {
      if (current.subject === current.issuer && current.verify(current.publicKey)) {
        const trustedInStore = verifyAgainstTrustedRoots(current);
        return {
          isSelfSigned: false,
          caChainValid: !chainBrokenByExpiry && used.size > 0,
          caChainTrustedToRoot: trustedInStore && !chainBrokenByExpiry,
          caChainError: chainBrokenByExpiry
            ? 'شهادة الجذر أو الوسيط داخل السلسلة منتهية الصلاحية.'
            : null,
          caCertCount: intermediates.length,
        };
      }
    } catch {}
  }

  if (caBundleWasProvided && intermediates.length === 0) {
    return {
      isSelfSigned: false,
      caChainValid: false,
      caChainTrustedToRoot: false,
      caChainError: 'ملف السلسلة (.ca-bundle) المرفوع فارغ أو لا يحتوي على شهادات X509 صالحة.',
      caCertCount: 0,
    };
  }

  if (caBundleWasProvided && used.size === 0) {
    return {
      isSelfSigned: false,
      caChainValid: false,
      caChainTrustedToRoot: false,
      caChainError: 'سلسلة الشهادات المرفوعة (.ca-bundle) لا تطابق جهة إصدار شهادة السيرفر.',
      caCertCount: intermediates.length,
    };
  }

  if (used.size > 0 && !chainBrokenByExpiry) {
    // Intermediate matched leaf cleanly; root might be a private/enterprise root or complete intermediate
    return {
      isSelfSigned: false,
      caChainValid: true,
      caChainTrustedToRoot: false,
      caChainError: null,
      caCertCount: intermediates.length,
    };
  }

  return {
    isSelfSigned: false,
    caChainValid: false,
    caChainTrustedToRoot: false,
    caChainError: 'سلسلة الشهادة الوسيطة (.ca-bundle) غير مكتملة — يرجى رفع ملف .ca-bundle التابع للشهادة.',
    caCertCount: intermediates.length,
  };
}

async function inspectPfxViaLoopbackTls(
  pfxBuf: Buffer,
  passphrase: string
): Promise<{
  leafRaw: Buffer;
  chainRaws: Buffer[];
}> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err?: Error, res?: { leafRaw: Buffer; chainRaws: Buffer[] }) => {
      if (settled) return;
      settled = true;
      try {
        server.close();
      } catch {}
      if (err) reject(err);
      else if (res) resolve(res);
    };

    let server: tls.Server;
    try {
      server = tls.createServer({ pfx: pfxBuf, passphrase }, (sock) => {
        sock.end();
      });
    } catch (e: any) {
      reject(e);
      return;
    }

    server.on('error', (err) => finish(err));
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        finish(new Error('Failed to bind ephemeral TLS inspector socket'));
        return;
      }

      const client = tls.connect(
        {
          host: '127.0.0.1',
          port: addr.port,
          rejectUnauthorized: false,
        },
        () => {
          try {
            const peer = client.getPeerCertificate(true);
            const leafRaw = peer?.raw;
            const chainRaws: Buffer[] = [];
            let cur: any = peer?.issuerCertificate;
            const seenFingerprints = new Set<string>();
            if (peer?.fingerprint256) seenFingerprints.add(peer.fingerprint256);
            while (cur && cur.raw && cur.fingerprint256 && !seenFingerprints.has(cur.fingerprint256)) {
              seenFingerprints.add(cur.fingerprint256);
              chainRaws.push(cur.raw);
              if (cur.issuerCertificate === cur) break;
              cur = cur.issuerCertificate;
            }
            client.end();
            if (!leafRaw) {
              finish(new Error('لم يتم العثور على شهادة صالحة داخل ملف PFX/P12'));
            } else {
              finish(undefined, { leafRaw, chainRaws });
            }
          } catch (e: any) {
            client.destroy();
            finish(e);
          }
        }
      );

      client.on('error', (err) => finish(err));
      client.setTimeout(3000, () => {
        client.destroy();
        finish(new Error('انتهت مهلة فحص ملف PFX/P12'));
      });
    });
  });
}

function classifyCertsDirectory(certsDir: string): {
  uploadedFiles: UploadedSslFileInfo[];
  certFile?: UploadedSslFileInfo;
  caBundleFile?: UploadedSslFileInfo;
  keyFile?: UploadedSslFileInfo;
  keyFiles: UploadedSslFileInfo[];
  pfxFile?: UploadedSslFileInfo;
  p7bFiles: UploadedSslFileInfo[];
} {
  const uploadedFiles: UploadedSslFileInfo[] = [];
  if (!fs.existsSync(certsDir)) {
    return { uploadedFiles, keyFiles: [], p7bFiles: [] };
  }

  const entries = fs.readdirSync(certsDir);
  for (const name of entries) {
    if (name.startsWith('.')) continue; // skip hidden files/dirs like .ssl-config.json, .staging, .backup
    const lowerCheck = name.toLowerCase();
    if (lowerCheck.endsWith('.csr')) continue; // CSR files do not participate in cert validation
    const fullPath = path.join(certsDir, name);
    try {
      const st = fs.statSync(fullPath);
      if (!st.isFile()) continue;
      const ext = getSslFileExtension(name);
      const lower = name.toLowerCase();

      let role: UploadedSslFileInfo['role'] = 'unknown';
      if (ext === '.pfx' || ext === '.p12') {
        role = 'pfx';
      } else if (ext === '.key') {
        role = 'key';
      } else if (
        ext === '.ca-bundle' ||
        ((ext === '.crt' || ext === '.pem' || ext === '.cer') &&
          (lower.includes('ca-bundle') ||
            lower.includes('ca_bundle') ||
            lower.includes('cabundle') ||
            lower.includes('chain') ||
            lower.includes('intermediate') ||
            lower.includes('rootca')) &&
          !lower.includes('fullchain'))
      ) {
        role = 'ca-bundle';
      } else if (ext === '.p7b') {
        role = 'cert';
      } else if (ext === '.crt' || ext === '.pem' || ext === '.cer') {
        try {
          const rawBuf = fs.readFileSync(fullPath);
          const content = rawBuf.toString('utf-8');
          const certBlocks = splitPemBlocks(content, 'CERTIFICATE');
          const keys = splitPemBlocks(content, 'PRIVATE_KEY');
          if (certBlocks.length === 0 && keys.length > 0) {
            role = 'key';
          } else if (certBlocks.length > 0) {
            const parsed = certBlocks
              .map((b) => {
                try {
                  return new crypto.X509Certificate(b);
                } catch {
                  return null;
                }
              })
              .filter(Boolean) as crypto.X509Certificate[];
            if (parsed.length > 0 && parsed.every((c) => c.ca) && keys.length === 0) {
              role = 'ca-bundle';
            } else {
              role = 'cert';
            }
          } else {
            role = 'cert';
          }
        } catch {
          role = 'cert';
        }
      }

      uploadedFiles.push({
        name,
        size: st.size,
        ext,
        mtime: st.mtime.toISOString(),
        mtimeMs: st.mtimeMs,
        role,
      });
    } catch {
      // Ignore unreadable entry
    }
  }

  // Sort newest first so newly uploaded replacements take precedence cleanly
  uploadedFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const pfxFile = uploadedFiles.find((f) => f.role === 'pfx');
  // Prefer dedicated .crt/.pem/.cer over .p7b when both exist
  const certFile =
    uploadedFiles.find((f) => f.role === 'cert' && f.ext !== '.p7b') ||
    uploadedFiles.find((f) => f.role === 'cert');
  const caBundleFile = uploadedFiles.find((f) => f.role === 'ca-bundle');
  const p7bFiles = uploadedFiles.filter((f) => f.ext === '.p7b');
  const keyFiles = uploadedFiles.filter((f) => f.role === 'key');
  let keyFile = keyFiles[0];

  // If no dedicated .key file, check if certFile (.pem) bundles a private key
  if (!keyFile && certFile && certFile.ext === '.pem') {
    try {
      const content = fs.readFileSync(path.join(certsDir, certFile.name), 'utf-8');
      if (splitPemBlocks(content, 'PRIVATE_KEY').length > 0) {
        keyFile = { ...certFile, role: 'key' };
      }
    } catch {}
  }

  return { uploadedFiles, certFile, caBundleFile, keyFile, keyFiles, pfxFile, p7bFiles };
}

function tryExtractLeafX509FromFile(
  filePath: string,
  ext: string,
  cleanDomain: string
): { leaf: crypto.X509Certificate; embeddedIntermediates: crypto.X509Certificate[]; certPemData: string } | null {
  try {
    const rawCert = fs.readFileSync(filePath);
    let certPemData = rawCert.toString('utf-8');
    const pemBlocks = splitPemBlocks(certPemData, 'CERTIFICATE');
    if (ext === '.p7b') {
      const p7Certs = extractCertsFromPkcs7(rawCert);
      if (p7Certs.length === 0) return null;
      const leaf =
        p7Certs.find((c) => !c.ca && checkDomainAgainstX509(c, cleanDomain)) ||
        p7Certs.find((c) => !c.ca) ||
        p7Certs[0];
      return {
        leaf,
        embeddedIntermediates: p7Certs.filter((c) => c !== leaf),
        certPemData: leaf.toString(),
      };
    }
    if (pemBlocks.length > 0) {
      const parsedCerts = pemBlocks.map((b) => new crypto.X509Certificate(b));
      const leaf = parsedCerts.find((c) => !c.ca) || parsedCerts[0];
      return {
        leaf,
        embeddedIntermediates: parsedCerts.filter((c) => c !== leaf),
        certPemData,
      };
    }
    const leaf = new crypto.X509Certificate(rawCert);
    return {
      leaf,
      embeddedIntermediates: [],
      certPemData: leaf.toString(),
    };
  } catch {
    return null;
  }
}

export function findMatchingPrivateKeyBySpkiDer(
  searchDirs: string[],
  targetSpkiDer: Buffer,
  passphrase?: string
): { filePath: string; fileName: string; keyBuf: Buffer; keyObj: crypto.KeyObject; dir: string } | null {
  const candidatePaths: Array<{ filePath: string; fileName: string; dir: string; mtimeMs: number }> = [];
  for (const dir of searchDirs) {
    if (!dir || !fs.existsSync(dir)) continue;
    try {
      const entries = fs.readdirSync(dir);
      for (const name of entries) {
        if (name.startsWith('.')) continue;
        const lower = name.toLowerCase();
        if (!lower.endsWith('.key') && !lower.endsWith('.pem') && !lower.endsWith('.txt')) continue;
        const fullPath = path.join(dir, name);
        try {
          const st = fs.statSync(fullPath);
          if (!st.isFile()) continue;
          candidatePaths.push({ filePath: fullPath, fileName: name, dir, mtimeMs: st.mtimeMs });
        } catch {}
      }
    } catch {}
  }

  // Test newest candidates first
  candidatePaths.sort((a, b) => b.mtimeMs - a.mtimeMs);

  for (const cand of candidatePaths) {
    try {
      const rawKey = fs.readFileSync(cand.filePath, 'utf-8');
      const keyBlocks = splitPemBlocks(rawKey, 'PRIVATE_KEY');
      if (!cand.fileName.toLowerCase().endsWith('.key') && keyBlocks.length === 0) {
        continue;
      }
      const keyBuf = Buffer.from(keyBlocks.length > 0 ? keyBlocks[0] : rawKey, 'utf-8');
      const keyObj = crypto.createPrivateKey({
        key: keyBuf,
        passphrase: passphrase || undefined,
      });
      const keySpkiDer = crypto.createPublicKey(keyObj).export({ type: 'spki', format: 'der' });
      if (targetSpkiDer.equals(keySpkiDer)) {
        return {
          filePath: cand.filePath,
          fileName: cand.fileName,
          keyBuf,
          keyObj,
          dir: cand.dir,
        };
      }
    } catch {
      // Encrypted or unreadable key; continue scanning
    }
  }

  return null;
}

export function findMatchingPrivateKeyInDirs(
  searchDirs: string[],
  leafX509: crypto.X509Certificate,
  passphrase?: string
): { filePath: string; fileName: string; keyBuf: Buffer; keyObj: crypto.KeyObject; dir: string } | null {
  try {
    const certSpkiDer = leafX509.publicKey.export({ type: 'spki', format: 'der' });
    return findMatchingPrivateKeyBySpkiDer(searchDirs, certSpkiDer, passphrase);
  } catch {
    return null;
  }
}

export async function inspectAndValidateSsl(
  certsDir: string,
  targetDomain: string,
  overridePfxPassword?: string,
  extraKeySearchDirs: string[] = []
): Promise<SslValidationReport> {
  const cleanDomain = String(targetDomain || 'ataarates.net')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');

  const cfg = readSslConfig(certsDir);
  const pfxPassword =
    overridePfxPassword !== undefined ? overridePfxPassword : cfg.pfxPassword || process.env.PFX_PASSWORD || '';
  const hasPfxPassword = Boolean(pfxPassword && pfxPassword.length > 0);

  const { uploadedFiles, certFile, caBundleFile, keyFile: newestKeyFile, keyFiles, pfxFile, p7bFiles } =
    classifyCertsDirectory(certsDir);

  let keyFile = newestKeyFile;
  let matchedGeneratedKeyFile: string | null = null;
  let autoMatchedKey: { filePath: string; fileName: string; keyBuf: Buffer; keyObj: crypto.KeyObject; dir: string } | null =
    null;

  // Never generate a key on inspection; ONLY look up existing keys stored in certs/, certs/generated/, or certs/.backup/
  if (certFile) {
    const parsedCert = tryExtractLeafX509FromFile(path.join(certsDir, certFile.name), certFile.ext, cleanDomain);
    if (parsedCert) {
      const searchDirs = getAllKeySearchDirs(certsDir, extraKeySearchDirs);
      autoMatchedKey = findMatchingPrivateKeyInDirs(searchDirs, parsedCert.leaf, pfxPassword || undefined);
      if (autoMatchedKey) {
        if (autoMatchedKey.dir === certsDir) {
          const matchedInDir = keyFiles.find((k) => k.name === autoMatchedKey!.fileName);
          if (matchedInDir) keyFile = matchedInDir;
        } else {
          matchedGeneratedKeyFile = autoMatchedKey.fileName;
          const st = fs.statSync(autoMatchedKey.filePath);
          keyFile = {
            name: autoMatchedKey.fileName,
            size: st.size,
            ext: getSslFileExtension(autoMatchedKey.fileName),
            mtime: st.mtime.toISOString(),
            mtimeMs: st.mtimeMs,
            role: 'key',
          };
        }
      }
    }
  }

  const missingFiles: string[] = [];
  const validationErrors: string[] = [];
  const warnings: string[] = [];

  let activeMode: SslValidationReport['activeMode'] = 'none';
  if (pfxFile && (!certFile || !keyFile || pfxFile.mtimeMs > Math.max(certFile.mtimeMs, keyFile.mtimeMs))) {
    activeMode = 'pfx';
  } else if (certFile || keyFile || caBundleFile) {
    activeMode = 'pem';
  }

  const baseFiles = {
    certFile: Boolean(certFile),
    certFileName: certFile?.name || null,
    caBundleFile: Boolean(caBundleFile),
    caBundleFileName: caBundleFile?.name || null,
    privateKeyFile: Boolean(keyFile),
    privateKeyFileName: keyFile?.name || null,
    pfxFile: Boolean(pfxFile),
    pfxFileName: pfxFile?.name || null,
  };

  if (activeMode === 'none') {
    missingFiles.push(
      'ملف شهادة SSL (.crt أو .pem) مع المفتاح الخاص (.key)، أو ملف شهادة مجمعة (.pfx / .p12)'
    );
    return {
      configuredDomain: cleanDomain,
      activeMode: 'none',
      canActivate: false,
      hasCertificate: false,
      hasPrivateKey: false,
      keyMatchesCert: false,
      caChainValid: false,
      caChainTrustedToRoot: false,
      caChainError: null,
      caCertCount: 0,
      isSelfSigned: false,
      domainMatches: false,
      isExpired: false,
      notYetValid: false,
      daysRemaining: 0,
      hasPfxPassword,
      pfxPasswordValid: null,
      pfxPasswordRequired: false,
      missingFiles,
      validationErrors,
      warnings,
      uploadedFiles,
      files: baseFiles,
      extractedDomains: [],
      certDetails: null,
      secureOptions: null,
    };
  }

  // =========================================================================
  // MODE 1: PFX / P12 Archive Inspection & Validation
  // =========================================================================
  if (activeMode === 'pfx' && pfxFile) {
    const pfxPath = path.join(certsDir, pfxFile.name);
    const pfxBuf = fs.readFileSync(pfxPath);

    let pfxPasswordRequired = false;
    let pfxPasswordValid: boolean | null = null;
    let leafX509: crypto.X509Certificate | null = null;
    let chainX509s: crypto.X509Certificate[] = [];

    try {
      // Step 1: OpenSSL PKCS12 decode & key/cert match check
      tls.createSecureContext({ pfx: pfxBuf, passphrase: pfxPassword });
      pfxPasswordValid = true;

      // Step 2: Extract leaf certificate & chain via ephemeral TLS handshake
      const inspected = await inspectPfxViaLoopbackTls(pfxBuf, pfxPassword);
      leafX509 = new crypto.X509Certificate(inspected.leafRaw);
      chainX509s = inspected.chainRaws.map((raw) => new crypto.X509Certificate(raw));
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('mac verify') || msg.includes('password') || msg.includes('passphrase')) {
        pfxPasswordRequired = true;
        pfxPasswordValid = false;
        if (!hasPfxPassword) {
          missingFiles.push('كلمة مرور ملف PFX / P12');
          validationErrors.push('ملف PFX محمي بكلمة مرور — يرجى إدخال كلمة المرور ثم إعادة المحاولة.');
        } else {
          validationErrors.push('كلمة مرور ملف PFX / P12 غير صحيحة.');
        }
      } else {
        validationErrors.push(`ملف PFX / P12 غير صالح أو تالف: ${err?.message || 'خطأ غير معروف'}`);
      }
    }

    // If separate CA bundle was also uploaded alongside PFX, parse its certs for extra chain verification
    let extraBundleX509s: crypto.X509Certificate[] = [];
    if (caBundleFile) {
      try {
        const caText = fs.readFileSync(path.join(certsDir, caBundleFile.name), 'utf-8');
        extraBundleX509s = splitPemBlocks(caText, 'CERTIFICATE').map((b) => new crypto.X509Certificate(b));
      } catch {}
    }

    if (!leafX509) {
      return {
        configuredDomain: cleanDomain,
        activeMode: 'incomplete',
        canActivate: false,
        hasCertificate: false,
        hasPrivateKey: false,
        keyMatchesCert: false,
        caChainValid: false,
        caChainTrustedToRoot: false,
        caChainError: null,
        caCertCount: 0,
        isSelfSigned: false,
        domainMatches: false,
        isExpired: false,
        notYetValid: false,
        daysRemaining: 0,
        hasPfxPassword,
        pfxPasswordValid,
        pfxPasswordRequired,
        missingFiles,
        validationErrors,
        warnings,
        uploadedFiles,
        files: baseFiles,
        extractedDomains: [],
        certDetails: null,
        secureOptions: null,
      };
    }

    const now = Date.now();
    const validFromMs = new Date(leafX509.validFrom).getTime();
    const validToMs = new Date(leafX509.validTo).getTime();
    const isExpired = validToMs < now;
    const notYetValid = validFromMs > now;
    const daysRemaining = Math.max(0, Math.round((validToMs - now) / (1000 * 60 * 60 * 24)));
    const extractedDomains = extractDomainsFromX509(leafX509);
    const domainMatches = checkDomainAgainstX509(leafX509, cleanDomain);

    if (isExpired) {
      validationErrors.push(`شهادة SSL منتهية الصلاحية بتاريخ ${leafX509.validTo}.`);
    } else if (notYetValid) {
      validationErrors.push(`شهادة SSL لم يبدأ سريانها بعد (تبدأ بتاريخ ${leafX509.validFrom}).`);
    } else if (daysRemaining <= 14) {
      warnings.push(`تنبيه: ستنتهي صلاحية الشهادة خلال ${daysRemaining} يوم.`);
    }

    if (!domainMatches) {
      validationErrors.push(
        `اسم الدومين (${cleanDomain}) غير مشمول في الشهادة. الدومينات الموجودة: ${extractedDomains.join(', ') || 'غير متوفر'}`
      );
    }

    const combinedChain = [...chainX509s, ...extraBundleX509s];
    const chainCheck = verifyCertificateChain(leafX509, combinedChain, Boolean(caBundleFile));
    if (!chainCheck.caChainValid && chainCheck.caChainError) {
      if (chainCheck.isSelfSigned) {
        validationErrors.push(chainCheck.caChainError);
      } else {
        missingFiles.push('ملف سلسلة الشهادة الوسيطة (.ca-bundle) أو ملف PFX يحتوي على السلسلة الكاملة');
        validationErrors.push(chainCheck.caChainError);
      }
    }

    const canActivate =
      missingFiles.length === 0 &&
      validationErrors.length === 0 &&
      pfxPasswordValid === true &&
      !isExpired &&
      !notYetValid &&
      domainMatches &&
      chainCheck.caChainValid;

    let secureOptions: https.ServerOptions | null = null;
    if (canActivate) {
      secureOptions = {
        pfx: pfxBuf,
        passphrase: pfxPassword,
        ...(caBundleFile
          ? { ca: fs.readFileSync(path.join(certsDir, caBundleFile.name)) }
          : {}),
      };
    }

    let certPublicKeySha256: string | null = null;
    try {
      certPublicKeySha256 = crypto
        .createHash('sha256')
        .update(leafX509.publicKey.export({ type: 'spki', format: 'der' }))
        .digest('hex');
    } catch {}

    return {
      configuredDomain: cleanDomain,
      activeMode: canActivate ? 'pfx' : 'incomplete',
      canActivate,
      hasCertificate: true,
      hasPrivateKey: true,
      keyMatchesCert: true,
      certPublicKeySha256,
      caChainValid: chainCheck.caChainValid,
      caChainTrustedToRoot: chainCheck.caChainTrustedToRoot,
      caChainError: chainCheck.caChainError,
      caCertCount: chainCheck.caCertCount,
      isSelfSigned: chainCheck.isSelfSigned,
      domainMatches,
      isExpired,
      notYetValid,
      daysRemaining,
      hasPfxPassword,
      pfxPasswordValid,
      pfxPasswordRequired,
      missingFiles,
      validationErrors,
      warnings,
      uploadedFiles,
      files: baseFiles,
      extractedDomains,
      certDetails: {
        subject: leafX509.subject,
        issuer: leafX509.issuer,
        validFrom: leafX509.validFrom,
        validTo: leafX509.validTo,
        subjectAltName: leafX509.subjectAltName,
        fingerprint256: leafX509.fingerprint256,
        daysRemaining,
        isExpired,
        notYetValid,
        extractedDomains,
        domainMatches,
      },
      secureOptions,
    };
  }

  // =========================================================================
  // MODE 2: CRT / PEM + KEY + CA-BUNDLE Validation
  // =========================================================================
  if (!certFile) {
    missingFiles.push('ملف الشهادة الأساسي (.crt أو .pem)');
  }
  if (!keyFile) {
    missingFiles.push('ملف المفتاح الخاص (.key)');
  }

  let leafX509: crypto.X509Certificate | null = null;
  let embeddedIntermediates: crypto.X509Certificate[] = [];
  let caBundleCerts: crypto.X509Certificate[] = [];
  let certPemData = '';
  let caPemData = '';

  if (certFile) {
    try {
      const rawCert = fs.readFileSync(path.join(certsDir, certFile.name));
      certPemData = rawCert.toString('utf-8');
      const pemBlocks = splitPemBlocks(certPemData, 'CERTIFICATE');
      if (certFile.ext === '.p7b') {
        const p7Certs = extractCertsFromPkcs7(rawCert);
        if (p7Certs.length === 0) {
          throw new Error('لم يتم العثور على شهادات صالحة داخل ملف PKCS#7 (.p7b)');
        }
        leafX509 =
          p7Certs.find((c) => !c.ca && checkDomainAgainstX509(c, cleanDomain)) ||
          p7Certs.find((c) => !c.ca) ||
          p7Certs[0];
        embeddedIntermediates = p7Certs.filter((c) => c !== leafX509);
        certPemData = leafX509.toString();
      } else if (pemBlocks.length > 0) {
        const parsedCerts = pemBlocks.map((b) => new crypto.X509Certificate(b));
        leafX509 = parsedCerts.find((c) => !c.ca) || parsedCerts[0];
        embeddedIntermediates = parsedCerts.filter((c) => c !== leafX509);
      } else {
        // DER binary .crt / .cer fallback
        leafX509 = new crypto.X509Certificate(rawCert);
        certPemData = leafX509.toString();
      }
    } catch (e: any) {
      validationErrors.push(`تعذر قراءة ملف الشهادة (${certFile.name}): ${e?.message || 'صيغة غير صالحة'}`);
    }
  }

  // Also absorb extra intermediate CA certificates from any uploaded .p7b file if ca-bundle was not separately parsed
  for (const p7f of p7bFiles) {
    if (certFile && p7f.name === certFile.name) continue;
    try {
      const p7Certs = extractCertsFromPkcs7(fs.readFileSync(path.join(certsDir, p7f.name)));
      for (const c of p7Certs) {
        if (c.ca && !embeddedIntermediates.some((e) => e.fingerprint256 === c.fingerprint256)) {
          embeddedIntermediates.push(c);
        }
      }
    } catch {}
  }

  if (caBundleFile) {
    try {
      const rawCa = fs.readFileSync(path.join(certsDir, caBundleFile.name), 'utf-8');
      caPemData = rawCa;
      const caBlocks = splitPemBlocks(rawCa, 'CERTIFICATE');
      caBundleCerts = caBlocks.map((b) => new crypto.X509Certificate(b));
      if (caBundleCerts.length === 0) {
        validationErrors.push(`ملف السلسلة (${caBundleFile.name}) لا يحتوي على شهادات PEM صالحة.`);
      }
    } catch (e: any) {
      validationErrors.push(`تعذر قراءة ملف السلسلة (${caBundleFile.name}): ${e?.message || 'صيغة غير صالحة'}`);
    }
  }

  let keyBuf: Buffer | null = null;
  let privKeyObj: crypto.KeyObject | null = null;
  let keyMatchesCert = false;

  if (autoMatchedKey) {
    keyBuf = autoMatchedKey.keyBuf;
    privKeyObj = autoMatchedKey.keyObj;
  } else if (keyFile) {
    const directKeyPath = path.join(certsDir, keyFile.name);
    if (fs.existsSync(directKeyPath)) {
      try {
        const rawKey = fs.readFileSync(directKeyPath, 'utf-8');
        const keyBlocks = splitPemBlocks(rawKey, 'PRIVATE_KEY');
        keyBuf = Buffer.from(keyBlocks.length > 0 ? keyBlocks[0] : rawKey, 'utf-8');
        privKeyObj = crypto.createPrivateKey({
          key: keyBuf,
          passphrase: pfxPassword || undefined,
        });
      } catch (e: any) {
        const msg = String(e?.message || '').toLowerCase();
        if (msg.includes('bad decrypt') || msg.includes('passphrase') || msg.includes('encrypted')) {
          validationErrors.push(`المفتاح الخاص (${keyFile.name}) مشفر بكلمة مرور غير مطابقة أو غير مدعومة.`);
        } else {
          validationErrors.push(`ملف المفتاح الخاص (${keyFile.name}) غير صالح: ${e?.message || 'خطأ تنسيق'}`);
        }
      }
    }
  }

  let isExpired = false;
  let notYetValid = false;
  let daysRemaining = 0;
  let extractedDomains: string[] = [];
  let domainMatches = false;
  let certDetails: SslValidationReport['certDetails'] = null;
  let chainCheck = {
    isSelfSigned: false,
    caChainValid: false,
    caChainTrustedToRoot: false,
    caChainError: null as string | null,
    caCertCount: 0,
  };

  if (leafX509) {
    const now = Date.now();
    const validFromMs = new Date(leafX509.validFrom).getTime();
    const validToMs = new Date(leafX509.validTo).getTime();
    isExpired = validToMs < now;
    notYetValid = validFromMs > now;
    daysRemaining = Math.max(0, Math.round((validToMs - now) / (1000 * 60 * 60 * 24)));
    extractedDomains = extractDomainsFromX509(leafX509);
    domainMatches = checkDomainAgainstX509(leafX509, cleanDomain);

    if (isExpired) {
      validationErrors.push(`شهادة SSL منتهية الصلاحية بتاريخ ${leafX509.validTo}.`);
    } else if (notYetValid) {
      validationErrors.push(`شهادة SSL لم تبدأ صلاحيتها بعد (تبدأ بتاريخ ${leafX509.validFrom}).`);
    } else if (daysRemaining <= 14) {
      warnings.push(`تنبيه: ستنتهي صلاحية الشهادة خلال ${daysRemaining} يوم.`);
    }

    if (!domainMatches) {
      validationErrors.push(
        `اسم الدومين (${cleanDomain}) غير مشمول في الشهادة. الدومينات الموجودة: ${extractedDomains.join(', ') || 'غير متوفر'}`
      );
    }

    const allChainCerts = [...embeddedIntermediates, ...caBundleCerts];
    chainCheck = verifyCertificateChain(leafX509, allChainCerts, Boolean(caBundleFile));
    if (!chainCheck.caChainValid && chainCheck.caChainError) {
      if (chainCheck.isSelfSigned) {
        validationErrors.push(chainCheck.caChainError);
      } else {
        if (!caBundleFile && embeddedIntermediates.length === 0) {
          missingFiles.push('ملف سلسلة الشهادة (.ca-bundle)');
        }
        validationErrors.push(chainCheck.caChainError);
      }
    }

    if (privKeyObj && keyBuf) {
      try {
        const certPub = leafX509.publicKey.export({ type: 'spki', format: 'der' });
        const keyPub = crypto.createPublicKey(privKeyObj).export({ type: 'spki', format: 'der' });
        keyMatchesCert = certPub.equals(keyPub);
        if (!keyMatchesCert) {
          validationErrors.push('المفتاح الخاص (.key) لا يتطابق مع شهادة السيرفر (.crt / .pem)!');
        } else {
          // Verify OpenSSL context builds cleanly with cert + key + ca
          const fullCertPem = certPemData.includes('-----BEGIN CERTIFICATE-----')
            ? certPemData
            : leafX509.toString();
          tls.createSecureContext({
            cert: fullCertPem,
            key: keyBuf,
            ca: caPemData || undefined,
            passphrase: pfxPassword || undefined,
          });
        }
      } catch (ctxErr: any) {
        keyMatchesCert = false;
        validationErrors.push(`فشل مطابقة الشهادة مع المفتاح الخاص: ${ctxErr?.message || ''}`);
      }
    }

    certDetails = {
      subject: leafX509.subject,
      issuer: leafX509.issuer,
      validFrom: leafX509.validFrom,
      validTo: leafX509.validTo,
      subjectAltName: leafX509.subjectAltName,
      fingerprint256: leafX509.fingerprint256,
      daysRemaining,
      isExpired,
      notYetValid,
      extractedDomains,
      domainMatches,
    };
  }

  const canActivate =
    missingFiles.length === 0 &&
    validationErrors.length === 0 &&
    Boolean(leafX509) &&
    Boolean(privKeyObj) &&
    keyMatchesCert &&
    !isExpired &&
    !notYetValid &&
    domainMatches &&
    chainCheck.caChainValid;

  let secureOptions: https.ServerOptions | null = null;
  if (canActivate && leafX509 && keyBuf) {
    const certPayload = certPemData.includes('-----BEGIN CERTIFICATE-----')
      ? certPemData
      : leafX509.toString();
    const combinedCaParts: string[] = [];
    if (caPemData.trim()) combinedCaParts.push(caPemData.trim());
    for (const ic of embeddedIntermediates) {
      const p = ic.toString().trim();
      if (!combinedCaParts.includes(p)) combinedCaParts.push(p);
    }
    secureOptions = {
      cert: certPayload,
      key: keyBuf,
      ca: combinedCaParts.length > 0 ? combinedCaParts.join('\n') : undefined,
      passphrase: pfxPassword || undefined,
    };
  }

  let certPublicKeySha256: string | null = null;
  if (leafX509) {
    try {
      certPublicKeySha256 = crypto
        .createHash('sha256')
        .update(leafX509.publicKey.export({ type: 'spki', format: 'der' }))
        .digest('hex');
    } catch {}
  }

  return {
    configuredDomain: cleanDomain,
    activeMode: canActivate ? 'pem' : 'incomplete',
    canActivate,
    hasCertificate: Boolean(leafX509),
    hasPrivateKey: Boolean(privKeyObj),
    keyMatchesCert,
    matchedGeneratedKeyFile,
    certPublicKeySha256,
    caChainValid: chainCheck.caChainValid,
    caChainTrustedToRoot: chainCheck.caChainTrustedToRoot,
    caChainError: chainCheck.caChainError,
    caCertCount: chainCheck.caCertCount,
    isSelfSigned: chainCheck.isSelfSigned,
    domainMatches,
    isExpired,
    notYetValid,
    daysRemaining,
    hasPfxPassword,
    pfxPasswordValid: null,
    pfxPasswordRequired: false,
    missingFiles,
    validationErrors,
    warnings,
    uploadedFiles,
    files: baseFiles,
    extractedDomains,
    certDetails,
    secureOptions,
  };
}

export function translateTlsOrNetworkError(err: any, domain: string, port: number): string {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  if (code === 'ECONNREFUSED') {
    return `تم رفض الاتصال على ${domain}:${port} — تأكد من أن Node.js يستمع على المنفذ ${port} وأنه مفتوح في جدار الحماية.`;
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return `تعذر حل اسم الدومين (${domain}) — تأكد من إعدادات DNS وتوجيه الدومين نحو IP السيرفر.`;
  }
  if (code === 'ETIMEDOUT' || msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort')) {
    return `انتهت مهلة الاتصال على https://${domain}${port !== 443 ? `:${port}` : ''} — تأكد من فتح المنفذ ${port} في الراوتر وجدار الحماية.`;
  }
  if (code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || code === 'SELF_SIGNED_CERT_IN_CHAIN' || code === 'DEPTH_ZERO_SELF_SIGNED_CERT') {
    return `المصافحة الأمنية فشلت لأن سلسلة الشهادة (.ca-bundle) ناقصة أو الشهادة موقعة ذاتياً (${code}).`;
  }
  if (code === 'CERT_HAS_EXPIRED') {
    return 'شهادة SSL التي يقدّمها السيرفر منتهية الصلاحية.';
  }
  if (code === 'ERR_TLS_CERT_ALTNAME_INVALID') {
    return `شهادة SSL لا تطابق اسم الدومين (${domain}).`;
  }
  return msg || `فشل فحص HTTPS على الدومين ${domain}:${port}`;
}

export async function performLiveHttpsCheck(
  domain: string,
  port: number = 443
): Promise<{
  success: boolean;
  testedUrl: string;
  port: number;
  status?: number;
  tlsAuthorized?: boolean;
  tlsError?: string | null;
  peerSubject?: string;
  peerIssuer?: string;
  peerValidTo?: string;
  error?: string;
  message?: string;
}> {
  const cleanDomain = String(domain || 'ataarates.net')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
  const validPort = port > 0 && port <= 65535 ? port : 443;
  const portSuffix = validPort !== 443 ? `:${validPort}` : '';
  const testedUrl = `https://${cleanDomain}${portSuffix}/api/health`;

  return new Promise((resolve) => {
    let settled = false;
    const done = (payload: any) => {
      if (settled) return;
      settled = true;
      resolve(payload);
    };

    const req = https.request(
      {
        hostname: cleanDomain,
        port: validPort,
        path: '/api/health',
        method: 'GET',
        servername: net.isIP(cleanDomain) === 0 ? cleanDomain : undefined,
        rejectUnauthorized: true,
        timeout: 6000,
      },
      (res) => {
        const tlsSock = res.socket as tls.TLSSocket;
        const peer = tlsSock?.getPeerCertificate ? tlsSock.getPeerCertificate(false) : undefined;
        res.resume();
        done({
          success: true,
          testedUrl,
          port: validPort,
          status: res.statusCode,
          tlsAuthorized: Boolean(tlsSock?.authorized),
          tlsError: tlsSock?.authorizationError ? String(tlsSock.authorizationError) : null,
          peerSubject: peer?.subject?.CN || undefined,
          peerIssuer: peer?.issuer?.O || peer?.issuer?.CN || undefined,
          peerValidTo: peer?.valid_to || undefined,
          message: `تم التحقق من اتصال HTTPS وشهادة SSL للدومين (${cleanDomain}) على المنفذ ${validPort} بنجاح!`,
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
    });

    req.on('error', (err: any) => {
      done({
        success: false,
        testedUrl,
        port: validPort,
        tlsAuthorized: false,
        tlsError: err?.code || err?.message || 'TLS_ERROR',
        error: translateTlsOrNetworkError(err, cleanDomain, validPort),
      });
    });

    req.end();
  });
}

export function formatPortBindErrorArabic(err: any, port: number): string {
  const code = String(err?.code || '');
  if (code === 'EADDRINUSE') {
    return `المنفذ ${port} قيد الاستخدام حالياً من قِبل خدمة أو برنامج آخر على السيرفر.`;
  }
  if (code === 'EACCES') {
    return `صلاحيات النظام الحالية لا تسمح بربط المنفذ ${port} مباشرة (قم بتشغيل السيرفر بصلاحيات المسؤول Administrator).`;
  }
  return `تعذر تشغيل المستمع على المنفذ ${port}: ${err?.message || code || 'خطأ غير معروف'}`;
}

// =========================================================================
// OPTION 1: Pure Node.js PKCS#10 CSR + RSA-2048 Private Key Generator
// =========================================================================
function derEncodeLength(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let tmp = len;
  while (tmp > 0) {
    bytes.unshift(tmp & 0xff);
    tmp >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derWrap(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derEncodeLength(content.length), content]);
}

function derOid(oid: string): Buffer {
  const parts = oid.split('.').map((n) => parseInt(n, 10));
  if (parts.length < 2) throw new Error(`Invalid OID: ${oid}`);
  const out: number[] = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let val = parts[i];
    if (val === 0) {
      out.push(0);
      continue;
    }
    const sub: number[] = [];
    while (val > 0) {
      sub.unshift(val & 0x7f);
      val >>= 7;
    }
    for (let j = 0; j < sub.length - 1; j++) sub[j] |= 0x80;
    out.push(...sub);
  }
  return derWrap(0x06, Buffer.from(out));
}

function derBitString(buf: Buffer): Buffer {
  return derWrap(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
}

export interface CsrGenerationOptions {
  domain: string;
  keySize?: 2048 | 4096;
  includeWww?: boolean;
  extraDomains?: string[];
  country?: string;
  state?: string;
  locality?: string;
  organization?: string;
  organizationalUnit?: string;
}

export interface CsrGenerationResult {
  id: string;
  csrPem: string;
  csrFileName: string;
  keyFileName: string;
  keyBits: 2048 | 4096;
  country: string;
  organization: string;
  publicKeySpkiSha256: string;
  createdAt: string;
  domains: string[];
}

export function generateCsrAndPrivateKey(
  certsDir: string,
  options: CsrGenerationOptions
): CsrGenerationResult {
  ensureSecureCertsDir(certsDir);
  const generatedDir = ensureSecureCertsDir(getGeneratedKeysDir(certsDir));

  const cleanDomain = String(options.domain || 'ataarates.net')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');

  if (!cleanDomain || !cleanDomain.includes('.')) {
    throw new Error('يرجى إدخال اسم دومين صحيح لإنشاء طلب الشهادة (CSR).');
  }

  const keyBits: 2048 | 4096 = Number(options.keySize) === 4096 ? 4096 : 2048;

  const sanList: string[] = [cleanDomain];
  if (
    options.includeWww !== false &&
    !cleanDomain.startsWith('www.') &&
    !cleanDomain.startsWith('*.') &&
    net.isIP(cleanDomain) === 0
  ) {
    sanList.push(`www.${cleanDomain}`);
  }
  if (Array.isArray(options.extraDomains)) {
    for (const extra of options.extraDomains) {
      const cleaned = String(extra || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '')
        .replace(/:\d+$/, '');
      if (cleaned && !sanList.includes(cleaned)) {
        sanList.push(cleaned);
      }
    }
  }

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: keyBits,
    publicExponent: 0x10001,
  });

  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const publicKeySpkiSha256 = crypto.createHash('sha256').update(spkiDer).digest('hex');

  const makeRdn = (oid: string, value: string, tag: number = 0x0c): Buffer => {
    const valBuf = Buffer.from(value, 'utf-8');
    return derWrap(0x31, derWrap(0x30, Buffer.concat([derOid(oid), derWrap(tag, valBuf)])));
  };

  const country = String(options.country || 'IQ').trim().toUpperCase().slice(0, 2) || 'IQ';
  const state = String(options.state || 'NAJAF').trim() || 'NAJAF';
  const locality = String(options.locality || 'NAJAF').trim() || 'NAJAF';
  const org = String(options.organization || 'ATAA').trim() || 'ATAA';
  const ou = String(options.organizationalUnit || 'ATAA').trim() || 'ATAA';

  const rdns = [
    makeRdn('2.5.4.6', country, 0x13), // C (PrintableString)
    makeRdn('2.5.4.8', state, 0x0c),   // ST (UTF8String)
    makeRdn('2.5.4.7', locality, 0x0c),// L (UTF8String)
    makeRdn('2.5.4.10', org, 0x0c),    // O (UTF8String)
    makeRdn('2.5.4.11', ou, 0x0c),     // OU (UTF8String)
    makeRdn('2.5.4.3', cleanDomain, 0x0c), // CN
  ];
  const subjectDer = derWrap(0x30, Buffer.concat(rdns));

  // Build SubjectAltName Extension (OID 2.5.29.17) inside extensionRequest (1.2.840.113549.1.9.14)
  const generalNames = sanList.map((host) => {
    if (net.isIP(host) !== 0) {
      const ipBytes =
        net.isIP(host) === 4
          ? Buffer.from(host.split('.').map((n) => parseInt(n, 10)))
          : Buffer.from(host);
      return derWrap(0x87, ipBytes);
    }
    return derWrap(0x82, Buffer.from(host, 'ascii')); // dNSName [2] IMPLICIT IA5String
  });
  const sanExtValue = derWrap(0x04, derWrap(0x30, Buffer.concat(generalNames)));
  const sanExt = derWrap(0x30, Buffer.concat([derOid('2.5.29.17'), sanExtValue]));
  const extReqAttr = derWrap(
    0x30,
    Buffer.concat([derOid('1.2.840.113549.1.9.14'), derWrap(0x31, derWrap(0x30, sanExt))])
  );
  const attributesDer = derWrap(0xa0, extReqAttr);

  const versionDer = derWrap(0x02, Buffer.from([0x00]));
  const certRequestInfoDer = derWrap(
    0x30,
    Buffer.concat([versionDer, subjectDer, spkiDer, attributesDer])
  );

  const signature = crypto.sign('RSA-SHA256', certRequestInfoDer, privateKey);
  const sigAlgDer = derWrap(
    0x30,
    Buffer.concat([derOid('1.2.840.113549.1.1.11'), Buffer.from([0x05, 0x00])])
  );
  const csrDer = derWrap(
    0x30,
    Buffer.concat([certRequestInfoDer, sigAlgDer, derBitString(signature)])
  );

  const b64 = csrDer.toString('base64');
  const wrappedLines = b64.match(/.{1,64}/g)?.join('\n') || b64;
  const csrPem = `-----BEGIN CERTIFICATE REQUEST-----\n${wrappedLines}\n-----END CERTIFICATE REQUEST-----\n`;

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeBase = sanitizeSslFileName(cleanDomain.replace(/^\*\./, 'wildcard_'));
  const keyFileName = `${safeBase}_${stamp}.key`;
  const csrFileName = `${safeBase}_${stamp}.csr`;
  const keyPath = path.join(generatedDir, keyFileName);
  const csrPath = path.join(generatedDir, csrFileName);

  // Store private key + CSR strictly inside certs/generated/ so any active HTTPS cert is untouched!
  fs.writeFileSync(keyPath, keyPem, { encoding: 'utf-8', mode: 0o600 });
  chmodSecureFile(keyPath);
  fs.writeFileSync(csrPath, csrPem, { encoding: 'utf-8', mode: 0o644 });

  const createdAt = new Date().toISOString();
  const id = `csr_${Date.now()}`;
  const currentCfg = readSslConfig(certsDir);
  const prevKeys = Array.isArray(currentCfg.generatedKeys) ? currentCfg.generatedKeys : [];
  const nextRecord: GeneratedKeyRecord = {
    id,
    domain: cleanDomain,
    domains: sanList,
    keyBits,
    country,
    organization: org,
    organizationalUnit: ou,
    locality: locality,
    state,
    keyFileName,
    csrFileName,
    publicKeySpkiSha256,
    createdAt,
    csrPem,
  };

  writeSslConfig(certsDir, {
    lastCsrPem: csrPem,
    lastCsrDomain: cleanDomain,
    lastCsrFileName: csrFileName,
    lastCsrKeyFileName: keyFileName,
    lastCsrKeyBits: keyBits,
    lastCsrPublicKeySha256: publicKeySpkiSha256,
    lastCsrCreatedAt: createdAt,
    generatedKeys: [nextRecord, ...prevKeys].slice(0, 12),
  });

  // Also archive permanently into fingerprint-indexed Key Vault (certs/vault/)
  archivePrivateKeyToVault(certsDir, keyFileName, keyPem, {
    source: 'generated',
    domain: cleanDomain,
    domains: sanList,
    keyBits,
    csrPem,
  });

  // Note: NEVER return keyPem in standard CSR generation response — keep it secured on server!
  return {
    id,
    csrPem,
    csrFileName,
    keyFileName,
    keyBits,
    country,
    organization: org,
    publicKeySpkiSha256,
    createdAt,
    domains: sanList,
  };
}

export function getCsrForDownload(
  certsDir: string,
  requestedFileName?: string
): { fileName: string; csrPem: string } | null {
  const generatedDir = getGeneratedKeysDir(certsDir);
  if (requestedFileName) {
    const safe = sanitizeSslFileName(requestedFileName);
    if (safe.toLowerCase().endsWith('.csr')) {
      for (const dir of [generatedDir, getKeyVaultDir(certsDir), certsDir]) {
        const candidate = path.join(dir, safe);
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { fileName: safe, csrPem: fs.readFileSync(candidate, 'utf-8') };
        }
      }
    }
  }
  const cfg = readSslConfig(certsDir);
  if (cfg.lastCsrPem) {
    return {
      fileName: cfg.lastCsrFileName || `${cfg.lastCsrDomain || 'ataarates.net'}.csr`,
      csrPem: cfg.lastCsrPem,
    };
  }
  return null;
}

export function getPrivateKeyForAdminDownload(
  certsDir: string,
  requestedFileName?: string,
  requestedSpkiSha256?: string
): { fileName: string; keyPem: string } | null {
  const cfg = readSslConfig(certsDir);
  const searchDirs = getAllKeySearchDirs(certsDir);
  const passphrase = cfg.pfxPassword || process.env.PFX_PASSWORD || '';

  // 1. If a specific SPKI fingerprint is requested, match exact key from Vault / all search dirs
  if (requestedSpkiSha256) {
    const cleanSha = String(requestedSpkiSha256).trim().toLowerCase();
    for (const dir of searchDirs) {
      if (!fs.existsSync(dir)) continue;
      try {
        for (const n of fs.readdirSync(dir)) {
          if (n.startsWith('.') || !n.toLowerCase().endsWith('.key')) continue;
          const p = path.join(dir, n);
          try {
            if (!fs.statSync(p).isFile()) continue;
            const raw = fs.readFileSync(p, 'utf-8');
            const info = extractPrivateKeySpkiInfo(raw, passphrase || undefined);
            if (info && info.spkiSha256.toLowerCase() === cleanSha) {
              const vaultRec = (cfg.keyVault || []).find((k) => k.spkiSha256.toLowerCase() === cleanSha);
              return { fileName: vaultRec?.originalFileName || n, keyPem: raw };
            }
          } catch {}
        }
      } catch {}
    }
  }

  // 2. Match exact requested filename across certs/, certs/vault/, certs/generated/, backups
  const targetName = sanitizeSslFileName(
    requestedFileName || cfg.lastCsrKeyFileName || ''
  );

  if (targetName && (targetName.toLowerCase().endsWith('.key') || targetName.toLowerCase().endsWith('.pem'))) {
    for (const dir of searchDirs) {
      const candidate = path.join(dir, targetName);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return { fileName: targetName, keyPem: fs.readFileSync(candidate, 'utf-8') };
      }
    }
    // Check if vault metadata maps originalFileName -> vaultKeyFileName
    const vaultMatch = (cfg.keyVault || []).find(
      (k) => k.originalFileName === targetName || k.vaultKeyFileName === targetName
    );
    if (vaultMatch) {
      const vPath = path.join(getKeyVaultDir(certsDir), vaultMatch.vaultKeyFileName);
      if (fs.existsSync(vPath) && fs.statSync(vPath).isFile()) {
        return { fileName: vaultMatch.originalFileName || targetName, keyPem: fs.readFileSync(vPath, 'utf-8') };
      }
    }
  }

  // 3. Fallback to newest .key across certs/ and vault/generated dirs
  for (const dir of [certsDir, getGeneratedKeysDir(certsDir), getKeyVaultDir(certsDir)]) {
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((n) => n.toLowerCase().endsWith('.key'))
      .map((n) => ({ name: n, path: path.join(dir, n), mtimeMs: fs.statSync(path.join(dir, n)).mtimeMs }))
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    if (files.length > 0) {
      return { fileName: files[0].name, keyPem: fs.readFileSync(files[0].path, 'utf-8') };
    }
  }

  return null;
}

function timingSafeCompareStr(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a), 'utf-8');
  const bufB = Buffer.from(String(b), 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyAdminAuthorization(
  state: {
    users?: Array<{ username?: string; password?: string; role?: string }>;
    shopInfo?: { pinCode?: string };
  },
  creds: {
    adminUsername?: string;
    adminPassword?: string;
    pinCode?: string;
    requesterRole?: string;
  }
): { authorized: boolean; error?: string; matchedAdmin?: string } {
  const secret = String(creds?.adminPassword || creds?.pinCode || '');
  const username = String(creds?.adminUsername || '').trim();

  if (creds?.requesterRole && creds.requesterRole !== 'admin') {
    return {
      authorized: false,
      error: 'غير مصرح: تنزيل المفتاح الخاص (Private Key) متاح لمدير النظام فقط.',
    };
  }

  if (!secret) {
    return {
      authorized: false,
      error: 'يجب إدخال كلمة مرور المدير أو رمز PIN لتأكيد الصلاحية وتنزيل المفتاح الخاص.',
    };
  }

  const usersList = Array.isArray(state?.users) ? state.users : [];
  const adminUsers = usersList.filter((u) => u && u.role === 'admin');

  if (username) {
    const matchedUser = adminUsers.find(
      (u) => String(u.username || '').toLowerCase() === username.toLowerCase()
    );
    if (!matchedUser) {
      return {
        authorized: false,
        error: 'غير مصرح: الحساب المحدد ليس لديه صلاحيات مدير النظام.',
      };
    }
    const storedPass = String(matchedUser.password || '');
    if (storedPass && timingSafeCompareStr(secret, storedPass)) {
      return { authorized: true, matchedAdmin: matchedUser.username || 'admin' };
    }
    const storedPin = String(state?.shopInfo?.pinCode || '');
    if (storedPin && timingSafeCompareStr(secret, storedPin)) {
      return { authorized: true, matchedAdmin: matchedUser.username || 'admin' };
    }
    return {
      authorized: false,
      error: 'كلمة مرور المدير أو رمز PIN غير صحيحة — تم رفض تنزيل المفتاح الخاص.',
    };
  }

  for (const admin of adminUsers) {
    const storedPass = String(admin.password || '');
    if (storedPass && timingSafeCompareStr(secret, storedPass)) {
      return { authorized: true, matchedAdmin: admin.username || 'admin' };
    }
  }

  const storedPin = String(state?.shopInfo?.pinCode || '');
  if (storedPin && timingSafeCompareStr(secret, storedPin)) {
    return { authorized: true, matchedAdmin: 'admin' };
  }

  return {
    authorized: false,
    error: 'غير مصرح: كلمة مرور المدير أو رمز PIN غير صحيحة.',
  };
}

export function clearSslStaging(certsDir: string): void {
  const stagingDir = getSslStagingDir(certsDir);
  if (!fs.existsSync(stagingDir)) return;
  try {
    for (const entry of fs.readdirSync(stagingDir)) {
      const p = path.join(stagingDir, entry);
      if (fs.existsSync(p) && fs.statSync(p).isFile()) {
        fs.unlinkSync(p);
      }
    }
  } catch {}
}

export function listSslStagingFiles(certsDir: string): UploadedSslFileInfo[] {
  const stagingDir = getSslStagingDir(certsDir);
  if (!fs.existsSync(stagingDir)) return [];
  return classifyCertsDirectory(stagingDir).uploadedFiles;
}

export function backupActiveCertFiles(certsDir: string): string | null {
  const { uploadedFiles } = classifyCertsDirectory(certsDir);
  if (uploadedFiles.length === 0) return null;
  const backupRoot = ensureSecureCertsDir(getSslBackupDir(certsDir));
  const stamp = `backup_${Date.now()}`;
  const backupSubdir = ensureSecureCertsDir(path.join(backupRoot, stamp));
  for (const f of uploadedFiles) {
    const src = path.join(certsDir, f.name);
    const dst = path.join(backupSubdir, f.name);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
      chmodSecureFile(dst);
    }
  }
  return backupSubdir;
}

export function restoreCertFilesFromBackup(certsDir: string, backupSubdir: string | null): void {
  if (!backupSubdir || !fs.existsSync(backupSubdir)) return;
  try {
    const { uploadedFiles } = classifyCertsDirectory(certsDir);
    for (const f of uploadedFiles) {
      const p = path.join(certsDir, f.name);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    for (const entry of fs.readdirSync(backupSubdir)) {
      const src = path.join(backupSubdir, entry);
      const dst = path.join(certsDir, entry);
      if (fs.existsSync(src) && fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
        chmodSecureFile(dst);
      }
    }
  } catch {}
}

export function promoteStagedCertFiles(
  certsDir: string,
  stagedReport: SslValidationReport
): { backupDir: string | null; copiedFiles: string[] } {
  const stagingDir = getSslStagingDir(certsDir);
  const backupDir = backupActiveCertFiles(certsDir);
  const copiedFiles: string[] = [];

  // Remove old top-level cert/key/ca/pfx files ONLY after staged validation already succeeded
  const { uploadedFiles: oldFiles } = classifyCertsDirectory(certsDir);
  for (const oldF of oldFiles) {
    const oldPath = path.join(certsDir, oldF.name);
    if (fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }

  // Copy verified files from .staging/ to certs/
  if (fs.existsSync(stagingDir)) {
    for (const entry of fs.readdirSync(stagingDir)) {
      const src = path.join(stagingDir, entry);
      const dst = path.join(certsDir, entry);
      if (fs.existsSync(src) && fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
        chmodSecureFile(dst);
        copiedFiles.push(entry);
      }
    }
  }

  // Copy matched private key into certs/ from certs/generated/ or backupDir if not directly inside staging
  const matchedKeyName = stagedReport.matchedGeneratedKeyFile || stagedReport.files?.privateKeyFileName;
  if (matchedKeyName) {
    const dstKey = path.join(certsDir, matchedKeyName);
    if (!fs.existsSync(dstKey)) {
      const candidates = [
        path.join(getGeneratedKeysDir(certsDir), matchedKeyName),
        ...(backupDir ? [path.join(backupDir, matchedKeyName)] : []),
      ];
      for (const srcKey of candidates) {
        if (fs.existsSync(srcKey)) {
          fs.copyFileSync(srcKey, dstKey);
          chmodSecureFile(dstKey);
          copiedFiles.push(matchedKeyName);
          break;
        }
      }
    }
  }

  // Keep only last 3 backups inside certs/.backup
  try {
    const backupRoot = getSslBackupDir(certsDir);
    if (fs.existsSync(backupRoot)) {
      const dirs = fs
        .readdirSync(backupRoot)
        .filter((d) => d.startsWith('backup_'))
        .sort()
        .reverse();
      for (const stale of dirs.slice(3)) {
        fs.rmSync(path.join(backupRoot, stale), { recursive: true, force: true });
      }
    }
  } catch {}

  clearSslStaging(certsDir);
  return { backupDir, copiedFiles };
}

export function syncMatchedGeneratedKeyIntoActiveDir(
  certsDir: string,
  matchedGeneratedKeyFile: string | null | undefined
): boolean {
  if (!matchedGeneratedKeyFile) return false;
  const safeName = sanitizeSslFileName(matchedGeneratedKeyFile);
  const dstKey = path.join(certsDir, safeName);
  if (fs.existsSync(dstKey)) return true;

  for (const dir of getAllKeySearchDirs(certsDir)) {
    if (dir === certsDir) continue;
    const candidate = path.join(dir, safeName);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      fs.copyFileSync(candidate, dstKey);
      chmodSecureFile(dstKey);
      return true;
    }
  }
  return false;
}

export function backupSingleSslFileBeforeDelete(certsDir: string, fileName: string): string | null {
  const safeName = sanitizeSslFileName(fileName);
  const srcPath = path.join(certsDir, safeName);
  if (!fs.existsSync(srcPath) || !fs.statSync(srcPath).isFile()) return null;
  const deletedDir = ensureSecureCertsDir(getDeletedBackupDir(certsDir));
  const dstPath = path.join(deletedDir, safeName);
  fs.copyFileSync(srcPath, dstPath);
  chmodSecureFile(dstPath);

  // Also preserve immutable fingerprint-indexed copy in certs/vault/ if this is a private key
  try {
    const rawBuf = fs.readFileSync(srcPath);
    if (safeName.toLowerCase().endsWith('.key') || rawBuf.toString('utf-8').includes('PRIVATE KEY')) {
      const cfg = readSslConfig(certsDir);
      archivePrivateKeyToVault(certsDir, safeName, rawBuf, {
        source: 'deleted-backup',
        passphrase: cfg.pfxPassword || undefined,
      });
    }
  } catch {}

  return dstPath;
}

export function listRecoverableSslFiles(certsDir: string): Array<{
  name: string;
  size: number;
  mtime: string;
  role: 'key' | 'cert' | 'ca-bundle' | 'pfx' | 'csr' | 'unknown';
}> {
  const results: Array<{
    name: string;
    size: number;
    mtime: string;
    mtimeMs: number;
    role: 'key' | 'cert' | 'ca-bundle' | 'pfx' | 'csr' | 'unknown';
  }> = [];
  const seen = new Set<string>();

  const candidatesDirs = [getDeletedBackupDir(certsDir), getGeneratedKeysDir(certsDir), getKeyVaultDir(certsDir)];
  for (const dir of candidatesDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const name of fs.readdirSync(dir)) {
        if (name.startsWith('.')) continue;
        const lower = name.toLowerCase();
        if (lower.endsWith('.csr')) continue;
        // Skip files that already exist actively in certsDir
        if (fs.existsSync(path.join(certsDir, name))) continue;
        if (seen.has(name)) continue;

        const fullPath = path.join(dir, name);
        try {
          const st = fs.statSync(fullPath);
          if (!st.isFile()) continue;
          seen.add(name);
          const ext = getSslFileExtension(name);
          const role =
            ext === '.key'
              ? 'key'
              : ext === '.pfx' || ext === '.p12'
                ? 'pfx'
                : ext === '.ca-bundle'
                  ? 'ca-bundle'
                  : ext === '.crt' || ext === '.pem' || ext === '.cer' || ext === '.p7b'
                    ? 'cert'
                    : 'unknown';
          results.push({ name, size: st.size, mtime: st.mtime.toISOString(), mtimeMs: st.mtimeMs, role });
        } catch {}
      }
    } catch {}
  }

  return results
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map(({ name, size, mtime, role }) => ({ name, size, mtime, role }));
}

export function restoreDeletedSslFile(
  certsDir: string,
  fileName: string,
  options?: { spkiSha256?: string; restoreAsName?: string }
): {
  success: boolean;
  fileName?: string;
  error?: string;
} {
  ensureSecureCertsDir(certsDir);
  const cfg = readSslConfig(certsDir);
  const passphrase = cfg.pfxPassword || process.env.PFX_PASSWORD || '';
  const searchDirs = getAllKeySearchDirs(certsDir);

  if (options?.spkiSha256) {
    const cleanSha = String(options.spkiSha256).trim().toLowerCase();
    for (const dir of searchDirs) {
      if (!fs.existsSync(dir)) continue;
      try {
        for (const n of fs.readdirSync(dir)) {
          if (n.startsWith('.') || !n.toLowerCase().endsWith('.key')) continue;
          const p = path.join(dir, n);
          try {
            if (!fs.statSync(p).isFile()) continue;
            const raw = fs.readFileSync(p);
            const info = extractPrivateKeySpkiInfo(raw, passphrase || undefined);
            if (info && info.spkiSha256.toLowerCase() === cleanSha) {
              const vaultRec = (cfg.keyVault || []).find((k) => k.spkiSha256.toLowerCase() === cleanSha);
              const desiredRaw = options.restoreAsName || vaultRec?.originalFileName || fileName || n;
              const safeTarget = sanitizeSslFileName(desiredRaw.endsWith('.key') ? desiredRaw : `${desiredRaw}.key`);
              const dstPath = path.join(certsDir, safeTarget);
              fs.copyFileSync(p, dstPath);
              chmodSecureFile(dstPath);
              return { success: true, fileName: safeTarget };
            }
          } catch {}
        }
      } catch {}
    }
  }

  const safeName = sanitizeSslFileName(fileName);
  if (!safeName || !isAllowedSslFileName(safeName)) {
    return { success: false, error: 'اسم الملف غير صالح للاسترجاع.' };
  }
  const targetRaw = options?.restoreAsName ? sanitizeSslFileName(options.restoreAsName) : safeName;
  const finalTargetName = isAllowedSslFileName(targetRaw) ? targetRaw : safeName;
  const dstPath = path.join(certsDir, finalTargetName);
  if (fs.existsSync(dstPath)) {
    return { success: true, fileName: finalTargetName };
  }
  for (const dir of searchDirs) {
    if (dir === certsDir) continue;
    const srcPath = path.join(dir, safeName);
    if (fs.existsSync(srcPath) && fs.statSync(srcPath).isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      chmodSecureFile(dstPath);
      return { success: true, fileName: finalTargetName };
    }
  }
  return { success: false, error: `لم يتم العثور على نسخة احتياطية للملف (${safeName}).` };
}

export function importOrRestoreCsrFile(
  certsDir: string,
  fileName: string,
  rawBuffer: Buffer
): {
  success: boolean;
  fileName: string;
  csrPem: string;
  domain: string;
  domains: string[];
  publicKeySpkiSha256: string;
  matchedKeyFileName: string | null;
  error?: string;
} {
  ensureSecureCertsDir(certsDir);
  const generatedDir = ensureSecureCertsDir(getGeneratedKeysDir(certsDir));
  const safeName = sanitizeSslFileName(fileName.toLowerCase().endsWith('.csr') ? fileName : `${fileName}.csr`);

  let csrText = rawBuffer.toString('utf-8').trim();
  let csrPem = '';

  if (csrText.includes('-----BEGIN ') && csrText.includes('CERTIFICATE REQUEST-----')) {
    csrPem = csrText.replace(/NEW CERTIFICATE REQUEST/g, 'CERTIFICATE REQUEST').replace(/\r\n/g, '\n');
  } else {
    // Handle binary DER CSR
    const derAsn1 = forge.asn1.fromDer(rawBuffer.toString('binary'));
    const csrObj = forge.pki.certificationRequestFromAsn1(derAsn1);
    csrPem = String(forge.pki.certificationRequestToPem(csrObj)).replace(/\r\n/g, '\n');
  }

  let csrParsed: any;
  try {
    csrParsed = forge.pki.certificationRequestFromPem(csrPem);
  } catch (e: any) {
    throw new Error(`ملف CSR غير صالح أو تالف: ${e?.message || 'صيغة غير معروفة'}`);
  }

  const cnField = csrParsed.subject?.getField?.('CN');
  const primaryDomain = String(cnField?.value || 'ataarates.net').trim().toLowerCase();
  const domains: string[] = primaryDomain ? [primaryDomain] : [];

  try {
    const extReq = csrParsed.getAttribute?.({ name: 'extensionRequest' });
    const sanExt = Array.isArray(extReq?.extensions)
      ? extReq.extensions.find((ex: any) => ex.name === 'subjectAltName')
      : null;
    if (Array.isArray(sanExt?.altNames)) {
      for (const alt of sanExt.altNames) {
        const val = String(alt?.value || alt?.ip || '').trim().toLowerCase();
        if (val && !domains.includes(val)) domains.push(val);
      }
    }
  } catch {}

  const spkiAsn1 = forge.pki.publicKeyToAsn1(csrParsed.publicKey);
  const spkiDer = Buffer.from(forge.asn1.toDer(spkiAsn1).getBytes(), 'binary');
  const publicKeySpkiSha256 = crypto.createHash('sha256').update(spkiDer).digest('hex');

  // Save CSR into certs/generated/ so it persists cleanly
  const targetCsrPath = path.join(generatedDir, safeName);
  fs.writeFileSync(targetCsrPath, `${csrPem.trim()}\n`, { encoding: 'utf-8', mode: 0o644 });

  // Search certs/, certs/generated/, certs/.backup/deleted/, and backup subdirs for a matching private key!
  const matchedKey = findMatchingPrivateKeyBySpkiDer(getAllKeySearchDirs(certsDir), spkiDer);
  let matchedKeyFileName: string | null = null;
  if (matchedKey) {
    matchedKeyFileName = matchedKey.fileName;
    const activeKeyPath = path.join(certsDir, matchedKey.fileName);
    if (!fs.existsSync(activeKeyPath)) {
      fs.copyFileSync(matchedKey.filePath, activeKeyPath);
      chmodSecureFile(activeKeyPath);
    }
  }

  writeSslConfig(certsDir, {
    lastCsrPem: `${csrPem.trim()}\n`,
    lastCsrDomain: primaryDomain,
    lastCsrFileName: safeName,
    ...(matchedKeyFileName ? { lastCsrKeyFileName: matchedKeyFileName } : {}),
    lastCsrPublicKeySha256: publicKeySpkiSha256,
    lastCsrCreatedAt: new Date().toISOString(),
  });

  return {
    success: true,
    fileName: safeName,
    csrPem: `${csrPem.trim()}\n`,
    domain: primaryDomain,
    domains,
    publicKeySpkiSha256,
    matchedKeyFileName,
  };
}

// =========================================================================
// OPTION 2: Windows Certificate Store Pairing (Zero IIS Interaction!)
// Pairs uploaded .crt/.cer/.p7b with CSR private key created on the same Windows Server
// =========================================================================
export interface WindowsStoreCertItem {
  store: string;
  thumbprint: string;
  subject: string;
  issuer: string;
  notAfter: string;
  hasPrivateKey: boolean;
  isPendingRequest: boolean;
  dnsNames: string[];
}

export function listWindowsStoreCertificates(): {
  supported: boolean;
  platform: string;
  certs: WindowsStoreCertItem[];
  error?: string;
} {
  if (process.platform !== 'win32') {
    return {
      supported: false,
      platform: process.platform,
      certs: [],
    };
  }

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$items = @()
$stores = @(
  @{ Path = 'Cert:\\LocalMachine\\My'; Label = 'LocalMachine\\My'; Pending = $false },
  @{ Path = 'Cert:\\LocalMachine\\WebHosting'; Label = 'LocalMachine\\WebHosting'; Pending = $false },
  @{ Path = 'Cert:\\CurrentUser\\My'; Label = 'CurrentUser\\My'; Pending = $false },
  @{ Path = 'Cert:\\LocalMachine\\REQUEST'; Label = 'LocalMachine\\REQUEST'; Pending = $true },
  @{ Path = 'Cert:\\CurrentUser\\REQUEST'; Label = 'CurrentUser\\REQUEST'; Pending = $true }
)
foreach ($st in $stores) {
  if (Test-Path $st.Path) {
    Get-ChildItem $st.Path | ForEach-Object {
      $c = $_
      if ($c.HasPrivateKey) {
        $dns = @()
        try {
          if ($c.DnsNameList) { $dns = @($c.DnsNameList | ForEach-Object { $_.Unicode }) }
        } catch {}
        $items += [PSCustomObject]@{
          store = $st.Label
          thumbprint = $c.Thumbprint
          subject = $c.Subject
          issuer = $c.Issuer
          notAfter = $c.NotAfter.ToString('o')
          hasPrivateKey = [bool]$c.HasPrivateKey
          isPendingRequest = [bool]$st.Pending
          dnsNames = $dns
        }
      }
    }
  }
}
$items | ConvertTo-Json -Depth 4 -Compress
`;
  const tmpPs1 = path.join(os.tmpdir(), `ataa_win_list_${Date.now()}_${Math.random().toString(36).slice(2)}.ps1`);
  try {
    fs.writeFileSync(tmpPs1, psScript, 'utf-8');
    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPs1],
      { encoding: 'utf-8', timeout: 15000 }
    ).trim();
    if (!raw) {
      return { supported: true, platform: process.platform, certs: [] };
    }
    const parsed = JSON.parse(raw);
    const list: WindowsStoreCertItem[] = Array.isArray(parsed) ? parsed : [parsed];
    return { supported: true, platform: process.platform, certs: list.filter(Boolean) };
  } catch (err: any) {
    return {
      supported: true,
      platform: process.platform,
      certs: [],
      error: err?.message || 'تعذر قراءة مخزن شهادات ويندوز.',
    };
  } finally {
    try {
      if (fs.existsSync(tmpPs1)) fs.unlinkSync(tmpPs1);
    } catch {}
  }
}

export async function pairCertificateWithWindowsStore(
  certsDir: string,
  options: {
    targetDomain: string;
    certFileName?: string;
    thumbprint?: string;
    pfxPassword?: string;
  }
): Promise<{
  success: boolean;
  pfxFileName?: string;
  thumbprint?: string;
  store?: string;
  message?: string;
  error?: string;
  code?: string;
}> {
  if (process.platform !== 'win32') {
    return {
      success: false,
      code: 'NOT_WINDOWS',
      error:
        'ميزة الربط مع مخزن شهادات ويندوز تعمل على سيرفر Windows فقط. إذا كنت تنقل الشهادة بين أجهزة، استخدم الخيار 1 (توليد CSR والمفتاح الخاص من داخل البرنامج) أو ارفع ملف .key / .pfx.',
    };
  }

  ensureSecureCertsDir(certsDir);
  const { certFile, caBundleFile, p7bFiles } = classifyCertsDirectory(certsDir);

  let certPath = '';
  if (options.certFileName) {
    const candidate = path.join(certsDir, sanitizeSslFileName(options.certFileName));
    if (fs.existsSync(candidate)) certPath = candidate;
  } else if (certFile) {
    certPath = path.join(certsDir, certFile.name);
  } else if (p7bFiles.length > 0) {
    certPath = path.join(certsDir, p7bFiles[0].name);
  }

  if (!certPath && !options.thumbprint) {
    return {
      success: false,
      code: 'NO_CERT_UPLOADED',
      error: 'يرجى رفع ملف الشهادة (.crt أو .cer أو .p7b) أولاً أو تحديد شهادة من السيرفر للربط.',
    };
  }

  const caBundlePath = caBundleFile ? path.join(certsDir, caBundleFile.name) : '';
  const cfg = readSslConfig(certsDir);
  const passphrase =
    options.pfxPassword !== undefined && options.pfxPassword.length > 0
      ? options.pfxPassword
      : cfg.pfxPassword && cfg.pfxPassword.length > 0
        ? cfg.pfxPassword
        : crypto.randomBytes(18).toString('base64url');

  const safeDomain = sanitizeSslFileName(
    String(options.targetDomain || 'ataarates.net').replace(/^\*\./, '')
  );
  const outPfxName = `${safeDomain}-windows.pfx`;
  const outPfxPath = path.join(certsDir, outPfxName);

  const psScript = `
param(
  [string]$CertPath,
  [string]$CaBundlePath,
  [string]$Thumbprint,
  [string]$OutPfxPath,
  [string]$Passphrase
)
$ErrorActionPreference = 'Stop'

function Find-PairedCert {
  param([string]$TargetThumb, [byte[]]$TargetPubKey)
  $storePaths = @('Cert:\\LocalMachine\\My', 'Cert:\\LocalMachine\\WebHosting', 'Cert:\\CurrentUser\\My')
  foreach ($sp in $storePaths) {
    if (-not (Test-Path $sp)) { continue }
    $all = Get-ChildItem $sp -ErrorAction SilentlyContinue
    foreach ($c in $all) {
      if (-not $c.HasPrivateKey) { continue }
      if ($TargetThumb -and ($c.Thumbprint -ieq $TargetThumb)) {
        return @{ Cert = $c; Store = $sp }
      }
      if ($TargetPubKey -and $TargetPubKey.Length -gt 0) {
        try {
          $pk = $c.GetPublicKey()
          if ($pk.Length -eq $TargetPubKey.Length) {
            $eq = $true
            for ($i = 0; $i -lt $pk.Length; $i++) {
              if ($pk[$i] -ne $TargetPubKey[$i]) { $eq = $false; break }
            }
            if ($eq) { return @{ Cert = $c; Store = $sp } }
          }
        } catch {}
      }
    }
  }
  return $null
}

$targetThumb = $Thumbprint
$targetPubKey = $null
$extraChainCerts = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2Collection

if ($CertPath -and (Test-Path $CertPath)) {
  $col = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2Collection
  $col.Import($CertPath)
  $leaf = $null
  foreach ($c in $col) {
    $isCa = $false
    foreach ($ext in $c.Extensions) {
      if ($ext -is [System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]) {
        if ($ext.CertificateAuthority) { $isCa = $true }
      }
    }
    if (-not $isCa -and -not $leaf) { $leaf = $c } else { [void]$extraChainCerts.Add($c) }
  }
  if (-not $leaf -and $col.Count -gt 0) { $leaf = $col[0] }
  if ($leaf) {
    if (-not $targetThumb) { $targetThumb = $leaf.Thumbprint }
    $targetPubKey = $leaf.GetPublicKey()
  }
}

$found = Find-PairedCert -TargetThumb $targetThumb -TargetPubKey $targetPubKey

if (-not $found -and $CertPath -and (Test-Path $CertPath)) {
  # Attempt pure CryptoAPI pending CSR pairing via certreq (Zero IIS touched!)
  try { & certreq.exe -q -accept $CertPath 2>&1 | Out-Null } catch {}
  $found = Find-PairedCert -TargetThumb $targetThumb -TargetPubKey $targetPubKey
  if (-not $found) {
    try { & certreq.exe -q -user -accept $CertPath 2>&1 | Out-Null } catch {}
    $found = Find-PairedCert -TargetThumb $targetThumb -TargetPubKey $targetPubKey
  }
}

if (-not $found) {
  @{ ok = $false; code = 'NO_MATCHING_KEY'; message = 'لم يتم العثور على مفتاح خاص مطابق لهذه الشهادة داخل مخزن شهادات ويندوز (Personal / REQUEST).' } | ConvertTo-Json -Compress
  exit 0
}

$exportColl = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2Collection
[void]$exportColl.Add($found.Cert)

if ($CaBundlePath -and (Test-Path $CaBundlePath)) {
  try {
    $caText = Get-Content -Path $CaBundlePath -Raw -Encoding UTF8
    $matches = [regex]::Matches($caText, '-----BEGIN CERTIFICATE-----[\\s\\S]*?-----END CERTIFICATE-----')
    foreach ($m in $matches) {
      try {
        $bytes = [System.Text.Encoding]::ASCII.GetBytes($m.Value)
        $caCert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2(,$bytes)
        [void]$exportColl.Add($caCert)
      } catch {}
    }
  } catch {}
}

foreach ($ec in $extraChainCerts) {
  if ($ec.Thumbprint -ine $found.Cert.Thumbprint) {
    [void]$exportColl.Add($ec)
  }
}

try {
  $pfxBytes = $exportColl.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pkcs12, $Passphrase)
  [System.IO.File]::WriteAllBytes($OutPfxPath, $pfxBytes)
  @{ ok = $true; store = $found.Store; thumbprint = $found.Cert.Thumbprint; outPath = $OutPfxPath } | ConvertTo-Json -Compress
} catch {
  $errMsg = $_.Exception.Message
  $code = 'EXPORT_FAILED'
  if ($errMsg -match 'not valid for use in specified state|exportable|Key does not exist') {
    $code = 'NOT_EXPORTABLE'
  } elseif ($errMsg -match 'Access is denied|denied') {
    $code = 'ACCESS_DENIED'
  }
  @{ ok = $false; code = $code; message = $errMsg } | ConvertTo-Json -Compress
}
`;

  const tmpPs1 = path.join(os.tmpdir(), `ataa_win_pair_${Date.now()}_${Math.random().toString(36).slice(2)}.ps1`);
  try {
    fs.writeFileSync(tmpPs1, psScript, 'utf-8');
    const raw = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        tmpPs1,
        '-CertPath',
        certPath,
        '-CaBundlePath',
        caBundlePath,
        '-Thumbprint',
        options.thumbprint || '',
        '-OutPfxPath',
        outPfxPath,
        '-Passphrase',
        passphrase,
      ],
      { encoding: 'utf-8', timeout: 25000 }
    ).trim();

    const parsed = JSON.parse(raw || '{}');
    if (!parsed.ok) {
      if (parsed.code === 'NOT_EXPORTABLE') {
        return {
          success: false,
          code: 'NOT_EXPORTABLE',
          error:
            'المفتاح الخاص في ويندوز محمي بوضع "غير قابل للتصدير (Non-Exportable)". الحل السريع: استخدم الخيار الأول (توليد CSR والمفتاح الخاص من داخل البرنامج) ثم اطلب Reissue للشهادة من موقع الشهادة.',
        };
      }
      if (parsed.code === 'ACCESS_DENIED') {
        return {
          success: false,
          code: 'ACCESS_DENIED',
          error:
            'تم رفض الوصول إلى المفتاح الخاص في مخزن ويندوز — شغّل السيرفر بصلاحيات المسؤول (Run as Administrator) ثم أعد المحاولة.',
        };
      }
      return {
        success: false,
        code: parsed.code || 'PAIR_FAILED',
        error:
          parsed.message ||
          'تعذر ربط الشهادة بالمفتاح الخاص على هذا السيرفر. تأكد من أن الـ CSR تم توليده على هذا السيرفر نفسه أو استخدم الخيار 1.',
      };
    }

    chmodSecureFile(outPfxPath);
    writeSslConfig(certsDir, { pfxPassword: passphrase });

    return {
      success: true,
      pfxFileName: outPfxName,
      thumbprint: parsed.thumbprint,
      store: parsed.store,
      message: `تم ربط الشهادة بالمفتاح الخاص المحفوظ في سيرفر الويندوز (${parsed.store}) وتصديرها بنجاح إلى ${outPfxName}!`,
    };
  } catch (err: any) {
    return {
      success: false,
      code: 'POWERSHELL_ERROR',
      error: `فشل تنفيذ ربط الشهادة مع مخزن ويندوز: ${err?.message || 'خطأ غير معروف'}`,
    };
  } finally {
    try {
      if (fs.existsSync(tmpPs1)) fs.unlinkSync(tmpPs1);
    } catch {}
  }
}
