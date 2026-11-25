import { Express, Request, Response } from 'express';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import {
  getWindowsBridgeBat,
  getWindowsBridgeSetupPs,
} from '../shared/windowsBridgeScripts';

const execFileAsync = promisify(execFile);

export interface IntegratedScannerDevice {
  id: string;
  name: string;
  description?: string;
  protocol?: 'WIA' | 'TWAIN' | 'SANE';
  connectionType?: 'USB' | 'Network' | 'WSD' | 'Local';
  supportsDuplex?: boolean;
  supportsFeeder?: boolean;
}

export interface IntegratedPrinterDevice {
  name: string;
  isDefault: boolean;
  portName?: string;
  driverName?: string;
  network?: boolean;
  status?: string;
}

function detectConnectionType(text: string): 'USB' | 'Network' | 'WSD' | 'Local' {
  const lower = String(text || '').toLowerCase();
  if (lower.includes('wsd')) return 'WSD';
  if (
    lower.includes('network') ||
    lower.includes('wifi') ||
    lower.includes('wi-fi') ||
    lower.includes('tcp') ||
    lower.includes('ip_') ||
    lower.includes('http') ||
    lower.includes('\\\\')
  ) {
    return 'Network';
  }
  return 'USB';
}

async function runWindowsPowerShellJson(script: string, timeoutMs = 8000): Promise<any> {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded],
    { timeout: timeoutMs, windowsHide: true, maxBuffer: 25 * 1024 * 1024 }
  );
  const trimmed = String(stdout || '').trim();
  if (!trimmed) return null;
  const lastBrace = trimmed.lastIndexOf('{');
  const firstBrace = trimmed.indexOf('{');
  const jsonCandidate = firstBrace >= 0 ? trimmed.slice(firstBrace) : trimmed;
  try {
    return JSON.parse(jsonCandidate);
  } catch {
    if (lastBrace >= 0) {
      return JSON.parse(trimmed.slice(lastBrace));
    }
    throw new Error('تعذر قراءة استجابة تعريفات النظام');
  }
}

async function listWindowsHardware(): Promise<{
  scanners: IntegratedScannerDevice[];
  printers: IntegratedPrinterDevice[];
}> {
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$scanners = @()
try {
  $dm = New-Object -ComObject WIA.DeviceManager
  foreach ($d in $dm.DeviceInfos) {
    try {
      $id = [string]$d.DeviceID
      $name = ''
      $desc = ''
      $port = ''
      try { $name = [string]$d.Properties.Item('Name').Value } catch {}
      try { $desc = [string]$d.Properties.Item('Description').Value } catch {}
      try { $port = [string]$d.Properties.Item('Port').Value } catch {}
      if (-not $name) { $name = 'Scanner' }
      $scanners += @{
        id = $id
        name = $name
        description = $desc
        port = $port
        protocol = 'WIA'
      }
    } catch {}
  }
} catch {}

$printers = @()
$seenPrinters = @{}
try {
  Add-Type -AssemblyName System.Drawing
  $ps = New-Object System.Drawing.Printing.PrinterSettings
  $defName = [string]$ps.PrinterName
  try {
    Get-CimInstance Win32_Printer | ForEach-Object {
      $pname = [string]$_.Name
      if (-not $pname) { return }
      $key = $pname.ToLowerInvariant()
      if ($seenPrinters.ContainsKey($key)) { return }
      $seenPrinters[$key] = $true
      $portName = [string]$_.PortName
      $driverName = [string]$_.DriverName
      $isNet = [bool]$_.Network -or ($portName -match '^(IP_|WSD|TCP|http|\\\\\\\\)') -or ($pname -like '\\\\*')
      $isDef = [bool]$_.Default -or ([string]::Equals($pname, $defName, [System.StringComparison]::OrdinalIgnoreCase))
      $printers += @{
        name = $pname
        isDefault = $isDef
        portName = $portName
        driverName = $driverName
        network = $isNet
        status = 'Ready'
      }
    }
  } catch {}
  try {
    foreach ($pname in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
      $key = ([string]$pname).ToLowerInvariant()
      if (-not $key -or $seenPrinters.ContainsKey($key)) { continue }
      $seenPrinters[$key] = $true
      $printers += @{
        name = [string]$pname
        isDefault = ([string]::Equals($pname, $defName, [System.StringComparison]::OrdinalIgnoreCase))
        portName = ''
        driverName = ''
        network = ($pname -like '\\\\*')
        status = 'Ready'
      }
    }
  } catch {}
} catch {}

@{
  scanners = $scanners
  printers = $printers
} | ConvertTo-Json -Depth 4 -Compress
`;

  const parsed = await runWindowsPowerShellJson(psScript, 9000);
  const rawScanners = Array.isArray(parsed?.scanners)
    ? parsed.scanners
    : parsed?.scanners
    ? [parsed.scanners]
    : [];
  const rawPrinters = Array.isArray(parsed?.printers)
    ? parsed.printers
    : parsed?.printers
    ? [parsed.printers]
    : [];

  return {
    scanners: rawScanners
      .filter((s: any) => s?.id || s?.name)
      .map((s: any) => ({
        id: String(s.id || s.name),
        name: String(s.name || 'Scanner'),
        description: String(s.description || ''),
        protocol: 'WIA' as const,
        connectionType: detectConnectionType(`${s.name || ''} ${s.description || ''} ${s.port || ''}`),
      })),
    printers: rawPrinters
      .filter((p: any) => p?.name)
      .map((p: any) => ({
        name: String(p.name),
        isDefault: Boolean(p.isDefault),
        portName: String(p.portName || ''),
        driverName: String(p.driverName || ''),
        network: Boolean(p.network),
        status: String(p.status || 'Ready'),
      })),
  };
}

async function listUnixHardware(): Promise<{
  scanners: IntegratedScannerDevice[];
  printers: IntegratedPrinterDevice[];
}> {
  const printers: IntegratedPrinterDevice[] = [];
  const scanners: IntegratedScannerDevice[] = [];

  try {
    let defaultPrinter = '';
    try {
      const { stdout: defOut } = await execFileAsync('lpstat', ['-d'], { timeout: 1500 });
      const m = String(defOut || '').match(/:\s*(.+)$/);
      if (m?.[1]) defaultPrinter = m[1].trim();
    } catch {}

    const { stdout: listOut } = await execFileAsync('lpstat', ['-p'], { timeout: 1500 });
    for (const line of String(listOut || '').split('\n')) {
      const m = line.match(/^printer\s+(\S+)\s+/i);
      if (m?.[1]) {
        const name = m[1].trim();
        printers.push({
          name,
          isDefault: name === defaultPrinter,
          network: false,
          status: 'Ready',
        });
      }
    }
  } catch {
    // CUPS not installed / no printers
  }

  try {
    const { stdout: scanOut } = await execFileAsync('scanimage', ['-f', '%d|%v %m%n'], {
      timeout: 2200,
    });
    for (const line of String(scanOut || '').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const sep = trimmed.indexOf('|');
      const id = sep > 0 ? trimmed.slice(0, sep).trim() : trimmed;
      const name = sep > 0 ? trimmed.slice(sep + 1).trim() : trimmed;
      if (id) {
        scanners.push({
          id,
          name: name || id,
          protocol: 'SANE',
          connectionType: id.toLowerCase().includes('net') || id.toLowerCase().includes('escl') ? 'Network' : 'USB',
        });
      }
    }
  } catch {
    // SANE not installed / no scanners
  }

  return { scanners, printers };
}

export function registerHardwareRoutes(app: Express) {
  app.get('/api/hardware/bridge-setup.ps1', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(getWindowsBridgeSetupPs());
  });

  app.get('/api/hardware/bridge-installer.bat', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="AtaaScannerBridge_Setup.bat"'
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(getWindowsBridgeBat(), 'utf8'));
  });

  app.get('/api/hardware/status', async (_req: Request, res: Response) => {
    try {
      const platform = process.platform;
      const hw =
        platform === 'win32'
          ? await listWindowsHardware()
          : await listUnixHardware();

      return res.json({
        ok: true,
        integrated: true,
        platform,
        computerName: os.hostname(),
        scanners: hw.scanners,
        printers: hw.printers,
      });
    } catch (err: any) {
      return res.json({
        ok: true,
        integrated: true,
        platform: process.platform,
        computerName: os.hostname(),
        scanners: [],
        printers: [],
        error: err?.message || '',
      });
    }
  });

  app.get('/api/hardware/scan', async (req: Request, res: Response) => {
    const deviceId = String(req.query?.deviceId || '').trim();
    const dpi = Math.max(75, Math.min(1200, Number(req.query?.dpi || 300) || 300));
    const mode = String(req.query?.mode || 'color');

    if (process.platform === 'win32') {
      const tmpId = crypto.randomBytes(6).toString('hex');
      const outPath = path.join(os.tmpdir(), `ataa_scan_${tmpId}.jpg`);
      const safeDev = deviceId.replace(/'/g, "''");
      const intentVal = mode === 'bw' ? 4 : mode === 'grayscale' ? 2 : 1;

      const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$dm = New-Object -ComObject WIA.DeviceManager
$target = $null
foreach ($d in $dm.DeviceInfos) {
  if ('${safeDev}' -eq '' -or [string]$d.DeviceID -eq '${safeDev}') {
    $target = $d
    break
  }
}
if ($null -eq $target) { throw 'لم يتم العثور على جهاز السكنر المحدد' }
$dev = $target.Connect()
$item = $dev.Items.Item(1)
try { $item.Properties.Item('6146').Value = ${intentVal} } catch {}
try { $item.Properties.Item('6147').Value = ${dpi} } catch {}
try { $item.Properties.Item('6148').Value = ${dpi} } catch {}
$img = $item.Transfer('{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}')
$tmpRaw = '${outPath.replace(/'/g, "''")}.raw'
$img.SaveFile($tmpRaw)
$bmp = [System.Drawing.Image]::FromFile($tmpRaw)
$bmp.Save('${outPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Jpeg)
$bmp.Dispose()
Remove-Item -LiteralPath $tmpRaw -Force -ErrorAction SilentlyContinue
@{ ok = $true } | ConvertTo-Json -Compress
`;
      try {
        await runWindowsPowerShellJson(psScript, 45000);
        if (!fs.existsSync(outPath)) {
          throw new Error('لم يتم استلام الصورة من السكنر');
        }
        const b64 = fs.readFileSync(outPath).toString('base64');
        return res.json({ ok: true, pages: [`data:image/jpeg;base64,${b64}`] });
      } catch (err: any) {
        return res.status(500).json({ ok: false, error: err?.message || 'تعذر السحب من السكنر' });
      } finally {
        try {
          if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
          if (fs.existsSync(`${outPath}.raw`)) fs.unlinkSync(`${outPath}.raw`);
        } catch {}
      }
    }

    // Linux / macOS SANE fallback if scanimage is installed
    try {
      const tmpId = crypto.randomBytes(6).toString('hex');
      const outPath = path.join(os.tmpdir(), `ataa_scan_${tmpId}.png`);
      const args = ['--format=png', `--resolution=${dpi}`, `--output-file=${outPath}`];
      if (deviceId) args.unshift(`--device-name=${deviceId}`);
      await execFileAsync('scanimage', args, { timeout: 45000 });
      const b64 = fs.readFileSync(outPath).toString('base64');
      try { fs.unlinkSync(outPath); } catch {}
      return res.json({ ok: true, pages: [`data:image/png;base64,${b64}`] });
    } catch (err: any) {
      return res.status(400).json({
        ok: false,
        error: err?.message || 'لا يوجد سكنر متصل مباشرة على الخادم',
      });
    }
  });

  app.post('/api/hardware/print', async (req: Request, res: Response) => {
    const printerName = String(req.body?.printerName || '').trim();
    const pages: string[] = Array.isArray(req.body?.pages) ? req.body.pages : [];
    const copies = Math.max(1, Math.min(50, Number(req.body?.copies || 1) || 1));

    if (pages.length === 0) {
      return res.status(400).json({ ok: false, error: 'لا توجد صفحات للطباعة' });
    }

    const tmpFiles: string[] = [];
    try {
      for (let i = 0; i < pages.length; i++) {
        const raw = String(pages[i] || '');
        const m = raw.match(/^data:image\/([a-z0-9+]+);base64,(.+)$/i);
        const ext = m?.[1]?.includes('png') ? 'png' : 'jpg';
        const b64 = m?.[2] || raw;
        const p = path.join(os.tmpdir(), `ataa_print_${crypto.randomBytes(5).toString('hex')}_${i}.${ext}`);
        fs.writeFileSync(p, Buffer.from(b64, 'base64'));
        tmpFiles.push(p);
      }

      if (process.platform === 'win32') {
        const filesJson = JSON.stringify(tmpFiles).replace(/'/g, "''");
        const safePrinter = printerName.replace(/'/g, "''");
        const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$files = ConvertFrom-Json '${filesJson}'
$doc = New-Object System.Drawing.Printing.PrintDocument
if ('${safePrinter}' -ne '') {
  $doc.PrinterSettings.PrinterName = '${safePrinter}'
}
$doc.PrinterSettings.Copies = [int]${copies}
if (-not $doc.PrinterSettings.IsValid) {
  throw 'الطابعة المحددة غير صالحة أو غير متصلة'
}
$imgs = @()
foreach ($f in $files) {
  $imgs += [System.Drawing.Image]::FromFile([string]$f)
}
$script:idx = 0
$doc.add_PrintPage({
  param($sender, $ev)
  $img = $imgs[$script:idx]
  $bounds = $ev.MarginBounds
  if ($bounds.Width -le 0 -or $bounds.Height -le 0) { $bounds = $ev.PageBounds }
  $ratio = [Math]::Min($bounds.Width / $img.Width, $bounds.Height / $img.Height)
  $w = [int]($img.Width * $ratio)
  $h = [int]($img.Height * $ratio)
  $x = [int]($bounds.X + ($bounds.Width - $w) / 2)
  $y = [int]($bounds.Y + ($bounds.Height - $h) / 2)
  $ev.Graphics.DrawImage($img, $x, $y, $w, $h)
  $script:idx++
  $ev.HasMorePages = ($script:idx -lt $imgs.Count)
})
$doc.Print()
foreach ($im in $imgs) { $im.Dispose() }
@{ ok = $true; printer = $doc.PrinterSettings.PrinterName } | ConvertTo-Json -Compress
`;
        const parsed = await runWindowsPowerShellJson(psScript, 30000);
        return res.json({ ok: true, printer: parsed?.printer || printerName || 'Windows Printer' });
      }

      // Unix / macOS CUPS lp fallback
      const args = ['-n', String(copies)];
      if (printerName) args.push('-d', printerName);
      args.push(...tmpFiles);
      await execFileAsync('lp', args, { timeout: 15000 });
      return res.json({ ok: true, printer: printerName || 'System Printer' });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر الطباعة المباشرة' });
    } finally {
      for (const f of tmpFiles) {
        try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch {}
      }
    }
  });
}
