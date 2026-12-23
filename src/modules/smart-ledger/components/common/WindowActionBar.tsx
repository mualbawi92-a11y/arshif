import React from 'react';
import {
  FilePlus2,
  Save,
  Pencil,
  Trash2,
  Printer,
  X,
} from 'lucide-react';

export interface WindowActionItem {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  hidden?: boolean;
  type?: 'button' | 'submit';
  title?: string;
}

interface WindowActionBarProps {
  onNew?: WindowActionItem | (() => void);
  onSave?: WindowActionItem | (() => void);
  onEdit?: WindowActionItem | (() => void);
  onDelete?: WindowActionItem | (() => void);
  onPrint?: WindowActionItem | (() => void);
  onClose?: WindowActionItem | (() => void);
  leftNote?: React.ReactNode;
  extraActions?: React.ReactNode;
  className?: string;
}

const normalizeAction = (
  action: WindowActionItem | (() => void) | undefined,
  defaultLabel: string
): WindowActionItem | null => {
  if (!action) return null;
  if (typeof action === 'function') {
    return { label: defaultLabel, onClick: action };
  }
  if (action.hidden) return null;
  return { ...action, label: action.label || defaultLabel };
};

export const WindowActionBar: React.FC<WindowActionBarProps> = ({
  onNew,
  onSave,
  onEdit,
  onDelete,
  onPrint,
  onClose,
  leftNote,
  extraActions,
  className = '',
}) => {
  const newAct = normalizeAction(onNew, 'جديد');
  const saveAct = normalizeAction(onSave, 'حفظ');
  const editAct = normalizeAction(onEdit, 'تعديل');
  const deleteAct = normalizeAction(onDelete, 'حذف');
  const printAct = normalizeAction(onPrint, 'طباعة');
  const closeAct = normalizeAction(onClose, 'إغلاق');

  return (
    <div
      dir="rtl"
      className={`fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {newAct && (
          <button
            type={newAct.type || 'button'}
            onClick={newAct.onClick}
            disabled={newAct.disabled}
            title={newAct.title || newAct.label}
            className="fin-btn-silver h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
            <span>{newAct.label}</span>
          </button>
        )}

        {saveAct && (
          <button
            type={saveAct.type || 'button'}
            data-enter-submit="true"
            onClick={saveAct.onClick}
            disabled={saveAct.disabled}
            title={saveAct.title || saveAct.label}
            className="fin-btn-gold h-9 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#071115]" />
            <span>{saveAct.label}</span>
          </button>
        )}

        {editAct && (
          <button
            type={editAct.type || 'button'}
            onClick={editAct.onClick}
            disabled={editAct.disabled}
            title={editAct.title || editAct.label}
            className="fin-btn-dark h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Pencil className="w-3.5 h-3.5 text-[#2ee6d5]" />
            <span>{editAct.label}</span>
          </button>
        )}

        {deleteAct && (
          <button
            type={deleteAct.type || 'button'}
            onClick={deleteAct.onClick}
            disabled={deleteAct.disabled}
            title={deleteAct.title || deleteAct.label}
            className="fin-btn-danger h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deleteAct.label}</span>
          </button>
        )}

        {printAct && (
          <button
            type={printAct.type || 'button'}
            onClick={printAct.onClick}
            disabled={printAct.disabled}
            title={printAct.title || printAct.label}
            className="fin-btn-silver h-9 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5 text-[#102027]" />
            <span>{printAct.label}</span>
          </button>
        )}

        {extraActions}
      </div>

      <div className="flex items-center gap-2.5 mr-auto">
        {leftNote && (
          <div className="hidden sm:flex items-center text-[11px] font-bold text-[#3f4652]">
            {leftNote}
          </div>
        )}

        {closeAct && (
          <button
            type={closeAct.type || 'button'}
            onClick={closeAct.onClick}
            disabled={closeAct.disabled}
            title={closeAct.title || closeAct.label}
            className="fin-btn-dark h-9 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5 text-[#2ee6d5]" />
            <span>{closeAct.label}</span>
          </button>
        )}
      </div>
    </div>
  );
};
