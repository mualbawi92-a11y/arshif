import React, { useState, useEffect } from 'react';
import { Scan, Loader2 } from 'lucide-react';

interface ScanProgressBannerProps {
  isScanning: boolean;
  label?: string;
}

export const ScanProgressBanner: React.FC<ScanProgressBannerProps> = ({
  isScanning,
  label = 'جاري سحب الصورة من السكنر...',
}) => {
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    if (!isScanning) {
      setProgress(8);
      return;
    }

    setProgress(12);
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev < 45) return prev + 9;
        if (prev < 75) return prev + 4;
        if (prev < 92) return prev + 2;
        return prev;
      });
    }, 320);

    return () => clearInterval(timer);
  }, [isScanning]);

  if (!isScanning) return null;

  const stageText =
    progress < 35
      ? 'تهيئة السكنر وضبط الدقة...'
      : progress < 70
      ? 'جاري مسح المستند ونقل الصورة...'
      : 'معالجة الصورة وعرضها داخل البرنامج...';

  return (
    <div className="p-4 rounded-xl bg-[#0a121e] border border-amber-500/40 shadow-lg shadow-amber-500/5 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-amber-300 font-bold">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 flex items-center justify-center">
            <Scan className="w-4 h-4 text-amber-400 animate-pulse" />
          </div>
          <div>
            <div className="text-white">{label}</div>
            <div className="text-[11px] text-slate-400 font-normal">{stageText}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs font-bold text-amber-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
          <span>{progress}%</span>
        </div>
      </div>

      <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden border border-slate-700/70">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#1b3a4b] via-amber-400 to-emerald-400 transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
