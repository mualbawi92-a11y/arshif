import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import { PortalDropdown } from './PortalDropdown';
import { focusNextFieldFrom } from '../../../../utils/sequentialEnterNavigation';

export interface SelectOption {
  value: string;
  label: string;
  subLabel?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: (string | SelectOption)[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  dropdownClassName?: string;
  id?: string;
  searchPlaceholder?: string;
  align?: 'right' | 'left';
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'اختر...',
  disabled = false,
  className = '',
  triggerClassName = '',
  dropdownClassName = '',
  id,
  searchPlaceholder = 'بحث...',
  align = 'right',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Normalize options to SelectOption format
  const normalizedOptions: SelectOption[] = options.map((opt) => {
    if (typeof opt === 'string') {
      return { value: opt, label: opt };
    }
    return opt;
  });

  // Find currently selected option
  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  // Filter options based on search query
  const filteredOptions = normalizedOptions.filter((opt) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const labelMatch = opt.label.toLowerCase().includes(q);
    const valueMatch = opt.value.toLowerCase().includes(q);
    const subLabelMatch = opt.subLabel ? opt.subLabel.toLowerCase().includes(q) : false;
    return labelMatch || valueMatch || subLabelMatch;
  });

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
    setSearchQuery('');
  };

  const hasCustomWidth = /\b(w-\S+|flex-1|flex-auto|flex-none|grow)\b/.test(className);

  return (
    <div ref={containerRef} className={`relative inline-block ${hasCustomWidth ? '' : 'w-full'} text-right ${className}`} id={id}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        data-field-control="true"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setIsOpen((prev) => !prev);
            if (!isOpen) setSearchQuery('');
          }
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'ArrowDown' || e.key === ' ') {
            e.preventDefault();
            setIsOpen(true);
            setSearchQuery('');
          }
        }}
        className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00a89d] rounded-lg text-xs font-bold text-[#071115] focus:outline-none cursor-pointer shadow-[inset_0_1px_2px_rgba(15,23,42,0.08)] transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${triggerClassName}`}
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : <span className="text-slate-500 font-normal">{placeholder}</span>}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#008e86]' : ''}`} />
      </button>

      {/* Portaled Dropdown Menu */}
      <PortalDropdown
        isOpen={isOpen}
        anchorRef={containerRef}
        onClose={() => {
          setIsOpen(false);
          setSearchQuery('');
        }}
        align={align}
        minWidth={190}
        maxWidth={320}
        maxHeight={290}
        className={`py-1 ${dropdownClassName}`}
      >
        {/* Search Box Header */}
        <div className="p-1.5 border-b border-white/15 bg-[#15181e]">
          <div className="relative flex items-center">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="fin-raw w-full pr-7 pl-2 py-1.5 text-xs bg-[#262b35] border border-white/20 rounded-lg focus:outline-none focus:border-[#00d2be] font-bold text-white placeholder-slate-400 shadow-inner"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredOptions.length > 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSelect(filteredOptions[0].value);
                  requestAnimationFrame(() => focusNextFieldFrom(triggerRef.current));
                }
              }}
            />
            <Search className="w-3.5 h-3.5 text-[#2ee6d5] absolute right-2 pointer-events-none" />
          </div>
        </div>

        {/* Options List */}
        <div className="overflow-y-auto max-h-52 divide-y divide-white/10">
          {filteredOptions.length === 0 ? (
            <div className="p-3 text-center text-xs text-slate-300 font-medium">
              لا توجد نتائج مطابقة
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSelect(opt.value);
                      requestAnimationFrame(() => focusNextFieldFrom(triggerRef.current));
                    }
                  }}
                  className={`w-full text-right px-3 py-2 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#00d2be] text-[#071115] font-black'
                      : 'text-white hover:bg-white/10 font-semibold'
                  }`}
                >
                  <div className="flex flex-col text-right truncate">
                    <span className="truncate">{opt.label}</span>
                    {opt.subLabel && (
                      <span className={`text-[10px] ${isSelected ? 'text-[#071115]/80' : 'text-slate-300'}`}>
                        {opt.subLabel}
                      </span>
                    )}
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0 mr-1.5 text-[#071115]" />}
                </button>
              );
            })
          )}
        </div>
      </PortalDropdown>
    </div>
  );
};
