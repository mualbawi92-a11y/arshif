import { DeviceSettings, ExtractedIdentityData } from '../types';
import { AuthArchiveService } from './authArchive';
import { ArchiveStorage } from './storage';
import { GlobalSystemSettingsService } from './globalSystemSettings';
import { OfflineIdOcrService } from './offlineIdOcr';

export interface RegulaStatusResult {
  online: boolean;
  url: string;
  version?: string;
  error?: string;
}

const DEFAULT_REGULA_URL = 'http://localhost:8080';

function normalizeBaseUrl(raw?: string): string {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  return cleaned || GlobalSystemSettingsService.getRegulaUrl();
}

function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

function parseRegulaFieldList(containerList: any[]): ExtractedIdentityData | null {
  if (!Array.isArray(containerList) || containerList.length === 0) return null;

  const textMap = new Map<string, string>();
  let portraitBase64 = '';
  let authenticityStatus: 'valid' | 'warning' | 'unknown' = 'unknown';

  for (const container of containerList) {
    // Result type 30 (or Text object): text fields
    if (container?.Text?.fieldList && Array.isArray(container.Text.fieldList)) {
      for (const f of container.Text.fieldList) {
        const key = String(f?.fieldName || '').trim().toLowerCase();
        const val = String(f?.value || f?.values?.[0]?.value || '').trim();
        if (key && val && !textMap.has(key)) {
          textMap.set(key, val);
        }
      }
    }

    // Legacy Regula JSON fieldList container (result_type 30)
    if (Array.isArray(container?.fieldList)) {
      for (const f of container.fieldList) {
        const key = String(f?.fieldName || '').trim().toLowerCase();
        const val = String(f?.value || f?.bufText || '').trim();
        if (key && val && !textMap.has(key)) {
          textMap.set(key, val);
        }
      }
    }

    // Result type 20 / Images: portrait extraction
    if (container?.Images?.fieldList && Array.isArray(container.Images.fieldList)) {
      for (const imgField of container.Images.fieldList) {
        const key = String(imgField?.fieldName || '').toLowerCase();
        const b64 = imgField?.valueList?.[0]?.value || imgField?.value || '';
        if (b64 && (key.includes('portrait') || !portraitBase64)) {
          portraitBase64 = String(b64);
        }
      }
    }

    // Authenticity status (result_type 15 or Status)
    if (container?.Status) {
      const overall = container.Status.overallStatus ?? container.Status.optical;
      if (overall === 1) authenticityStatus = 'valid';
      else if (overall === 0) authenticityStatus = 'warning';
    }
  }

  const pick = (...keys: string[]): string => {
    for (const k of keys) {
      const found = textMap.get(k.toLowerCase());
      if (found) return found;
    }
    return '';
  };

  const givenNames = pick('given names', 'given name', 'first name', 'forename');
  const surname = pick('surname', 'last name', 'family name');
  const combinedName =
    pick('surname and given names', 'full name', 'name') ||
    [givenNames, surname].filter(Boolean).join(' ').trim();

  const idNumber = pick(
    'document number',
    'personal number',
    'identity card number',
    'national id number',
    'passport number'
  );
  const dateOfBirth = pick('date of birth', 'birth date', 'dob');
  const expiryDate = pick('date of expiry', 'expiry date', 'expiration date');
  const nationality = pick('nationality', 'issuing state name', 'issuing state code');
  const documentType =
    pick('document class code', 'document type', 'document name') || 'وثيقة Regula';

  if (!combinedName && !idNumber) return null;

  return {
    fullName: combinedName,
    idNumber,
    documentType,
    dateOfBirth,
    expiryDate,
    nationality,
    portraitDataUrl: portraitBase64
      ? portraitBase64.startsWith('data:')
        ? portraitBase64
        : `data:image/jpeg;base64,${portraitBase64}`
      : undefined,
    authenticityStatus,
    source: 'regula',
  };
}

export class RegulaService {
  public static async probeRegulaStatus(baseUrl?: string): Promise<RegulaStatusResult> {
    const devUrl = ArchiveStorage.getDeviceSettings().regulaServiceUrl;
    const url = normalizeBaseUrl(baseUrl || (devUrl && devUrl !== DEFAULT_REGULA_URL ? devUrl : GlobalSystemSettingsService.getRegulaUrl()));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    try {
      const pingRes = await fetch(`${url}/api/ping`, {
        method: 'GET',
        signal: controller.signal,
      }).catch(() => null);

      if (pingRes && pingRes.ok) {
        const info = await pingRes.json().catch(() => null);
        return {
          online: true,
          url,
          version: info?.version || info?.app || 'Regula Document Reader Web API',
        };
      }

      // Fallback probe against root or /api/health
      const healthRes = await fetch(`${url}/api/health`, {
        method: 'GET',
        signal: controller.signal,
      }).catch(() => null);
      if (healthRes && healthRes.ok) {
        return { online: true, url, version: 'Regula Document Reader' };
      }

      return {
        online: false,
        url,
        error: 'خدمة Regula المحلية غير مشغّلة على هذا العنوان',
      };
    } catch (err: any) {
      return {
        online: false,
        url,
        error: err?.name === 'AbortError' ? 'انتهت مهلة الاتصال بجهاز Regula' : String(err?.message || err),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public static async processDocumentWithRegula(
    imageDataUrl: string,
    baseUrl?: string
  ): Promise<ExtractedIdentityData | null> {
    const devUrl = ArchiveStorage.getDeviceSettings().regulaServiceUrl;
    const url = normalizeBaseUrl(baseUrl || (devUrl && devUrl !== DEFAULT_REGULA_URL ? devUrl : GlobalSystemSettingsService.getRegulaUrl()));
    const base64 = stripDataUrlPrefix(imageDataUrl);
    if (!base64 || base64.length < 32) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${url}/api/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          processParam: {
            scenario: 'FullProcess',
            alreadyCropped: false,
            returnUncroppedImage: false,
          },
          List: [
            {
              ImageData: {
                image: base64,
              },
            },
          ],
        }),
      });

      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      const list = json?.ContainerList?.List || json?.ContainerList?.list || [];
      return parseRegulaFieldList(list);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Smart Identity Reader (Offline-First):
   * 1. Tries local Regula Document Reader Web API first when enabled & reachable.
   * 2. Runs built-in offline neural OCR (Tesseract WASM + bundled ara/eng models — zero internet required).
   * 3. If online and fields are still incomplete, optionally enriches via server AI OCR (/api/id-archive/extract-id-info).
   */
  public static async extractIdentitySmart(
    imagesDataUrls: string[],
    settings?: DeviceSettings
  ): Promise<ExtractedIdentityData> {
    const dev = settings || ArchiveStorage.getDeviceSettings();
    const validImages = imagesDataUrls.filter((img) => /^data:image\//i.test(img));
    if (validImages.length === 0) {
      throw new Error('القراءة الآلية تدعم الصور الممسوحة أو المصورة (JPG/PNG)');
    }

    if (dev.regulaEnabled !== false) {
      const status = await this.probeRegulaStatus(dev.regulaServiceUrl);
      if (status.online) {
        const regulaData = await this.processDocumentWithRegula(validImages[0], dev.regulaServiceUrl);
        if (regulaData && (regulaData.fullName || regulaData.idNumber)) {
          return regulaData;
        }
      }
    }

    // 2. Built-in Offline AI OCR (works 100% without internet)
    let offlineData: ExtractedIdentityData | null = null;
    try {
      offlineData = await OfflineIdOcrService.extractFromImages(validImages);
      if (offlineData.fullName && offlineData.idNumber) {
        return offlineData;
      }
    } catch {
      offlineData = null;
    }

    // 3. Optional online enrichment only when online & token is present
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (isOnline && AuthArchiveService.getToken()) {
      try {
        const aiResult = await AuthArchiveService.extractIdInfo(
          validImages,
          GlobalSystemSettingsService.getAiOcrEndpoint()
        );
        return {
          fullName: aiResult.fullName || offlineData?.fullName || '',
          idNumber: aiResult.idNumber || offlineData?.idNumber || '',
          documentType: aiResult.documentType || offlineData?.documentType || 'هوية / جواز سفر',
          dateOfBirth: aiResult.dateOfBirth || offlineData?.dateOfBirth || '',
          expiryDate: aiResult.expiryDate || offlineData?.expiryDate || '',
          nationality: aiResult.nationality || offlineData?.nationality || '',
          authenticityStatus: 'unknown',
          source: 'ai',
          faceRotationsNeeded: aiResult.faceRotationsNeeded,
        };
      } catch {
        // Fallback silently to offline result if online endpoint is unreachable or unconfigured
      }
    }

    if (offlineData) {
      return offlineData;
    }

    return {
      fullName: '',
      idNumber: '',
      documentType: 'وثيقة هوية',
      dateOfBirth: '',
      expiryDate: '',
      nationality: '',
      authenticityStatus: 'unknown',
      source: 'offline_ai',
    };
  }
}
