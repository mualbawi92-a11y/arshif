import React from 'react';
import { Check, Megaphone, Save, Sparkles, Tv } from 'lucide-react';
import { ShopInfo } from '../types';

interface RateTickerSettingsPanelProps {
  shopInfo: ShopInfo;
  canEdit: boolean;
  isSaving?: boolean;
  onChange: (patch: Partial<ShopInfo>) => void;
  onSaveAndBroadcast: (patch?: Partial<ShopInfo>) => Promise<void> | void;
}

export const RateTickerSettingsPanel: React.FC<RateTickerSettingsPanelProps> = ({
  shopInfo,
  canEdit,
  isSaving = false,
  onChange,
  onSaveAndBroadcast,
}) => {
  return (
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#293f4f] flex items-center justify-center shrink-0">
            <Tv className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-900">
              خيارات شاشة النشرة والشريط الإخباري المتحرك للشركة
            </h4>
            <p className="text-[11px] text-slate-500 font-bold">
              تنعكس هذه الخيارات مع اسم الشركة وشعارها وهاتفها وعنوانها الموحد على شاشة العرض المباشرة
            </p>
          </div>
        </div>
      </div>

      {/* SubTitle + Board Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-1">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            الوصف الفرعي أسفل الاسم في الشاشة
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={shopInfo.subTitle || ''}
            onChange={(e) => onChange({ subTitle: e.target.value })}
            placeholder="أسعار الصرف والعملات الأجنبية المباشرة"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
          />
        </div>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
          <div>
            <div className="text-xs font-black text-slate-800">إظهار السعر الرسمي (البنك المركزي)</div>
            <div className="text-[10px] text-slate-500 font-bold">عرض شريط السعر الرسمي أعلى الشاشة</div>
          </div>
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={shopInfo.showOfficialRate !== false}
            onChange={(e) => onChange({ showOfficialRate: e.target.checked })}
            className="w-4 h-4 text-emerald-600 rounded border-slate-300"
          />
        </label>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
          <div>
            <div className="text-xs font-black text-slate-800">إظهار قسم أسعار الذهب</div>
            <div className="text-[10px] text-slate-500 font-bold">عرض أسعار الأونصة والمثقال في الجدول</div>
          </div>
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={shopInfo.showGoldSection !== false}
            onChange={(e) => onChange({ showGoldSection: e.target.checked })}
            className="w-4 h-4 text-emerald-600 rounded border-slate-300"
          />
        </label>
      </div>

      {/* Master Ticker Toggle */}
      <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold transition ${
              shopInfo.showTicker !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
            }`}
          >
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h5 className="text-xs sm:text-sm font-black text-slate-900">
              شريط الأخبار والتنويهات المتحرك أسفل الشاشة (Ticker)
            </h5>
            <p className="text-[11px] text-slate-500 font-bold">
              {shopInfo.showTicker !== false ? 'الشريط مفعل ويتحرك أسفل شاشة التلفزيون' : 'الشريط مخفي حالياً'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!canEdit}
          onClick={() => {
            const nextVal = !(shopInfo.showTicker !== false);
            onChange({ showTicker: nextVal });
          }}
          className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
            shopInfo.showTicker !== false ? 'bg-[#00d2be]' : 'bg-slate-300'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-[#071115] shadow-md transition duration-200 ${
              shopInfo.showTicker !== false ? '-translate-x-7' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Direction */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => onChange({ tickerDirection: 'rtl' })}
          className={`p-3 text-xs font-bold rounded-xl border transition text-right flex items-center justify-between cursor-pointer disabled:opacity-60 ${
            shopInfo.tickerDirection !== 'ltr'
              ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be]'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div>
            <div className="font-black">عكس الاتجاه (من اليمين إلى اليسار) ←</div>
            <div className={`text-[10px] mt-0.5 ${shopInfo.tickerDirection !== 'ltr' ? 'text-slate-300' : 'text-slate-500'}`}>
              الحركة العربية الطبيعية للتلفزيون
            </div>
          </div>
          {shopInfo.tickerDirection !== 'ltr' && <Check className="w-4 h-4 shrink-0 text-[#2ee6d5]" />}
        </button>

        <button
          type="button"
          disabled={!canEdit}
          onClick={() => onChange({ tickerDirection: 'ltr' })}
          className={`p-3 text-xs font-bold rounded-xl border transition text-right flex items-center justify-between cursor-pointer disabled:opacity-60 ${
            shopInfo.tickerDirection === 'ltr'
              ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be]'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <div>
            <div className="font-black">الاتجاه القياسي (من اليسار إلى اليمين) →</div>
            <div className={`text-[10px] mt-0.5 ${shopInfo.tickerDirection === 'ltr' ? 'text-slate-300' : 'text-slate-500'}`}>
              الاتجاه البديل
            </div>
          </div>
          {shopInfo.tickerDirection === 'ltr' && <Check className="w-4 h-4 shrink-0 text-[#2ee6d5]" />}
        </button>
      </div>

      {/* Badge & Main Ticker Text */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-1">
          <label className="block text-xs font-bold text-slate-700 mb-1">شارة البداية للشريط (Badge)</label>
          <input
            type="text"
            disabled={!canEdit}
            value={shopInfo.tickerBadgeText ?? 'تنويه البورصة:'}
            onChange={(e) => onChange({ tickerBadgeText: e.target.value })}
            placeholder="تنويه البورصة:"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-700 mb-1">النص الإخباري والتنويه الرئيسي</label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={shopInfo.tickerText ?? ''}
            onChange={(e) => onChange({ tickerText: e.target.value })}
            placeholder="ملاحظة: الأسعار متغيرة بحسب حركة البورصة المحلية..."
            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
          />
        </div>
      </div>

      {/* Branches & Motto text in ticker */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800">نص الفروع ومميزات الأمان</label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-700">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={shopInfo.showTickerBranches !== false}
                onChange={(e) => onChange({ showTickerBranches: e.target.checked })}
                className="w-4 h-4 text-emerald-600 rounded"
              />
              <span>إظهار</span>
            </label>
          </div>
          <input
            type="text"
            disabled={!canEdit}
            value={shopInfo.tickerBranchesText ?? ''}
            onChange={(e) => onChange({ tickerBranchesText: e.target.value })}
            placeholder="فروعنا المعتمدة • أمان في التعاملات • سرعة في التحويل"
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs disabled:opacity-60"
          />
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800">شعار الشركة الترويجي (Motto)</label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-700">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={shopInfo.showTickerMotto !== false}
                onChange={(e) => onChange({ showTickerMotto: e.target.checked })}
                className="w-4 h-4 text-emerald-600 rounded"
              />
              <span>إظهار</span>
            </label>
          </div>
          <input
            type="text"
            disabled={!canEdit}
            value={shopInfo.tickerMottoText ?? ''}
            onChange={(e) => onChange({ tickerMottoText: e.target.value })}
            placeholder="دقة في التعامل وسرعة في الإنجاز"
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs disabled:opacity-60"
          />
        </div>
      </div>

      {/* Extra custom text + phone/location visibility + speed */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
          <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-600" />
            <span>إعلان إضافي مخصص (اختياري)</span>
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={shopInfo.tickerCustomText ?? ''}
            onChange={(e) => onChange({ tickerCustomText: e.target.value })}
            placeholder="خدمة الحوالات الفورية لجميع الدول..."
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs disabled:opacity-60"
          />
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-center gap-2.5">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={shopInfo.showTickerPhone !== false}
              onChange={(e) => onChange({ showTickerPhone: e.target.checked })}
              className="w-4 h-4 text-emerald-600 rounded"
            />
            <span>إظهار هاتف الشركة الموحد في شريط الأخبار</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={shopInfo.showTickerLocation !== false}
              onChange={(e) => onChange({ showTickerLocation: e.target.checked })}
              className="w-4 h-4 text-emerald-600 rounded"
            />
            <span>إظهار عنوان الشركة الموحد في شريط الأخبار</span>
          </label>
        </div>
      </div>

      {/* Ticker Speed */}
      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-800">سرعة حركة شريط الأخبار</label>
          <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-100/70 px-2.5 py-0.5 rounded border border-emerald-300">
            {shopInfo.tickerSpeedSeconds || 55} ثانية
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { label: 'سريع جداً (15ث)', val: 15 },
            { label: 'سريع (25ث)', val: 25 },
            { label: 'متوسط (40ث)', val: 40 },
            { label: 'هادئ (55ث)', val: 55 },
            { label: 'بطيء (75ث)', val: 75 },
          ].map((sp) => (
            <button
              key={sp.val}
              type="button"
              disabled={!canEdit}
              onClick={() => onChange({ tickerSpeedSeconds: sp.val })}
              className={`py-2 px-2 text-xs font-bold rounded-lg border transition cursor-pointer disabled:opacity-60 ${
                (shopInfo.tickerSpeedSeconds || 55) === sp.val
                  ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          disabled={!canEdit || isSaving}
          onClick={() => void onSaveAndBroadcast()}
          className="fin-btn-gold px-5 py-2.5 rounded-xl disabled:opacity-50 text-xs flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'جاري التعميم...' : 'حفظ خيارات النشرة والشريط وتعميمها'}</span>
        </button>
      </div>
    </div>
  );
};
