import React, { useState } from 'react';
import {
  DollarSign,
  Coins,
  Building2,
  Palette,
  Tv,
  ShieldCheck,
  Building,
  History,
  RefreshCw,
  Link2,
  Globe,
  Lock,
  AlertCircle,
  X,
} from 'lucide-react';
import { ShopInfo, UsdRateData } from '../types';

export type SettingsHubDestination =
  | 'usd'
  | 'currencies'
  | 'shop'
  | 'typography'
  | 'ads'
  | 'users'
  | 'companies'
  | 'logs'
  | 'update'
  | 'links'
  | 'network';

export interface SettingsHubPermissions {
  canEditUsd: boolean;
  canEditCurrencies: boolean;
  canEditShopInfo: boolean;
  canEditTypography: boolean;
  canManageUsers: boolean;
  canViewLogs: boolean;
  isAdmin: boolean;
}

interface SettingsHubViewProps {
  usdData: UsdRateData;
  currenciesCount: number;
  usersCount: number;
  logsCount: number;
  branchesCount: number;
  shopInfo: ShopInfo;
  activeBranchName: string;
  permissions: SettingsHubPermissions;
  showNetworkOption?: boolean;
  onSelectDestination: (destination: SettingsHubDestination) => void;
  onUpdateCompanyLogo?: (logoDataUrl: string) => Promise<void> | void;
  onOpenDisplay?: () => void;
}

interface SettingsTileItem {
  id: SettingsHubDestination;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBgClass: string;
  iconColorClass: string;
  allowed: boolean;
  lockedMessage: string;
}

export const SettingsHubView: React.FC<SettingsHubViewProps> = ({
  permissions,
  showNetworkOption = false,
  onSelectDestination,
}) => {
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const showInlineNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => {
      setNoticeMsg((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  const tiles: SettingsTileItem[] = [
    {
      id: 'currencies',
      title: 'سعر الدولار والعملات',
      icon: Coins,
      iconBgClass: 'bg-emerald-50 border-emerald-200/80',
      iconColorClass: 'text-emerald-600',
      allowed: permissions.canEditUsd || permissions.canEditCurrencies,
      lockedMessage: 'عذراً، حسابك لا يمتلك صلاحية تعديل سعر الدولار أو أسعار العملات',
    },
    {
      id: 'shop',
      title: 'بيانات الشركة',
      icon: Building2,
      iconBgClass: 'bg-[#eff4fb] border-[#0b192c]/15',
      iconColorClass: 'text-[#0b192c]',
      allowed: permissions.canEditShopInfo,
      lockedMessage: 'عذراً، حسابك لا يمتلك صلاحية تعديل بيانات الشركة',
    },
    {
      id: 'typography',
      title: 'المظهر والخط',
      icon: Palette,
      iconBgClass: 'bg-orange-50 border-orange-200/80',
      iconColorClass: 'text-orange-600',
      allowed: permissions.canEditTypography,
      lockedMessage: 'عذراً، حسابك لا يمتلك صلاحية تخصيص المظهر والخط',
    },
    {
      id: 'ads',
      title: 'إعلانات الشاشة',
      icon: Tv,
      iconBgClass: 'bg-indigo-50 border-indigo-200/80',
      iconColorClass: 'text-indigo-600',
      allowed: permissions.canEditShopInfo,
      lockedMessage: 'عذراً، حسابك لا يمتلك صلاحية تعديل إعلانات الشاشة',
    },
    {
      id: 'users',
      title: 'المستخدمين',
      icon: ShieldCheck,
      iconBgClass: 'bg-sky-50 border-sky-200/80',
      iconColorClass: 'text-sky-700',
      allowed: permissions.canManageUsers,
      lockedMessage: 'عذراً، حسابك لا يمتلك صلاحية إدارة المستخدمين',
    },
    {
      id: 'companies',
      title: 'إدارة الشركات',
      icon: Building,
      iconBgClass: 'bg-teal-50 border-teal-200/80',
      iconColorClass: 'text-teal-700',
      allowed: true,
      lockedMessage: '',
    },
    {
      id: 'logs',
      title: 'سجل التعديلات',
      icon: History,
      iconBgClass: 'bg-rose-50 border-rose-200/80',
      iconColorClass: 'text-rose-600',
      allowed: permissions.canViewLogs,
      lockedMessage: 'عذراً، حسابك لا يمتلك صلاحية عرض سجل التعديلات',
    },
    {
      id: 'update',
      title: 'تحديث البرنامج',
      icon: RefreshCw,
      iconBgClass: 'bg-cyan-50 border-cyan-200/80',
      iconColorClass: 'text-cyan-700',
      allowed: showNetworkOption ? permissions.isAdmin : true,
      lockedMessage: 'عذراً، تحديث البرنامج متاح لمدير النظام فقط',
    },
    showNetworkOption
      ? {
          id: 'network',
          title: 'الشبكة والدومين',
          icon: Globe,
          iconBgClass: 'bg-slate-100 border-slate-200',
          iconColorClass: 'text-[#102442]',
          allowed: permissions.isAdmin,
          lockedMessage: 'عذراً، إعدادات الشبكة والدومين متاحة لمدير النظام فقط',
        }
      : {
          id: 'links',
          title: 'روابط العرض',
          icon: Link2,
          iconBgClass: 'bg-blue-50 border-blue-200/80',
          iconColorClass: 'text-blue-700',
          allowed: true,
          lockedMessage: '',
        },
  ];

  const handleTileClick = (item: SettingsTileItem) => {
    if (!item.allowed) {
      showInlineNotice(item.lockedMessage || 'عذراً، لا تمتلك صلاحية الوصول إلى هذا الخيار');
      return;
    }
    onSelectDestination(item.id);
  };

  return (
    <div dir="rtl" className="w-full max-w-md sm:max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto py-1 sm:py-2 md:py-6 lg:py-8 space-y-3 md:space-y-4">
      {/* Inline Permission Alert Notice */}
      {noticeMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-[#c89d3c]/60 px-4 py-2.5 flex items-center justify-between gap-2 text-xs md:text-sm font-bold text-[#0b192c] shadow-2xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 md:w-5 md:h-5 text-[#b48a28] shrink-0" />
            <span>{noticeMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            className="p-1 rounded-lg text-slate-500 hover:bg-amber-100/80 transition cursor-pointer shrink-0"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Responsive Tiles Grid: Compact 2-col on Mobile, Spacious & Larger on Tablet/Desktop */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 md:gap-5 lg:gap-6">
        {tiles.map((item) => {
          const IconComponent = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTileClick(item)}
              className="group relative w-full h-[98px] sm:h-[112px] md:h-[168px] lg:h-[178px] bg-gradient-to-b from-[#ffffff] via-[#f4f6f9] to-[#dfe6eb] hover:from-[#ffffff] hover:to-[#eef2f7] rounded-2xl md:rounded-3xl p-2.5 sm:p-3.5 md:p-5 border border-[#adb9c2] border-t-[3px] border-t-[#00d2be] hover:border-[#00d2be] shadow-[0_12px_28px_rgba(0,0,0,0.38)] hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(0,210,190,0.18)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d2be] transition-all duration-200 flex flex-col items-center justify-center gap-2 md:gap-3.5 text-center cursor-pointer"
            >
              {!item.allowed && (
                <span
                  className="absolute top-2.5 left-2.5 md:top-3.5 md:left-3.5 text-[#006967]"
                  title="صلاحية محدودة"
                >
                  <Lock className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </span>
              )}

              {/* Centered Charcoal & Gold Crest Icon */}
              <div className="w-11 h-11 sm:w-12 sm:h-12 md:w-16 md:h-16 lg:w-[70px] lg:h-[70px] rounded-xl md:rounded-2xl bg-gradient-to-b from-[#233845] to-[#0c141a] border border-[#293f4f] shadow-md flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <IconComponent className="w-5 h-5 sm:w-6 sm:h-6 md:w-8 md:h-8 lg:w-9 lg:h-9 stroke-[2.1] text-[#2ee6d5]" />
              </div>

              {/* Short Arabic Title Only */}
              <span className="text-[12px] sm:text-[13px] md:text-[15px] lg:text-base font-black text-[#071115] leading-tight truncate max-w-full px-1">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
