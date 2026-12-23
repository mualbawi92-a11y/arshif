export interface BrowserCsrOptions {
  domain: string;
  keySize?: 2048 | 4096;
  includeWww?: boolean;
  country?: string;
  state?: string;
  locality?: string;
  organization?: string;
  organizationalUnit?: string;
}

export interface BrowserCsrResult {
  csrPem: string;
  keyPem: string;
  csrFileName: string;
  keyFileName: string;
  keyBits: 2048 | 4096;
  country: string;
  organization: string;
  domains: string[];
  createdAt: string;
}

function concatUint8(arrays: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function derEncodeLength(len: number): Uint8Array {
  if (len < 0x80) return new Uint8Array([len]);
  const bytes: number[] = [];
  let tmp = len;
  while (tmp > 0) {
    bytes.unshift(tmp & 0xff);
    tmp >>= 8;
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function derWrap(tag: number, content: Uint8Array): Uint8Array {
  return concatUint8([new Uint8Array([tag]), derEncodeLength(content.length), content]);
}

function derOid(oid: string): Uint8Array {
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
  return derWrap(0x06, new Uint8Array(out));
}

function derBitString(buf: Uint8Array): Uint8Array {
  return derWrap(0x03, concatUint8([new Uint8Array([0x00]), buf]));
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function formatPem(label: string, derBytes: Uint8Array): string {
  const b64 = uint8ToBase64(derBytes);
  const lines = b64.match(/.{1,64}/g)?.join('\n') || b64;
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----\n`;
}

function isIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

async function generateViaForge(params: {
  cleanDomain: string;
  keyBits: 2048 | 4096;
  sanList: string[];
  country: string;
  state: string;
  locality: string;
  org: string;
  ou: string;
}): Promise<{ csrPem: string; keyPem: string }> {
  const forgeModule = await import('node-forge');
  const forge: any = (forgeModule as any).default || forgeModule;

  const keys = await new Promise<any>((resolve, reject) => {
    try {
      forge.pki.rsa.generateKeyPair(
        { bits: params.keyBits, e: 0x10001 },
        (err: any, keypair: any) => {
          if (err) reject(err);
          else resolve(keypair);
        }
      );
    } catch (e) {
      reject(e);
    }
  });

  const csr = forge.pki.createCertificationRequest();
  csr.publicKey = keys.publicKey;
  csr.setSubject([
    { name: 'countryName', value: params.country },
    { name: 'stateOrProvinceName', value: params.state },
    { name: 'localityName', value: params.locality },
    { name: 'organizationName', value: params.org },
    { name: 'organizationalUnitName', value: params.ou },
    { name: 'commonName', value: params.cleanDomain },
  ]);

  csr.setAttributes([
    {
      name: 'extensionRequest',
      extensions: [
        {
          name: 'subjectAltName',
          altNames: params.sanList.map((host) =>
            isIpv4(host) ? { type: 7, ip: host } : { type: 2, value: host }
          ),
        },
      ],
    },
  ]);

  csr.sign(keys.privateKey, forge.md.sha256.create());
  const csrPem = String(forge.pki.certificationRequestToPem(csr)).replace(/\r\n/g, '\n');

  const rsaAsn1 = forge.pki.privateKeyToAsn1(keys.privateKey);
  const pkcs8Asn1 = forge.pki.wrapRsaPrivateKey(rsaAsn1);
  const keyPem = String(forge.pki.privateKeyInfoToPem(pkcs8Asn1)).replace(/\r\n/g, '\n');

  return { csrPem, keyPem };
}

export async function generateBrowserCsrAndKey(
  options: BrowserCsrOptions,
  subtleOverride?: SubtleCrypto | null
): Promise<BrowserCsrResult> {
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
    !isIpv4(cleanDomain)
  ) {
    sanList.push(`www.${cleanDomain}`);
  }

  const country = String(options.country || 'IQ').trim().toUpperCase().slice(0, 2) || 'IQ';
  const state = String(options.state || 'NAJAF').trim() || 'NAJAF';
  const locality = String(options.locality || 'NAJAF').trim() || 'NAJAF';
  const org = String(options.organization || 'ATAA').trim() || 'ATAA';
  const ou = String(options.organizationalUnit || org || 'ATAA').trim() || 'ATAA';

  const safeBase = cleanDomain.replace(/^\*\./, 'wildcard_').replace(/[^a-zA-Z0-9._-]/g, '_');

  const subtle =
    subtleOverride === undefined
      ? typeof globalThis !== 'undefined' && globalThis.crypto?.subtle
        ? globalThis.crypto.subtle
        : null
      : subtleOverride;

  if (!subtle) {
    // Plain HTTP non-localhost origin fallback (where browser crypto.subtle is unavailable)
    const { csrPem, keyPem } = await generateViaForge({
      cleanDomain,
      keyBits,
      sanList,
      country,
      state,
      locality,
      org,
      ou,
    });
    return {
      csrPem,
      keyPem,
      csrFileName: `${safeBase}.csr`,
      keyFileName: `${safeBase}.key`,
      keyBits,
      country,
      organization: org,
      domains: sanList,
      createdAt: new Date().toISOString(),
    };
  }

  const keyPair = await subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: keyBits,
      publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const [spkiBuf, pkcs8Buf] = await Promise.all([
    subtle.exportKey('spki', keyPair.publicKey),
    subtle.exportKey('pkcs8', keyPair.privateKey),
  ]);

  const spkiDer = new Uint8Array(spkiBuf);
  const pkcs8Der = new Uint8Array(pkcs8Buf);
  const keyPem = formatPem('PRIVATE KEY', pkcs8Der);

  const encoder = new TextEncoder();
  const makeRdn = (oid: string, value: string, tag: number = 0x0c): Uint8Array => {
    const valBytes = encoder.encode(value);
    return derWrap(0x31, derWrap(0x30, concatUint8([derOid(oid), derWrap(tag, valBytes)])));
  };

  const rdns = [
    makeRdn('2.5.4.6', country, 0x13),
    makeRdn('2.5.4.8', state, 0x0c),
    makeRdn('2.5.4.7', locality, 0x0c),
    makeRdn('2.5.4.10', org, 0x0c),
    makeRdn('2.5.4.11', ou, 0x0c),
    makeRdn('2.5.4.3', cleanDomain, 0x0c),
  ];
  const subjectDer = derWrap(0x30, concatUint8(rdns));

  const generalNames = sanList.map((host) => {
    if (isIpv4(host)) {
      const ipBytes = new Uint8Array(host.split('.').map((n) => parseInt(n, 10)));
      return derWrap(0x87, ipBytes);
    }
    return derWrap(0x82, encoder.encode(host));
  });

  const sanExtValue = derWrap(0x04, derWrap(0x30, concatUint8(generalNames)));
  const sanExt = derWrap(0x30, concatUint8([derOid('2.5.29.17'), sanExtValue]));
  const extReqAttr = derWrap(
    0x30,
    concatUint8([derOid('1.2.840.113549.1.9.14'), derWrap(0x31, derWrap(0x30, sanExt))])
  );
  const attributesDer = derWrap(0xa0, extReqAttr);
  const versionDer = derWrap(0x02, new Uint8Array([0x00]));

  const certRequestInfoDer = derWrap(
    0x30,
    concatUint8([versionDer, subjectDer, spkiDer, attributesDer])
  );

  const sigAlgInput = new Uint8Array(certRequestInfoDer.length);
  sigAlgInput.set(certRequestInfoDer);
  const sigBuf = await subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, keyPair.privateKey, sigAlgInput);
  const signatureDer = derBitString(new Uint8Array(sigBuf));

  const sigAlgDer = derWrap(
    0x30,
    concatUint8([derOid('1.2.840.113549.1.1.11'), new Uint8Array([0x05, 0x00])])
  );

  const csrDer = derWrap(0x30, concatUint8([certRequestInfoDer, sigAlgDer, signatureDer]));
  const csrPem = formatPem('CERTIFICATE REQUEST', csrDer);

  return {
    csrPem,
    keyPem,
    csrFileName: `${safeBase}.csr`,
    keyFileName: `${safeBase}.key`,
    keyBits,
    country,
    organization: org,
    domains: sanList,
    createdAt: new Date().toISOString(),
  };
}

export async function inspectPemOrCsrText(
  rawText: string,
  originalFileName?: string
): Promise<{
  kind: 'private-key' | 'csr' | 'ca-bundle' | 'cert' | 'unknown';
  suggestedFileName: string;
  normalizedText: string;
  domain?: string;
  domains?: string[];
}> {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const baseName = String(originalFileName || 'ssl_file').replace(/\.txt$/i, '');

  if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(normalized)) {
    const outName = baseName.toLowerCase().endsWith('.key') || baseName.toLowerCase().endsWith('.pem')
      ? baseName
      : `${baseName.replace(/\.[^.]+$/, '') || 'private'}.key`;
    return {
      kind: 'private-key',
      suggestedFileName: outName,
      normalizedText: `${normalized}\n`,
    };
  }

  if (/-----BEGIN (NEW )?CERTIFICATE REQUEST-----/.test(normalized)) {
    const cleanCsrPem = normalized.replace(/NEW CERTIFICATE REQUEST/g, 'CERTIFICATE REQUEST');
    let domain = '';
    const domains: string[] = [];
    try {
      const forgeModule = await import('node-forge');
      const forge: any = (forgeModule as any).default || forgeModule;
      const parsed = forge.pki.certificationRequestFromPem(cleanCsrPem);
      const cn = String(parsed.subject?.getField?.('CN')?.value || '').trim().toLowerCase();
      if (cn) {
        domain = cn;
        domains.push(cn);
      }
      const extReq = parsed.getAttribute?.({ name: 'extensionRequest' });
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
    const outName = baseName.toLowerCase().endsWith('.csr')
      ? baseName
      : `${(domain || baseName.replace(/\.[^.]+$/, '') || 'request').replace(/[^a-zA-Z0-9._-]/g, '_')}.csr`;
    return {
      kind: 'csr',
      suggestedFileName: outName,
      normalizedText: `${cleanCsrPem}\n`,
      domain: domain || undefined,
      domains,
    };
  }

  const certMatches = normalized.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) || [];
  const looksLikeBundleName =
    baseName.toLowerCase().endsWith('.ca-bundle') ||
    /ca[-_]?bundle|chain|intermediate|rootca/i.test(baseName);
  if (certMatches.length > 1 || (certMatches.length === 1 && looksLikeBundleName)) {
    const outName =
      baseName.toLowerCase().endsWith('.ca-bundle') || baseName.toLowerCase().endsWith('.pem')
        ? baseName
        : `${baseName.replace(/\.[^.]+$/, '') || 'chain'}.ca-bundle`;
    return {
      kind: 'ca-bundle',
      suggestedFileName: outName,
      normalizedText: `${normalized}\n`,
    };
  }

  if (certMatches.length === 1) {
    const outName =
      /\.(crt|cer|pem)$/i.test(baseName)
        ? baseName
        : `${baseName.replace(/\.[^.]+$/, '') || 'certificate'}.crt`;
    return {
      kind: 'cert',
      suggestedFileName: outName,
      normalizedText: `${normalized}\n`,
    };
  }

  return {
    kind: 'unknown',
    suggestedFileName: originalFileName || 'ssl_file.pem',
    normalizedText: normalized,
  };
}

