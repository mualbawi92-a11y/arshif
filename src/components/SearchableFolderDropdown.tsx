import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Folder,
  FolderOpen,
  Layers,
  Search,
  X,
} from 'lucide-react';
import { Department, OrgDepartment } from '../types';
import {
  FlattenedDepartment,
  flattenDepartmentsTree,
  getDepartmentFullPathName,
  getOrgDepartmentName,
  groupFoldersByOrgDepartment,
} from '../utils/departmentTree';

interface SearchableFolderDropdownProps {
  value: string;
  onChange: (folderId: string) => void;
  departments: Department[];
  orgDepartments?: OrgDepartment[];
  placeholder?: string;
  emptyText?: string;
  includeAllOption?: boolean;
  allOptionLabel?: string;
  required?: boolean;
  highlightedWhenEmpty?: boolean;
  variant?: 'default' | 'explorer';
  triggerClassName?: string;
}

const normalizeSearch = (val: unknown): string =>
  String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\s+/g, ' ');

const DEPTH_INDENT_CLASSES = ['pr-3', 'pr-6', 'pr-9', 'pr-12', 'pr-14'];

export const SearchableFolderDropdown: React.FC<SearchableFolderDropdownProps> = ({
  value,
  onChange,
  departments,
  orgDepartments = [],
  placeholder = '-- اختر القسم والمجلد المفعّل للحفظ --',
  emptyText = 'لا توجد مجلدات مفعّلة — أضفها من إدارة الأقسام',
  includeAllOption = false,
  allOptionLabel = 'الكل',
  required = false,
  highlightedWhenEmpty = false,
  variant = 'default',
  triggerClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(() => new Set());

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
    }
  }, [isOpen]);

  const groups = useMemo(() => {
    if (orgDepartments.length > 0) {
      return groupFoldersByOrgDepartment(departments, orgDepartments).map((grp) => ({
        key: grp.orgDept?.id || '__unassigned__',
        label: grp.orgDept ? grp.orgDept.name : 'مجلدات غير مصنفة بقسم',
        isUnassigned: !grp.orgDept,
        folders: grp.folders,
      }));
    }
    return [
      {
        key: '__flat__',
        label: 'المجلدات',
        isUnassigned: false,
        folders: flattenDepartmentsTree(departments),
      },
    ];
  }, [departments, orgDepartments]);

  const selectedLabel = useMemo(() => {
    if (!value) {
      if (departments.length === 0 && !includeAllOption) return emptyText;
      return includeAllOption ? allOptionLabel : placeholder;
    }
    const target = departments.find((d) => d.id === value);
    if (!target) {
      return includeAllOption ? allOptionLabel : placeholder;
    }
    const fullPath = getDepartmentFullPathName(target.id, departments) || target.name;
    const orgName =
      orgDepartments.length > 0
        ? getOrgDepartmentName(target, departments, orgDepartments)
        : '';
    return orgName ? `${orgName} / ${fullPath}` : fullPath;
  }, [value, departments, orgDepartments, includeAllOption, allOptionLabel, placeholder, emptyText]);

  const normalizedQ = normalizeSearch(searchQuery);
  const tokens = useMemo(
    () => (normalizedQ ? normalizedQ.split(' ').filter(Boolean) : []),
    [normalizedQ]
  );

  const filteredGroups = useMemo(() => {
    if (tokens.length === 0) return groups;

    return groups
      .map((grp) => {
        const normGroupLabel = normalizeSearch(grp.label);
        const matchingFolders = grp.folders.filter((item) => {
          const combined = normalizeSearch(`${grp.label} ${item.fullPath} ${item.dept.name}`);
          return tokens.every((tok) => combined.includes(tok));
        });
        if (matchingFolders.length === 0 && !tokens.every((tok) => normGroupLabel.includes(tok))) {
          return null;
        }
        return {
          ...grp,
          folders: matchingFolders.length > 0 ? matchingFolders : grp.folders,
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
  }, [groups, tokens]);

  const toggleGroup = (key: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleSelectFolder = (folderId: string) => {
    onChange(folderId);
    setIsOpen(false);
  };

  const hasCollapsibleSections = orgDepartments.length > 0;
  const isExplorer = variant === 'explorer';

  const triggerBase = isExplorer
    ? 'w-full px-2.5 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 flex items-center justify-between gap-2 text-right transition'
    : `w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border text-xs text-white focus:outline-none focus:border-amber-500 flex items-center justify-between gap-2 text-right transition ${
        highlightedWhenEmpty && !value ? 'border-amber-500/70' : 'border-slate-700'
      }`;

  const panelBase = isExplorer
    ? 'absolute right-0 top-full mt-1.5 z-50 w-full min-w-[280px] rounded-xl bg-[#194257] border border-white/25 shadow-2xl overflow-hidden text-white'
    : 'absolute right-0 top-full mt-1.5 z-50 w-full min-w-[280px] rounded-xl bg-[#142238] border border-slate-700 shadow-2xl overflow-hidden';

  const renderFolderRow = (item: FlattenedDepartment) => {
    const isSelected = value === item.dept.id;
    const indentClass =
      DEPTH_INDENT_CLASSES[Math.min(item.depth, DEPTH_INDENT_CLASSES.length - 1)];

    return (
      <button
        key={item.dept.id}
        type="button"
        onClick={() => handleSelectFolder(item.dept.id)}
        className={`w-full py-2 pl-3 ${indentClass} text-right text-xs flex items-center justify-between gap-2 transition ${
          isSelected
            ? isExplorer
              ? 'bg-amber-400/20 text-amber-300 font-bold'
              : 'bg-amber-500/15 text-amber-400 font-bold'
            : isExplorer
            ? 'text-white hover:bg-white/15'
            : 'text-slate-200 hover:bg-slate-800/50'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {item.depth > 0 && (
            <span className="text-[11px] opacity-60 shrink-0" aria-hidden="true">
              ↳
            </span>
          )}
          <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {item.depth === 0 ? item.dept.name : item.fullPath}
          </span>
        </span>
        {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
      </button>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
        />
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className={`${triggerBase} ${triggerClassName}`}
      >
        <span
          className={`truncate ${
            !value && !includeAllOption ? 'text-slate-400' : 'font-medium'
          }`}
        >
          {selectedLabel}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-amber-400' : 'text-slate-400'
          }`}
        />
      </button>

      {isOpen && (
        <div className={panelBase} role="listbox">
          {/* شريط البحث داخل القائمة المنسدلة */}
          <div
            className={`p-2 border-b ${
              isExplorer ? 'border-white/20 bg-[#143749]' : 'border-slate-800 bg-[#0a121e]'
            }`}
          >
            <div className="relative">
              <Search
                className={`w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isExplorer ? 'text-white/70' : 'text-slate-400'
                }`}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث عن قسم أو مجلد..."
                className={`w-full pr-8 pl-7 py-1.5 rounded-lg text-xs focus:outline-none focus:border-amber-500 ${
                  isExplorer
                    ? 'bg-white/15 border border-white/25 text-white placeholder-white/65'
                    : 'bg-[#142238] border border-slate-700 text-white placeholder-slate-400'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  title="مسح البحث"
                  className={`absolute left-2 top-1/2 -translate-y-1/2 p-0.5 rounded ${
                    isExplorer
                      ? 'text-white/70 hover:text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* قائمة الأقسام القابلة للطي والمجلدات */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/80">
            {includeAllOption && !normalizedQ && (
              <button
                type="button"
                onClick={() => handleSelectFolder('')}
                className={`w-full px-3 py-2 text-right text-xs font-bold flex items-center justify-between gap-2 transition ${
                  value === ''
                    ? isExplorer
                      ? 'bg-amber-400/20 text-amber-300'
                      : 'bg-amber-500/15 text-amber-400'
                    : isExplorer
                    ? 'text-white hover:bg-white/15'
                    : 'text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <span>{allOptionLabel}</span>
                {value === '' && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
              </button>
            )}

            {departments.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">{emptyText}</div>
            ) : filteredGroups.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                لا توجد أقسام أو مجلدات مطابقة لبحثك
              </div>
            ) : !hasCollapsibleSections ? (
              <div className="py-1">
                {filteredGroups[0]?.folders.map((item) => renderFolderRow(item))}
              </div>
            ) : (
              filteredGroups.map((grp) => {
                const isExpanded =
                  tokens.length > 0 || expandedGroupIds.has(grp.key);
                const hasSelectedInside = grp.folders.some(
                  (f) => f.dept.id === value
                );

                return (
                  <div key={grp.key}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(grp.key)}
                      className={`w-full px-3 py-2.5 text-right text-xs font-extrabold flex items-center justify-between gap-2 transition ${
                        isExpanded
                          ? isExplorer
                            ? 'bg-white/15 text-amber-300'
                            : 'bg-[#142238] text-amber-400'
                          : isExplorer
                          ? 'text-white hover:bg-white/10'
                          : 'text-slate-200 hover:bg-slate-800/40'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isExpanded ? (
                          <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <Layers className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                        <span className="truncate">{grp.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums shrink-0 ${
                            isExplorer
                              ? 'bg-white/15 text-white'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {grp.folders.length}
                        </span>
                        {hasSelectedInside && !isExpanded && (
                          <span
                            className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                            title="يحتوي على المجلد المحدد"
                          />
                        )}
                      </span>

                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 shrink-0 text-amber-400" />
                      ) : (
                        <ChevronLeft className="w-4 h-4 shrink-0 opacity-70" />
                      )}
                    </button>

                    {isExpanded && (
                      <div
                        className={`py-1 ${
                          isExplorer ? 'bg-[#143749]' : 'bg-[#0a121e]'
                        }`}
                      >
                        {grp.folders.map((item) => renderFolderRow(item))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
