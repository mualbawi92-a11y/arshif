export interface BrowserUsbEndpoint {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
}

export interface BrowserUsbAlternate {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: BrowserUsbEndpoint[];
}

export interface BrowserUsbInterface {
  interfaceNumber: number;
  alternates: BrowserUsbAlternate[];
}

export interface BrowserUsbDevice {
  vendorId: number;
  productId: number;
  serialNumber?: string;
  manufacturerName?: string;
  productName?: string;
  opened: boolean;
  configuration: {
    configurationValue: number;
    interfaces: BrowserUsbInterface[];
  } | null;
  configurations?: Array<{
    configurationValue: number;
    interfaces: BrowserUsbInterface[];
  }>;
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  selectAlternateInterface(interfaceNumber: number, alternateSetting: number): Promise<void>;
  transferIn(endpointNumber: number, length: number): Promise<{ status: string; data?: DataView }>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<{ status: string; bytesWritten: number }>;
}

function buildEsclScanTicketXml(dpi: number, colorMode: 'color' | 'grayscale' | 'bw'): string {
  const mode = colorMode === 'color' ? 'RGB24' : 'Grayscale8';
  const safeDpi = dpi === 150 || dpi === 300 || dpi === 600 ? dpi : 300;
  return `<?xml version="1.0" encoding="UTF-8"?>
<scan:ScanSettings xmlns:pwg="http://www.pwg.org/schemas/2010/12/sm" xmlns:scan="http://schemas.hp.com/imaging/escl/2011/05/03">
  <pwg:Version>2.6</pwg:Version>
  <scan:Intent>Document</scan:Intent>
  <pwg:ScanRegions>
    <pwg:ScanRegion>
      <pwg:ContentRegionUnits>escl:ThreeHundredthsOfInches</pwg:ContentRegionUnits>
      <pwg:XOffset>0</pwg:XOffset>
      <pwg:YOffset>0</pwg:YOffset>
      <pwg:Width>2480</pwg:Width>
      <pwg:Height>3508</pwg:Height>
    </pwg:ScanRegion>
  </pwg:ScanRegions>
  <pwg:InputSource>Platen</pwg:InputSource>
  <scan:ColorMode>${mode}</scan:ColorMode>
  <scan:DocumentFormat>image/jpeg</scan:DocumentFormat>
  <scan:XResolution>${safeDpi}</scan:XResolution>
  <scan:YResolution>${safeDpi}</scan:YResolution>
</scan:ScanSettings>`;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function findSequence(haystack: Uint8Array, needle: Uint8Array, start = 0): number {
  outer: for (let i = start; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function decodeChunkedBody(raw: Uint8Array): Uint8Array {
  const decoder = new TextDecoder('ascii');
  const parts: Uint8Array[] = [];
  let pos = 0;
  const crlf = new Uint8Array([13, 10]);

  while (pos < raw.length) {
    const lineEnd = findSequence(raw, crlf, pos);
    if (lineEnd < 0) break;
    const sizeHex = decoder.decode(raw.slice(pos, lineEnd)).split(';')[0].trim();
    const chunkSize = parseInt(sizeHex, 16);
    if (!Number.isFinite(chunkSize) || chunkSize === 0) break;
    const dataStart = lineEnd + 2;
    const dataEnd = Math.min(dataStart + chunkSize, raw.length);
    parts.push(raw.slice(dataStart, dataEnd));
    pos = dataEnd + 2;
  }

  return concatUint8Arrays(parts);
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة المسحوبة'));
    reader.readAsDataURL(blob);
  });
}

async function fetchLocalNetwork(url: string, init: RequestInit = {}): Promise<Response> {
  const optsWithSpace: RequestInit & { targetAddressSpace?: string } = {
    ...init,
    mode: 'cors',
    targetAddressSpace: 'local',
  };
  try {
    return await fetch(url, optsWithSpace);
  } catch {
    return await fetch(url, { ...init, mode: 'cors' });
  }
}

export class BrowserScannerService {
  public static isWebUsbSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean((navigator as any).usb?.requestDevice);
  }

  public static isUsbDeviceId(dev: BrowserUsbDevice): string {
    return `webusb:${dev.vendorId}:${dev.productId}:${dev.serialNumber || dev.productName || '0'}`;
  }

  public static hasIppUsbInterface(dev: BrowserUsbDevice): boolean {
    const configs = [
      ...(dev.configuration ? [dev.configuration] : []),
      ...(Array.isArray(dev.configurations) ? dev.configurations : []),
    ];
    for (const cfg of configs) {
      for (const iface of cfg.interfaces || []) {
        for (const alt of iface.alternates || []) {
          const epIn = alt.endpoints?.find((e) => e.direction === 'in' && e.type === 'bulk');
          const epOut = alt.endpoints?.find((e) => e.direction === 'out' && e.type === 'bulk');
          if (
            epIn &&
            epOut &&
            alt.interfaceClass === 7 &&
            alt.interfaceSubclass === 1 &&
            alt.interfaceProtocol === 4
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public static async getAuthorizedUsbDevices(): Promise<BrowserUsbDevice[]> {
    try {
      const usb = (navigator as any).usb;
      if (!usb?.getDevices) return [];
      const list = (await usb.getDevices()) as BrowserUsbDevice[];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  public static async forgetAllUsbDevices(): Promise<void> {
    try {
      const list = await this.getAuthorizedUsbDevices();
      for (const dev of list) {
        try {
          if (typeof (dev as any)?.forget === 'function') {
            await (dev as any).forget();
          }
        } catch {}
      }
    } catch {}
  }

  /**
   * يستدعي إذن المتصفح الأصلي مباشرةً لاختيار جهاز سكنر USB (مثل أذونات الصوت والموقع)
   */
  public static async requestUsbScannerPermission(
    showAllUsb: boolean = false
  ): Promise<BrowserUsbDevice> {
    const usb = (navigator as any).usb;
    if (!usb?.requestDevice) {
      throw new Error('المتصفح الحالي لا يدعم إذن WebUSB — استخدم كاميرا المستندات أو سكنر الشبكة.');
    }
    const scannerFilters = showAllUsb
      ? []
      : [
          { classCode: 6 }, // USB Still Image / Scanner Class
          { classCode: 7 }, // USB IPP-USB / Multifunction Scanner & Printer
          { vendorId: 0x04a9 }, // Canon
          { vendorId: 0x1083 }, // Canon Electronics (DR-series document scanners)
          { vendorId: 0x04b8 }, // Epson
          { vendorId: 0x03f0 }, // HP
          { vendorId: 0x04f9 }, // Brother
          { vendorId: 0x04c5 }, // Fujitsu
          { vendorId: 0x040a }, // Kodak
          { vendorId: 0x0924 }, // Xerox
          { vendorId: 0x0550 }, // Fuji Xerox
          { vendorId: 0x07b3 }, // Plustek
          { vendorId: 0x0638 }, // Avision
          { vendorId: 0x0482 }, // Kyocera
          { vendorId: 0x043d }, // Lexmark
          { vendorId: 0x05ca }, // Ricoh
          { vendorId: 0x04e8 }, // Samsung
          { vendorId: 0x06bc }, // OKI
          { vendorId: 0x04da }, // Panasonic
          { vendorId: 0x23ab }, // Pantum
          { vendorId: 0x14d0 }, // Pantum / Lenovo Printer
          { vendorId: 0x04dd }, // Sharp
          { vendorId: 0x132b }, // Konica Minolta
          { vendorId: 0x08a6 }, // Toshiba
          { vendorId: 0x413c }, // Dell
          { vendorId: 0x04a7 }, // Visioneer
          { vendorId: 0x05da }, // Microtek
          { vendorId: 0x055f }, // Mustek
          { vendorId: 0x1606 }, // UMAX
          { vendorId: 0x04a5 }, // BenQ
          { vendorId: 0x0458 }, // Genius
          { vendorId: 0x18a5 }, // Ambir
          { vendorId: 0x2fc5 }, // CZUR
          { vendorId: 0x1a86 }, // QinHeng / Document Scanner USB
          { vendorId: 0x1366 }, // IRIS
          { vendorId: 0x0b3c }, // Olivetti
          { vendorId: 0x0a5f }, // Zebra
          { vendorId: 0x0c2e }, // Honeywell
          { vendorId: 0x04b4 }, // Cypress / Sheetfed Scanner
          { vendorId: 0x20a0 }, // Doxie
        ];
    const dev = (await usb.requestDevice({
      filters: scannerFilters,
    })) as BrowserUsbDevice;
    return dev;
  }

  private static async sendHttpOverUsb(
    dev: BrowserUsbDevice,
    epIn: number,
    epOut: number,
    rawRequest: string
  ): Promise<{ statusCode: number; headers: Record<string, string>; body: Uint8Array }> {
    const encoder = new TextEncoder();
    await dev.transferOut(epOut, encoder.encode(rawRequest));

    const headerSep = new Uint8Array([13, 10, 13, 10]);
    const chunks: Uint8Array[] = [];
    let combined: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
    let headerEndIdx = -1;
    let contentLength: number | null = null;
    let isChunked = false;
    const headers: Record<string, string> = {};
    let statusCode = 0;

    for (let i = 0; i < 400; i++) {
      const res = await dev.transferIn(epIn, 16384);
      if (res.data && res.data.byteLength > 0) {
        const part = new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength);
        chunks.push(part);
        combined = concatUint8Arrays(chunks);

        if (headerEndIdx < 0) {
          headerEndIdx = findSequence(combined, headerSep);
          if (headerEndIdx >= 0) {
            const headerText = new TextDecoder('utf-8').decode(combined.slice(0, headerEndIdx));
            const lines = headerText.split('\r\n');
            const statusMatch = lines[0]?.match(/HTTP\/\d\.\d\s+(\d+)/);
            if (statusMatch) statusCode = parseInt(statusMatch[1], 10);
            for (const line of lines.slice(1)) {
              const idx = line.indexOf(':');
              if (idx > 0) {
                headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
              }
            }
            if (headers['content-length']) {
              contentLength = parseInt(headers['content-length'], 10);
            }
            isChunked = (headers['transfer-encoding'] || '').toLowerCase().includes('chunked');
          }
        }

        if (headerEndIdx >= 0) {
          const bodySlice = combined.slice(headerEndIdx + 4);
          if (contentLength !== null && bodySlice.length >= contentLength) {
            return { statusCode, headers, body: bodySlice.slice(0, contentLength) };
          }
          if (isChunked && new TextDecoder('ascii').decode(bodySlice).endsWith('0\r\n\r\n')) {
            return { statusCode, headers, body: decodeChunkedBody(bodySlice) };
          }
        }
      } else if (headerEndIdx >= 0 && contentLength === null && !isChunked) {
        break;
      }
    }

    if (headerEndIdx < 0) {
      throw new Error('لم يرسل السكنر استجابة IPP-USB صالحة عبر المتصفح.');
    }
    const rawBody = combined.slice(headerEndIdx + 4);
    return {
      statusCode,
      headers,
      body: isChunked ? decodeChunkedBody(rawBody) : rawBody,
    };
  }

  /**
   * سحب صفحة مباشرة عبر متصفح Chrome/Edge من سكنر USB الداعم لـ IPP-USB / eSCL
   */
  public static async scanViaWebUsbDevice(
    dev: BrowserUsbDevice,
    dpi: number = 300,
    colorMode: 'color' | 'grayscale' | 'bw' = 'color'
  ): Promise<string> {
    try {
      if (!dev.opened) {
        await dev.open();
      }
      if (!dev.configuration) {
        const firstConfig = dev.configurations?.[0]?.configurationValue ?? 1;
        await dev.selectConfiguration(firstConfig);
      }
    } catch {
      const err = new Error(
        `تم منح الإذن للجهاز (${dev.productName || 'USB'})، لكن نظام ويندوز يحجز منفذه عن المتصفح مباشرة (تعريف WIA/TWAIN).`
      );
      (err as any).requiresWindowsDriver = true;
      throw err;
    }

    const collectIppInterfaces = (ifaces: BrowserUsbInterface[]) => {
      const found: Array<{
        number: number;
        alt: BrowserUsbAlternate;
        epIn: number;
        epOut: number;
      }> = [];
      for (const iface of ifaces) {
        for (const alt of iface.alternates) {
          const epIn = alt.endpoints.find((e) => e.direction === 'in' && e.type === 'bulk');
          const epOut = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
          if (!epIn || !epOut) continue;
          if (alt.interfaceClass === 7 && alt.interfaceSubclass === 1 && alt.interfaceProtocol === 4) {
            found.push({
              number: iface.interfaceNumber,
              alt,
              epIn: epIn.endpointNumber,
              epOut: epOut.endpointNumber,
            });
          }
        }
      }
      return found;
    };

    let ippInterfaces = collectIppInterfaces(dev.configuration?.interfaces || []);
    if (ippInterfaces.length === 0 && Array.isArray(dev.configurations)) {
      for (const cfg of dev.configurations) {
        const matches = collectIppInterfaces(cfg.interfaces || []);
        if (matches.length > 0) {
          try {
            await dev.selectConfiguration(cfg.configurationValue);
            ippInterfaces = collectIppInterfaces(dev.configuration?.interfaces || cfg.interfaces || []);
            break;
          } catch {}
        }
      }
    }

    if (ippInterfaces.length === 0) {
      const err = new Error(
        `تم منح الإذن للجهاز (${dev.productName || 'USB'})، لكن هذا الموديل يعمل بتعريف ويندوز القديم (WIA/TWAIN) ولا يدعم بروتوكول المتصفح المباشر (IPP-USB).`
      );
      (err as any).requiresWindowsDriver = true;
      throw err;
    }

    let lastScanErr: Error | null = null;
    let hadClaimSuccess = false;

    for (const chosenIface of ippInterfaces) {
      try {
        await dev.claimInterface(chosenIface.number);
        if (chosenIface.alt.alternateSetting !== 0) {
          await dev.selectAlternateInterface(chosenIface.number, chosenIface.alt.alternateSetting);
        }
        hadClaimSuccess = true;
      } catch {
        continue;
      }

      try {
        const xml = buildEsclScanTicketXml(dpi, colorMode);
        const createReq = [
          'POST /eSCL/ScanJobs HTTP/1.1',
          'Host: localhost',
          'Content-Type: text/xml; charset=utf-8',
          `Content-Length: ${new TextEncoder().encode(xml).length}`,
          'Connection: keep-alive',
          '',
          xml,
        ].join('\r\n');

        const createRes = await this.sendHttpOverUsb(
          dev,
          chosenIface.epIn,
          chosenIface.epOut,
          createReq
        );

        if (createRes.statusCode < 200 || createRes.statusCode >= 300) {
          lastScanErr = new Error(`تعذر بدء السحب من جهاز USB (رمز ${createRes.statusCode})`);
          continue;
        }

        const loc = createRes.headers['location'] || '/eSCL/ScanJobs/1';
        let jobPath = loc.replace(/^https?:\/\/[^/]+/, '');
        if (!jobPath.startsWith('/')) jobPath = '/' + jobPath;
        const nextDocUrl = `${jobPath.replace(/\/$/, '')}/NextDocument`;

        const getReq = [
          `GET ${nextDocUrl} HTTP/1.1`,
          'Host: localhost',
          'Connection: close',
          '',
          '',
        ].join('\r\n');

        const imgRes = await this.sendHttpOverUsb(dev, chosenIface.epIn, chosenIface.epOut, getReq);
        if (imgRes.statusCode < 200 || imgRes.statusCode >= 300 || imgRes.body.length === 0) {
          throw new Error('لم يتم استلام صفحة ممسوحة من السكنر — تأكد من وجود ورقة على السكنر');
        }

        const mime = (imgRes.headers['content-type'] || 'image/jpeg').split(';')[0].trim();
        const blob = new Blob([new Uint8Array(imgRes.body)], { type: mime });
        return await blobToDataUrl(blob);
      } catch (innerErr: any) {
        lastScanErr = innerErr instanceof Error ? innerErr : new Error(String(innerErr || ''));
      } finally {
        try {
          await dev.releaseInterface(chosenIface.number);
        } catch {}
      }
    }

    if (!hadClaimSuccess) {
      const err = new Error(
        `تم منح الإذن للجهاز (${dev.productName || 'USB'})، لكن نظام ويندوز يحجز منفذه عن المتصفح مباشرة (تعريف WIA/TWAIN).`
      );
      (err as any).requiresWindowsDriver = true;
      throw err;
    }

    throw lastScanErr || new Error('تعذر إتمام السحب من جهاز USB.');
  }

  public static normalizeEsclUrls(input: string): string[] {
    const clean = input.trim().replace(/\/+$/, '');
    if (!clean) return [];
    if (/^https?:\/\//i.test(clean)) return [clean];
    return [`http://${clean}`, `http://${clean}:8080`, `https://${clean}`];
  }

  /**
   * فحص سكنر الشبكة / Wi-Fi عبر إذن الشبكة المحلية في المتصفح (eSCL / AirScan)
   */
  public static async probeNetworkEsclScanner(
    input: string
  ): Promise<{ ok: boolean; baseUrl?: string; model?: string; error?: string }> {
    const candidates = this.normalizeEsclUrls(input);
    if (candidates.length === 0) {
      return { ok: false, error: 'أدخل عنوان IP الخاص بالسكنر على الشبكة (مثال: 192.168.1.50)' };
    }

    for (const baseUrl of candidates) {
      try {
        const res = await fetchLocalNetwork(`${baseUrl}/eSCL/ScannerCapabilities`);
        if (!res.ok) continue;
        const xml = await res.text();
        const modelMatch = xml.match(/<(?:pwg:)?MakeAndModel>([^<]+)<\/(?:pwg:)?MakeAndModel>/i);
        return {
          ok: true,
          baseUrl,
          model: modelMatch?.[1]?.trim() || baseUrl,
        };
      } catch {}
    }

    return {
      ok: false,
      error:
        'تعذر الوصول لسكنر الشبكة مباشرة من المتصفح. تأكد من عنوان الـ IP، وتفعيل AirScan / eSCL في السكنر، ومنح المتصفح إذن «الشبكة المحلية».',
    };
  }

  /**
   * سحب صفحة مباشرة عبر الشبكة (eSCL / AirScan) بإذن المتصفح فقط دون أي برامج
   */
  public static async scanViaNetworkEscl(
    baseUrlInput: string,
    dpi: number = 300,
    colorMode: 'color' | 'grayscale' | 'bw' = 'color'
  ): Promise<string> {
    const baseUrl = this.normalizeEsclUrls(baseUrlInput)[0];
    if (!baseUrl) {
      throw new Error('يرجى إدخال عنوان سكنر الشبكة أولاً');
    }

    const xml = buildEsclScanTicketXml(dpi, colorMode);
    const createRes = await fetchLocalNetwork(`${baseUrl}/eSCL/ScanJobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body: xml,
    });

    if (!createRes.ok) {
      throw new Error(`تعذر بدء المسح عبر سكنر الشبكة (رمز ${createRes.status})`);
    }

    const loc = createRes.headers.get('location') || '';
    const nextDocUrl = loc
      ? loc.startsWith('http')
        ? `${loc.replace(/\/$/, '')}/NextDocument`
        : `${baseUrl}${loc.startsWith('/') ? '' : '/'}${loc.replace(/\/$/, '')}/NextDocument`
      : `${baseUrl}/eSCL/ScanJobs/1/NextDocument`;

    const imgRes = await fetchLocalNetwork(nextDocUrl, { method: 'GET' });
    if (!imgRes.ok) {
      throw new Error('تعذر استلام الصفحة الممسوحة من سكنر الشبكة.');
    }

    const blob = await imgRes.blob();
    return await blobToDataUrl(blob);
  }
}
