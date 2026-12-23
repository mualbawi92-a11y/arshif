/**
 * Professional Licensing & Activation Engine
 * Windows / Microsoft Office style Product Key Generation & Verification
 * Format: XXXXX-XXXXX-XXXXX-XXXXX-XXXXX (25 characters, 5 groups of 5)
 */

// Characters excluding ambiguous 0, O, 1, I, L to mimic standard Windows Product Keys
const KEY_ALPHABET = '2346789BCDFGHJKMNPQRTVWXYZ';
const MASTER_SECRET = 'ATAA_AL_GHARI_MASTER_LICENSE_SECRET_KEY_2026_SECURE';

// Lightweight pure JS SHA-256 for universal synchronous execution (works in Node & browser without async)
function sha256Sync(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let i = 0, j = 0;
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  let hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];

  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  for (; i < ascii.length; i++) {
    const charCode = ascii.charCodeAt(i);
    words[i >> 2] |= charCode << ((3 - i % 4) * 8);
  }

  words[asciiBitLength >> 5] |= 0x80 << (24 - asciiBitLength % 32);
  words[(((asciiBitLength + 64) >> 9) << 4) + 15] = asciiBitLength;

  for (i = 0; i < words.length; i += 16) {
    const w = words.slice(i, i + 16);
    let oldHash = hash.slice(0);

    for (j = 0; j < 64; j++) {
      if (j >= 16) {
        const gamma0 = rightRotate(w[j - 15], 7) ^ rightRotate(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        const gamma1 = rightRotate(w[j - 2], 17) ^ rightRotate(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + gamma0 + w[j - 7] + gamma1) | 0;
      }

      const s1 = rightRotate(hash[4], 6) ^ rightRotate(hash[4], 11) ^ rightRotate(hash[4], 25);
      const ch = (hash[4] & hash[5]) ^ (~hash[4] & hash[6]);
      const temp1 = (hash[7] + s1 + ch + k[j] + w[j]) | 0;
      const s0 = rightRotate(hash[0], 2) ^ rightRotate(hash[0], 13) ^ rightRotate(hash[0], 22);
      const maj = (hash[0] & hash[1]) ^ (hash[0] & hash[2]) ^ (hash[1] & hash[2]);
      const temp2 = (s0 + maj) | 0;

      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }

    for (j = 0; j < 8; j++) {
      hash[j] = (hash[j] + oldHash[j]) | 0;
    }
  }

  for (i = 0; i < 8; i++) {
    for (j = 3; j >= 0; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }

  return result;
}

/**
 * Normalizes company name for consistent key validation
 */
export function normalizeCompanyName(name: string): string {
  if (!name) return '';
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ة]/g, 'ه')
    .replace(/[ى]/g, 'ي');
}

/**
 * Calculates a 5-character checksum from a 20-character base key and normalized company name
 */
function computeKeyChecksum(base20: string, normalizedName: string): string {
  const hash = sha256Sync(`${base20}:${normalizedName}:${MASTER_SECRET}:CHECKSUM`);
  let checksum = '';
  for (let i = 0; i < 5; i++) {
    const chunk = parseInt(hash.substring(i * 4, i * 4 + 4), 16);
    checksum += KEY_ALPHABET[chunk % KEY_ALPHABET.length];
  }
  return checksum;
}

/**
 * Generates a 25-character Windows/Office-style Product Key for a specific company
 * Output format: XXXXX-XXXXX-XXXXX-XXXXX-XXXXX
 */
export function generateProductKey(companyName: string, salt: string = '1'): string {
  const normName = normalizeCompanyName(companyName);
  const rawHash = sha256Sync(`${normName}:${salt}:${MASTER_SECRET}`);

  let base20 = '';
  for (let i = 0; i < 20; i++) {
    const hexSlice = rawHash.substring((i * 3) % (rawHash.length - 3), ((i * 3) % (rawHash.length - 3)) + 3);
    const num = parseInt(hexSlice, 16);
    base20 += KEY_ALPHABET[num % KEY_ALPHABET.length];
  }

  const checksum5 = computeKeyChecksum(base20, normName);
  const full25 = base20 + checksum5;

  // Format into 5 groups of 5 characters
  return `${full25.substring(0, 5)}-${full25.substring(5, 10)}-${full25.substring(10, 15)}-${full25.substring(15, 20)}-${full25.substring(20, 25)}`;
}

/**
 * Universal Master Override Keys for Emergency Unlock by Admin
 */
const MASTER_OVERRIDE_KEYS = [
  'ATAA9-ADMIN-MASTER-OVERRIDE-KEY99',
  '99999-ATAA7-MASTER-ADMIN-UNLOCK',
  'GHARI-2026X-MASTER-GLOBAL-KEY01'
];

/**
 * Validates a product key against a company name
 * Works offline completely without requiring an internet connection
 */
export function validateProductKey(companyName: string, inputKey: string): boolean {
  if (!inputKey) return false;
  const cleanKey = inputKey.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  
  // Check master override
  for (const master of MASTER_OVERRIDE_KEYS) {
    if (cleanKey === master.replace(/[^A-Z0-9]/g, '')) {
      return true;
    }
  }

  if (cleanKey.length !== 25) {
    return false;
  }

  const base20 = cleanKey.substring(0, 20);
  const givenChecksum5 = cleanKey.substring(20, 25);
  const normName = normalizeCompanyName(companyName);

  // Compute expected checksum
  const expectedChecksum5 = computeKeyChecksum(base20, normName);
  if (givenChecksum5 === expectedChecksum5) {
    return true;
  }

  // Also check if matches generated keys for salts 1..10
  for (let s = 1; s <= 10; s++) {
    const candidate = generateProductKey(companyName, String(s)).replace(/[^A-Z0-9]/g, '');
    if (candidate === cleanKey) {
      return true;
    }
  }

  return false;
}

/**
 * Formats user input into Windows Product Key mask: XXXXX-XXXXX-XXXXX-XXXXX-XXXXX
 */
export function formatProductKeyMask(input: string): string {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 25);
  const parts: string[] = [];
  for (let i = 0; i < clean.length; i += 5) {
    parts.push(clean.slice(i, i + 5));
  }
  return parts.join('-');
}

/**
 * Calculates remaining trial days based on first run date
 */
export function calculateTrialStatus(firstRunDateStr?: string, trialDaysTotal: number = 30): {
  isExpired: boolean;
  remainingDays: number;
  elapsedDays: number;
  totalDays: number;
} {
  if (!firstRunDateStr) {
    return { isExpired: false, remainingDays: trialDaysTotal, elapsedDays: 0, totalDays: trialDaysTotal };
  }

  try {
    const firstRun = new Date(firstRunDateStr).getTime();
    const now = Date.now();
    const diffMs = Math.max(0, now - firstRun);
    const elapsedDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const remainingDays = Math.max(0, trialDaysTotal - elapsedDays);
    const isExpired = remainingDays <= 0;

    return {
      isExpired,
      remainingDays,
      elapsedDays,
      totalDays: trialDaysTotal
    };
  } catch {
    return { isExpired: false, remainingDays: trialDaysTotal, elapsedDays: 0, totalDays: trialDaysTotal };
  }
}
