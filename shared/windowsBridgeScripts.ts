function encodeUtf8Base64(text: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(text, 'utf8').toString('base64');
  }
  const utf8Bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    bin += String.fromCharCode(utf8Bytes[i]);
  }
  return btoa(bin);
}

export function getWindowsBridgeCsSource(): string {
  return String.raw`
using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public class TwainSourceInfo {
    public string Name;
    public bool SupportsDuplex;
}

internal sealed class ScanDialogSuppressor : IDisposable {
    private const uint WINEVENT_OUTOFCONTEXT = 0;
    private const uint EVENT_OBJECT_CREATE = 0x8000;
    private const uint EVENT_OBJECT_SHOW = 0x8002;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOZORDER = 0x0004;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_HIDEWINDOW = 0x0080;

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    private delegate void WinEventDelegate(IntPtr hWinEventHook, uint eventType, IntPtr hwnd, int idObject, int idChild, uint dwEventThread, uint dwmsEventTime);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    private static extern IntPtr SetWinEventHook(uint eventMin, uint eventMax, IntPtr hmodWinEventProc, WinEventDelegate lpfnWinEventProc, uint idProcess, uint idThread, uint dwFlags);

    [DllImport("user32.dll")]
    private static extern bool UnhookWinEvent(IntPtr hWinEventHook);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentProcessId();

    private readonly uint _selfPid;
    private readonly WinEventDelegate _hookProc;
    private readonly IntPtr _hHook;
    private readonly Thread _watcherThread;
    private volatile bool _disposed;

    public ScanDialogSuppressor() {
        _selfPid = GetCurrentProcessId();
        _hookProc = new WinEventDelegate(OnWinEvent);
        try {
            _hHook = SetWinEventHook(EVENT_OBJECT_CREATE, EVENT_OBJECT_SHOW, IntPtr.Zero, _hookProc, 0, 0, WINEVENT_OUTOFCONTEXT);
        } catch {
            _hHook = IntPtr.Zero;
        }
        _watcherThread = new Thread(WatchLoop);
        _watcherThread.IsBackground = true;
        _watcherThread.Start();
    }

    private void OnWinEvent(IntPtr hWinEventHook, uint eventType, IntPtr hwnd, int idObject, int idChild, uint dwEventThread, uint dwmsEventTime) {
        if (_disposed || hwnd == IntPtr.Zero || idObject != 0 || idChild != 0) return;
        TryHideIfTransferDialog(hwnd);
    }

    private void WatchLoop() {
        EnumWindowsProc cb = new EnumWindowsProc(EnumCallback);
        while (!_disposed) {
            try {
                EnumWindows(cb, IntPtr.Zero);
            } catch {}
            Thread.Sleep(8);
        }
    }

    private bool EnumCallback(IntPtr hWnd, IntPtr lParam) {
        if (!_disposed) {
            TryHideIfTransferDialog(hWnd);
        }
        return true;
    }

    private void TryHideIfTransferDialog(IntPtr hwnd) {
        try {
            uint pid = 0;
            GetWindowThreadProcessId(hwnd, out pid);

            StringBuilder clsBuf = new StringBuilder(128);
            GetClassName(hwnd, clsBuf, clsBuf.Capacity);
            string cls = clsBuf.ToString();

            bool isDialogClass = (cls == "#32770" || cls == "OperationStatusWindow");
            if (!isDialogClass && pid != _selfPid) return;

            bool shouldHide = false;
            if (pid == _selfPid && isDialogClass) {
                shouldHide = true;
            } else if (isDialogClass) {
                StringBuilder titleBuf = new StringBuilder(256);
                GetWindowText(hwnd, titleBuf, titleBuf.Capacity);
                string title = titleBuf.ToString();
                if (!string.IsNullOrEmpty(title)) {
                    if (title.IndexOf("Transferring data", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        title.IndexOf("Transferring", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        title.IndexOf("Acquiring image", StringComparison.OrdinalIgnoreCase) >= 0) {
                        shouldHide = true;
                    }
                }
            }

            if (shouldHide) {
                SetWindowPos(hwnd, IntPtr.Zero, -32000, -32000, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_HIDEWINDOW);
                if (IsWindowVisible(hwnd)) {
                    ShowWindow(hwnd, 0);
                }
            }
        } catch {}
    }

    public void Dispose() {
        _disposed = true;
        if (_hHook != IntPtr.Zero) {
            try { UnhookWinEvent(_hHook); } catch {}
        }
        try {
            if (_watcherThread != null && _watcherThread.IsAlive) {
                _watcherThread.Join(120);
            }
        } catch {}
    }
}

public static class TwainBridge {
    private const ushort DG_CONTROL = 0x0001;
    private const ushort DG_IMAGE = 0x0002;
    private const ushort DAT_PARENT = 0x0004;
    private const ushort DAT_IDENTITY = 0x0003;
    private const ushort DAT_EVENT = 0x0002;
    private const ushort DAT_CAPABILITY = 0x0001;
    private const ushort DAT_USERINTERFACE = 0x0009;
    private const ushort DAT_PENDINGXFERS = 0x0005;
    private const ushort DAT_IMAGENATIVEXFER = 0x0104;

    private const ushort MSG_GET = 0x0001;
    private const ushort MSG_GETCURRENT = 0x0002;
    private const ushort MSG_SET = 0x0006;
    private const ushort MSG_GETFIRST = 0x0004;
    private const ushort MSG_GETNEXT = 0x0005;
    private const ushort MSG_OPENDSM = 0x0301;
    private const ushort MSG_CLOSEDSM = 0x0302;
    private const ushort MSG_OPENDS = 0x0401;
    private const ushort MSG_CLOSEDS = 0x0402;
    private const ushort MSG_ENABLEDS = 0x0502;
    private const ushort MSG_DISABLEDS = 0x0501;
    private const ushort MSG_PROCESSEVENT = 0x0601;
    private const ushort MSG_ENDXFER = 0x0701;

    private const ushort MSG_XFERREADY = 0x0101;
    private const ushort MSG_CLOSEDSREQ = 0x0102;
    private const ushort MSG_CLOSEDSOK = 0x0103;

    private const ushort TWRC_SUCCESS = 0;
    private const ushort TWRC_XFERDONE = 6;
    private const ushort TWRC_DSEVENT = 4;

    private const ushort ICAP_PIXELTYPE = 0x0101;
    private const ushort CAP_FEEDERENABLED = 0x1002;
    private const ushort CAP_INDICATORS = 0x100B;
    private const ushort CAP_DUPLEX = 0x1012;
    private const ushort CAP_DUPLEXENABLED = 0x1013;
    private const ushort ICAP_XRESOLUTION = 0x1118;
    private const ushort ICAP_YRESOLUTION = 0x1119;
    private const ushort TWON_ONEVALUE = 5;
    private const ushort TWTY_UINT16 = 4;
    private const ushort TWTY_BOOL = 6;
    private const ushort TWTY_FIX32 = 7;

    [StructLayout(LayoutKind.Sequential, Pack = 2, CharSet = CharSet.Ansi)]
    private struct TwVersion {
        public ushort MajorNum;
        public ushort MinorNum;
        public ushort Language;
        public ushort Country;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string Info;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2, CharSet = CharSet.Ansi)]
    private struct TwIdentity {
        public uint Id;
        public TwVersion Version;
        public ushort ProtocolMajor;
        public ushort ProtocolMinor;
        public uint SupportedGroups;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string Manufacturer;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string ProductFamily;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string ProductName;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwUserInterface {
        public ushort ShowUI;
        public ushort ModalUI;
        public IntPtr hParent;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwEvent {
        public IntPtr pEvent;
        public ushort TWMessage;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwPendingXfers {
        public ushort Count;
        public uint EOJ;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwCapability {
        public ushort Cap;
        public ushort ConType;
        public IntPtr hContainer;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct WinMsg {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int pt_x;
        public int pt_y;
    }

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Parent([In, Out] ref TwIdentity origin, IntPtr zeroptr, ushort dg, ushort dat, ushort msg, ref IntPtr hwnd);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Ident([In, Out] ref TwIdentity origin, IntPtr zeroptr, ushort dg, ushort dat, ushort msg, [In, Out] ref TwIdentity idds);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_UserInterface([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwUserInterface guif);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Event([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwEvent evt);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Xfer([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, ref IntPtr hBitmap);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Pending([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwPendingXfers pxfer);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Cap([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwCapability cap);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalAlloc(uint uFlags, UIntPtr dwBytes);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalLock(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern bool GlobalUnlock(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalFree(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern UIntPtr GlobalSize(IntPtr handle);

    [DllImport("user32.dll")]
    private static extern int GetMessagePos();

    [DllImport("user32.dll")]
    private static extern uint GetMessageTime();

    private static Form CreateHiddenHost() {
        Form host = new Form();
        host.ShowInTaskbar = false;
        host.FormBorderStyle = FormBorderStyle.FixedToolWindow;
        host.Opacity = 0;
        host.StartPosition = FormStartPosition.Manual;
        host.Location = new Point(-32000, -32000);
        host.Size = new Size(1, 1);
        return host;
    }

    private static TwIdentity CreateAppIdentity() {
        TwIdentity app = new TwIdentity();
        app.Id = 0;
        app.Version.MajorNum = 1;
        app.Version.MinorNum = 0;
        app.Version.Language = 13;
        app.Version.Country = 1;
        app.Version.Info = "AtaaArchive";
        app.ProtocolMajor = 1;
        app.ProtocolMinor = 9;
        app.SupportedGroups = DG_CONTROL | DG_IMAGE;
        app.Manufacturer = "Ataa";
        app.ProductFamily = "Archive";
        app.ProductName = "AtaaArchiveScanner";
        return app;
    }

    private static void TrySetOneValueCap(ref TwIdentity app, ref TwIdentity ds, ushort capId, ushort itemType, uint rawVal) {
        IntPtr hMem = IntPtr.Zero;
        try {
            hMem = GlobalAlloc(0x0042, (UIntPtr)8);
            if (hMem == IntPtr.Zero) return;
            IntPtr ptr = GlobalLock(hMem);
            if (ptr != IntPtr.Zero) {
                Marshal.WriteInt16(ptr, 0, (short)itemType);
                Marshal.WriteInt32(ptr, 2, unchecked((int)rawVal));
                GlobalUnlock(hMem);
            }
            TwCapability cap = new TwCapability();
            cap.Cap = capId;
            cap.ConType = TWON_ONEVALUE;
            cap.hContainer = hMem;
            DSM_Cap(ref app, ref ds, DG_CONTROL, DAT_CAPABILITY, MSG_SET, ref cap);
        } catch {
        } finally {
            if (hMem != IntPtr.Zero) try { GlobalFree(hMem); } catch {}
        }
    }

    private static int TryGetOneValueCap(ref TwIdentity app, ref TwIdentity ds, ushort capId) {
        TwCapability cap = new TwCapability();
        cap.Cap = capId;
        cap.ConType = TWON_ONEVALUE;
        cap.hContainer = IntPtr.Zero;
        try {
            if (DSM_Cap(ref app, ref ds, DG_CONTROL, DAT_CAPABILITY, MSG_GETCURRENT, ref cap) == TWRC_SUCCESS && cap.hContainer != IntPtr.Zero) {
                IntPtr ptr = GlobalLock(cap.hContainer);
                if (ptr != IntPtr.Zero) {
                    int val = Marshal.ReadInt16(ptr, 2);
                    GlobalUnlock(cap.hContainer);
                    return val;
                }
            }
        } catch {
        } finally {
            if (cap.hContainer != IntPtr.Zero) try { GlobalFree(cap.hContainer); } catch {}
        }
        return -1;
    }

    public static string[] ListSources() {
        List<string> results = new List<string>();
        foreach (TwainSourceInfo info in ListSourcesWithInfo()) {
            results.Add(info.Name);
        }
        return results.ToArray();
    }

    public static TwainSourceInfo[] ListSourcesWithInfo() {
        List<TwainSourceInfo> results = new List<TwainSourceInfo>();
        try {
            using (Form host = CreateHiddenHost()) {
                IntPtr hwnd = host.Handle;
                TwIdentity app = CreateAppIdentity();
                if (DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_OPENDSM, ref hwnd) != TWRC_SUCCESS) {
                    return results.ToArray();
                }
                try {
                    TwIdentity ds = new TwIdentity();
                    ushort rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETFIRST, ref ds);
                    while (rc == TWRC_SUCCESS) {
                        if (!string.IsNullOrWhiteSpace(ds.ProductName)) {
                            string name = ds.ProductName.Trim();
                            bool exists = false;
                            foreach (TwainSourceInfo r in results) {
                                if (string.Equals(r.Name, name, StringComparison.OrdinalIgnoreCase)) { exists = true; break; }
                            }
                            if (!exists) {
                                TwainSourceInfo info = new TwainSourceInfo();
                                info.Name = name;
                                info.SupportsDuplex = false;
                                results.Add(info);
                            }
                        }
                        ds = new TwIdentity();
                        rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETNEXT, ref ds);
                    }
                } finally {
                    DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_CLOSEDSM, ref hwnd);
                }
            }
        } catch {}
        return results.ToArray();
    }

    private sealed class TwainLoopFilter : IMessageFilter {
        public TwIdentity App;
        public TwIdentity Ds;
        public bool TransferReady;
        public bool Cancelled;

        public bool PreFilterMessage(ref Message m) {
            int pos = GetMessagePos();
            WinMsg wm = new WinMsg();
            wm.hwnd = m.HWnd;
            wm.message = (uint)m.Msg;
            wm.wParam = m.WParam;
            wm.lParam = m.LParam;
            wm.time = GetMessageTime();
            wm.pt_x = (short)(pos & 0xFFFF);
            wm.pt_y = (short)((pos >> 16) & 0xFFFF);

            IntPtr pMsg = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(WinMsg)));
            try {
                Marshal.StructureToPtr(wm, pMsg, false);
                TwEvent twEvt = new TwEvent();
                twEvt.pEvent = pMsg;
                twEvt.TWMessage = 0;
                ushort rc = DSM_Event(ref App, ref Ds, DG_CONTROL, DAT_EVENT, MSG_PROCESSEVENT, ref twEvt);
                if (rc == TWRC_DSEVENT) {
                    if (twEvt.TWMessage == MSG_XFERREADY) {
                        TransferReady = true;
                        Application.ExitThread();
                    } else if (twEvt.TWMessage == MSG_CLOSEDSREQ || twEvt.TWMessage == MSG_CLOSEDSOK) {
                        Cancelled = true;
                        Application.ExitThread();
                    }
                    return true;
                }
            } finally {
                Marshal.FreeHGlobal(pMsg);
            }
            return false;
        }
    }

    private static string DibToJpegBase64(IntPtr hDib) {
        IntPtr pDib = GlobalLock(hDib);
        if (pDib == IntPtr.Zero) throw new Exception("Failed to lock scanned image memory.");
        try {
            int allocSize = checked((int)(ulong)GlobalSize(hDib));
            int hdrSize = Marshal.ReadInt32(pDib, 0);
            int width = Marshal.ReadInt32(pDib, 4);
            int height = Marshal.ReadInt32(pDib, 8);
            short bpp = Marshal.ReadInt16(pDib, 14);
            int compression = Marshal.ReadInt32(pDib, 16);
            int imgSize = Marshal.ReadInt32(pDib, 20);
            int clrUsed = Marshal.ReadInt32(pDib, 32);

            int clrCount = clrUsed > 0 ? clrUsed : (bpp <= 8 ? (1 << bpp) : 0);
            int paletteBytes = clrCount * 4 + (hdrSize == 40 && compression == 3 ? 12 : 0);
            int stride = ((width * bpp + 31) / 32) * 4;
            int calcImgBytes = imgSize > 0 ? imgSize : Math.Abs(height) * stride;
            int dibBytes = Math.Min(allocSize > 0 ? allocSize : hdrSize + paletteBytes + calcImgBytes, hdrSize + paletteBytes + calcImgBytes);
            if (allocSize > hdrSize + paletteBytes && dibBytes < hdrSize + paletteBytes + 16) {
                dibBytes = allocSize;
            }

            int offBits = 14 + hdrSize + paletteBytes;
            int fileSize = 14 + dibBytes;
            byte[] bmpData = new byte[fileSize];
            bmpData[0] = (byte)'B';
            bmpData[1] = (byte)'M';
            BitConverter.GetBytes(fileSize).CopyTo(bmpData, 2);
            BitConverter.GetBytes(offBits).CopyTo(bmpData, 10);
            Marshal.Copy(pDib, bmpData, 14, dibBytes);

            using (MemoryStream inMs = new MemoryStream(bmpData))
            using (Image img = Image.FromStream(inMs))
            using (MemoryStream outMs = new MemoryStream()) {
                ImageCodecInfo jpegCodec = null;
                foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders()) {
                    if (string.Equals(codec.MimeType, "image/jpeg", StringComparison.OrdinalIgnoreCase)) {
                        jpegCodec = codec;
                        break;
                    }
                }
                if (jpegCodec != null) {
                    using (EncoderParameters ep = new EncoderParameters(1)) {
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 90L);
                        img.Save(outMs, jpegCodec, ep);
                    }
                } else {
                    img.Save(outMs, ImageFormat.Jpeg);
                }
                return Convert.ToBase64String(outMs.ToArray());
            }
        } finally {
            GlobalUnlock(hDib);
        }
    }

    public static string[] AcquireJpegBase64Pages(string sourceName, int dpi, string mode, bool duplex) {
        List<string> pages = new List<string>();
        using (Form host = CreateHiddenHost()) {
            IntPtr hwnd = host.Handle;

            TwIdentity app = CreateAppIdentity();
            if (DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_OPENDSM, ref hwnd) != TWRC_SUCCESS) {
                throw new Exception("Unable to open TWAIN Data Source Manager.");
            }

            TwIdentity ds = new TwIdentity();
            bool dsOpened = false;
            bool dsEnabled = false;
            try {
                bool found = false;
                TwIdentity cand = new TwIdentity();
                ushort rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETFIRST, ref cand);
                while (rc == TWRC_SUCCESS) {
                    string curName = (cand.ProductName ?? string.Empty).Trim();
                    if (string.IsNullOrWhiteSpace(sourceName) || string.Equals(curName, sourceName.Trim(), StringComparison.OrdinalIgnoreCase)) {
                        ds = cand;
                        found = true;
                        break;
                    }
                    cand = new TwIdentity();
                    rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETNEXT, ref cand);
                }
                if (!found) {
                    throw new Exception("Selected TWAIN scanner not found: " + sourceName);
                }

                if (DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_OPENDS, ref ds) != TWRC_SUCCESS) {
                    throw new Exception("Could not open TWAIN scanner driver: " + ds.ProductName);
                }
                dsOpened = true;

                uint pixelType = mode == "bw" ? 0u : (mode == "grayscale" ? 1u : 2u);
                TrySetOneValueCap(ref app, ref ds, ICAP_PIXELTYPE, TWTY_UINT16, pixelType);
                uint fixDpi = (uint)dpi;
                TrySetOneValueCap(ref app, ref ds, ICAP_XRESOLUTION, TWTY_FIX32, fixDpi);
                TrySetOneValueCap(ref app, ref ds, ICAP_YRESOLUTION, TWTY_FIX32, fixDpi);
                TrySetOneValueCap(ref app, ref ds, CAP_INDICATORS, TWTY_BOOL, 0u);
                if (duplex) {
                    TrySetOneValueCap(ref app, ref ds, CAP_FEEDERENABLED, TWTY_BOOL, 1u);
                    TrySetOneValueCap(ref app, ref ds, CAP_DUPLEXENABLED, TWTY_BOOL, 1u);
                }

                using (new ScanDialogSuppressor()) {
                    TwUserInterface ui = new TwUserInterface();
                    ui.ShowUI = 0;
                    ui.ModalUI = 0;
                    ui.hParent = hwnd;
                    if (DSM_UserInterface(ref app, ref ds, DG_CONTROL, DAT_USERINTERFACE, MSG_ENABLEDS, ref ui) != TWRC_SUCCESS) {
                        ui.ShowUI = 1;
                        ui.ModalUI = 1;
                        if (DSM_UserInterface(ref app, ref ds, DG_CONTROL, DAT_USERINTERFACE, MSG_ENABLEDS, ref ui) != TWRC_SUCCESS) {
                            throw new Exception("Failed to enable TWAIN scanner interface.");
                        }
                    }
                    dsEnabled = true;

                    TwainLoopFilter filter = new TwainLoopFilter();
                    filter.App = app;
                    filter.Ds = ds;
                    Application.AddMessageFilter(filter);
                    try {
                        using (System.Windows.Forms.Timer timeoutTimer = new System.Windows.Forms.Timer()) {
                            timeoutTimer.Interval = 60000;
                            timeoutTimer.Tick += delegate {
                                filter.Cancelled = true;
                                Application.ExitThread();
                            };
                            timeoutTimer.Start();
                            Application.Run();
                        }
                    } finally {
                        Application.RemoveMessageFilter(filter);
                    }

                    if (!filter.TransferReady) {
                        throw new Exception("TWAIN scan cancelled or timed out.");
                    }

                    TwPendingXfers px = new TwPendingXfers();
                    do {
                        IntPtr hDib = IntPtr.Zero;
                        ushort xferRc = DSM_Xfer(ref app, ref ds, DG_IMAGE, DAT_IMAGENATIVEXFER, MSG_GET, ref hDib);
                        px = new TwPendingXfers();
                        DSM_Pending(ref app, ref ds, DG_CONTROL, DAT_PENDINGXFERS, MSG_ENDXFER, ref px);

                        if (xferRc == TWRC_XFERDONE && hDib != IntPtr.Zero) {
                            try {
                                pages.Add(DibToJpegBase64(hDib));
                            } finally {
                                try { GlobalFree(hDib); } catch {}
                            }
                        } else {
                            break;
                        }
                    } while (px.Count != 0 && pages.Count < 40);
                }

                if (pages.Count == 0) {
                    throw new Exception("TWAIN image transfer failed.");
                }
                return pages.ToArray();
            } finally {
                if (dsEnabled) {
                    try {
                        TwUserInterface uiOff = new TwUserInterface();
                        uiOff.hParent = hwnd;
                        DSM_UserInterface(ref app, ref ds, DG_CONTROL, DAT_USERINTERFACE, MSG_DISABLEDS, ref uiOff);
                    } catch {}
                }
                if (dsOpened) {
                    try { DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_CLOSEDS, ref ds); } catch {}
                }
                try { DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_CLOSEDSM, ref hwnd); } catch {}
            }
        }
    }
}

internal static class WiaComHelper {
    private static object ComGet(object obj, string prop, params object[] args) {
        return obj.GetType().InvokeMember(prop, BindingFlags.GetProperty, null, obj, args);
    }

    private static void ComSet(object obj, string prop, object val) {
        obj.GetType().InvokeMember(prop, BindingFlags.SetProperty, null, obj, new object[] { val });
    }

    private static object ComCall(object obj, string method, params object[] args) {
        return obj.GetType().InvokeMember(method, BindingFlags.InvokeMethod, null, obj, args);
    }

    private static void SafeRelease(object comObj) {
        if (comObj != null && Marshal.IsComObject(comObj)) {
            try { Marshal.FinalReleaseComObject(comObj); } catch {}
        }
    }

    private static string GetConnectionType(string name, string desc, string idOrPort) {
        string combined = ((name ?? "") + " " + (desc ?? "") + " " + (idOrPort ?? "")).ToLowerInvariant();
        if (combined.Contains("wsd")) return "WSD";
        if (combined.Contains("network") || combined.Contains("wifi") || combined.Contains("wi-fi") ||
            combined.Contains("lan") || combined.Contains("tcp") || combined.Contains("ip_") ||
            combined.Contains("http") || combined.Contains("\\\\")) {
            return "Network";
        }
        return "USB";
    }

    private static string ReadWiaInfoProp(object devInfo, string propName) {
        object props = null;
        object prop = null;
        try {
            props = ComGet(devInfo, "Properties");
            prop = ComGet(props, "Item", propName);
            object val = ComGet(prop, "Value");
            return val != null ? val.ToString() : "";
        } catch {
            return "";
        } finally {
            SafeRelease(prop);
            SafeRelease(props);
        }
    }

    public static List<Dictionary<string, object>> ListWiaScanners() {
        List<Dictionary<string, object>> list = new List<Dictionary<string, object>>();
        object dm = null;
        object infos = null;
        try {
            Type dmType = Type.GetTypeFromProgID("WIA.DeviceManager");
            if (dmType == null) return list;
            dm = Activator.CreateInstance(dmType);
            infos = ComGet(dm, "DeviceInfos");
            foreach (object d in (IEnumerable)infos) {
                try {
                    string devId = Convert.ToString(ComGet(d, "DeviceID"));
                    int devType = 1;
                    try { devType = Convert.ToInt32(ComGet(d, "Type")); } catch {}
                    string devName = ReadWiaInfoProp(d, "Name");
                    if (string.IsNullOrEmpty(devName)) devName = "Scanner";
                    string devDesc = ReadWiaInfoProp(d, "Description");
                    string devPort = ReadWiaInfoProp(d, "Port");

                    Dictionary<string, object> item = new Dictionary<string, object>();
                    item["id"] = "wia:" + devId;
                    item["name"] = devName + " (WIA)";
                    item["description"] = devDesc;
                    item["type"] = devType;
                    item["protocol"] = "WIA";
                    item["connectionType"] = GetConnectionType(devName, devDesc, devId + " " + devPort);
                    item["supportsFeeder"] = false;
                    item["supportsDuplex"] = false;
                    list.Add(item);
                } catch {} finally {
                    SafeRelease(d);
                }
            }
        } catch {} finally {
            SafeRelease(infos);
            SafeRelease(dm);
        }
        return list;
    }

    private static string ConvertRawFileToJpegBase64(string tmpRaw, bool forceBw) {
        byte[] fileBytes = File.ReadAllBytes(tmpRaw);
        using (MemoryStream inMs = new MemoryStream(fileBytes))
        using (MemoryStream outMs = new MemoryStream()) {
            Image sysImg = null;
            try {
                sysImg = Image.FromStream(inMs);
                if (forceBw) {
                    Bitmap bwBmp = new Bitmap(sysImg.Width, sysImg.Height);
                    using (Graphics g = Graphics.FromImage(bwBmp)) {
                        ColorMatrix cm = new ColorMatrix();
                        cm.Matrix00 = 0.299f; cm.Matrix01 = 0.299f; cm.Matrix02 = 0.299f;
                        cm.Matrix10 = 0.587f; cm.Matrix11 = 0.587f; cm.Matrix12 = 0.587f;
                        cm.Matrix20 = 0.114f; cm.Matrix21 = 0.114f; cm.Matrix22 = 0.114f;
                        using (ImageAttributes ia = new ImageAttributes()) {
                            ia.SetColorMatrix(cm);
                            Rectangle rect = new Rectangle(0, 0, sysImg.Width, sysImg.Height);
                            g.DrawImage(sysImg, rect, 0, 0, sysImg.Width, sysImg.Height, GraphicsUnit.Pixel, ia);
                        }
                    }
                    sysImg.Dispose();
                    sysImg = bwBmp;
                }
                ImageCodecInfo jpegCodec = null;
                foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders()) {
                    if (string.Equals(codec.MimeType, "image/jpeg", StringComparison.OrdinalIgnoreCase)) {
                        jpegCodec = codec;
                        break;
                    }
                }
                if (jpegCodec != null) {
                    using (EncoderParameters ep = new EncoderParameters(1)) {
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 90L);
                        sysImg.Save(outMs, jpegCodec, ep);
                    }
                } else {
                    sysImg.Save(outMs, ImageFormat.Jpeg);
                }
                return Convert.ToBase64String(outMs.ToArray());
            } finally {
                if (sysImg != null) { try { sysImg.Dispose(); } catch {} }
            }
        }
    }

    public static List<string> ScanViaWia(string wiaId, int dpi, string mode, bool duplex, bool feeder) {
        List<string> results = new List<string>();
        int intent = (mode == "bw") ? 4 : (mode == "grayscale" ? 2 : 1);

        object dm = null;
        object infos = null;
        object targetInfo = null;
        object device = null;
        object rootItems = null;
        object item = null;
        object subItems = null;

        try {
            Type dmType = Type.GetTypeFromProgID("WIA.DeviceManager");
            if (dmType == null) throw new Exception("WIA service is not available.");
            dm = Activator.CreateInstance(dmType);
            infos = ComGet(dm, "DeviceInfos");

            object firstScanner = null;
            foreach (object d in (IEnumerable)infos) {
                string curId = "";
                int curType = 0;
                try { curId = Convert.ToString(ComGet(d, "DeviceID")); } catch {}
                try { curType = Convert.ToInt32(ComGet(d, "Type")); } catch {}

                if (!string.IsNullOrEmpty(wiaId) && string.Equals(curId, wiaId, StringComparison.OrdinalIgnoreCase)) {
                    targetInfo = d;
                    break;
                }
                if (firstScanner == null && curType == 1) {
                    firstScanner = d;
                } else if (firstScanner == null) {
                    firstScanner = d;
                } else {
                    SafeRelease(d);
                }
            }

            if (targetInfo == null) {
                targetInfo = firstScanner;
            } else if (firstScanner != null && !object.ReferenceEquals(firstScanner, targetInfo)) {
                SafeRelease(firstScanner);
            }

            if (targetInfo == null) {
                return results;
            }

            device = ComCall(targetInfo, "Connect");
            if (device == null) throw new Exception("Unable to connect to WIA scanner.");

            if (duplex || feeder) {
                object devProps = null;
                try {
                    int selectVal = duplex ? 5 : 1;
                    devProps = ComGet(device, "Properties");
                    foreach (object dp in (IEnumerable)devProps) {
                        try {
                            if (Convert.ToInt32(ComGet(dp, "PropertyID")) == 3089) {
                                try { ComSet(dp, "Value", selectVal); } catch {
                                    if (duplex) { try { ComSet(dp, "Value", 1); } catch {} }
                                }
                            }
                        } catch {} finally { SafeRelease(dp); }
                    }
                } catch {} finally { SafeRelease(devProps); }
            }

            rootItems = ComGet(device, "Items");
            int itemCount = Convert.ToInt32(ComGet(rootItems, "Count"));
            if (itemCount <= 0) throw new Exception("Scanner connected but no scan unit is available.");
            item = ComGet(rootItems, "Item", 1);

            try {
                subItems = ComGet(item, "Items");
                int subCount = Convert.ToInt32(ComGet(subItems, "Count"));
                if (subCount > 0) {
                    object child = ComGet(subItems, "Item", 1);
                    SafeRelease(item);
                    item = child;
                }
            } catch {}

            object itemProps = null;
            try {
                itemProps = ComGet(item, "Properties");
                foreach (object prop in (IEnumerable)itemProps) {
                    try {
                        int propId = Convert.ToInt32(ComGet(prop, "PropertyID"));
                        if (propId == 6146) {
                            try { ComSet(prop, "Value", intent); } catch {
                                if (intent == 4) { try { ComSet(prop, "Value", 2); } catch {} }
                            }
                        } else if (propId == 6147 || propId == 6148) {
                            try { ComSet(prop, "Value", dpi); } catch {}
                        }
                    } catch {} finally { SafeRelease(prop); }
                }
            } catch {} finally { SafeRelease(itemProps); }

            string[] formats = new string[] {
                "{B96B3CAB-0728-11D3-9D7B-0000F81EF32E}",
                "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}",
                "{B96B3CAF-0728-11D3-9D7B-0000F81EF32E}",
                "{B96B3CB1-0728-11D3-9D7B-0000F81EF32E}",
                ""
            };

            int maxLoop = (duplex || feeder) ? 30 : 1;
            string lastErr = "";

            using (new ScanDialogSuppressor()) {
                for (int pIdx = 0; pIdx < maxLoop; pIdx++) {
                    object img = null;
                    foreach (string fmt in formats) {
                        try {
                            img = string.IsNullOrEmpty(fmt) ? ComCall(item, "Transfer") : ComCall(item, "Transfer", fmt);
                            if (img != null) break;
                        } catch (Exception ex) {
                            lastErr = (ex.InnerException != null) ? ex.InnerException.Message : ex.Message;
                        }
                    }
                    if (img == null) break;

                    string tmpRaw = Path.Combine(Path.GetTempPath(), "wia_scan_" + Guid.NewGuid().ToString("N") + ".tmp");
                    try {
                        ComCall(img, "SaveFile", tmpRaw);
                        string b64 = ConvertRawFileToJpegBase64(tmpRaw, mode == "bw");
                        results.Add("data:image/jpeg;base64," + b64);
                    } finally {
                        SafeRelease(img);
                        try { if (File.Exists(tmpRaw)) File.Delete(tmpRaw); } catch {}
                    }
                }
            }

            if (results.Count == 0 && !string.IsNullOrEmpty(lastErr)) {
                throw new Exception("WIA transfer failed: " + lastErr);
            }
            return results;
        } finally {
            SafeRelease(subItems);
            SafeRelease(item);
            SafeRelease(rootItems);
            SafeRelease(device);
            SafeRelease(targetInfo);
            SafeRelease(infos);
            SafeRelease(dm);
        }
    }
}

public static class Program {
    private static readonly JavaScriptSerializer Json = CreateSerializer();

    private static JavaScriptSerializer CreateSerializer() {
        JavaScriptSerializer s = new JavaScriptSerializer();
        s.MaxJsonLength = int.MaxValue;
        return s;
    }

    private static T RunInSta<T>(Func<T> work) {
        T result = default(T);
        Exception err = null;
        Thread t = new Thread(delegate() {
            try {
                result = work();
            } catch (Exception ex) {
                err = (ex.InnerException != null) ? ex.InnerException : ex;
            }
        });
        t.SetApartmentState(ApartmentState.STA);
        t.IsBackground = true;
        t.Start();
        t.Join();
        if (err != null) throw err;
        return result;
    }

    private static string GetConnectionTypeSimple(string text) {
        string lower = (text ?? "").ToLowerInvariant();
        if (lower.Contains("wsd")) return "WSD";
        if (lower.Contains("network") || lower.Contains("wifi") || lower.Contains("wi-fi") ||
            lower.Contains("lan") || lower.Contains("tcp") || lower.Contains("ip_") ||
            lower.Contains("http") || lower.Contains("\\\\")) {
            return "Network";
        }
        return "USB";
    }

    private static Dictionary<string, object> BuildStatusPayload() {
        return RunInSta<Dictionary<string, object>>(delegate() {
            List<Dictionary<string, object>> scanners = WiaComHelper.ListWiaScanners();
            int wiaCount = scanners.Count;
            int twainCount = 0;
            try {
                TwainSourceInfo[] twains = TwainBridge.ListSourcesWithInfo();
                foreach (TwainSourceInfo ti in twains) {
                    if (ti == null || string.IsNullOrEmpty(ti.Name)) continue;
                    Dictionary<string, object> s = new Dictionary<string, object>();
                    s["id"] = "twain:" + ti.Name;
                    s["name"] = ti.Name + " (TWAIN)";
                    s["description"] = "TWAIN Scanner Driver";
                    s["type"] = 1;
                    s["protocol"] = "TWAIN";
                    s["connectionType"] = GetConnectionTypeSimple(ti.Name);
                    s["supportsFeeder"] = ti.SupportsDuplex;
                    s["supportsDuplex"] = ti.SupportsDuplex;
                    scanners.Add(s);
                    twainCount++;
                }
            } catch {}

            List<Dictionary<string, object>> printers = new List<Dictionary<string, object>>();
            HashSet<string> seenPrinters = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            try {
                PrinterSettings ps = new PrinterSettings();
                string defFallback = ps.PrinterName ?? "";
                using (ManagementObjectSearcher searcher = new ManagementObjectSearcher("SELECT Name, Default, PortName, DriverName, Network, PrinterStatus FROM Win32_Printer")) {
                    foreach (ManagementObject p in searcher.Get()) {
                        string name = Convert.ToString(p["Name"]);
                        if (string.IsNullOrEmpty(name) || !seenPrinters.Add(name)) continue;
                        string portStr = Convert.ToString(p["PortName"]) ?? "";
                        bool isNet = false;
                        try { isNet = Convert.ToBoolean(p["Network"]); } catch {}
                        string pLower = portStr.ToLowerInvariant();
                        if (!isNet && (pLower.StartsWith("ip_") || pLower.StartsWith("wsd") || pLower.StartsWith("tcp") || pLower.StartsWith("\\\\") || pLower.StartsWith("http"))) {
                            isNet = true;
                        }
                        bool isDef = false;
                        try { isDef = Convert.ToBoolean(p["Default"]); } catch {}
                        if (!isDef && string.Equals(name, defFallback, StringComparison.OrdinalIgnoreCase)) {
                            isDef = true;
                        }
                        Dictionary<string, object> pr = new Dictionary<string, object>();
                        pr["name"] = name;
                        pr["isDefault"] = isDef;
                        pr["portName"] = portStr;
                        pr["driverName"] = Convert.ToString(p["DriverName"]) ?? "";
                        pr["network"] = isNet;
                        pr["status"] = Convert.ToString(p["PrinterStatus"]) ?? "";
                        printers.Add(pr);
                    }
                }
            } catch {}

            try {
                PrinterSettings ps = new PrinterSettings();
                string defName = ps.PrinterName ?? "";
                foreach (string pname in PrinterSettings.InstalledPrinters) {
                    if (string.IsNullOrEmpty(pname) || !seenPrinters.Add(pname)) continue;
                    Dictionary<string, object> pr = new Dictionary<string, object>();
                    pr["name"] = pname;
                    pr["isDefault"] = string.Equals(pname, defName, StringComparison.OrdinalIgnoreCase);
                    pr["portName"] = "";
                    pr["driverName"] = "";
                    pr["network"] = pname.StartsWith("\\\\");
                    pr["status"] = "Ready";
                    printers.Add(pr);
                }
            } catch {}

            Dictionary<string, object> res = new Dictionary<string, object>();
            res["ok"] = true;
            res["version"] = 10;
            res["wiaCount"] = wiaCount;
            res["twainCount"] = twainCount;
            res["computerName"] = Environment.MachineName;
            res["scanners"] = scanners;
            res["printers"] = printers;
            return res;
        });
    }

    private static string GetQueryParam(Dictionary<string, string> query, string key, string fallback) {
        string v;
        if (query != null && query.TryGetValue(key, out v)) return v ?? fallback;
        return fallback;
    }

    private static Dictionary<string, object> HandleScan(Dictionary<string, string> query) {
        string deviceId = GetQueryParam(query, "deviceId", "");
        int dpi = 300;
        int parsed;
        if (int.TryParse(GetQueryParam(query, "dpi", "300"), out parsed) && parsed > 0) dpi = parsed;
        string mode = GetQueryParam(query, "mode", "color");
        string duplexRaw = GetQueryParam(query, "duplex", "0");
        string feederRaw = GetQueryParam(query, "feeder", "0");
        bool duplex = (duplexRaw == "1" || string.Equals(duplexRaw, "true", StringComparison.OrdinalIgnoreCase));
        bool feeder = duplex || (feederRaw == "1" || string.Equals(feederRaw, "true", StringComparison.OrdinalIgnoreCase));

        return RunInSta<Dictionary<string, object>>(delegate() {
            List<string> urls = new List<string>();
            if (deviceId.StartsWith("twain:")) {
                string twName = deviceId.Substring(6);
                string[] twPages = TwainBridge.AcquireJpegBase64Pages(twName, dpi, mode, duplex);
                foreach (string b in twPages) urls.Add("data:image/jpeg;base64," + b);
            } else {
                string wiaId = deviceId.StartsWith("wia:") ? deviceId.Substring(4) : deviceId;
                string wiaErr = null;
                try {
                    urls = WiaComHelper.ScanViaWia(wiaId, dpi, mode, duplex, feeder);
                } catch (Exception ex) {
                    wiaErr = ex.Message;
                }
                if (urls.Count == 0) {
                    string[] twSources = new string[0];
                    try { twSources = TwainBridge.ListSources(); } catch {}
                    if (twSources.Length > 0) {
                        string[] twPages = TwainBridge.AcquireJpegBase64Pages(twSources[0], dpi, mode, duplex);
                        foreach (string b in twPages) urls.Add("data:image/jpeg;base64," + b);
                    } else if (!string.IsNullOrEmpty(wiaErr)) {
                        throw new Exception(wiaErr);
                    } else {
                        throw new Exception("No WIA or TWAIN scanner detected on this computer.");
                    }
                }
            }

            if (urls.Count == 0) {
                throw new Exception("No scanned image was returned from the scanner.");
            }

            Dictionary<string, object> res = new Dictionary<string, object>();
            res["ok"] = true;
            res["dataUrl"] = urls[0];
            res["pages"] = urls;
            res["pageCount"] = urls.Count;
            return res;
        });
    }

    private static Dictionary<string, object> HandlePrint(string bodyText) {
        Dictionary<string, object> payload = Json.Deserialize<Dictionary<string, object>>(bodyText);
        if (payload == null) throw new Exception("Invalid print payload.");

        string printerName = payload.ContainsKey("printerName") && payload["printerName"] != null ? Convert.ToString(payload["printerName"]) : "";
        bool showDialog = payload.ContainsKey("showDialog") && payload["showDialog"] != null && Convert.ToBoolean(payload["showDialog"]);
        int copies = 1;
        if (payload.ContainsKey("copies") && payload["copies"] != null) {
            int c = Convert.ToInt32(payload["copies"]);
            if (c > 1) copies = c;
        }
        ArrayList rawPages = payload.ContainsKey("pages") ? (payload["pages"] as ArrayList) : null;
        if (rawPages == null || rawPages.Count == 0) {
            throw new Exception("No pages provided to print.");
        }

        List<string> pageStrings = new List<string>();
        foreach (object o in rawPages) {
            if (o != null) pageStrings.Add(Convert.ToString(o));
        }

        return RunInSta<Dictionary<string, object>>(delegate() {
            using (PrintDocument doc = new PrintDocument()) {
                if (!string.IsNullOrEmpty(printerName)) {
                    doc.PrinterSettings.PrinterName = printerName;
                }
                doc.PrinterSettings.Copies = (short)copies;

                if (showDialog) {
                    using (PrintDialog pd = new PrintDialog()) {
                        pd.UseEXDialog = true;
                        pd.Document = doc;
                        using (Form owner = new Form()) {
                            owner.TopMost = true;
                            owner.ShowInTaskbar = false;
                            owner.FormBorderStyle = FormBorderStyle.FixedToolWindow;
                            owner.Opacity = 0;
                            owner.StartPosition = FormStartPosition.CenterScreen;
                            owner.Size = new Size(1, 1);
                            DialogResult dlgRes = pd.ShowDialog(owner);
                            if (dlgRes != DialogResult.OK) {
                                Dictionary<string, object> cancelled = new Dictionary<string, object>();
                                cancelled["ok"] = false;
                                cancelled["cancelled"] = true;
                                cancelled["error"] = "Print cancelled by user.";
                                return cancelled;
                            }
                        }
                    }
                } else if (!doc.PrinterSettings.IsValid) {
                    throw new Exception("Selected printer is not valid: " + printerName);
                }

                List<Image> bitmaps = new List<Image>();
                List<MemoryStream> streams = new List<MemoryStream>();
                try {
                    foreach (string dataUrl in pageStrings) {
                        string b64 = dataUrl ?? "";
                        int idx = b64.IndexOf(";base64,", StringComparison.OrdinalIgnoreCase);
                        if (idx >= 0) b64 = b64.Substring(idx + 8);
                        byte[] imgBytes = Convert.FromBase64String(b64);
                        MemoryStream ms = new MemoryStream(imgBytes);
                        streams.Add(ms);
                        bitmaps.Add(Image.FromStream(ms));
                    }

                    int printIdx = 0;
                    doc.PrintPage += delegate(object sender, PrintPageEventArgs ev) {
                        Image img = bitmaps[printIdx];
                        Rectangle bounds = ev.MarginBounds;
                        if (bounds.Width <= 0 || bounds.Height <= 0) bounds = ev.PageBounds;
                        double ratio = Math.Min((double)bounds.Width / img.Width, (double)bounds.Height / img.Height);
                        int w = (int)(img.Width * ratio);
                        int h = (int)(img.Height * ratio);
                        int x = (int)(bounds.X + (bounds.Width - w) / 2.0);
                        int y = (int)(bounds.Y + (bounds.Height - h) / 2.0);
                        ev.Graphics.DrawImage(img, x, y, w, h);
                        printIdx++;
                        ev.HasMorePages = (printIdx < bitmaps.Count);
                    };

                    doc.Print();
                    Dictionary<string, object> done = new Dictionary<string, object>();
                    done["ok"] = true;
                    done["printer"] = doc.PrinterSettings.PrinterName;
                    done["pages"] = pageStrings.Count;
                    return done;
                } finally {
                    foreach (Image b in bitmaps) { try { b.Dispose(); } catch {} }
                    foreach (MemoryStream s in streams) { try { s.Dispose(); } catch {} }
                }
            }
        });
    }

    private static Dictionary<string, string> ParseQueryString(string rawQuery) {
        Dictionary<string, string> dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrEmpty(rawQuery)) return dict;
        string q = rawQuery.StartsWith("?") ? rawQuery.Substring(1) : rawQuery;
        foreach (string part in q.Split('&')) {
            if (string.IsNullOrEmpty(part)) continue;
            int eq = part.IndexOf('=');
            if (eq >= 0) {
                string k = Uri.UnescapeDataString(part.Substring(0, eq).Replace('+', ' '));
                string v = Uri.UnescapeDataString(part.Substring(eq + 1).Replace('+', ' '));
                dict[k] = v;
            } else {
                dict[Uri.UnescapeDataString(part.Replace('+', ' '))] = "";
            }
        }
        return dict;
    }

    private static void WriteHttpResponse(NetworkStream ns, int statusCode, string statusText, string origin, string contentType, byte[] bodyBytes) {
        StringBuilder sb = new StringBuilder();
        sb.Append("HTTP/1.1 ").Append(statusCode).Append(' ').Append(statusText).Append("\r\n");
        sb.Append("Access-Control-Allow-Origin: ").Append(string.IsNullOrEmpty(origin) ? "*" : origin).Append("\r\n");
        if (!string.IsNullOrEmpty(origin)) {
            sb.Append("Vary: Origin\r\n");
        }
        sb.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        sb.Append("Access-Control-Allow-Headers: Content-Type, Authorization, Access-Control-Request-Private-Network, X-Requested-With\r\n");
        sb.Append("Access-Control-Allow-Private-Network: true\r\n");
        sb.Append("Access-Control-Expose-Headers: *\r\n");
        sb.Append("Access-Control-Max-Age: 86400\r\n");
        sb.Append("Cache-Control: no-store\r\n");
        sb.Append("Connection: close\r\n");
        if (!string.IsNullOrEmpty(contentType)) {
            sb.Append("Content-Type: ").Append(contentType).Append("\r\n");
        }
        sb.Append("Content-Length: ").Append(bodyBytes != null ? bodyBytes.Length : 0).Append("\r\n\r\n");
        byte[] headerBytes = Encoding.ASCII.GetBytes(sb.ToString());
        ns.Write(headerBytes, 0, headerBytes.Length);
        if (bodyBytes != null && bodyBytes.Length > 0) {
            ns.Write(bodyBytes, 0, bodyBytes.Length);
        }
        ns.Flush();
    }

    private static void SendJsonRaw(NetworkStream ns, int statusCode, string statusText, string origin, object payload) {
        string json = Json.Serialize(payload);
        byte[] bytes = Encoding.UTF8.GetBytes(json);
        WriteHttpResponse(ns, statusCode, statusText, origin, "application/json; charset=utf-8", bytes);
    }

    private static int IndexOfHeaderEnd(byte[] buf, int len) {
        for (int i = 0; i <= len - 4; i++) {
            if (buf[i] == 13 && buf[i + 1] == 10 && buf[i + 2] == 13 && buf[i + 3] == 10) {
                return i;
            }
        }
        return -1;
    }

    private static void HandleTcpClient(object state) {
        TcpClient client = (TcpClient)state;
        try {
            client.ReceiveTimeout = 30000;
            client.SendTimeout = 60000;
            using (client)
            using (NetworkStream ns = client.GetStream()) {
                byte[] headerBuf = new byte[65536];
                int totalRead = 0;
                int headerEnd = -1;
                while (totalRead < headerBuf.Length) {
                    int n = ns.Read(headerBuf, totalRead, headerBuf.Length - totalRead);
                    if (n <= 0) break;
                    totalRead += n;
                    headerEnd = IndexOfHeaderEnd(headerBuf, totalRead);
                    if (headerEnd >= 0) break;
                }
                if (headerEnd < 0) return;

                string headerText = Encoding.ASCII.GetString(headerBuf, 0, headerEnd);
                string[] lines = headerText.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                if (lines.Length == 0) return;

                string[] reqParts = lines[0].Split(' ');
                if (reqParts.Length < 2) return;
                string method = reqParts[0].ToUpperInvariant();
                string rawTarget = reqParts[1];

                string origin = "";
                int contentLength = 0;
                for (int i = 1; i < lines.Length; i++) {
                    int col = lines[i].IndexOf(':');
                    if (col <= 0) continue;
                    string hName = lines[i].Substring(0, col).Trim();
                    string hVal = lines[i].Substring(col + 1).Trim();
                    if (string.Equals(hName, "Origin", StringComparison.OrdinalIgnoreCase)) {
                        origin = hVal;
                    } else if (string.Equals(hName, "Content-Length", StringComparison.OrdinalIgnoreCase)) {
                        int.TryParse(hVal, out contentLength);
                    }
                }

                string pathOnly = rawTarget;
                string rawQuery = "";
                int qIdx = rawTarget.IndexOf('?');
                if (qIdx >= 0) {
                    pathOnly = rawTarget.Substring(0, qIdx);
                    rawQuery = rawTarget.Substring(qIdx + 1);
                }

                string bodyText = "";
                if (contentLength > 0 && contentLength < 64 * 1024 * 1024) {
                    byte[] bodyBytes = new byte[contentLength];
                    int bodyStart = headerEnd + 4;
                    int already = Math.Min(contentLength, Math.Max(0, totalRead - bodyStart));
                    if (already > 0) {
                        Buffer.BlockCopy(headerBuf, bodyStart, bodyBytes, 0, already);
                    }
                    int offset = already;
                    while (offset < contentLength) {
                        int n = ns.Read(bodyBytes, offset, contentLength - offset);
                        if (n <= 0) break;
                        offset += n;
                    }
                    bodyText = Encoding.UTF8.GetString(bodyBytes, 0, offset);
                }

                try {
                    if (method == "OPTIONS") {
                        WriteHttpResponse(ns, 204, "No Content", origin, null, null);
                        return;
                    }
                    if (pathOnly == "/status" || pathOnly == "/devices" || pathOnly == "/api/devices") {
                        SendJsonRaw(ns, 200, "OK", origin, BuildStatusPayload());
                        return;
                    }
                    if (pathOnly == "/api/ping" || pathOnly == "/ping") {
                        Dictionary<string, object> ping = new Dictionary<string, object>();
                        ping["ok"] = true;
                        ping["service"] = "AtaaScannerWebService";
                        ping["version"] = 10;
                        ping["computerName"] = Environment.MachineName;
                        SendJsonRaw(ns, 200, "OK", origin, ping);
                        return;
                    }
                    if (pathOnly == "/scan" || pathOnly == "/api/scan") {
                        Dictionary<string, string> query = ParseQueryString(rawQuery);
                        SendJsonRaw(ns, 200, "OK", origin, HandleScan(query));
                        return;
                    }
                    if (pathOnly == "/print" && method == "POST") {
                        SendJsonRaw(ns, 200, "OK", origin, HandlePrint(bodyText));
                        return;
                    }
                    Dictionary<string, object> notFound = new Dictionary<string, object>();
                    notFound["ok"] = false;
                    notFound["error"] = "Not Found";
                    SendJsonRaw(ns, 404, "Not Found", origin, notFound);
                } catch (Exception ex) {
                    Dictionary<string, object> errObj = new Dictionary<string, object>();
                    errObj["ok"] = false;
                    errObj["error"] = (ex.InnerException != null) ? ex.InnerException.Message : ex.Message;
                    try { SendJsonRaw(ns, 500, "Internal Server Error", origin, errObj); } catch {}
                }
            }
        } catch {}
    }

    private static void AcceptLoop(TcpListener listener) {
        while (true) {
            try {
                TcpClient client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(HandleTcpClient, client);
            } catch {
                break;
            }
        }
    }

    [STAThread]
    public static void Main() {
        List<TcpListener> listeners = new List<TcpListener>();
        IPAddress[] addrs = new IPAddress[] { IPAddress.Loopback, IPAddress.IPv6Loopback };
        foreach (IPAddress addr in addrs) {
            try {
                TcpListener l = new TcpListener(addr, 18624);
                l.Start();
                listeners.Add(l);
                Thread t = new Thread(delegate() { AcceptLoop(l); });
                t.IsBackground = true;
                t.Start();
            } catch {}
        }
        if (listeners.Count == 0) return;

        Application.Run();
    }
}
`.trim();
}

export function getWindowsBridgeSetupPs(): string {
  const bridgeCsB64 = encodeUtf8Base64(getWindowsBridgeCsSource());
  return String.raw`
$ErrorActionPreference = 'Stop'
$bridgeCsB64 = '${bridgeCsB64}'

# Ensure Windows Image Acquisition (stisvc) service is running if installed
try {
  $stisvc = Get-Service -Name 'stisvc' -ErrorAction SilentlyContinue
  if ($stisvc -and $stisvc.Status -ne 'Running') {
    Start-Service -Name 'stisvc' -ErrorAction SilentlyContinue
  }
} catch {}

# Stop any older PowerShell or EXE bridge instances and free port 18624
try {
  Get-CimInstance Win32_Process | Where-Object {
    ($_.CommandLine -like '*scanner_bridge.ps1*') -or ($_.Name -eq 'AtaaScannerBridge.exe')
  } | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
} catch {}
try {
  Get-NetTCPConnection -LocalPort 18624 -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.OwningProcess -gt 0) { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  }
} catch {}
Start-Sleep -Milliseconds 400

$appDir = Join-Path $env:LOCALAPPDATA 'AtaaArchive'
if (-not (Test-Path $appDir)) { New-Item -ItemType Directory -Path $appDir -Force | Out-Null }

$csFile = Join-Path $appDir 'AtaaScannerBridge.cs'
$exeFile = Join-Path $appDir 'AtaaScannerBridge.exe'

$bridgeCsText = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($bridgeCsB64))
[System.IO.File]::WriteAllText($csFile, $bridgeCsText, [System.Text.Encoding]::UTF8)

if (Test-Path $exeFile) { Remove-Item $exeFile -Force -ErrorAction SilentlyContinue }

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
if (Test-Path $csc) {
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $outArg = '/out:' + $exeFile
  $compileOut = & $csc /nologo /target:winexe /platform:x86 /optimize+ /main:Program $outArg /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Management.dll /r:System.Web.Extensions.dll $csFile 2>&1
  $cscCode = $LASTEXITCODE
  $ErrorActionPreference = $prevEap
  if ($cscCode -ne 0 -or -not (Test-Path $exeFile)) {
    throw ('Compile failed: ' + ($compileOut -join ' '))
  }
} else {
  $cp = New-Object System.CodeDom.Compiler.CompilerParameters
  $cp.GenerateExecutable = $true
  $cp.OutputAssembly = $exeFile
  $cp.MainClass = 'Program'
  $cp.CompilerOptions = '/target:winexe /platform:x86 /optimize+'
  [void]$cp.ReferencedAssemblies.Add('System.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Drawing.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Windows.Forms.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Management.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Web.Extensions.dll')
  Add-Type -TypeDefinition $bridgeCsText -CompilerParameters $cp
}

Write-Host '  [OK] Local Scanner Service AtaaScannerBridge.exe built (v10 - no admin required).' -ForegroundColor Cyan

# Clean up legacy PowerShell/VBS artifacts and register native EXE auto-start
try {
  $oldVbs = Join-Path ([Environment]::GetFolderPath('Startup')) 'AtaaScannerBridge.vbs'
  if (Test-Path $oldVbs) { Remove-Item $oldVbs -Force -ErrorAction SilentlyContinue }
  $oldPs = Join-Path $appDir 'scanner_bridge.ps1'
  if (Test-Path $oldPs) { Remove-Item $oldPs -Force -ErrorAction SilentlyContinue }
} catch {}

try {
  $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
  if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }
  Set-ItemProperty -Path $runKey -Name 'AtaaScannerBridge' -Value ('"' + $exeFile + '"')
} catch {}

Start-Process -FilePath $exeFile

$connected = $false
$statusData = $null
for ($attempt = 0; $attempt -lt 16 -and -not $connected; $attempt++) {
  Start-Sleep -Milliseconds 350
  foreach ($u in @('http://127.0.0.1:18624/status', 'http://localhost:18624/status')) {
    try {
      $r = Invoke-RestMethod -Uri $u -TimeoutSec 2
      if ($r.ok) {
        $connected = $true
        $statusData = $r
        break
      }
    } catch {}
  }
}

if ($connected) {
  Write-Host ''
  Write-Host ('  [SUCCESS] Local Scanner Service v' + $statusData.version + ' running on PC: ' + $statusData.computerName) -ForegroundColor Green
  Write-Host ('  Scanners found (WIA/TWAIN): ' + @($statusData.scanners).Count) -ForegroundColor Green
  foreach ($s in @($statusData.scanners)) {
    Write-Host ('    - ' + $s.name + ' [' + $s.connectionType + ']') -ForegroundColor White
  }
  Write-Host ('  Printers found : ' + @($statusData.printers).Count) -ForegroundColor Green
  foreach ($p in @($statusData.printers)) {
    Write-Host ('    - ' + $p.name) -ForegroundColor Gray
  }
  Write-Host ''
  Write-Host '  Service is now ready. Return to the archive website and click "فحص الاتصال الآن".' -ForegroundColor Yellow
} else {
  Write-Host ''
  Write-Host '  [ERROR] AtaaScannerBridge.exe could not listen on port 18624.' -ForegroundColor Red
  Write-Host '  Make sure no firewall/antivirus blocked port 18624 and run again.' -ForegroundColor Yellow
  throw 'Port 18624 bind failed'
}
`.trim();
}

export function getWindowsBridgeBat(): string {
  const setupB64 = encodeUtf8Base64(getWindowsBridgeSetupPs());
  const wrappedSetup = (setupB64.match(/.{1,100}/g) || [setupB64]).join('\r\n');

  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Ataa Archive - Local Scanner Service v10 Installer',
    'echo ================================================================',
    'echo   Installing Ataa Local Scanner Service v10 (WIA / TWAIN)',
    'echo ================================================================',
    'echo.',
    'set "BATFILE=%~f0"',
    'set "PSEXE=%SystemRoot%\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if not exist "%PSEXE%" set "PSEXE=powershell.exe"',
    '"%PSEXE%" -STA -NoProfile -ExecutionPolicy Bypass -Command "$lines=[IO.File]::ReadAllLines($env:BATFILE,[Text.Encoding]::UTF8);$i=[Array]::IndexOf($lines,\'::SETUP_END::\');$b64=($lines[($i+1)..($lines.Length-1)]-join\'\').Trim();[IO.File]::WriteAllText((Join-Path $env:TEMP \'ataa_bridge_install.ps1\'),[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)),[Text.Encoding]::UTF8)"',
    'if errorlevel 1 (',
    '  echo [ERROR] Could not extract installer script.',
    '  pause',
    '  exit /b 1',
    ')',
    '"%PSEXE%" -STA -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\\ataa_bridge_install.ps1"',
    'set "ERR=%errorlevel%"',
    'del /q "%TEMP%\\ataa_bridge_install.ps1" >nul 2>&1',
    'echo.',
    'if not "%ERR%"=="0" (',
    '  pause',
    ') else (',
    '  timeout /t 3 >nul',
    ')',
    'exit /b %ERR%',
    '::SETUP_END::',
    wrappedSetup,
    '',
  ].join('\r\n');
}
