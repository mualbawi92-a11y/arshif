import React, { useState, useEffect, useCallback } from 'react';
import { CurrencyItem } from '../types';
import { 
  X, 
  Minus, 
  Square, 
  Menu, 
  History, 
  RotateCcw, 
  Check, 
  Copy, 
  ExternalLink,
  ArrowRight
} from 'lucide-react';

interface CurrencyPriceCalculatorProps {
  currency: CurrencyItem;
  usdBuySingle: number; // e.g. 1540
  usdSellSingle: number; // e.g. 1545
  currentBuyUsd: number;
  currentSellUsd: number;
  onApplyPrice: (target: 'buy' | 'sell' | 'both', buyValue: number, sellValue?: number) => void;
  onClose: () => void;
  initialTarget?: 'buy' | 'sell' | 'both';
}

export const CurrencyPriceCalculator: React.FC<CurrencyPriceCalculatorProps> = ({
  currency,
  usdBuySingle,
  usdSellSingle,
  currentBuyUsd,
  currentSellUsd,
  onApplyPrice,
  onClose,
  initialTarget = 'both',
}) => {
  // Initial display value from current buy price or 0
  const initialDisplay = currentBuyUsd > 0 ? String(currentBuyUsd) : '0';

  const [display, setDisplay] = useState<string>(initialDisplay);
  const [equation, setEquation] = useState<string>('');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState<boolean>(false);
  const [memory, setMemory] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [historyList, setHistoryList] = useState<Array<{ expression: string; result: string }>>([]);
  const [appliedFeedback, setAppliedFeedback] = useState<string | null>(null);

  // Current numeric value
  const currentValue = parseFloat(display) || 0;

  // Perform calculation
  const calculate = useCallback((op1: number, op2: number, op: string): number => {
    switch (op) {
      case '+': return op1 + op2;
      case '−':
      case '-': return op1 - op2;
      case '×':
      case '*': return op1 * op2;
      case '÷':
      case '/': return op2 !== 0 ? op1 / op2 : 0;
      default: return op2;
    }
  }, []);

  // Format display numbers with separators if needed
  const formatDisplay = (numStr: string) => {
    if (numStr === 'Error' || numStr === 'NaN') return 'Error';
    return numStr;
  };

  // Handlers for calculator buttons
  const inputDigit = useCallback((digit: string) => {
    if (waitingForOperand) {
      setDisplay(digit);
      setWaitingForOperand(false);
    } else {
      setDisplay(display === '0' ? digit : display + digit);
    }
  }, [display, waitingForOperand]);

  const inputDecimal = useCallback(() => {
    if (waitingForOperand) {
      setDisplay('0.');
      setWaitingForOperand(false);
    } else if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  }, [display, waitingForOperand]);

  const clearAll = useCallback(() => {
    setDisplay('0');
    setEquation('');
    setPrevValue(null);
    setOperator(null);
    setWaitingForOperand(false);
  }, []);

  const clearEntry = useCallback(() => {
    setDisplay('0');
  }, []);

  const backspace = useCallback(() => {
    if (waitingForOperand) return;
    if (display.length > 1) {
      setDisplay(display.slice(0, -1));
    } else {
      setDisplay('0');
    }
  }, [display, waitingForOperand]);

  const toggleSign = useCallback(() => {
    const val = parseFloat(display);
    if (!isNaN(val)) {
      setDisplay(String(-val));
    }
  }, [display]);

  const performOperation = useCallback((nextOperator: string) => {
    const inputValue = parseFloat(display);

    if (prevValue === null) {
      setPrevValue(inputValue);
      setEquation(`${inputValue} ${nextOperator}`);
    } else if (operator) {
      const result = calculate(prevValue, inputValue, operator);
      // Clean precision to avoid 0.0000000000000004 bugs
      const cleanResult = parseFloat(result.toFixed(6));
      setPrevValue(cleanResult);
      setDisplay(String(cleanResult));
      setEquation(`${cleanResult} ${nextOperator}`);
    }

    setWaitingForOperand(true);
    setOperator(nextOperator);
  }, [display, prevValue, operator, calculate]);

  const handleEquals = useCallback(() => {
    const inputValue = parseFloat(display);

    if (operator && prevValue !== null) {
      const result = calculate(prevValue, inputValue, operator);
      const cleanResult = parseFloat(result.toFixed(6));
      const newEquation = `${prevValue} ${operator} ${inputValue} =`;
      
      setEquation(newEquation);
      setDisplay(String(cleanResult));
      setHistoryList(prev => [{ expression: newEquation, result: String(cleanResult) }, ...prev.slice(0, 19)]);
      setPrevValue(null);
      setOperator(null);
      setWaitingForOperand(true);
    }
  }, [display, operator, prevValue, calculate]);

  // Scientific / Quick unary functions
  const performUnary = useCallback((type: 'percent' | 'reciprocal' | 'square' | 'sqrt') => {
    const val = parseFloat(display);
    if (isNaN(val)) return;

    let res = 0;
    let expr = '';

    switch (type) {
      case 'percent':
        res = prevValue !== null ? (prevValue * val) / 100 : val / 100;
        expr = `${val}%`;
        break;
      case 'reciprocal':
        res = val !== 0 ? 1 / val : 0;
        expr = `1/(${val})`;
        break;
      case 'square':
        res = val * val;
        expr = `sqr(${val})`;
        break;
      case 'sqrt':
        res = val >= 0 ? Math.sqrt(val) : 0;
        expr = `√(${val})`;
        break;
    }

    const cleanRes = parseFloat(res.toFixed(6));
    setDisplay(String(cleanRes));
    setEquation(expr);
    setWaitingForOperand(true);
  }, [display, prevValue]);

  // Memory functions
  const handleMemory = useCallback((action: 'MC' | 'MR' | 'M+' | 'M-' | 'MS') => {
    const val = parseFloat(display);
    switch (action) {
      case 'MC':
        setMemory(null);
        break;
      case 'MR':
        if (memory !== null) {
          setDisplay(String(memory));
          setWaitingForOperand(true);
        }
        break;
      case 'MS':
        setMemory(val);
        break;
      case 'M+':
        setMemory(prev => (prev || 0) + val);
        break;
      case 'M-':
        setMemory(prev => (prev || 0) - val);
        break;
    }
  }, [display, memory]);

  // Keyboard support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        inputDigit(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        inputDecimal();
      } else if (e.key === '+') {
        e.preventDefault();
        performOperation('+');
      } else if (e.key === '-') {
        e.preventDefault();
        performOperation('−');
      } else if (e.key === '*') {
        e.preventDefault();
        performOperation('×');
      } else if (e.key === '/') {
        e.preventDefault();
        performOperation('÷');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inputDigit, inputDecimal, performOperation, handleEquals, backspace, onClose]);

  // Apply calculated price directly into the currency fields
  const applyPrice = (target: 'buy' | 'sell' | 'both') => {
    const num = parseFloat(display) || 0;
    if (num <= 0) return;

    if (target === 'buy') {
      onApplyPrice('buy', num);
      setAppliedFeedback(`تم تطبيق ${num}$ في سعر الشراء`);
    } else if (target === 'sell') {
      onApplyPrice('sell', num);
      setAppliedFeedback(`تم تطبيق ${num}$ في سعر البيع`);
    } else if (target === 'both') {
      // Default: sell price can be identical or with subtle spread if desired, but applying exact number
      onApplyPrice('both', num, num);
      setAppliedFeedback(`تم تطبيق ${num}$ في الشراء والبيع`);
    }

    setTimeout(() => {
      setAppliedFeedback(null);
    }, 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 animate-fadeIn">
      {/* Click outside to close */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Windows 11 Calculator Window Container */}
      <div 
        className="relative z-10 w-full max-w-[340px] bg-[#f3f3f3] text-slate-800 rounded-xl shadow-2xl border border-slate-300/80 overflow-hidden flex flex-col select-none font-sans"
        onClick={(e) => e.stopPropagation()}
        style={{ fontFamily: 'Segoe UI, system-ui, -apple-system, sans-serif' }}
      >
        {/* 1. WINDOWS 11 TITLE BAR */}
        <div className="h-10 px-3 bg-[#f3f3f3] flex items-center justify-between text-xs text-slate-700 border-b border-slate-200/60">
          <div className="flex items-center gap-2">
            {/* Windows Calculator App Icon */}
            <div className="w-4 h-4 bg-linear-to-b from-sky-400 to-sky-600 rounded-[3px] flex items-center justify-center p-0.5 shadow-2xs">
              <div className="grid grid-cols-2 gap-0.5 w-full h-full">
                <div className="bg-white/80 rounded-[1px]"></div>
                <div className="bg-white/80 rounded-[1px]"></div>
                <div className="bg-white/80 rounded-[1px]"></div>
                <div className="bg-white/80 rounded-[1px]"></div>
              </div>
            </div>
            <span className="font-semibold text-[13px] text-slate-800 tracking-tight">Calculator</span>
          </div>

          {/* Window action buttons (Minimize, Maximize, Close) */}
          <div className="flex items-center -mr-3">
            <button 
              type="button" 
              onClick={onClose}
              className="w-11 h-10 flex items-center justify-center hover:bg-slate-200 text-slate-600 transition"
              title="Minimize"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button 
              type="button" 
              className="w-11 h-10 flex items-center justify-center hover:bg-slate-200 text-slate-600 transition"
              title="Maximize"
            >
              <Square className="w-3 h-3" />
            </button>
            <button 
              type="button" 
              onClick={onClose}
              className="w-11 h-10 flex items-center justify-center hover:bg-[#e81123] hover:text-white text-slate-600 transition"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 2. SUBHEADER: Menu, "Standard", Keep on Top, History */}
        <div className="px-3 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button 
              type="button" 
              className="p-1.5 rounded-md hover:bg-slate-200/80 text-slate-700 transition"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xl font-bold text-slate-900 tracking-tight">Standard</span>
            <button 
              type="button" 
              className="p-1.5 rounded-md hover:bg-slate-200/80 text-slate-500 transition"
              title="Keep on top"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          <button 
            type="button" 
            onClick={() => setShowHistory(!showHistory)}
            className={`p-1.5 rounded-md hover:bg-slate-200/80 transition ${showHistory ? 'bg-slate-200 text-sky-600' : 'text-slate-600'}`}
            title="History"
          >
            <History className="w-4 h-4" />
          </button>
        </div>

        {/* Currency context bar */}
        <div className="px-3 py-1 bg-emerald-50/70 border-y border-emerald-100 flex items-center justify-between text-[11px] font-bold text-emerald-900">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>تسعير: {currency.nameAr} ({currency.code})</span>
          </div>
          <span className="text-slate-500 text-[10px] font-mono">
            {currency.unitNameAr || `${currency.unit || 100} ${currency.nameAr}`}
          </span>
        </div>

        {/* 3. DISPLAY AREA */}
        <div className="px-4 pt-2 pb-3 flex flex-col items-end justify-end min-h-[95px] bg-[#f3f3f3] text-right">
          {/* Previous equation */}
          <div className="text-xs text-slate-500 font-mono tracking-tight h-5 overflow-hidden text-ellipsis max-w-full">
            {equation || String.fromCharCode(160)}
          </div>
          {/* Main big display */}
          <div className="text-4xl sm:text-[42px] font-semibold text-slate-900 font-mono tracking-tight max-w-full overflow-hidden text-ellipsis leading-tight">
            {formatDisplay(display)}
          </div>
        </div>

        {/* 4. MEMORY BAR */}
        <div className="grid grid-cols-6 gap-0.5 px-2 py-1 text-[11px] font-medium text-slate-500">
          <button 
            type="button" 
            onClick={() => handleMemory('MC')}
            disabled={memory === null}
            className={`py-1 rounded hover:bg-slate-200 transition ${memory === null ? 'opacity-30 cursor-not-allowed' : 'hover:text-slate-900'}`}
          >
            MC
          </button>
          <button 
            type="button" 
            onClick={() => handleMemory('MR')}
            disabled={memory === null}
            className={`py-1 rounded hover:bg-slate-200 transition ${memory === null ? 'opacity-30 cursor-not-allowed' : 'hover:text-slate-900'}`}
          >
            MR
          </button>
          <button 
            type="button" 
            onClick={() => handleMemory('M+')}
            className="py-1 rounded hover:bg-slate-200 hover:text-slate-900 transition"
          >
            M+
          </button>
          <button 
            type="button" 
            onClick={() => handleMemory('M-')}
            className="py-1 rounded hover:bg-slate-200 hover:text-slate-900 transition"
          >
            M−
          </button>
          <button 
            type="button" 
            onClick={() => handleMemory('MS')}
            className="py-1 rounded hover:bg-slate-200 hover:text-slate-900 transition"
          >
            MS
          </button>
          <button 
            type="button" 
            disabled={memory === null}
            className={`py-1 rounded hover:bg-slate-200 transition ${memory === null ? 'opacity-30 cursor-not-allowed' : 'hover:text-slate-900'}`}
          >
            M⌄
          </button>
        </div>

        {/* 5. HISTORY DRAWER (IF TOGGLED) */}
        {showHistory ? (
          <div className="flex-1 p-3 bg-white border-t border-slate-200 min-h-[280px] max-h-[280px] overflow-y-auto space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 pb-1 border-b border-slate-100">
              <span>سجل العمليات (History)</span>
              {historyList.length > 0 && (
                <button 
                  type="button" 
                  onClick={() => setHistoryList([])}
                  className="text-red-600 hover:underline text-[10px]"
                >
                  مسح السجل
                </button>
              )}
            </div>
            {historyList.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                لا توجد عمليات سابقة بعد
              </div>
            ) : (
              historyList.map((item, idx) => (
                <div 
                  key={idx} 
                  onClick={() => {
                    setDisplay(item.result);
                    setShowHistory(false);
                  }}
                  className="p-2 rounded-lg hover:bg-slate-50 border border-slate-100 cursor-pointer text-right transition"
                >
                  <div className="text-xs text-slate-500 font-mono">{item.expression}</div>
                  <div className="text-base font-bold text-slate-900 font-mono">{item.result}</div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* 6. BUTTON GRID (6 ROWS x 4 COLS - EXACT WINDOWS 11 LAYOUT) */
          <div className="grid grid-cols-4 gap-1 p-1.5 bg-[#f3f3f3]">
            {/* ROW 1: % | CE | C | ⌫ */}
            <button
              type="button"
              onClick={() => performUnary('percent')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-sm font-medium text-slate-800 transition"
            >
              %
            </button>
            <button
              type="button"
              onClick={clearEntry}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-xs font-semibold text-slate-800 transition"
            >
              CE
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-xs font-semibold text-slate-800 transition"
            >
              C
            </button>
            <button
              type="button"
              onClick={backspace}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-sm flex items-center justify-center text-slate-800 transition"
              title="Backspace"
            >
              ⌫
            </button>

            {/* ROW 2: 1/x | x² | ²√x | ÷ */}
            <button
              type="button"
              onClick={() => performUnary('reciprocal')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-xs font-medium text-slate-800 transition"
            >
              ¹/x
            </button>
            <button
              type="button"
              onClick={() => performUnary('square')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-xs font-medium text-slate-800 transition"
            >
              x²
            </button>
            <button
              type="button"
              onClick={() => performUnary('sqrt')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-xs font-medium text-slate-800 transition"
            >
              ²√x
            </button>
            <button
              type="button"
              onClick={() => performOperation('÷')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-lg font-light text-slate-800 transition"
            >
              ÷
            </button>

            {/* ROW 3: 7 | 8 | 9 | × */}
            <button
              type="button"
              onClick={() => inputDigit('7')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              7
            </button>
            <button
              type="button"
              onClick={() => inputDigit('8')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              8
            </button>
            <button
              type="button"
              onClick={() => inputDigit('9')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              9
            </button>
            <button
              type="button"
              onClick={() => performOperation('×')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-base font-light text-slate-800 transition"
            >
              ×
            </button>

            {/* ROW 4: 4 | 5 | 6 | − */}
            <button
              type="button"
              onClick={() => inputDigit('4')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              4
            </button>
            <button
              type="button"
              onClick={() => inputDigit('5')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              5
            </button>
            <button
              type="button"
              onClick={() => inputDigit('6')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              6
            </button>
            <button
              type="button"
              onClick={() => performOperation('−')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-lg font-light text-slate-800 transition"
            >
              −
            </button>

            {/* ROW 5: 1 | 2 | 3 | + */}
            <button
              type="button"
              onClick={() => inputDigit('1')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              1
            </button>
            <button
              type="button"
              onClick={() => inputDigit('2')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              2
            </button>
            <button
              type="button"
              onClick={() => inputDigit('3')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              3
            </button>
            <button
              type="button"
              onClick={() => performOperation('+')}
              className="h-11 rounded-[4px] bg-[#f9f9f9] hover:bg-[#ebebeb] active:bg-[#e0e0e0] border border-slate-200/80 text-lg font-light text-slate-800 transition"
            >
              +
            </button>

            {/* ROW 6: +/- | 0 | . | = */}
            <button
              type="button"
              onClick={toggleSign}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-sm font-medium text-slate-900 transition shadow-2xs"
            >
              +/-
            </button>
            <button
              type="button"
              onClick={() => inputDigit('0')}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              0
            </button>
            <button
              type="button"
              onClick={inputDecimal}
              className="h-11 rounded-[4px] bg-white hover:bg-[#f9f9f9] active:bg-[#eaeaea] border border-slate-200/90 text-base font-semibold text-slate-900 transition shadow-2xs"
            >
              .
            </button>
            {/* Windows 11 Blue Equals Button */}
            <button
              type="button"
              onClick={handleEquals}
              className="h-11 rounded-[4px] bg-[#0067c0] hover:bg-[#005da6] active:bg-[#005191] text-white font-medium text-lg flex items-center justify-center transition shadow-xs"
            >
              =
            </button>
          </div>
        )}

        {/* 7. ONE-CLICK APPLY TO INPUT FIELDS ACTION BAR */}
        <div className="p-3 bg-slate-100 border-t border-slate-200/90 space-y-2 dir-rtl">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>تطبيق الناتج ({currentValue}$) في الحقل:</span>
            {appliedFeedback && (
              <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1 animate-fadeIn">
                <Check className="w-3.5 h-3.5" />
                {appliedFeedback}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => applyPrice('buy')}
              className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-lg text-xs font-black flex items-center justify-center gap-1 transition shadow-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>لسعر الشراء ⇇</span>
            </button>

            <button
              type="button"
              onClick={() => applyPrice('sell')}
              className="py-2 px-2 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-lg text-xs font-black flex items-center justify-center gap-1 transition shadow-xs cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>لسعر البيع ⇇</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => applyPrice('both')}
            className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-98 shadow-xs cursor-pointer"
          >
            <span>تطبيق نفس السعر في الحقلين معاً</span>
          </button>
        </div>

      </div>
    </div>
  );
};
