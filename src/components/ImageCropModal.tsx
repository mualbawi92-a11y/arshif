import React, { useEffect, useRef, useState } from 'react';
import { Crop, Check, X, RotateCcw, Maximize2 } from 'lucide-react';
import { ScanSizeMode } from '../types';
import {
  CropRectNormalized,
  SCAN_SIZE_OPTIONS,
  applyCropRectToDataUrl,
  detectForegroundBoundingBox,
  getCornerPresetRect,
} from '../services/scanCropper';

interface ImageCropModalProps {
  isOpen: boolean;
  imageUrl: string;
  initialMode?: ScanSizeMode;
  onClose: () => void;
  onApply: (croppedDataUrl: string) => void;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  imageUrl,
  initialMode = 'auto',
  onClose,
  onApply,
}) => {
  const [rect, setRect] = useState<CropRectNormalized>({
    x: 0.05,
    y: 0.05,
    width: 0.9,
    height: 0.9,
  });
  const [naturalSize, setNaturalSize] = useState({ w: 1000, h: 1400 });
  const [activeMode, setActiveMode] = useState<ScanSizeMode>(initialMode);
  const [isApplying, setIsApplying] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startRect: CropRectNormalized;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || !imageUrl) return;
    setActiveMode(initialMode);
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || img.width || 1000;
      const natH = img.naturalHeight || img.height || 1400;
      setNaturalSize({ w: natW, h: natH });

      if (initialMode === 'a4') {
        setRect({ x: 0, y: 0, width: 1, height: 1 });
        return;
      }

      const detected = detectForegroundBoundingBox(img, initialMode);
      if (detected) {
        setRect(detected);
      } else {
        setRect(getCornerPresetRect(natW, natH, initialMode));
      }
    };
    img.src = imageUrl;
  }, [isOpen, imageUrl, initialMode]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      const container = containerRef.current;
      if (!drag || !container) return;

      const bounds = container.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const dx = (e.clientX - drag.startX) / bounds.width;
      const dy = (e.clientY - drag.startY) / bounds.height;
      const s = drag.startRect;
      const minSize = 0.08;

      if (drag.handle === 'move') {
        const nx = Math.min(Math.max(0, s.x + dx), 1 - s.width);
        const ny = Math.min(Math.max(0, s.y + dy), 1 - s.height);
        setRect({ x: nx, y: ny, width: s.width, height: s.height });
        return;
      }

      let left = s.x;
      let top = s.y;
      let right = s.x + s.width;
      let bottom = s.y + s.height;

      if (drag.handle === 'nw' || drag.handle === 'sw') {
        left = Math.min(right - minSize, Math.max(0, s.x + dx));
      }
      if (drag.handle === 'ne' || drag.handle === 'se') {
        right = Math.max(left + minSize, Math.min(1, s.x + s.width + dx));
      }
      if (drag.handle === 'nw' || drag.handle === 'ne') {
        top = Math.min(bottom - minSize, Math.max(0, s.y + dy));
      }
      if (drag.handle === 'sw' || drag.handle === 'se') {
        bottom = Math.max(top + minSize, Math.min(1, s.y + s.height + dy));
      }

      setRect({
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      });
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  if (!isOpen || !imageUrl) return null;

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: rect,
    };
  };

  const applyPreset = (mode: ScanSizeMode) => {
    setActiveMode(mode);
    if (mode === 'a4') {
      setRect({ x: 0, y: 0, width: 1, height: 1 });
      return;
    }
    const img = new Image();
    img.onload = () => {
      const detected = detectForegroundBoundingBox(img, mode);
      if (detected) {
        setRect(detected);
      } else {
        setRect(getCornerPresetRect(naturalSize.w, naturalSize.h, mode));
      }
    };
    img.src = imageUrl;
  };

  const handleSave = async () => {
    setIsApplying(true);
    try {
      const cropped = await applyCropRectToDataUrl(imageUrl, rect);
      onApply(cropped);
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 no-print">
      <div className="w-full max-w-3xl rounded-2xl bg-[#142238] border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-right">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 bg-[#0e192a] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crop className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white">تحديد وقص أبعاد الوثيقة</h3>
              <p className="text-[11px] text-slate-400">
                اسحب إطار التحديد أو اختر أحد المقاسات الجاهزة (هوية / جواز / صفحة كاملة A4)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preset Buttons */}
        <div className="px-4 py-3 bg-[#0a121e] border-b border-slate-800 flex flex-wrap items-center gap-2">
          {SCAN_SIZE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => applyPreset(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeMode === opt.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#142238] text-slate-300 border border-slate-700 hover:border-amber-500/50'
              }`}
            >
              {opt.shortLabel}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setActiveMode('a4');
              setRect({ x: 0, y: 0, width: 1, height: 1 });
            }}
            className="mr-auto px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1"
          >
            <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
            <span>كامل الصورة</span>
          </button>
        </div>

        {/* Crop Canvas */}
        <div className="flex-1 overflow-auto p-4 bg-slate-950 flex items-center justify-center min-h-[320px]">
          <div
            ref={containerRef}
            className="relative inline-block select-none touch-none max-w-full"
          >
            <img
              src={imageUrl}
              alt="قص الوثيقة"
              draggable={false}
              className="max-h-[58vh] max-w-full block rounded border border-slate-700"
            />

            {/* Dark outer overlay via 4 masks */}
            <div
              className="absolute inset-x-0 top-0 bg-black/55 pointer-events-none"
              style={{ height: `${rect.y * 100}%` }}
            />
            <div
              className="absolute inset-x-0 bottom-0 bg-black/55 pointer-events-none"
              style={{ height: `${(1 - (rect.y + rect.height)) * 100}%` }}
            />
            <div
              className="absolute left-0 bg-black/55 pointer-events-none"
              style={{
                top: `${rect.y * 100}%`,
                height: `${rect.height * 100}%`,
                width: `${rect.x * 100}%`,
              }}
            />
            <div
              className="absolute right-0 bg-black/55 pointer-events-none"
              style={{
                top: `${rect.y * 100}%`,
                height: `${rect.height * 100}%`,
                width: `${(1 - (rect.x + rect.width)) * 100}%`,
              }}
            />

            {/* Selection Box */}
            <div
              onPointerDown={(e) => startDrag('move', e)}
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.width * 100}%`,
                height: `${rect.height * 100}%`,
              }}
              className="absolute border-2 border-amber-400 cursor-move shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
            >
              {/* Corner Handles */}
              <div
                onPointerDown={(e) => startDrag('nw', e)}
                className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-950 cursor-nwse-resize"
              />
              <div
                onPointerDown={(e) => startDrag('ne', e)}
                className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-950 cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => startDrag('sw', e)}
                className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-950 cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => startDrag('se', e)}
                className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-950 cursor-nwse-resize"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-[#0e192a] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => applyPreset(activeMode)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isApplying}
              onClick={() => void handleSave()}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{isApplying ? 'جاري القص...' : 'اعتماد الأبعاد'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
