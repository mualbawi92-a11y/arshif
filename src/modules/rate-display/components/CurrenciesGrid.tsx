import React from 'react';
import { CurrencyItem, ThemeMode } from '../types';
import { formatNumber } from '../utils/formatters';
import { Globe } from 'lucide-react';
import { FlagIcon } from './Flags';

interface CurrenciesGridProps {
  currencies: CurrencyItem[];
  themeMode?: ThemeMode;
  isFullScreen?: boolean;
}

export const CurrenciesGrid: React.FC<CurrenciesGridProps> = ({
  currencies,
  isFullScreen = false,
}) => {
  const enabledCurrencies = currencies.filter((c) => c.enabled !== false);

  // Group currencies into pairs for the 2-column grid layout (on desktop/tablets)
  const pairedCurrencies: [CurrencyItem | null, CurrencyItem | null][] = [];
  for (let i = 0; i < enabledCurrencies.length; i += 2) {
    pairedCurrencies.push([
      enabledCurrencies[i] || null,
      enabledCurrencies[i + 1] || null,
    ]);
  }

  return (
    <div className="w-full max-w-[1920px] mx-auto dir-rtl my-0 transition-all duration-300 select-none flex flex-col justify-start">
      
      {/* Dark Navy Table Header Bar */}
      <div className="bg-[#0f172a] text-white px-3 sm:px-5 py-1.5 sm:py-2 rounded-t-xl sm:rounded-t-2xl font-black border-b border-slate-800 w-full shadow-2xs flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="p-1 bg-emerald-500/20 rounded-lg text-emerald-400">
            <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="font-extrabold tracking-tight text-xs sm:text-sm md:text-base">أسعار صرف العملات الأجنبية (مقابل الدينار)</span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="inline-block w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="text-[10px] sm:text-xs text-slate-300 font-bold">
            مباشر
          </span>
        </div>
      </div>

      {enabledCurrencies.length === 0 ? (
        <div className="w-full bg-white border border-slate-200 rounded-b-xl sm:rounded-b-2xl p-8 sm:p-14 text-center flex flex-col items-center justify-center space-y-3 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#007a55]">
            <Globe className="w-7 h-7" />
          </div>
          <p className="text-base sm:text-lg font-black text-slate-800">
            قاعدة بيانات العملات فارغة حالياً
          </p>
          <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-md">
            تم تفريغ كافة الأسعار والعملات لتتمكن من إجراء الاختبار وإدخال العملات والأسعار من لوحة التحكم.
          </p>
        </div>
      ) : (
        <>
          {/* ========================================================= */}
          {/* 1. DEDICATED MOBILE VIEW (Phones: < 768px / md)            */}
          {/* 100% full-width, zero horizontal scroll, perfectly legible */}
          {/* ========================================================= */}
      <div className="block md:hidden w-full bg-white border border-slate-200 rounded-b-xl shadow-xs overflow-y-auto currencies-table-scroll">
        <table className="w-full text-center border-collapse table-fixed">
          <colgroup>
            <col style={{ width: '48%' }} />
            <col style={{ width: '26%' }} />
            <col style={{ width: '26%' }} />
          </colgroup>
          <thead className="sticky top-0 z-10 shadow-2xs">
            <tr className="bg-slate-100/95 backdrop-blur-xs text-slate-700 font-black border-b-2 border-slate-200 text-xs">
              <th className="py-2.5 px-2 text-right pr-3 border-l border-slate-200 bg-slate-100/95">
                العملة
              </th>
              <th className="py-2.5 px-1.5 text-center text-[#008751] bg-emerald-50/95 border-l border-slate-200">
                شراء (د.ع)
              </th>
              <th className="py-2.5 px-1.5 text-center text-[#dc2626] bg-red-50/95">
                بيع (د.ع)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {enabledCurrencies.map((c, index) => {
              const isEven = index % 2 === 0;
              return (
                <tr 
                  key={c.id}
                  className={`transition-colors ${isEven ? 'bg-white' : 'bg-slate-50/60'}`}
                >
                  {/* Flag + Currency Name */}
                  <td className="py-3 px-2 border-l border-slate-200 text-right align-middle">
                    <div className="flex items-center gap-2.5">
                      <FlagIcon 
                        code={c.code} 
                        flagEmoji={c.flag} 
                        className="w-13 h-9 rounded-lg shadow-xs border border-slate-300 object-cover shrink-0" 
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-black text-slate-900 text-xs sm:text-sm leading-tight truncate">
                          {c.nameAr}
                        </span>
                        {c.unitNameAr && (
                          <span className="text-[10px] text-slate-500 font-bold truncate">
                            {c.unitNameAr}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Buy Price */}
                  <td className="py-3 px-1.5 border-l border-slate-200 text-center align-middle bg-emerald-50/20">
                    <span className="font-black font-mono tracking-tight text-[#008751] text-sm xs:text-base tabular-nums">
                      {formatNumber(c.buyPrice)}
                    </span>
                  </td>

                  {/* Sell Price */}
                  <td className="py-3 px-1.5 text-center align-middle bg-red-50/20">
                    <span className="font-black font-mono tracking-tight text-[#dc2626] text-sm xs:text-base tabular-nums">
                      {formatNumber(c.sellPrice)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ========================================================= */}
      {/* 2. DESKTOP / TV VIEW (Tablets & Desktops: >= 768px / md)   */}
      {/* High-density 2-column symmetrical table (8 subcolumns)    */}
      {/* ========================================================= */}
      <div className="hidden md:block w-full bg-white border border-slate-200 rounded-b-2xl shadow-2xs overflow-y-auto currencies-table-scroll">
        <table className="w-full text-center border-collapse font-sans table-fixed min-w-[760px]">
          
          {/* Strict Column Width Allocations for 100% Symmetry (50% Right, 50% Left) */}
          <colgroup>
            {/* Right Currency (50%) */}
            <col style={{ width: '9%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
            {/* Left Currency (50%) */}
            <col style={{ width: '9%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
          </colgroup>

          {/* Table Headers (Sticky on scroll) */}
          <thead className="sticky top-0 z-10 shadow-2xs">
            <tr className="bg-slate-100/95 backdrop-blur-xs text-slate-700 font-black border-b-2 border-slate-200 text-xs sm:text-xs md:text-sm">
              
              {/* Right Side Currency Block Headers */}
              <th className="py-1.5 sm:py-2 px-1.5 border-r border-slate-200 text-center text-slate-600 bg-slate-100/95">
                العلم
              </th>
              <th className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-center text-slate-800 bg-slate-100/95">
                العملة
              </th>
              <th className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-[#008751] text-center bg-emerald-50/95">
                سعر الشراء (د.ع)
              </th>
              <th className="py-1.5 sm:py-2 px-2 border-r-2 border-slate-300 text-[#dc2626] text-center bg-red-50/95">
                سعر البيع (د.ع)
              </th>

              {/* Left Side Currency Block Headers */}
              <th className="py-1.5 sm:py-2 px-1.5 border-r border-slate-200 text-center text-slate-600 bg-slate-100/95">
                العلم
              </th>
              <th className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-center text-slate-800 bg-slate-100/95">
                العملة
              </th>
              <th className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-[#008751] text-center bg-emerald-50/95">
                سعر الشراء (د.ع)
              </th>
              <th className="py-1.5 sm:py-2 px-2 text-[#dc2626] text-center bg-red-50/95">
                سعر البيع (د.ع)
              </th>
            </tr>
          </thead>

          {/* Table Body with Balanced Sizing & Rhythms */}
          <tbody className="divide-y divide-slate-200">
            {pairedCurrencies.map((pair, rowIndex) => {
              const currRight = pair[0];
              const currLeft = pair[1];
              const isEven = rowIndex % 2 === 0;

              return (
                <tr 
                  key={rowIndex} 
                  className={`transition-colors ${isEven ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/40 hover:bg-slate-100/60'}`}
                >
                  
                  {/* Right Currency Data */}
                  {currRight ? (
                    <>
                      {/* Flag */}
                      <td className="py-1.5 sm:py-2 px-1.5 border-r border-slate-200 align-middle">
                        <div className="flex justify-center items-center">
                          <FlagIcon 
                            code={currRight.code} 
                            flagEmoji={currRight.flag} 
                            className="w-10 h-7 sm:w-12 sm:h-8.5 rounded-md shadow-2xs border border-slate-300 object-cover" 
                          />
                        </div>
                      </td>

                      {/* Currency Name & Unit */}
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-center align-middle">
                        <div className="flex flex-col items-center justify-center">
                          <span className="font-black text-slate-900 leading-tight text-xs sm:text-sm">
                            {currRight.nameAr}
                          </span>
                          {currRight.unitNameAr && (
                            <span className="text-[9px] sm:text-[10px] text-slate-400 font-bold mt-0.5">
                              ({currRight.unitNameAr})
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Buy Price Cell (Green) */}
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-center align-middle bg-emerald-50/20">
                        <span className="font-black font-mono tracking-tight text-[#008751] tabular-nums text-sm sm:text-base lg:text-lg">
                          {formatNumber(currRight.buyPrice)}
                        </span>
                      </td>

                      {/* Sell Price Cell (Red) */}
                      <td className="py-1.5 sm:py-2 px-2 border-r-2 border-slate-300 text-center align-middle bg-red-50/20">
                        <span className="font-black font-mono tracking-tight text-[#dc2626] tabular-nums text-sm sm:text-base lg:text-lg">
                          {formatNumber(currRight.sellPrice)}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-1.5 sm:py-2 px-1.5 border-r border-slate-200"></td>
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200"></td>
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200 bg-emerald-50/10"></td>
                      <td className="py-1.5 sm:py-2 px-2 border-r-2 border-slate-300 bg-red-50/10"></td>
                    </>
                  )}

                  {/* Left Currency Data */}
                  {currLeft ? (
                    <>
                      {/* Flag */}
                      <td className="py-1.5 sm:py-2 px-1.5 border-r border-slate-200 align-middle">
                        <div className="flex justify-center items-center">
                          <FlagIcon 
                            code={currLeft.code} 
                            flagEmoji={currLeft.flag} 
                            className="w-10 h-7 sm:w-12 sm:h-8.5 rounded-md shadow-2xs border border-slate-300 object-cover" 
                          />
                        </div>
                      </td>

                      {/* Currency Name & Unit */}
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-center align-middle">
                        <div className="flex flex-col items-center justify-center">
                          <span className="font-black text-slate-900 leading-tight text-xs sm:text-sm">
                            {currLeft.nameAr}
                          </span>
                          {currLeft.unitNameAr && (
                            <span className="text-[9px] sm:text-[10px] text-slate-400 font-bold mt-0.5">
                              ({currLeft.unitNameAr})
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Buy Price Cell (Green) */}
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200 text-center align-middle bg-emerald-50/20">
                        <span className="font-black font-mono tracking-tight text-[#008751] tabular-nums text-sm sm:text-base lg:text-lg">
                          {formatNumber(currLeft.buyPrice)}
                        </span>
                      </td>

                      {/* Sell Price Cell (Red) */}
                      <td className="py-1.5 sm:py-2 px-2 text-center align-middle bg-red-50/20">
                        <span className="font-black font-mono tracking-tight text-[#dc2626] tabular-nums text-sm sm:text-base lg:text-lg">
                          {formatNumber(currLeft.sellPrice)}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-1.5 sm:py-2 px-1.5 border-r border-slate-200"></td>
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200"></td>
                      <td className="py-1.5 sm:py-2 px-2 border-r border-slate-200 bg-emerald-50/10"></td>
                      <td className="py-1.5 sm:py-2 px-2 bg-red-50/10"></td>
                    </>
                  )}

                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </>
      )}

    </div>
  );
};

