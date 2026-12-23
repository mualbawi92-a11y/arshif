import React, { useState } from 'react';
import { X, Layers, Plus, Trash2, Check, FolderPlus, Eye } from 'lucide-react';
import { ProductCategory } from '../../types/sales';

interface CategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'add' | 'view';
  categories: ProductCategory[];
  onAddCategory: (category: { name: string; description?: string }) => void;
  onDeleteCategory: (id: string) => void;
}

export const CategoriesModal: React.FC<CategoriesModalProps> = ({
  isOpen,
  onClose,
  mode,
  categories,
  onAddCategory,
  onDeleteCategory,
}) => {
  const [activeTab, setActiveTab] = useState<'add' | 'view'>(mode);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAddCategory({
      name: name.trim(),
      description: description.trim()
    });

    setName('');
    setDescription('');
    setActiveTab('view');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs" dir="rtl">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-4.5 bg-gradient-to-l from-[#142238] via-[#1b3a4b] to-[#234b60] text-white flex items-center justify-between border-b border-amber-400/25">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center text-amber-300">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">إدارة الأقسام والتصنيفات (Categories)</h3>
              <p className="text-[11px] text-slate-200">إضافة أقسام المخزن وعرض تصنيفات المواد</p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-slate-200 bg-slate-50 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('view')}
            className={`flex-1 py-3 font-bold flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'view'
                ? 'border-[#1b3a4b] text-[#142238] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>عرض الأقسام الحالية ({categories.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`flex-1 py-3 font-bold flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'add'
                ? 'border-[#1b3a4b] text-[#142238] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FolderPlus className="w-4 h-4" />
            <span>إضافة قسم جديد</span>
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'add' ? (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">اسم القسم / المجموعة <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: أجهزة منزلية، مواد غذائية، عطور..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800 outline-none focus:border-[#1b3a4b]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">وصف القسم (اختياري):</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="ملاحظات حول هذا القسم..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 outline-none focus:border-[#1b3a4b] resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#1b3a4b] hover:bg-[#142238] border border-amber-400/30 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4 text-amber-300" />
                  <span>حفظ القسم</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto border border-slate-200 rounded-2xl">
                {categories.map((c, idx) => (
                  <div key={c.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-amber-50 text-[#1b3a4b] border border-amber-200/80 font-bold text-xs flex items-center justify-center font-mono">
                        {idx + 1}
                      </span>
                      <div>
                        <h4 className="font-bold text-slate-900 text-xs">{c.name}</h4>
                        {c.description && <p className="text-[11px] text-slate-500">{c.description}</p>}
                      </div>
                    </div>
                    
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(c.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      title="حذف القسم"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 bg-[#142238] hover:bg-[#1b3a4b] text-white rounded-xl font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
