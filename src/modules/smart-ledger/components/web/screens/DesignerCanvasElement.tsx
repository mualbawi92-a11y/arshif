import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Image as ImageIcon } from 'lucide-react';
import {
  CanvasElement,
  resolveTokens,
} from './designerCanvasTypes';
import {
  computeAggregate,
  formatCellValue,
} from './reportDesignerTypes';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DesignerCanvasElementProps {
  element: CanvasElement;
  mode: 'designer' | 'preview';
  isSelected: boolean;
  tokenMap: Record<string, string>;
  companyLogo?: string;
  tableRows?: Array<Record<string, any>>;
  onSelect: (id: string, e: React.PointerEvent) => void;
  onStartResize: (id: string, handle: ResizeHandle, e: React.PointerEvent) => void;
  onCommitInlineText: (id: string, value: string) => void;
  onTableColumnReorder?: (elId: string, fromColId: string, toColId: string) => void;
  onSelectTableColumn?: (elId: string, colId: string) => void;
  selectedTableColId?: string | null;
}

const HANDLES: Array<{ key: ResizeHandle; style: React.CSSProperties; cursor: string }> = [
  { key: 'nw', style: { top: -4, left: -4 }, cursor: 'nwse-resize' },
  { key: 'n', style: { top: -4, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
  { key: 'ne', style: { top: -4, right: -4 }, cursor: 'nesw-resize' },
  { key: 'e', style: { top: '50%', right: -4, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
  { key: 'se', style: { bottom: -4, right: -4 }, cursor: 'nwse-resize' },
  { key: 's', style: { bottom: -4, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
  { key: 'sw', style: { bottom: -4, left: -4 }, cursor: 'nesw-resize' },
  { key: 'w', style: { top: '50%', left: -4, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
];

const DENSITY_PAD = {
  compact: '3px 5px',
  normal: '6px 8px',
  comfortable: '9px 11px',
};

const QrPreview: React.FC<{ value: string; size: number }> = ({ value, size }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value || 'EMPTY', {
      width: Math.max(96, Math.round(size * 2)),
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          color: '#64748b',
        }}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="QR"
      draggable={false}
      style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
    />
  );
};

export const DesignerCanvasElement: React.FC<DesignerCanvasElementProps> = ({
  element,
  mode,
  isSelected,
  tokenMap,
  companyLogo = '',
  tableRows = [],
  onSelect,
  onStartResize,
  onCommitInlineText,
  onTableColumnReorder,
  onSelectTableColumn,
  selectedTableColId,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [dragColId, setDragColId] = useState<string | null>(null);

  const s = element.style;
  const isDesigner = mode === 'designer';

  const alignItems =
    s.verticalAlign === 'top'
      ? 'flex-start'
      : s.verticalAlign === 'bottom'
      ? 'flex-end'
      : 'center';

  const justifyContent =
    s.textAlign === 'left'
      ? 'flex-end'
      : s.textAlign === 'center'
      ? 'center'
      : 'flex-start';

  const wrapperStyle: React.CSSProperties = {
    position: 'absolute',
    left: `${element.x}px`,
    top: `${element.y}px`,
    width: `${element.w}px`,
    height: element.kind === 'table' && mode === 'preview' ? 'auto' : `${element.h}px`,
    minHeight: element.kind === 'table' && mode === 'preview' ? `${element.h}px` : undefined,
    zIndex: element.zIndex + (isSelected && isDesigner ? 500 : 0),
    opacity: s.opacity,
    cursor: isDesigner && !isEditing ? 'move' : 'default',
    boxSizing: 'border-box',
    userSelect: isEditing ? 'text' : 'none',
    outline:
      isDesigner && isSelected
        ? '2px solid #00d2be'
        : isDesigner && element.kind === 'text' && s.borderWidth === 0
        ? '1px dashed rgba(148, 163, 184, 0.35)'
        : 'none',
    outlineOffset: '1px',
  };

  const innerStyle: React.CSSProperties = {
    width: '100%',
    height: element.kind === 'table' && mode === 'preview' ? 'auto' : '100%',
    backgroundColor: s.backgroundColor,
    border:
      s.borderWidth > 0 && element.kind !== 'line'
        ? `${s.borderWidth}px ${s.borderStyle} ${s.borderColor}`
        : 'none',
    borderRadius: `${s.borderRadius}px`,
    padding: `${s.padding}px`,
    boxSizing: 'border-box',
    overflow: element.kind === 'table' ? 'auto' : 'hidden',
    display: element.kind === 'table' ? 'block' : 'flex',
    alignItems,
    justifyContent,
    color: s.color,
    fontSize: `${s.fontSize}px`,
    fontWeight: s.fontWeight,
    fontStyle: s.fontStyle || 'normal',
    textAlign: s.textAlign,
    lineHeight: 1.35,
  };

  const startInlineEdit = (e: React.MouseEvent) => {
    if (!isDesigner) return;
    if (element.kind !== 'text' && element.kind !== 'field' && element.kind !== 'signature') {
      return;
    }
    e.stopPropagation();
    setDraft(element.kind === 'field' ? element.fieldExpr || '' : element.text || '');
    setIsEditing(true);
  };

  const finishInlineEdit = () => {
    setIsEditing(false);
    onCommitInlineText(element.id, draft);
  };

  const renderContent = () => {
    if (element.kind === 'rect') {
      return <div style={{ width: '100%', height: '100%' }} />;
    }

    if (element.kind === 'line') {
      return (
        <div
          style={{
            width: '100%',
            height: 0,
            borderTop: `${Math.max(1, s.borderWidth)}px ${s.borderStyle} ${s.borderColor}`,
          }}
        />
      );
    }

    if (element.kind === 'image') {
      const src =
        element.imageSrc === '__COMPANY_LOGO__' ? companyLogo : element.imageSrc || '';
      if (!src) {
        return isDesigner ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              width: '100%',
              height: '100%',
              color: '#94a3b8',
              fontSize: 10,
              fontWeight: 700,
            }}
          >
            <ImageIcon style={{ width: 18, height: 18 }} />
            <span>الشعار</span>
          </div>
        ) : null;
      }
      return (
        <img
          src={src}
          alt=""
          draggable={false}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
        />
      );
    }

    if (element.kind === 'qr') {
      const resolved = resolveTokens(element.qrValue || '', tokenMap);
      return <QrPreview value={resolved || '0'} size={Math.min(element.w, element.h)} />;
    }

    if (element.kind === 'signature') {
      if (isEditing) {
        return (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finishInlineEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') finishInlineEdit();
              if (e.key === 'Escape') setIsEditing(false);
            }}
            style={{
              width: '100%',
              textAlign: s.textAlign,
              fontSize: s.fontSize,
              fontWeight: s.fontWeight,
              color: s.color,
              background: '#fffbeb',
              border: '1px solid #00d2be',
              borderRadius: 4,
              outline: 'none',
            }}
          />
        );
      }
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontWeight: s.fontWeight, fontSize: s.fontSize, color: s.color }}>
            {element.text || 'التوقيع'}
          </span>
          <div
            style={{
              width: '86%',
              borderTop: `1px dashed ${s.borderColor === '#cbd5e1' ? '#64748b' : s.borderColor}`,
              marginBottom: 4,
            }}
          />
        </div>
      );
    }

    if (element.kind === 'table' && element.tableConfig) {
      const tc = element.tableConfig;
      const visCols = tc.columns.filter((c) => c.visible);
      const totalW = visCols.reduce((acc, c) => acc + Math.max(4, c.width), 0) + (tc.showRowNumbers ? 5 : 0);
      const pad = DENSITY_PAD[tc.density];
      const bCss = tc.showBorders ? `1px solid ${tc.borderColor}` : 'none';
      const hasAgg = tc.showTotalsRow && visCols.some((c) => c.aggregate !== 'none');
      const displayRows = isDesigner && tableRows.length > 25 ? tableRows.slice(0, 25) : tableRows;

      return (
        <table
          dir="rtl"
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
            fontSize: `${tc.fontSize}px`,
            wordWrap: 'break-word',
          }}
        >
          <thead>
            <tr>
              {tc.showRowNumbers && (
                <th
                  style={{
                    width: `${((5 / totalW) * 100).toFixed(2)}%`,
                    padding: pad,
                    backgroundColor: tc.headerBg,
                    color: tc.headerText,
                    border: bCss,
                    textAlign: 'center',
                    fontWeight: 800,
                  }}
                >
                  ت
                </th>
              )}
              {visCols.map((col) => {
                const isColSel = isSelected && selectedTableColId === col.id && isDesigner;
                return (
                  <th
                    key={col.id}
                    draggable={isDesigner}
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDragColId(col.id);
                    }}
                    onDragOver={(e) => {
                      if (!isDesigner) return;
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onDrop={(e) => {
                      if (!isDesigner || !dragColId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      if (dragColId !== col.id && onTableColumnReorder) {
                        onTableColumnReorder(element.id, dragColId, col.id);
                      }
                      setDragColId(null);
                    }}
                    onPointerDown={(e) => {
                      if (isDesigner && onSelectTableColumn) {
                        onSelectTableColumn(element.id, col.id);
                      }
                      e.stopPropagation();
                    }}
                    style={{
                      width: `${((Math.max(4, col.width) / totalW) * 100).toFixed(2)}%`,
                      padding: pad,
                      backgroundColor: tc.headerBg,
                      color: tc.headerText,
                      border: isColSel ? '2px solid #00d2be' : bCss,
                      textAlign: col.align,
                      fontWeight: 800,
                      cursor: isDesigner ? 'grab' : 'default',
                    }}
                    title={isDesigner ? 'اسحب لتغيير ترتيب العمود أو اضغط لتعديله' : undefined}
                  >
                    {col.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {displayRows.length === 0 ? (
              <tr>
                <td
                  colSpan={visCols.length + (tc.showRowNumbers ? 1 : 0)}
                  style={{
                    padding: '18px',
                    border: bCss,
                    textAlign: 'center',
                    color: '#64748b',
                    fontWeight: 700,
                  }}
                >
                  لا توجد سجلات حالياً في هذا القسم
                </td>
              </tr>
            ) : (
              displayRows.map((row, idx) => (
                <tr
                  key={row.id || idx}
                  style={{
                    backgroundColor: tc.showZebra && idx % 2 === 1 ? tc.zebraBg : '#ffffff',
                  }}
                >
                  {tc.showRowNumbers && (
                    <td
                      style={{
                        padding: pad,
                        border: bCss,
                        textAlign: 'center',
                        color: '#475569',
                      }}
                    >
                      {idx + 1}
                    </td>
                  )}
                  {visCols.map((col) => (
                    <td
                      key={col.id}
                      style={{
                        padding: pad,
                        border: bCss,
                        textAlign: col.align,
                        color: '#1e293b',
                      }}
                    >
                      {col.isCustom
                        ? col.customValue || ''
                        : formatCellValue(row[col.field], col.format)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {hasAgg && (
            <tfoot>
              <tr style={{ backgroundColor: tc.footerBg, fontWeight: 900 }}>
                {tc.showRowNumbers && (
                  <td style={{ padding: pad, border: bCss, textAlign: 'center', color: '#071115' }}>
                    الإجمالي
                  </td>
                )}
                {visCols.map((col) => (
                  <td
                    key={col.id}
                    style={{ padding: pad, border: bCss, textAlign: col.align, color: '#071115' }}
                  >
                    {computeAggregate(tableRows, col)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      );
    }

    // text or field
    if (isEditing) {
      return (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={finishInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              finishInlineEdit();
            }
            if (e.key === 'Escape') setIsEditing(false);
          }}
          style={{
            width: '100%',
            height: '100%',
            resize: 'none',
            background: '#fffbeb',
            border: '1px solid #00d2be',
            borderRadius: 4,
            outline: 'none',
            color: '#071115',
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
            textAlign: s.textAlign,
            padding: 2,
          }}
        />
      );
    }

    const displayText =
      element.kind === 'field'
        ? resolveTokens(element.fieldExpr || '', tokenMap)
        : resolveTokens(element.text || '', tokenMap);

    return (
      <div style={{ width: '100%', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {displayText || (isDesigner && element.kind === 'field' ? element.fieldExpr : '')}
      </div>
    );
  };

  return (
    <div
      style={wrapperStyle}
      onPointerDown={(e) => {
        if (!isDesigner || isEditing) return;
        e.stopPropagation();
        onSelect(element.id, e);
      }}
      onDoubleClick={startInlineEdit}
    >
      <div style={innerStyle}>{renderContent()}</div>

      {/* Designer Selection Chrome */}
      {isDesigner && isSelected && (
        <>
          <div
            dir="ltr"
            style={{
              position: 'absolute',
              top: -19,
              right: 0,
              backgroundColor: '#0f1a21',
              color: '#2ee6d5',
              fontSize: 9,
              fontWeight: 800,
              padding: '1px 6px',
              borderRadius: '4px 4px 0 0',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {Math.round(element.x)},{Math.round(element.y)} • {Math.round(element.w)}×{Math.round(element.h)}
          </div>
          {HANDLES.map((h) => (
            <div
              key={h.key}
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartResize(element.id, h.key, e);
              }}
              style={{
                position: 'absolute',
                width: 9,
                height: 9,
                borderRadius: '2px',
                backgroundColor: '#00d2be',
                border: '1.5px solid #0f1a21',
                cursor: h.cursor,
                zIndex: 999,
                ...h.style,
              }}
            />
          ))}
        </>
      )}
    </div>
  );
};
