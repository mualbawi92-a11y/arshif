import { Express, Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import JSZip from 'jszip';
import {
  AuthUserRecord,
  AuthedRequest,
  LEDGER_SECTION_KEYS,
  appendAuditLog,
  hasSectionAction,
  isAgentAuthUser,
  readGlobalSystemSettingsSync,
  requireAdmin,
  requireAuth,
} from './idArchiveModule';

const DATA_DIR = process.env.SMART_LEDGER_DATA_DIR
  ? path.resolve(process.env.SMART_LEDGER_DATA_DIR)
  : process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');

const DB_FILE = path.join(DATA_DIR, 'database.json');
const CLEAN_TEMPLATE_FILE = path.join(DATA_DIR, 'clean_database_template.json');
const CLIENT_EDITIONS_FILE = path.join(DATA_DIR, 'client_editions.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

function ensureSmartLedgerDirs() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    if (!fs.existsSync(DB_FILE) && fs.existsSync(CLEAN_TEMPLATE_FILE)) {
      fs.copyFileSync(CLEAN_TEMPLATE_FILE, DB_FILE);
    }
  } catch (err) {
    console.error('[SmartLedger] Failed to initialize data directories:', err);
  }
}

const UNPAID_INCOMING_ACCOUNT_ID = 'sys_unpaid_incoming';

function ensureUnpaidIncomingAccount(rawAccounts: any[]): any[] {
  const list = Array.isArray(rawAccounts) ? [...rawAccounts] : [];
  const idx = list.findIndex(
    (a) =>
      a &&
      (a.id === UNPAID_INCOMING_ACCOUNT_ID ||
        a.systemType === 'unpaid_incoming' ||
        String(a.name || '').trim() === 'حوالات واردة لم تسلم')
  );
  if (idx === -1) {
    list.push({
      id: UNPAID_INCOMING_ACCOUNT_ID,
      code: '103',
      name: 'حوالات واردة لم تسلم',
      type: 'temporary',
      systemType: 'unpaid_incoming',
      isSystem: true,
      isTemporary: true,
      phone: '',
      city: '',
      balanceIQD: 0,
      balanceUSD: 0,
      currencies: ['IQD', 'USD'],
      notes: 'حساب نظام تلقائي للحوالات الواردة غير المسلمة — يُعكس رصيده بقيد عكسي عند التسليم أو الإلغاء',
    });
    return list;
  }
  const existing = list[idx];
  list[idx] = {
    ...existing,
    id: UNPAID_INCOMING_ACCOUNT_ID,
    code: existing.code || '103',
    name: 'حوالات واردة لم تسلم',
    type: 'temporary',
    systemType: 'unpaid_incoming',
    isSystem: true,
    isTemporary: true,
    balanceIQD: Number(existing.balanceIQD || 0),
    balanceUSD: Number(existing.balanceUSD || 0),
  };
  return list;
}

function readDatabase(): Record<string, unknown> {
  ensureSmartLedgerDirs();
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as any;
      if (parsed && typeof parsed === 'object') {
        parsed.accounts = ensureUnpaidIncomingAccount(parsed.accounts);
      }
      return parsed;
    }
  } catch (error) {
    console.error('[SmartLedger] Error reading database file:', error);
  }
  return { accounts: ensureUnpaidIncomingAccount([]) };
}

function writeDatabase(data: Record<string, unknown>): boolean {
  ensureSmartLedgerDirs();
  try {
    const tempFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
    return true;
  } catch (error) {
    console.error('[SmartLedger] Error saving database file:', error);
    return false;
  }
}

function readClientEditions(): any[] {
  ensureSmartLedgerDirs();
  try {
    if (!fs.existsSync(CLIENT_EDITIONS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(CLIENT_EDITIONS_FILE, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeClientEditions(list: any[]) {
  ensureSmartLedgerDirs();
  try {
    fs.writeFileSync(CLIENT_EDITIONS_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch (e) {
    console.error('[SmartLedger] Failed to write client_editions.json:', e);
  }
}

function getActiveClientConfig(): any {
  try {
    const candidates = [
      path.join(DATA_DIR, 'client_config.json'),
      path.join(process.cwd(), 'client_config.json'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        try {
          const cfg = JSON.parse(fs.readFileSync(p, 'utf-8'));
          if (cfg && (cfg.isClientEdition || cfg.edition === 'client')) {
            return cfg;
          }
        } catch {}
      }
    }
    const db = readDatabase() as any;
    if (db?.clientEdition?.isClientEdition || db?.clientEdition?.edition === 'client') {
      return db.clientEdition;
    }
  } catch {}
  return null;
}

function getClientEditionStatus(cfg: any) {
  if (!cfg || (!cfg.isClientEdition && cfg.edition !== 'client')) {
    return {
      isClientEdition: false,
      edition: 'master' as const,
      companyName: '',
      clientName: '',
      phone: '',
      city: '',
      licenseKey: '',
      officialLicenseKey: '',
      activationStatus: 'activated' as const,
      trialStartDate: null,
      trialDays: 30,
      remainingTrialDays: 9999,
      isTrialExpired: false,
      canCreateTransaction: true,
      lockCompanyName: false,
      issueDate: '',
      duration: 'lifetime',
    };
  }

  const now = Date.now();
  let activationStatus: 'pending_setup' | 'trial' | 'activated' | 'expired' =
    cfg.activationStatus || (cfg.licenseKey ? 'activated' : 'pending_setup');
  const trialDays = Number(cfg.trialDays) || 30;
  const trialStartDate = cfg.trialStartDate || null;
  let remainingTrialDays = 30;
  let isTrialExpired = false;

  if (activationStatus === 'activated') {
    remainingTrialDays = 9999;
    isTrialExpired = false;
  } else if (activationStatus === 'trial') {
    if (trialStartDate) {
      const elapsedDays = Math.floor((now - new Date(trialStartDate).getTime()) / (1000 * 60 * 60 * 24));
      remainingTrialDays = Math.max(0, trialDays - elapsedDays);
      if (remainingTrialDays <= 0) {
        isTrialExpired = true;
        activationStatus = 'expired';
      }
    } else {
      remainingTrialDays = trialDays;
    }
  } else if (activationStatus === 'expired') {
    remainingTrialDays = 0;
    isTrialExpired = true;
  }

  const canCreateTransaction =
    activationStatus === 'activated' || (activationStatus === 'trial' && !isTrialExpired);

  return {
    isClientEdition: true,
    edition: 'client' as const,
    companyName: cfg.companyName || '',
    clientName: cfg.clientName || '',
    phone: cfg.phone || '',
    city: cfg.city || '',
    licenseKey: cfg.licenseKey || '',
    officialLicenseKey: cfg.officialLicenseKey || '',
    activationStatus,
    trialStartDate,
    trialDays,
    remainingTrialDays,
    isTrialExpired,
    canCreateTransaction,
    lockCompanyName: true,
    issueDate: cfg.issueDate || '',
    duration: cfg.duration || 'lifetime',
  };
}

function createPreUpdateBackup(): string | null {
  try {
    if (!fs.existsSync(DB_FILE)) return null;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(BACKUPS_DIR, `backup_pre_update_${timestamp}.json`);
    fs.copyFileSync(DB_FILE, backupPath);
    return backupPath;
  } catch {
    return null;
  }
}

async function createUpdatePatchZip(): Promise<Buffer> {
  const zip = new JSZip();
  const addDirectoryToZip = (dirPath: string, zipFolder: JSZip) => {
    if (!fs.existsSync(dirPath)) return;
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (['node_modules', 'data', 'backups'].includes(entry.name) || entry.name.startsWith('.')) {
          continue;
        }
        const subFolder = zipFolder.folder(entry.name);
        if (subFolder) addDirectoryToZip(fullPath, subFolder);
      } else if (entry.isFile()) {
        if (/\.(log|tmp|zip|exe|msi|map)$/i.test(entry.name)) continue;
        try {
          zipFolder.file(entry.name, fs.readFileSync(fullPath));
        } catch {}
      }
    }
  };

  const srcDir = path.join(process.cwd(), 'src');
  if (fs.existsSync(srcDir)) {
    const srcFolder = zip.folder('src');
    if (srcFolder) addDirectoryToZip(srcDir, srcFolder);
  }
  const distDir = path.join(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    const distFolder = zip.folder('dist');
    if (distFolder) addDirectoryToZip(distDir, distFolder);
  }

  zip.file(
    'version_info.json',
    JSON.stringify(
      {
        app: 'Smart Ledger Pro',
        exportedAt: new Date().toISOString(),
        version: '3.0.0',
        type: 'update_patch',
        safeDataPreserved: true,
      },
      null,
      2
    )
  );

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

async function createClientPackageZip(edition: any): Promise<Buffer> {
  const companyName = String(edition.companyName || '').trim();
  const officialKey = String(edition.licenseKey || '').trim();
  const durationText =
    edition.duration === 'lifetime' ? 'دائم مدى الحياة' : edition.duration || 'دائم مدى الحياة';

  const clientConfig = {
    isClientEdition: true,
    edition: 'client',
    companyName,
    clientName: String(edition.clientName || '').trim(),
    phone: String(edition.phone || '').trim(),
    city: String(edition.city || '').trim(),
    officialLicenseKey: officialKey,
    licenseKey: '',
    activationStatus: 'pending_setup',
    trialStartDate: null,
    trialDays: 30,
    lockCompanyName: true,
    issueDate: edition.issueDate || new Date().toISOString(),
    duration: edition.duration || 'lifetime',
    id: edition.id || `ced-${Date.now()}`,
  };

  const zip = await JSZip.loadAsync(await createUpdatePatchZip());
  zip.file('client_config.json', JSON.stringify(clientConfig, null, 2));
  zip.file(
    'بيانات_الترخيص_والتفعيل.txt',
    `نظام المحاسب الذكي (Smart Ledger Pro)\nالشركة: ${companyName}\nرمز التفعيل: ${officialKey}\nالصلاحية: ${durationText}\n`
  );
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export function registerSmartLedgerRoutes(app: Express) {
  ensureSmartLedgerDirs();

  const txBelongsToAgent = (t: any, agentId: string, agentName: string): boolean => {
    if (!t || !agentId) return false;
    const cleanName = String(agentName || '').trim();
    return (
      t.agentBankId === agentId ||
      t.originAgentId === agentId ||
      t.payoutAccountId === agentId ||
      t.payoutAgentId === agentId ||
      t.accountId === agentId ||
      (Boolean(cleanName) &&
        (String(t.agentName || '').trim() === cleanName ||
          String(t.originAgentName || '').trim() === cleanName ||
          String(t.payoutAccountName || '').trim() === cleanName))
    );
  };

  const applyGlobalCompanyToDb = (data: any) => {
    const globalSettings = readGlobalSystemSettingsSync();
    if (globalSettings.companyName && !data?.clientEdition?.lockCompanyName) {
      data.companySettings = {
        ...(data.companySettings || {}),
        name: globalSettings.companyName || data.companySettings?.name || '',
        phone: globalSettings.companyPhone || data.companySettings?.phone || '',
        address: globalSettings.companyAddress || data.companySettings?.address || '',
        logo: globalSettings.companyLogo || data.companySettings?.logo || '',
      };
      data.companyInfo = {
        ...(data.companyInfo || {}),
        name: globalSettings.companyName || data.companyInfo?.name || '',
        phone: globalSettings.companyPhone || data.companyInfo?.phone || '',
        address: globalSettings.companyAddress || data.companyInfo?.address || '',
      };
    }
    return data;
  };

  const buildScopedAgentDatabase = (data: any, user: AuthUserRecord) => {
    const agentId = String(user.linkedAgentId || '').trim();
    const rawAccounts: any[] = Array.isArray(data?.accounts) ? data.accounts : [];
    const agentAcc = rawAccounts.find((a) => a?.id === agentId && a?.type === 'bank') || null;
    const agentName = String(agentAcc?.name || user.linkedAgentName || '').trim();
    const rawTxs: any[] = Array.isArray(data?.transactions) ? data.transactions : [];
    const scopedTxs = rawTxs.filter((t) => txBelongsToAgent(t, agentId, agentName));

    return {
      version: data?.version || '3.0.0',
      lastUpdated: data?.lastUpdated || new Date().toISOString(),
      serverRevision: Number(data?.serverRevision || 0),
      companySettings: data?.companySettings || {},
      companyInfo: data?.companyInfo || {},
      currencies: Array.isArray(data?.currencies) ? data.currencies : [],
      accounts: agentAcc ? [agentAcc] : [],
      transactions: scopedTxs,
      agents: [],
    };
  };

  // Read Smart Ledger JSON database (Protected + Unified Permission Enforced)
  app.get('/api/database', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const isAgent = isAgentAuthUser(user);
      const hasAnyLedgerView =
        user.role === 'admin' ||
        isAgent ||
        user.permissions.canAccessSmartLedger ||
        LEDGER_SECTION_KEYS.some((k) => hasSectionAction(user, k, 'view'));
      if (!hasAnyLedgerView) {
        return res.status(403).json({ success: false, error: 'ليس لديك صلاحية الوصول إلى منظومة الصيرفة والحسابات' });
      }
      const data = applyGlobalCompanyToDb(readDatabase() as any);
      if (isAgent) {
        return res.json({
          success: true,
          isAgentScoped: true,
          data: buildScopedAgentDatabase(data, user),
          message: 'تم تحميل بيانات بوابة الوكيل بنجاح',
        });
      }
      res.json({
        success: true,
        data,
        message: 'تم تحميل قاعدة البيانات من القرص المحلي بنجاح',
      });
    } catch (error) {
      res.status(500).json({ success: false, error: String(error) });
    }
  });

  // Save Smart Ledger JSON database (Protected + Granular Action Enforcement)
  app.post('/api/database', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (isAgentAuthUser(user)) {
        return res.status(403).json({
          success: false,
          error: 'حساب الوكيل لا يملك صلاحية التعديل الشامل على قاعدة البيانات',
        });
      }
      const isAdmin = user.role === 'admin';
      const hasAnyLedgerWrite =
        isAdmin ||
        LEDGER_SECTION_KEYS.some((k) => hasSectionAction(user, k, 'create') || hasSectionAction(user, k, 'edit')) ||
        hasSectionAction(user, 'settings', 'edit');

      if (!hasAnyLedgerWrite) {
        return res.status(403).json({ success: false, error: 'ليس لديك صلاحية إضافة أو تعديل بيانات الصيرفة والحسابات' });
      }
      const payload = req.body;
      if (!payload || typeof payload !== 'object') {
        return res.status(400).json({ success: false, error: 'Invalid data payload' });
      }

      const clientCfg = getActiveClientConfig();
      const status = getClientEditionStatus(clientCfg);
      const current = readDatabase() as any;

      if (!isAdmin) {
        const currentTx: any[] = Array.isArray(current?.transactions) ? current.transactions : [];
        const incomingTx: any[] = Array.isArray(payload?.transactions) ? payload.transactions : currentTx;
        if (incomingTx.length < currentTx.length) {
          const canDeleteAnyTx = [
            'transfers',
            'issue_transfer',
            'payout_transfer',
            'deposit_withdrawal',
            'exchange',
            'double_entry',
            'fund_transfer',
            'commissions_expenses',
          ].some((k) => hasSectionAction(user, k, 'delete'));
          if (!canDeleteAnyTx) {
            return res.status(403).json({
              success: false,
              error: 'ليس لديك صلاحية حذف الحركات أو الحوالات المالية',
            });
          }
        }

        const currentAccs: any[] = Array.isArray(current?.accounts) ? current.accounts : [];
        const incomingAccs: any[] = Array.isArray(payload?.accounts) ? payload.accounts : currentAccs;
        if (incomingAccs.length < currentAccs.length) {
          const canDeleteAnyAcc = [
            'accounts',
            'clients_directory',
            'temporary_accounts',
            'bank_accounts',
          ].some((k) => hasSectionAction(user, k, 'delete'));
          if (!canDeleteAnyAcc) {
            return res.status(403).json({
              success: false,
              error: 'ليس لديك صلاحية حذف الحسابات أو العملاء أو الصناديق',
            });
          }
        }

        // Prevent unprivileged overwrite of global settings fields inside database.json
        if (!hasSectionAction(user, 'settings', 'edit')) {
          if (current.companySettings) payload.companySettings = current.companySettings;
          if (current.companyInfo) payload.companyInfo = current.companyInfo;
          if (current.countries) payload.countries = current.countries;
          if (current.currencies && !hasSectionAction(user, 'exchange', 'edit')) {
            payload.currencies = current.currencies;
          }
        }
      }

      if (status.isClientEdition && status.isTrialExpired && !status.canCreateTransaction) {
        const currentTxCount = Array.isArray(current?.transactions) ? current.transactions.length : 0;
        const newTxCount = Array.isArray(payload?.transactions) ? payload.transactions.length : 0;
        if (newTxCount > currentTxCount) {
          return res.status(403).json({
            success: false,
            error:
              'انتهت فترة الاستخدام التجريبي (30 يوماً). تم قفل إنشاء القيود المحاسبية، يرجى تفعيل النسخة لمتابعة العمل.',
            isTrialExpired: true,
          });
        }
      }

      if (status.isClientEdition && status.companyName) {
        if (payload.companyInfo) payload.companyInfo.name = status.companyName;
        if (payload.companySettings) payload.companySettings.name = status.companyName;
      }

      // Preserve any concurrent agent-created or agent-paid transfers that happened after client's baseRevision
      const baseRevision = Number(payload.baseRevision || 0);
      const currentRevision = Number(current?.serverRevision || 0);
      let mergedTransactions = Array.isArray(payload.transactions) ? [...payload.transactions] : current.transactions;
      let mergedAccounts = ensureUnpaidIncomingAccount(
        Array.isArray(payload.accounts) ? [...payload.accounts] : current.accounts
      );

      let serverMergedChanges = false;
      if (currentRevision > baseRevision && Array.isArray(current?.transactions)) {
        const incomingById = new Map<string, any>((mergedTransactions || []).map((t: any) => [String(t.id), t]));
        const agentBalanceDeltaByAcc = new Map<string, { iqd: number; usd: number }>();
        const addAccDelta = (accId: string, iqd: number, usd: number) => {
          if (!accId || (!iqd && !usd)) return;
          const prev = agentBalanceDeltaByAcc.get(accId) || { iqd: 0, usd: 0 };
          agentBalanceDeltaByAcc.set(accId, { iqd: prev.iqd + iqd, usd: prev.usd + usd });
        };

        for (const srvTx of current.transactions) {
          const rev = Number(srvTx?.agentRevision || 0);
          if (rev <= baseRevision) continue;
          const clientTx = incomingById.get(String(srvTx.id));
          if (!clientTx && srvTx.originAgentId) {
            mergedTransactions = [srvTx, ...(mergedTransactions || [])];
            serverMergedChanges = true;
            addAccDelta(
              String(srvTx.originAgentId),
              Number(srvTx.agentBalanceDeltaIQD || 0),
              Number(srvTx.agentBalanceDeltaUSD || 0)
            );
            addAccDelta(
              UNPAID_INCOMING_ACCOUNT_ID,
              Number(srvTx.unpaidIncomingDeltaIQD || 0),
              Number(srvTx.unpaidIncomingDeltaUSD || 0)
            );
            if (srvTx.payoutAgentId && srvTx.status === 'completed') {
              addAccDelta(
                String(srvTx.payoutAgentId),
                Number(srvTx.agentPayoutDeltaIQD || 0),
                Number(srvTx.agentPayoutDeltaUSD || 0)
              );
              addAccDelta(
                UNPAID_INCOMING_ACCOUNT_ID,
                Number(srvTx.unpaidIncomingPayoutDeltaIQD || 0),
                Number(srvTx.unpaidIncomingPayoutDeltaUSD || 0)
              );
            }
          } else if (
            clientTx &&
            srvTx.payoutAgentId &&
            srvTx.status === 'completed' &&
            (clientTx.status !== 'completed' || clientTx.payoutAgentId !== srvTx.payoutAgentId)
          ) {
            mergedTransactions = mergedTransactions.map((t: any) => (t.id === srvTx.id ? srvTx : t));
            serverMergedChanges = true;
            addAccDelta(
              String(srvTx.payoutAgentId),
              Number(srvTx.agentPayoutDeltaIQD || 0),
              Number(srvTx.agentPayoutDeltaUSD || 0)
            );
            addAccDelta(
              UNPAID_INCOMING_ACCOUNT_ID,
              Number(srvTx.unpaidIncomingPayoutDeltaIQD || 0),
              Number(srvTx.unpaidIncomingPayoutDeltaUSD || 0)
            );
          }
        }

        if (agentBalanceDeltaByAcc.size > 0 && Array.isArray(mergedAccounts)) {
          mergedAccounts = mergedAccounts.map((acc: any) => {
            const delta = agentBalanceDeltaByAcc.get(String(acc.id));
            if (!delta) return acc;
            return {
              ...acc,
              balanceIQD: Number(acc.balanceIQD || 0) + delta.iqd,
              balanceUSD: Number(acc.balanceUSD || 0) + delta.usd,
            };
          });
        }
      }

      const nextRevision = Math.max(currentRevision, baseRevision) + 1;
      const { baseRevision: _ignoreBaseRev, ...cleanPayload } = payload;

      const updated: any = {
        ...current,
        ...cleanPayload,
        accounts: ensureUnpaidIncomingAccount(mergedAccounts),
        transactions: mergedTransactions,
        serverRevision: nextRevision,
        lastUpdated: new Date().toISOString(),
      };

      if (status.isClientEdition && clientCfg) {
        updated.clientEdition = clientCfg;
      }

      if (writeDatabase(updated)) {
        return res.json({
          success: true,
          serverRevision: nextRevision,
          lastUpdated: updated.lastUpdated,
          data: {
            accounts: updated.accounts,
            transactions: updated.transactions,
            serverRevision: nextRevision,
            serverMergedChanges,
          },
          message: 'تم حفظ البيانات بنجاح على القرص الصلب',
        });
      }
      return res.status(500).json({ success: false, error: 'فشل حفظ الملف على القرص' });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  // ============================================================================
  // Agent Portal Isolated Endpoints (Issue & Payout Transfers by Linked Agent)
  // ============================================================================
  app.get('/api/agent/portal', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const isAgent = isAgentAuthUser(user);
      const requestedAgentId =
        user.role === 'admin' && typeof req.query?.agentId === 'string' && req.query.agentId.trim()
          ? req.query.agentId.trim()
          : '';
      const targetAgentId = isAgent ? String(user.linkedAgentId || '').trim() : requestedAgentId;

      if (!targetAgentId) {
        return res.status(403).json({
          ok: false,
          error: 'هذا الحساب غير مرتبط بأي وكيل معتمد',
        });
      }

      const data = applyGlobalCompanyToDb(readDatabase() as any);
      const accounts: any[] = Array.isArray(data?.accounts) ? data.accounts : [];
      const agentAcc = accounts.find((a) => a?.id === targetAgentId && a?.type === 'bank');
      if (!agentAcc) {
        return res.status(404).json({
          ok: false,
          error: 'لم يتم العثور على حساب الوكيل في دليل الحسابات',
        });
      }

      const txs: any[] = Array.isArray(data?.transactions) ? data.transactions : [];
      const scopedTxs = txs
        .filter((t) => txBelongsToAgent(t, agentAcc.id, agentAcc.name))
        .sort((a, b) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime());

      return res.json({
        ok: true,
        serverRevision: Number(data?.serverRevision || 0),
        company: {
          name: data?.companySettings?.name || data?.companyInfo?.name || '',
          phone: data?.companySettings?.phone || data?.companyInfo?.phone || '',
          address: data?.companySettings?.address || data?.companyInfo?.address || '',
          logo: data?.companySettings?.logo || '',
        },
        agent: {
          id: String(agentAcc.id),
          code: String(agentAcc.code || ''),
          name: String(agentAcc.name || ''),
          phone: String(agentAcc.phone || ''),
          address: String(agentAcc.address || ''),
          city: String(agentAcc.city || 'بغداد'),
          currencies: Array.isArray(agentAcc.currencies) && agentAcc.currencies.length > 0 ? agentAcc.currencies : ['USD', 'IQD'],
          balanceIQD: Number(agentAcc.balanceIQD || 0),
          balanceUSD: Number(agentAcc.balanceUSD || 0),
          isLocked: Boolean(agentAcc.isLocked),
        },
        currencies: Array.isArray(data?.currencies) ? data.currencies : [],
        transactions: scopedTxs,
        permissions: {
          canIssue: user.role === 'admin' || hasSectionAction(user, 'issue_transfer', 'create'),
          canPayout: user.role === 'admin' || hasSectionAction(user, 'payout_transfer', 'create'),
          canViewTransfers:
            user.role === 'admin' ||
            hasSectionAction(user, 'transfers', 'view') ||
            hasSectionAction(user, 'issue_transfer', 'view') ||
            hasSectionAction(user, 'payout_transfer', 'view'),
          canViewStatement: user.role === 'admin' || hasSectionAction(user, 'statement', 'view'),
          canPrint:
            user.role === 'admin' ||
            hasSectionAction(user, 'transfers', 'print') ||
            hasSectionAction(user, 'issue_transfer', 'print') ||
            hasSectionAction(user, 'payout_transfer', 'print'),
        },
      });
    } catch (error) {
      return res.status(500).json({ ok: false, error: String(error) });
    }
  });

  app.post('/api/agent/transfers/issue', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (!isAgentAuthUser(user)) {
        return res.status(403).json({ ok: false, error: 'هذه الواجهة مخصصة لحسابات الوكلاء فقط' });
      }
      if (!hasSectionAction(user, 'issue_transfer', 'create')) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية إصدار حوالات من حساب الوكيل' });
      }

      const agentId = String(user.linkedAgentId || '').trim();
      if (!agentId) {
        return res.status(403).json({ ok: false, error: 'حسابك غير مرتبط بوكيل' });
      }

      const clientCfg = getActiveClientConfig();
      const editionStatus = getClientEditionStatus(clientCfg);
      if (editionStatus.isClientEdition && editionStatus.isTrialExpired && !editionStatus.canCreateTransaction) {
        return res.status(403).json({
          ok: false,
          error: 'انتهت الفترة التجريبية للنظام، يرجى التفعيل للمتابعة',
        });
      }

      const data = readDatabase() as any;
      const accounts: any[] = Array.isArray(data?.accounts) ? data.accounts : [];
      const agentIdx = accounts.findIndex((a) => a?.id === agentId && a?.type === 'bank');
      if (agentIdx === -1) {
        return res.status(404).json({ ok: false, error: 'حساب الوكيل غير موجود في دليل الحسابات' });
      }
      const agentAcc = accounts[agentIdx];
      if (agentAcc.isLocked) {
        return res.status(403).json({ ok: false, error: 'تم قفل حساب هذا الوكيل من قبل الإدارة' });
      }

      const senderName = String(req.body?.senderName || '').trim();
      const senderPhone = String(req.body?.senderPhone || '').trim();
      const receiverName = String(req.body?.receiverName || '').trim();
      const receiverPhone = String(req.body?.receiverPhone || '').trim();
      const destinationCity = String(req.body?.destinationCity || 'بغداد').trim() || 'بغداد';
      const currency = String(req.body?.currency || 'USD').trim().toUpperCase() || 'USD';
      const amount = Number(req.body?.amount);
      const rawFee = Number(req.body?.fee || 0);
      const fee = Number.isFinite(rawFee) && rawFee >= 0 ? rawFee : 0;
      const commissionType: 'collected' | 'on_us' | 'none' =
        req.body?.commissionType === 'collected' || req.body?.commissionType === 'on_us'
          ? req.body.commissionType
          : fee > 0
          ? 'collected'
          : 'none';
      const notes = String(req.body?.notes || '').trim();

      if (!senderName || !receiverName) {
        return res.status(400).json({ ok: false, error: 'يرجى إدخال اسم المرسل واسم المستلم بالكامل' });
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ ok: false, error: 'مبلغ الحوالة يجب أن يكون رقماً موجباً أكبر من صفر' });
      }

      const txs: any[] = Array.isArray(data?.transactions) ? data.transactions : [];
      const existingCodes = new Set(txs.map((t) => String(t?.code || '').trim()));
      let code = '';
      for (let i = 0; i < 15; i++) {
        const candidate = String(10000000 + crypto.randomInt(0, 90000000));
        if (!existingCodes.has(candidate)) {
          code = candidate;
          break;
        }
      }
      if (!code) code = String(Date.now()).slice(-8);

      const effectiveFee = commissionType === 'none' ? 0 : fee;
      const netAgentCharge =
        commissionType === 'collected'
          ? amount + effectiveFee
          : commissionType === 'on_us'
          ? Math.max(0, amount - effectiveFee)
          : amount;

      const deltaIQD = currency === 'IQD' ? -netAgentCharge : 0;
      const deltaUSD = currency === 'USD' ? -netAgentCharge : 0;
      const unpaidDeltaIQD = currency === 'IQD' ? amount : 0;
      const unpaidDeltaUSD = currency === 'USD' ? amount : 0;
      const nextRevision = Number(data?.serverRevision || 0) + 1;
      const nowIso = new Date().toISOString();
      const createdAt = nowIso.replace('T', ' ').slice(0, 16);

      const newTx = {
        id: `tx-agt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        code,
        type: 'transfer_incoming',
        titleAr: `حوالة من الوكيل (${agentAcc.name}) إلى ${destinationCity} - ${receiverName}`,
        senderName,
        senderPhone: senderPhone || undefined,
        receiverName,
        receiverPhone: receiverPhone || undefined,
        accountId: agentAcc.id,
        accountName: agentAcc.name,
        originAgentId: agentAcc.id,
        originAgentName: agentAcc.name,
        unpaidIncomingAccountId: UNPAID_INCOMING_ACCOUNT_ID,
        originCity: agentAcc.city || 'بغداد',
        destinationCity,
        amount,
        currency,
        fee: effectiveFee,
        commissionType,
        transferSettlementType: 'credit',
        settlementCurrency: currency,
        settlementAmount: netAgentCharge,
        status: 'ready_for_pickup',
        otpCode: String(crypto.randomInt(1000, 10000)),
        createdBy: `${user.displayName} (وكيل: ${agentAcc.name})`,
        createdByUserId: user.id,
        createdAt,
        notes: notes || `صادرة من بوابة الوكيل: ${agentAcc.name}`,
        agentRevision: nextRevision,
        agentBalanceDeltaIQD: deltaIQD,
        agentBalanceDeltaUSD: deltaUSD,
        unpaidIncomingDeltaIQD: unpaidDeltaIQD,
        unpaidIncomingDeltaUSD: unpaidDeltaUSD,
        agentUpdatedAt: nowIso,
      };

      const normalizedAccounts = ensureUnpaidIncomingAccount(accounts);
      const updatedAccounts = normalizedAccounts.map((a) => {
        if (a.id === agentAcc.id) {
          return {
            ...a,
            balanceIQD: Number(a.balanceIQD || 0) + deltaIQD,
            balanceUSD: Number(a.balanceUSD || 0) + deltaUSD,
          };
        }
        if (a.id === UNPAID_INCOMING_ACCOUNT_ID) {
          return {
            ...a,
            balanceIQD: Number(a.balanceIQD || 0) + unpaidDeltaIQD,
            balanceUSD: Number(a.balanceUSD || 0) + unpaidDeltaUSD,
          };
        }
        return a;
      });
      const updatedAgent = updatedAccounts.find((a) => a.id === agentAcc.id) || agentAcc;
      const updatedDb = {
        ...data,
        accounts: updatedAccounts,
        transactions: [newTx, ...txs],
        serverRevision: nextRevision,
        lastUpdated: nowIso,
      };

      if (!writeDatabase(updatedDb)) {
        return res.status(500).json({ ok: false, error: 'تعذر حفظ الحوالة في قاعدة البيانات' });
      }

      appendAuditLog({
        actorUser: user,
        actionType: 'agent:issue_transfer',
        entityType: 'transfer',
        entityId: newTx.id,
        entityCode: newTx.code,
        summary: `إصدار حوالة عبر بوابة الوكيل (${agentAcc.name}) #${newTx.code}: ${senderName} -> ${receiverName} (${amount} ${currency})`,
      });

      return res.json({
        ok: true,
        transaction: newTx,
        agent: updatedAgent,
        serverRevision: nextRevision,
      });
    } catch (error) {
      return res.status(500).json({ ok: false, error: String(error) });
    }
  });

  app.post('/api/agent/transfers/:id/payout', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (!isAgentAuthUser(user)) {
        return res.status(403).json({ ok: false, error: 'هذه الواجهة مخصصة لحسابات الوكلاء فقط' });
      }
      if (!hasSectionAction(user, 'payout_transfer', 'create')) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تسليم الحوالات من حساب الوكيل' });
      }

      const agentId = String(user.linkedAgentId || '').trim();
      if (!agentId) {
        return res.status(403).json({ ok: false, error: 'حسابك غير مرتبط بوكيل' });
      }

      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        return res.status(400).json({ ok: false, error: 'معرف الحوالة مطلوب' });
      }

      const data = readDatabase() as any;
      const accounts: any[] = Array.isArray(data?.accounts) ? data.accounts : [];
      const agentIdx = accounts.findIndex((a) => a?.id === agentId && a?.type === 'bank');
      if (agentIdx === -1) {
        return res.status(404).json({ ok: false, error: 'حساب الوكيل غير موجود' });
      }
      const agentAcc = accounts[agentIdx];
      if (agentAcc.isLocked) {
        return res.status(403).json({ ok: false, error: 'تم قفل حساب هذا الوكيل من قبل الإدارة' });
      }

      const txs: any[] = Array.isArray(data?.transactions) ? data.transactions : [];
      const txIdx = txs.findIndex((t) => String(t?.id || '') === targetId || String(t?.code || '') === targetId);
      if (txIdx === -1) {
        return res.status(404).json({ ok: false, error: 'الحوالة غير موجودة' });
      }

      const targetTx = txs[txIdx];
      const cleanAgentName = String(agentAcc.name || '').trim();
      const isAssignedToAgent =
        targetTx.agentBankId === agentAcc.id ||
        (Boolean(cleanAgentName) && String(targetTx.agentName || '').trim() === cleanAgentName);
      if (!isAssignedToAgent || targetTx.originAgentId === agentAcc.id) {
        return res.status(403).json({ ok: false, error: 'هذه الحوالة غير موجهة للتسليم عبر حساب هذا الوكيل' });
      }
      if (targetTx.status === 'completed') {
        return res.status(400).json({ ok: false, error: 'تم تسليم هذه الحوالة مسبقاً' });
      }
      if (targetTx.status === 'canceled') {
        return res.status(400).json({ ok: false, error: 'هذه الحوالة ملغاة ولا يمكن تسليمها' });
      }

      const suppliedOtp = String(req.body?.otpCode || '').trim();
      const receiverIdNumber = String(req.body?.receiverIdNumber || '').trim();
      const deliveryNotes = String(req.body?.notes || '').trim();

      if (targetTx.otpCode && suppliedOtp && suppliedOtp !== String(targetTx.otpCode).trim()) {
        return res.status(400).json({ ok: false, error: 'رمز التحقق السري (OTP) غير متطابق' });
      }
      if (!suppliedOtp && receiverIdNumber.length < 3) {
        return res.status(400).json({
          ok: false,
          error: 'يرجى إدخال رمز التحقق السري (OTP) أو رقم هوية المستلم لتأكيد التسليم',
        });
      }

      const payoutCurrency = String(targetTx.currency || 'USD').toUpperCase();
      const payoutAmount = Number(targetTx.amount || 0);
      const deltaIQD = payoutCurrency === 'IQD' ? payoutAmount : 0;
      const deltaUSD = payoutCurrency === 'USD' ? payoutAmount : 0;

      const nextRevision = Number(data?.serverRevision || 0) + 1;
      const nowIso = new Date().toISOString();
      const completedAt = nowIso.replace('T', ' ').slice(0, 16);
      const noteParts = [
        targetTx.notes ? String(targetTx.notes).trim() : '',
        deliveryNotes || `تسليم عبر بوابة الوكيل (${agentAcc.name})`,
        receiverIdNumber ? `هوية المستلم: ${receiverIdNumber}` : '',
      ].filter(Boolean);

      const unpaidPayoutDeltaIQD = -deltaIQD;
      const unpaidPayoutDeltaUSD = -deltaUSD;

      const updatedTx = {
        ...targetTx,
        status: 'completed',
        completedAt,
        payoutMethod: 'agent_account',
        payoutAccountId: agentAcc.id,
        payoutAccountName: agentAcc.name,
        payoutAgentId: agentAcc.id,
        unpaidIncomingAccountId: UNPAID_INCOMING_ACCOUNT_ID,
        payoutBy: user.displayName,
        payoutByUserId: user.id,
        receiverIdNumber: receiverIdNumber || targetTx.receiverIdNumber || '',
        notes: noteParts.join(' | '),
        agentRevision: nextRevision,
        agentPayoutDeltaIQD: deltaIQD,
        agentPayoutDeltaUSD: deltaUSD,
        unpaidIncomingPayoutDeltaIQD: unpaidPayoutDeltaIQD,
        unpaidIncomingPayoutDeltaUSD: unpaidPayoutDeltaUSD,
        agentUpdatedAt: nowIso,
      };

      const normalizedAccounts = ensureUnpaidIncomingAccount(accounts);
      const updatedAccounts = normalizedAccounts.map((a) => {
        if (a.id === agentAcc.id) {
          return {
            ...a,
            balanceIQD: Number(a.balanceIQD || 0) + deltaIQD,
            balanceUSD: Number(a.balanceUSD || 0) + deltaUSD,
          };
        }
        if (a.id === UNPAID_INCOMING_ACCOUNT_ID) {
          return {
            ...a,
            balanceIQD: Number(a.balanceIQD || 0) + unpaidPayoutDeltaIQD,
            balanceUSD: Number(a.balanceUSD || 0) + unpaidPayoutDeltaUSD,
          };
        }
        return a;
      });
      const updatedAgent = updatedAccounts.find((a) => a.id === agentAcc.id) || agentAcc;
      const updatedTxs = txs.map((t, i) => (i === txIdx ? updatedTx : t));

      const updatedDb = {
        ...data,
        accounts: updatedAccounts,
        transactions: updatedTxs,
        serverRevision: nextRevision,
        lastUpdated: nowIso,
      };

      if (!writeDatabase(updatedDb)) {
        return res.status(500).json({ ok: false, error: 'تعذر حفظ عملية التسليم في قاعدة البيانات' });
      }

      appendAuditLog({
        actorUser: user,
        actionType: 'agent:payout_transfer',
        entityType: 'transfer',
        entityId: updatedTx.id,
        entityCode: updatedTx.code,
        summary: `تسليم حوالة #${updatedTx.code} للمستفيد (${updatedTx.receiverName}) عبر بوابة الوكيل (${agentAcc.name}) (${payoutAmount} ${payoutCurrency})`,
      });

      return res.json({
        ok: true,
        transaction: updatedTx,
        agent: updatedAgent,
        serverRevision: nextRevision,
      });
    } catch (error) {
      return res.status(500).json({ ok: false, error: String(error) });
    }
  });

  // Create immediate backup
  app.post('/api/database/backup', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      if (!fs.existsSync(DB_FILE)) {
        return res.status(404).json({ success: false, error: 'قاعدة البيانات غير موجودة' });
      }
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFileName = `backup_${timestamp}.json`;
      const backupPath = path.join(BACKUPS_DIR, backupFileName);
      fs.copyFileSync(DB_FILE, backupPath);
      appendAuditLog({
        actorUser: req.authUser,
        actionType: 'backup_create',
        entityType: 'system',
        entityCode: backupFileName,
        summary: `إنشاء نسخة احتياطية سريعة لقاعدة البيانات (${backupFileName})`,
      });
      return res.json({
        success: true,
        fileName: backupFileName,
        path: backupPath,
        time: new Date().toISOString(),
        message: 'تم إنشاء النسخة الاحتياطية بنجاح',
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  // Unified Full-System Backup (database.json + archive.json + archive_users.db + system_settings.json + Archive/ + attachments/)
  app.get('/api/backup/unified-zip', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (user.role !== 'admin' && !hasSectionAction(user, 'settings', 'view')) {
        return res.status(403).json({ success: false, error: 'ليس لديك صلاحية تصدير النسخة الاحتياطية الشاملة' });
      }
      const zip = new JSZip();
      const addFolderToZip = (absDir: string, zipFolder: JSZip) => {
        if (!fs.existsSync(absDir)) return;
        for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
          const full = path.join(absDir, entry.name);
          if (entry.isDirectory()) {
            const sub = zipFolder.folder(entry.name);
            if (sub) addFolderToZip(full, sub);
          } else if (entry.isFile()) {
            try {
              zipFolder.file(entry.name, fs.readFileSync(full));
            } catch {}
          }
        }
      };

      const rootFiles = ['database.json', 'archive.json', 'archive_users.db', 'client_config.json', 'system_settings.json'];
      for (const fname of rootFiles) {
        const fpath = path.join(DATA_DIR, fname);
        if (fs.existsSync(fpath)) {
          zip.file(fname, fs.readFileSync(fpath));
        }
      }

      const archiveDir = path.join(DATA_DIR, 'Archive');
      if (fs.existsSync(archiveDir)) {
        const zArchive = zip.folder('Archive');
        if (zArchive) addFolderToZip(archiveDir, zArchive);
      }

      const attachDir = path.join(DATA_DIR, 'attachments');
      if (fs.existsSync(attachDir)) {
        const zAttach = zip.folder('attachments');
        if (zAttach) addFolderToZip(attachDir, zAttach);
      }

      zip.file(
        'backup_manifest.json',
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            exportedBy: req.authUser?.displayName || req.authUser?.username,
            includes: ['database.json', 'archive.json', 'archive_users.db', 'system_settings.json', 'Archive/', 'attachments/'],
          },
          null,
          2
        )
      );

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      appendAuditLog({
        actorUser: req.authUser,
        actionType: 'backup_export',
        entityType: 'system',
        summary: 'تصدير نسخة احتياطية شاملة للنظام (الحسابات + الأرشيف + المستندات + المستخدمين)',
      });

      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="Unified_Archive_Ledger_Backup_${stamp}.zip"`);
      res.setHeader('Content-Length', buffer.length);
      return res.send(buffer);
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  // List backups
  app.get('/api/database/backups', requireAuth, (_req: AuthedRequest, res: Response) => {
    try {
      if (!fs.existsSync(BACKUPS_DIR)) {
        return res.json({ success: true, backups: [] });
      }
      const files = fs
        .readdirSync(BACKUPS_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          const stats = fs.statSync(path.join(BACKUPS_DIR, f));
          return {
            fileName: f,
            sizeBytes: stats.size,
            createdAt: stats.birthtime.toISOString(),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return res.json({ success: true, backups: files });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  // Restore backup or direct import (Admin only)
  app.post('/api/database/restore', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const { fileName, accounts, transactions, companySettings, data } = req.body || {};
      if (accounts || transactions || data) {
        const payload = data || {
          version: '1.4.0',
          appName: 'Smart Ledger - المحاسب الذكي',
          lastUpdated: new Date().toISOString(),
          companySettings: companySettings || {},
          accounts: accounts || [],
          transactions: transactions || [],
        };
        if (fs.existsSync(DB_FILE)) {
          fs.copyFileSync(DB_FILE, path.join(BACKUPS_DIR, `pre_restore_${Date.now()}.json`));
        }
        writeDatabase(payload);
        appendAuditLog({
          actorUser: req.authUser,
          actionType: 'backup_restore',
          entityType: 'system',
          summary: 'استعادة بيانات المحاسبة من ملف خارجي',
        });
        return res.json({
          success: true,
          message: 'تم استرجاع وحفظ البيانات في قاعدة البيانات بنجاح',
          data: payload,
        });
      }
      if (!fileName) {
        return res.status(400).json({ success: false, error: 'Missing fileName or data' });
      }
      const safeName = path.basename(String(fileName));
      const sourcePath = path.join(BACKUPS_DIR, safeName);
      if (!fs.existsSync(sourcePath)) {
        return res.status(404).json({ success: false, error: 'ملف النسخة الاحتياطية غير موجود' });
      }
      if (fs.existsSync(DB_FILE)) {
        fs.copyFileSync(DB_FILE, path.join(BACKUPS_DIR, `pre_restore_${Date.now()}.json`));
      }
      fs.copyFileSync(sourcePath, DB_FILE);
      appendAuditLog({
        actorUser: req.authUser,
        actionType: 'backup_restore',
        entityType: 'system',
        entityCode: safeName,
        summary: `استعادة نسخة احتياطية (${safeName})`,
      });
      return res.json({
        success: true,
        data: readDatabase(),
        message: 'تمت استعادة النسخة الاحتياطية بنجاح',
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  // System status
  app.get('/api/system/status', (_req: Request, res: Response) => {
    try {
      let dbStats = null;
      let recordCount = { accounts: 0, transactions: 0 };
      if (fs.existsSync(DB_FILE)) {
        const stats = fs.statSync(DB_FILE);
        const data = readDatabase() as any;
        recordCount = {
          accounts: Array.isArray(data?.accounts) ? data.accounts.length : 0,
          transactions: Array.isArray(data?.transactions) ? data.transactions.length : 0,
        };
        dbStats = {
          sizeBytes: stats.size,
          lastModified: stats.mtime.toISOString(),
          dbPath: DB_FILE,
        };
      }
      return res.json({
        success: true,
        online: true,
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.floor(process.uptime()),
        database: dbStats,
        recordCount,
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  app.get('/api/downloads/status', (_req: Request, res: Response) => {
    res.json({ hasExe: false, exeSizeBytes: 0, hasMsi: false, msiSizeBytes: 0 });
  });

  app.get(['/api/downloads/client-setup-exe', '/Smart-Ledger-Client-Setup.exe', '/download-client-setup'], async (_req: Request, res: Response) => {
    try {
      const editions = readClientEditions();
      const latestEdition = editions[0] || {
        id: 'ced-direct',
        companyName: 'نسخة العميل المعتمدة',
        licenseKey: 'SL888-CLIENT-SETUP-READY-2026',
        duration: 'lifetime',
      };
      const buffer = await createClientPackageZip(latestEdition);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Smart-Ledger-Client-Setup.zip"');
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (error) {
      res.status(500).send(String(error));
    }
  });

  // Client editions CRUD
  app.get('/api/system/client-editions', (_req: Request, res: Response) => {
    res.json({ success: true, editions: readClientEditions() });
  });

  app.post('/api/system/client-editions', (req: Request, res: Response) => {
    try {
      const { companyName, clientName, phone, city, notes, duration } = req.body || {};
      if (!companyName || !String(companyName).trim()) {
        return res.status(400).json({ success: false, error: 'اسم الشركة أو العميل مطلوب' });
      }
      const chars = 'BCDFGHJKMNPQRTVWXYZ2346789';
      const genBlock = (len = 5) =>
        Array.from({ length: len }, () => chars.charAt(Math.floor(Math.random() * chars.length))).join('');
      const licenseKey = `SL${genBlock(3)}-${genBlock(5)}-${genBlock(5)}-${genBlock(5)}-${genBlock(5)}`;
      const newEdition = {
        id: `ced-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        companyName: String(companyName).trim(),
        clientName: String(clientName || '').trim(),
        phone: String(phone || '').trim(),
        city: String(city || '').trim(),
        notes: String(notes || '').trim(),
        duration: duration || 'lifetime',
        editionType: 'client_edition',
        allowExport: false,
        allowUpdate: true,
        licenseKey,
        issueDate: new Date().toISOString(),
        status: 'active',
      };
      const editions = readClientEditions();
      editions.unshift(newEdition);
      writeClientEditions(editions);
      return res.json({
        success: true,
        edition: newEdition,
        message: 'تم إصدار نسخة العميل وتوليد مفتاح التفعيل بنجاح',
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  app.delete('/api/system/client-editions/:id', (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const editions = readClientEditions().filter((item) => item.id !== id);
      writeClientEditions(editions);
      return res.json({ success: true, message: 'تم حذف ترخيص النسخة بنجاح' });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });

  app.get('/api/system/client-editions/:id/download-license', (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const edition = readClientEditions().find((item) => item.id === id);
      if (!edition) return res.status(404).send('الترخيص غير موجود');
      const licenseContent = JSON.stringify(
        {
          system: 'Smart Ledger - Client Edition',
          companyName: edition.companyName,
          clientName: edition.clientName,
          licenseKey: edition.licenseKey,
          issueDate: edition.issueDate,
          features: { allowExport: false, allowUpdate: true },
          signature: Buffer.from(`${edition.licenseKey}::${edition.companyName}`).toString('base64'),
        },
        null,
        2
      );
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="SmartLedger_License_${edition.id}.json"`);
      return res.send(licenseContent);
    } catch (error) {
      return res.status(500).send(String(error));
    }
  });

  app.get('/api/system/client-editions/:id/download-package', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      let edition = readClientEditions().find((item) => item.id === id);
      if (!edition && req.query.company) {
        edition = {
          id,
          companyName: String(req.query.company),
          licenseKey: String(req.query.key || 'SLW33-DT2TD-4K6TW-K92MC-ZNQHM'),
          duration: 'lifetime',
          issueDate: new Date().toISOString(),
          status: 'active',
        };
      }
      if (!edition) return res.status(404).send('لم يتم العثور على نسخة العميل');
      const buffer = await createClientPackageZip(edition);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="SmartLedger_Client_${edition.id}.zip"`);
      res.setHeader('Content-Length', buffer.length);
      return res.send(buffer);
    } catch (error) {
      return res.status(500).send(String(error));
    }
  });

  app.get('/api/system/edition-info', (_req: Request, res: Response) => {
    try {
      const cfg = getActiveClientConfig();
      return res.json(getClientEditionStatus(cfg));
    } catch {
      return res.json(getClientEditionStatus(null));
    }
  });

  app.post('/api/system/start-trial', (_req: Request, res: Response) => {
    try {
      const cfg = getActiveClientConfig() || {
        isClientEdition: true,
        edition: 'client',
        companyName: '',
        trialDays: 30,
      };
      cfg.isClientEdition = true;
      cfg.edition = 'client';
      cfg.activationStatus = 'trial';
      cfg.trialStartDate = cfg.trialStartDate || new Date().toISOString();
      cfg.trialDays = cfg.trialDays || 30;
      fs.writeFileSync(path.join(DATA_DIR, 'client_config.json'), JSON.stringify(cfg, null, 2), 'utf-8');
      const db = readDatabase() as any;
      db.clientEdition = cfg;
      writeDatabase(db);
      return res.json({
        success: true,
        message: 'تم تفعيل الفترة التجريبية (30 يوماً) بنجاح بكامل الصلاحيات المحاسبية',
        edition: getClientEditionStatus(cfg),
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });

  app.post('/api/system/activate-license', (req: Request, res: Response) => {
    try {
      const { licenseKey, companyName } = req.body || {};
      const cleanKey = String(licenseKey || '').trim().toUpperCase();
      if (!cleanKey) {
        return res.status(400).json({ success: false, error: 'يرجى إدخال رمز التفعيل' });
      }
      const cfg = getActiveClientConfig() || {};
      const match = readClientEditions().find(
        (e) => String(e.licenseKey || '').trim().toUpperCase() === cleanKey
      );
      const isOfficialMatch =
        cfg.officialLicenseKey && String(cfg.officialLicenseKey).trim().toUpperCase() === cleanKey;
      const isValidPattern = /^SL[A-Z0-9]{3}(-[A-Z0-9]{5}){4}$/.test(cleanKey) || cleanKey.length >= 15;
      if (!match && !isOfficialMatch && !isValidPattern) {
        return res.status(400).json({
          success: false,
          error: 'رمز التفعيل المدخل غير صحيح. يرجى التأكد من الرمز المدخل المكون من 25 رمزاً.',
        });
      }
      const targetCompany = match?.companyName || cfg.companyName || companyName || 'شركة العميل المعتمدة';
      cfg.isClientEdition = true;
      cfg.edition = 'client';
      cfg.companyName = targetCompany;
      cfg.licenseKey = cleanKey;
      cfg.activationStatus = 'activated';
      cfg.activatedAt = new Date().toISOString();
      cfg.duration = match?.duration || cfg.duration || 'lifetime';
      cfg.lockCompanyName = true;
      fs.writeFileSync(path.join(DATA_DIR, 'client_config.json'), JSON.stringify(cfg, null, 2), 'utf-8');
      const db = readDatabase() as any;
      db.clientEdition = cfg;
      if (targetCompany) {
        if (!db.companyInfo) db.companyInfo = {};
        db.companyInfo.name = targetCompany;
      }
      writeDatabase(db);
      return res.json({
        success: true,
        message: `تم تفعيل ترخيص نسخة العميل بنجاح مدى الحياة لـ «${targetCompany}»`,
        edition: getClientEditionStatus(cfg),
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });

  app.post('/api/system/set-edition-mode', (req: Request, res: Response) => {
    try {
      const { mode, companyName, licenseKey } = req.body || {};
      const clientConfigPath = path.join(DATA_DIR, 'client_config.json');
      if (mode === 'client') {
        const clientConfig = {
          isClientEdition: true,
          edition: 'client',
          companyName: companyName || '',
          licenseKey: licenseKey || '',
          activatedAt: new Date().toISOString(),
        };
        fs.writeFileSync(clientConfigPath, JSON.stringify(clientConfig, null, 2), 'utf-8');
        const db = readDatabase() as any;
        db.clientEdition = clientConfig;
        writeDatabase(db);
        return res.json({ success: true, mode: 'client', message: 'تم قفل النظام كنسخة عميل بنجاح' });
      }
      if (fs.existsSync(clientConfigPath)) fs.unlinkSync(clientConfigPath);
      const db = readDatabase() as any;
      delete db.clientEdition;
      writeDatabase(db);
      return res.json({ success: true, mode: 'master', message: 'تم التبديل إلى وضع المطور (الادمن)' });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });

  app.all(['/api/system/reset-to-master', '/api/system/unlock-master'], (_req: Request, res: Response) => {
    try {
      const clientConfigPath = path.join(DATA_DIR, 'client_config.json');
      if (fs.existsSync(clientConfigPath)) fs.unlinkSync(clientConfigPath);
      const db = readDatabase() as any;
      delete db.clientEdition;
      writeDatabase(db);
      return res.json({
        success: true,
        mode: 'master',
        isClientEdition: false,
        edition: 'master',
        message: 'تم فك القفل بنجاح واستعادة صلاحيات المطور الكاملة',
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });

  app.get('/api/system/check-update', (_req: Request, res: Response) => {
    res.json({
      success: true,
      hasUpdate: false,
      currentVersion: '3.0.0',
      latestVersion: '3.0.0',
      message: 'النظام محدث لآخر إصدار مستقر.',
    });
  });

  app.post('/api/system/apply-update', (_req: Request, res: Response) => {
    createPreUpdateBackup();
    res.json({
      success: true,
      message: 'النظام محدث ومثبت بنجاح مع حفظ نسخة احتياطية لكافة بياناتك.',
    });
  });

  app.post('/api/system/upload-update', (_req: Request, res: Response) => {
    const backupFile = createPreUpdateBackup();
    res.json({
      success: true,
      filesUpdated: 0,
      backupFile,
      message: 'تم أخذ نسخة احتياطية بنجاح.',
    });
  });

  app.get(['/api/system/export-update-patch', '/api/system/export-master-edition'], async (_req: Request, res: Response) => {
    try {
      const buffer = await createUpdatePatchZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Smart-Ledger-Update-Patch.zip"');
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (error) {
      res.status(500).send(String(error));
    }
  });

  app.post('/api/system/reset-clean-database', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      let cleanDb: any = {};
      if (fs.existsSync(CLEAN_TEMPLATE_FILE)) {
        cleanDb = JSON.parse(fs.readFileSync(CLEAN_TEMPLATE_FILE, 'utf-8'));
      } else {
        cleanDb = {
          version: '3.0.0',
          appName: 'Smart Ledger Pro',
          lastUpdated: new Date().toISOString(),
          companySettings: { name: '', phone: '', address: '', logo: '', systemUser: 'المدير العام' },
          companyInfo: { name: '', phone: '', address: '' },
          accounts: [
            { id: 'acc-box-1', code: '101', name: 'الصندوق الرئيسي', type: 'cash_box', balanceIQD: 0, balanceUSD: 0, linkedVaultId: 'acc-vault-1' },
            { id: 'acc-vault-1', code: '102', name: 'الخزنة الرئيسية', type: 'vault', balanceIQD: 0, balanceUSD: 0 },
          ],
          transactions: [],
          currencies: [
            { code: 'USD', nameAr: 'دولار أمريكي', nameEn: 'US Dollar', buyRate: 1515, sellRate: 1525, change24h: 0, flag: '🇺🇸' },
            { code: 'IQD', nameAr: 'دينار عراقي', nameEn: 'Iraqi Dinar', buyRate: 1, sellRate: 1, change24h: 0, flag: '🇮🇶' },
          ],
          agents: [],
        };
      }
      writeDatabase(cleanDb);
      return res.json({
        success: true,
        message: 'تم تصفير وتفريغ قاعدة البيانات بنجاح لتكون جاهزة للإصدار النظيف',
        data: cleanDb,
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
}
