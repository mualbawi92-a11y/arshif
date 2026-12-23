import React from 'react';
import { BookOpen, FileText, FolderTree } from 'lucide-react';
import { DashboardOptionItem, TileTwoToneIcon } from './OptionsHubDashboard';

interface ArchiveHubViewProps {
  options: DashboardOptionItem[];
  totalDocs: number;
  booksCount: number;
  departmentsCount: number;
  onSelect: (id: string) => void;
}

export const ArchiveHubView: React.FC<ArchiveHubViewProps> = ({
  options,
  totalDocs,
  booksCount,
  departmentsCount,
  onSelect,
}) => {
  return (
    <div
      dir="rtl"
      className="w-full flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-4 sm:py-6 min-h-[calc(100dvh-130px)]"
    >
      <div className="my-auto w-full max-w-5xl flex flex-col items-center space-y-5 sm:space-y-6">
        {/* Summary strip matching main desktop F1 Petronas styling */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 w-full">
          <div className="fin-total-dark rounded-2xl px-5 sm:px-6 py-2.5 flex items-center gap-3 shadow-[0_12px_26px_rgba(0,0,0,0.42)]">
            <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#071115] stroke-[2.3]" />
            </div>
            <div className="leading-tight">
              <span className="block text-[10.5px] font-bold text-slate-300">إجمالي المستندات</span>
              <span className="text-lg sm:text-xl font-black text-[#2ee6d5] font-mono tabular-nums">
                {totalDocs}
              </span>
            </div>
          </div>

          <div className="fin-total-dark rounded-2xl px-5 sm:px-6 py-2.5 flex items-center gap-3 shadow-[0_12px_26px_rgba(0,0,0,0.42)]">
            <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4 text-[#071115] stroke-[2.3]" />
            </div>
            <div className="leading-tight">
              <span className="block text-[10.5px] font-bold text-slate-300">الكتب المؤرشفة</span>
              <span className="text-lg sm:text-xl font-black text-[#2ee6d5] font-mono tabular-nums">
                {booksCount}
              </span>
            </div>
          </div>

          <div className="fin-total-dark rounded-2xl px-5 sm:px-6 py-2.5 flex items-center gap-3 shadow-[0_12px_26px_rgba(0,0,0,0.42)]">
            <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
              <FolderTree className="w-4 h-4 text-[#071115] stroke-[2.3]" />
            </div>
            <div className="leading-tight">
              <span className="block text-[10.5px] font-bold text-slate-300">الأقسام والمجلدات</span>
              <span className="text-lg sm:text-xl font-black text-[#2ee6d5] font-mono tabular-nums">
                {departmentsCount}
              </span>
            </div>
          </div>
        </div>

        {/* Centered Archive Sub-Options Grid with matching asymmetric curved titanium cards */}
        <div className="flex flex-wrap items-stretch justify-center gap-3.5 sm:gap-5 w-full">
          {options.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className="group relative w-[calc(50%-0.45rem)] sm:w-[196px] md:w-[214px] h-[clamp(124px,19dvh,156px)] bg-[linear-gradient(158deg,#f3f5f6_0%,#e2e6e8_34%,#cfd5d9_68%,#b9c2c8_100%)] hover:bg-[linear-gradient(158deg,#ffffff_0%,#eef2f4_34%,#dce2e6_72%,#c6cfd4_100%)] border border-[#7c8890]/55 border-t-[3.5px] border-t-[#00d2be] hover:border-t-[#42f0df] hover:border-[#00d2be] rounded-tl-[28px] rounded-br-[28px] rounded-tr-[4px] rounded-bl-[4px] shadow-[0_14px_28px_rgba(2,10,13,0.48),inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(89,98,104,0.28)] hover:shadow-[0_18px_36px_rgba(2,10,13,0.6),0_0_0_1.5px_rgba(66,240,223,0.65),0_0_18px_rgba(0,210,190,0.22)] hover:-translate-y-1 active:translate-y-0 transition-all duration-150 p-3 sm:p-4 flex flex-col items-center justify-center gap-2.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d8f236] cursor-pointer overflow-hidden"
            >
              <span
                aria-hidden="true"
                className="f1-volt-dot absolute bottom-2 left-2.5 w-1.5 h-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-150"
              />
              {typeof item.count === 'number' && (
                <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-md bg-[linear-gradient(145deg,#17343b_0%,#0b1418_100%)] text-[#42f0df] border border-[#00d2be]/55 text-[10px] font-black font-mono tabular-nums shadow-xs">
                  {item.count}
                </span>
              )}
              <div className="transform transition-transform duration-150 group-hover:scale-105 [&_svg]:w-10 [&_svg]:h-10 sm:[&_svg]:w-11 sm:[&_svg]:h-11">
                <TileTwoToneIcon kind={item.iconKind} />
              </div>
              <span className="text-xs sm:text-[13.5px] font-black text-[#051114] leading-tight">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
