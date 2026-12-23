import { Express, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AuthedRequest, requireAuth } from './idArchiveModule';

const DATA_DIR = process.env.SMART_LEDGER_DATA_DIR
  ? path.resolve(process.env.SMART_LEDGER_DATA_DIR)
  : process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');

const TEMPLATES_DIR = path.join(DATA_DIR, 'report_templates');

function ensureTemplatesDir() {
  try {
    if (!fs.existsSync(TEMPLATES_DIR)) {
      fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
    }
  } catch (err) {
    console.error('[ReportDesigner] Failed to create templates directory:', err);
  }
}

function sanitizeTemplateId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
}

function sanitizeOptionKey(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
}

interface SavedTemplateFile {
  id: string;
  name: string;
  category: string;
  boundOption?: string;
  reportJson: string;
  updatedAt: string;
  updatedBy: string;
}

const OPTION_FALLBACK_RULES: Record<string, { sources: string[]; nameHints: string[] }> = {
  receipt_issue: { sources: ['issue_transfers'], nameHints: ['إصدار', 'اصدار', 'إرسال', 'ارسال'] },
  receipt_payout: { sources: ['payout_transfers'], nameHints: ['تسليم', 'صرف حوالة'] },
  receipt_exchange: { sources: ['exchange'], nameHints: ['صيرفة', 'مصارفة', 'تبديل عمل'] },
  receipt_cash_in: { sources: ['cash_flow'], nameHints: ['سند قبض', 'قبض', 'إيداع', 'ايداع'] },
  receipt_cash_out: { sources: ['cash_flow'], nameHints: ['سند صرف', 'سحب'] },
  receipt_journal: { sources: ['deposits_journal'], nameHints: ['قيد مزدوج', 'القيود', 'يومية'] },
};

function readAllTemplateFiles(): SavedTemplateFile[] {
  ensureTemplatesDir();
  const files = fs.readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith('.json'));
  return files
    .map((file) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR, file), 'utf-8')) as SavedTemplateFile;
      } catch {
        return null;
      }
    })
    .filter((item): item is SavedTemplateFile => Boolean(item && item.id))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

function writeTemplateFile(record: SavedTemplateFile) {
  const filePath = path.join(TEMPLATES_DIR, `${record.id}.json`);
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(record, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
}

function clearBoundOptionFromOthers(optionKey: string, keepId: string) {
  if (!optionKey || optionKey === '__none__') return;
  const all = readAllTemplateFiles();
  for (const tpl of all) {
    if (tpl.id !== keepId && tpl.boundOption === optionKey) {
      writeTemplateFile({ ...tpl, boundOption: '__none__' });
    }
  }
}

export function registerReportDesignerRoutes(app: Express) {
  ensureTemplatesDir();

  // List saved report templates
  app.get('/api/report-templates', requireAuth, (_req: AuthedRequest, res: Response) => {
    try {
      const templates = readAllTemplateFiles().map((parsed) => ({
        id: parsed.id,
        name: parsed.name,
        category: parsed.category || 'عام',
        boundOption: parsed.boundOption && parsed.boundOption !== '__none__' ? parsed.boundOption : '',
        updatedAt: parsed.updatedAt || '',
        updatedBy: parsed.updatedBy || '',
      }));

      return res.json({ ok: true, templates });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // Resolve the active bound template for a specific print option (e.g. receipt_issue)
  app.get('/api/report-templates/active/by-option/:optionKey', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const optionKey = sanitizeOptionKey(req.params.optionKey);
      if (!optionKey) {
        return res.status(400).json({ ok: false, error: 'مفتاح الخيار غير صالح' });
      }
      const all = readAllTemplateFiles();

      // 1) Explicit binding wins
      let match = all.find((t) => t.boundOption === optionKey);

      // 2) Smart fallback for templates saved before explicit binding existed (unless explicitly unbound)
      if (!match) {
        const rule = OPTION_FALLBACK_RULES[optionKey];
        if (rule) {
          match = all.find((t) => {
            if (t.boundOption === '__none__') return false;
            if (t.boundOption && t.boundOption !== optionKey) return false;
            try {
              const doc = JSON.parse(t.reportJson);
              if (!doc || doc.version !== 4 || doc.category !== 'receipt') return false;
              const srcMatch = rule.sources.includes(String(doc.primarySource || ''));
              const titleText = `${t.name || ''} ${doc.name || ''}`.toLowerCase();
              const hintMatch = rule.nameHints.some((h) => titleText.includes(h.toLowerCase()));
              return srcMatch && (optionKey.startsWith('receipt_cash_') ? hintMatch : true) || hintMatch;
            } catch {
              return false;
            }
          });
        }
      }

      if (!match) {
        return res.json({ ok: true, template: null });
      }

      return res.json({
        ok: true,
        template: {
          ...match,
          boundOption: match.boundOption && match.boundOption !== '__none__' ? match.boundOption : optionKey,
        },
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // Get a single saved report template
  app.get('/api/report-templates/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      ensureTemplatesDir();
      const id = sanitizeTemplateId(req.params.id);
      if (!id) {
        return res.status(400).json({ ok: false, error: 'معرف القالب غير صالح' });
      }
      const filePath = path.join(TEMPLATES_DIR, `${id}.json`);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ ok: false, error: 'القالب غير موجود' });
      }
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as SavedTemplateFile;
      return res.json({
        ok: true,
        template: {
          ...parsed,
          boundOption: parsed.boundOption && parsed.boundOption !== '__none__' ? parsed.boundOption : '',
        },
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // Bind or unbind an existing template to a program option
  app.post('/api/report-templates/:id/bind', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      ensureTemplatesDir();
      const id = sanitizeTemplateId(req.params.id);
      if (!id) {
        return res.status(400).json({ ok: false, error: 'معرف القالب غير صالح' });
      }
      const filePath = path.join(TEMPLATES_DIR, `${id}.json`);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ ok: false, error: 'القالب غير موجود' });
      }

      const rawOption = req.body?.boundOption;
      const boundOption = rawOption ? sanitizeOptionKey(String(rawOption)) : '__none__';
      if (boundOption && boundOption !== '__none__') {
        clearBoundOptionFromOthers(boundOption, id);
      }

      const existing = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as SavedTemplateFile;
      const updated: SavedTemplateFile = {
        ...existing,
        boundOption,
      };
      writeTemplateFile(updated);

      return res.json({
        ok: true,
        template: {
          id: updated.id,
          name: updated.name,
          category: updated.category,
          boundOption: boundOption !== '__none__' ? boundOption : '',
          updatedAt: updated.updatedAt,
          updatedBy: updated.updatedBy,
        },
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // Create or update a report template
  app.post('/api/report-templates', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      ensureTemplatesDir();
      const user = req.authUser!;
      const name = String(req.body?.name || '').trim().slice(0, 120);
      const category = String(req.body?.category || 'عام').trim().slice(0, 60) || 'عام';
      const rawBoundOption = typeof req.body?.boundOption === 'string' ? sanitizeOptionKey(req.body.boundOption) : undefined;
      const reportJson =
        typeof req.body?.reportJson === 'string'
          ? req.body.reportJson
          : req.body?.reportJson
          ? JSON.stringify(req.body.reportJson)
          : '';

      if (!name) {
        return res.status(400).json({ ok: false, error: 'يرجى إدخال اسم القالب' });
      }
      if (!reportJson) {
        return res.status(400).json({ ok: false, error: 'محتوى القالب فارغ' });
      }

      // Validate JSON structure
      JSON.parse(reportJson);

      const requestedId = sanitizeTemplateId(req.body?.id || '');
      const id = requestedId || `tpl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

      let previousBoundOption: string | undefined;
      const filePath = path.join(TEMPLATES_DIR, `${id}.json`);
      if (fs.existsSync(filePath)) {
        try {
          const prev = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as SavedTemplateFile;
          previousBoundOption = prev.boundOption;
        } catch {
          // ignore
        }
      }

      const finalBoundOption =
        rawBoundOption === undefined
          ? previousBoundOption
          : rawBoundOption === ''
          ? '__none__'
          : rawBoundOption;

      if (finalBoundOption && finalBoundOption !== '__none__') {
        clearBoundOptionFromOthers(finalBoundOption, id);
      }

      const record: SavedTemplateFile = {
        id,
        name,
        category,
        boundOption: finalBoundOption,
        reportJson,
        updatedAt: new Date().toISOString(),
        updatedBy: user.displayName || user.username || 'مستخدم',
      };

      writeTemplateFile(record);

      return res.json({
        ok: true,
        template: {
          id: record.id,
          name: record.name,
          category: record.category,
          boundOption: record.boundOption && record.boundOption !== '__none__' ? record.boundOption : '',
          updatedAt: record.updatedAt,
          updatedBy: record.updatedBy,
        },
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // Delete a report template
  app.delete('/api/report-templates/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      ensureTemplatesDir();
      const id = sanitizeTemplateId(req.params.id);
      if (!id) {
        return res.status(400).json({ ok: false, error: 'معرف القالب غير صالح' });
      }
      const filePath = path.join(TEMPLATES_DIR, `${id}.json`);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      return res.json({ ok: true });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  });
}
