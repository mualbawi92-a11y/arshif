/**
 * Pure Web-standard Client-Side APK Channel & URL Injector.
 * Works seamlessly in all modern browsers without requiring any backend Node.js tools,
 * Android SDK, JDK, or server-side build steps.
 * Injects displayUrl and branch metadata into APK Signing Block (ID 0x71777777).
 */

export interface ApkConfigPayload {
  displayUrl: string;
  branchSlug?: string;
  branchName?: string;
  companyName?: string;
  generatedAt?: string;
}

const APK_SIG_MAGIC = new Uint8Array([
  0x41, 0x50, 0x4b, 0x20, 0x53, 0x69, 0x67, 0x20, 0x42, 0x6c, 0x6f, 0x63, 0x6b, 0x20, 0x34, 0x32
]); // "APK Sig Block 42"

const EOCD_SIGNATURE = new Uint8Array([0x50, 0x4b, 0x05, 0x06]);
const CHANNEL_PAIR_ID = 0x71777777; // Walle / ATAA Rates Channel ID

function findSubarray(source: Uint8Array, pattern: Uint8Array): number {
  if (pattern.length === 0 || source.length < pattern.length) return -1;
  const limit = source.length - pattern.length;
  for (let i = 0; i <= limit; i++) {
    let match = true;
    for (let j = 0; j < pattern.length; j++) {
      if (source[i + j] !== pattern[j]) {
        match = false;
        break;
      }
    }
    if (match) return i;
  }
  return -1;
}

function findLastSubarray(source: Uint8Array, pattern: Uint8Array): number {
  if (pattern.length === 0 || source.length < pattern.length) return -1;
  const limit = source.length - pattern.length;
  for (let i = limit; i >= 0; i--) {
    let match = true;
    for (let j = 0; j < pattern.length; j++) {
      if (source[i + j] !== pattern[j]) {
        match = false;
        break;
      }
    }
    if (match) return i;
  }
  return -1;
}

export function injectApkConfigInBrowser(
  baseApkBytes: Uint8Array,
  config: ApkConfigPayload
): Uint8Array {
  try {
    // Prepare payload
    const payloadToEmbed = {
      ...config,
      generatedAt: config.generatedAt || new Date().toISOString()
    };
    const encoder = new TextEncoder();
    const payloadBytes = encoder.encode(JSON.stringify(payloadToEmbed));

    // Channel block: [8 bytes pair length: 4 + payloadLen][4 bytes ID: 0x71777777][payloadBytes]
    const pairLength = 4 + payloadBytes.length;
    const channelBlock = new Uint8Array(8 + 4 + payloadBytes.length);
    const chView = new DataView(channelBlock.buffer);
    chView.setBigUint64(0, BigInt(pairLength), true);
    chView.setUint32(8, CHANNEL_PAIR_ID, true);
    channelBlock.set(payloadBytes, 12);

    const magicIdx = findSubarray(baseApkBytes, APK_SIG_MAGIC);

    if (magicIdx !== -1) {
      // Existing APK Signing Block found: expand and append pair
      const view = new DataView(
        baseApkBytes.buffer,
        baseApkBytes.byteOffset,
        baseApkBytes.byteLength
      );

      const oldBlockSize = view.getBigUint64(magicIdx - 8, true);
      const blockStart = magicIdx - Number(oldBlockSize) + 8;
      if (blockStart >= 0 && blockStart < magicIdx) {
        const newTotalBlockSize = oldBlockSize + BigInt(channelBlock.length);
        const newSizeBuf = new Uint8Array(8);
        new DataView(newSizeBuf.buffer).setBigUint64(0, newTotalBlockSize, true);

        const existingPairs = baseApkBytes.subarray(blockStart + 8, magicIdx - 8);
        const magicBuf = baseApkBytes.subarray(magicIdx, magicIdx + 16);

        // New signing block: [8-byte size][existingPairs][channelBlock][8-byte size][magic]
        const newSigningBlockLen = 8 + existingPairs.length + channelBlock.length + 8 + 16;
        const newSigningBlock = new Uint8Array(newSigningBlockLen);
        let pos = 0;
        newSigningBlock.set(newSizeBuf, pos);
        pos += 8;
        newSigningBlock.set(existingPairs, pos);
        pos += existingPairs.length;
        newSigningBlock.set(channelBlock, pos);
        pos += channelBlock.length;
        newSigningBlock.set(newSizeBuf, pos);
        pos += 8;
        newSigningBlock.set(magicBuf, pos);

        const beforeBlock = baseApkBytes.subarray(0, blockStart);
        const afterBlock = baseApkBytes.subarray(magicIdx + 16);

        const totalLength = beforeBlock.length + newSigningBlock.length + afterBlock.length;
        const customApk = new Uint8Array(totalLength);
        customApk.set(beforeBlock, 0);
        customApk.set(newSigningBlock, beforeBlock.length);
        customApk.set(afterBlock, beforeBlock.length + newSigningBlock.length);

        // Fix EOCD central directory offset
        const eocdIndex = findLastSubarray(customApk, EOCD_SIGNATURE);
        if (eocdIndex !== -1 && eocdIndex + 22 <= customApk.length) {
          const resView = new DataView(
            customApk.buffer,
            customApk.byteOffset,
            customApk.byteLength
          );
          const oldCdOffset = resView.getUint32(eocdIndex + 16, true);
          resView.setUint32(eocdIndex + 16, oldCdOffset + channelBlock.length, true);
        }

        return customApk;
      }
    }

    // No existing APK Signing Block: construct and insert a new one right before the ZIP Central Directory
    const eocdIndex = findLastSubarray(baseApkBytes, EOCD_SIGNATURE);
    if (eocdIndex !== -1 && eocdIndex + 22 <= baseApkBytes.length) {
      const origView = new DataView(
        baseApkBytes.buffer,
        baseApkBytes.byteOffset,
        baseApkBytes.byteLength
      );
      const cdOffset = origView.getUint32(eocdIndex + 16, true);

      if (cdOffset > 0 && cdOffset <= eocdIndex) {
        // APK Signing Block format:
        // [8 bytes: blockSize][channelBlock pairs...][8 bytes: blockSize][16 bytes: magic]
        const blockSize = BigInt(channelBlock.length + 8 + 16);
        const sizeBuf = new Uint8Array(8);
        new DataView(sizeBuf.buffer).setBigUint64(0, blockSize, true);

        const fullBlockLen = 8 + channelBlock.length + 8 + 16;
        const fullBlock = new Uint8Array(fullBlockLen);
        let bpos = 0;
        fullBlock.set(sizeBuf, bpos);
        bpos += 8;
        fullBlock.set(channelBlock, bpos);
        bpos += channelBlock.length;
        fullBlock.set(sizeBuf, bpos);
        bpos += 8;
        fullBlock.set(APK_SIG_MAGIC, bpos);

        const beforeCd = baseApkBytes.subarray(0, cdOffset);
        const cdAndEocd = new Uint8Array(baseApkBytes.subarray(cdOffset));

        // Update CD offset in EOCD
        const newCdOffset = cdOffset + fullBlockLen;
        const eocdRelOffset = eocdIndex - cdOffset;
        const cdView = new DataView(cdAndEocd.buffer, cdAndEocd.byteOffset, cdAndEocd.byteLength);
        cdView.setUint32(eocdRelOffset + 16, newCdOffset, true);

        const customApk = new Uint8Array(beforeCd.length + fullBlock.length + cdAndEocd.length);
        customApk.set(beforeCd, 0);
        customApk.set(fullBlock, beforeCd.length);
        customApk.set(cdAndEocd, beforeCd.length + fullBlock.length);

        return customApk;
      }
    }

    // Fallback if ZIP structure could not be parsed: return base APK
    console.warn('[APK Injector]: Could not locate central directory, using base APK.');
    return baseApkBytes;
  } catch (err: any) {
    console.warn('[APK Injector]: Error injecting custom config, returning base APK:', err?.message);
    return baseApkBytes;
  }
}

/**
 * Triggers a direct file download in the user's browser from an ArrayBuffer / Uint8Array.
 */
export function downloadBytesInBrowser(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/vnd.android.package-archive'
): void {
  const blob = new Blob([bytes.slice()], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}
