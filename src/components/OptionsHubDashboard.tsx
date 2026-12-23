import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  FileText,
  FolderArchive,
  Home,
  LogOut,
  Settings as SettingsIcon,
  User,
  Wallet,
} from 'lucide-react';
import { GlobalSystemSettingsService } from '../services/globalSystemSettings';

export type DashboardIconKind =
  | 'issue_transfer'
  | 'payout_transfer'
  | 'transfers_log'
  | 'deposit_withdrawal'
  | 'exchange'
  | 'double_entry'
  | 'fund_transfer'
  | 'account_statement'
  | 'accounts_boxes'
  | 'temporary_accounts'
  | 'trial_balance'
  | 'commissions_expenses'
  | 'clients_directory'
  | 'agents_network'
  | 'archive_book'
  | 'books_log'
  | 'transactions_log'
  | 'folders_manage'
  | 'template_pdf'
  | 'users_perms'
  | 'scanner_docs'
  | 'rate_display'
  | 'rate_screen'
  | 'rate_usd'
  | 'rate_currencies'
  | 'rate_shop'
  | 'rate_typography'
  | 'rate_ads'
  | 'rate_branches'
  | 'rate_logs'
  | 'rate_links'
  | 'report_designer'
  | 'mobile_app'
  | 'settings';

export interface DashboardOptionItem {
  id: string;
  label: string;
  iconKind: DashboardIconKind;
  count?: number;
  shortLabel?: string;
}

interface OptionsShellProps {
  currentUser: {
    username: string;
    displayName: string;
    role: 'admin' | 'employee';
    branchName?: string;
    linkedCashBoxName?: string;
  };
  options: DashboardOptionItem[];
  activeId: string; // 'home' or one of option ids
  activeLabelOverride?: string;
  brandTitleOverride?: string;
  brandLogoOverride?: string;
  userSubtitleOverride?: string;
  homeSummaryContent?: React.ReactNode;
  headerRightExtra?: React.ReactNode;
  footerTextOverride?: string;
  totalSystemDocs: number;
  onSelect: (id: string) => void;
  onBack?: () => void;
  fullBleed?: boolean;
  hideHeader?: boolean;
  useFinancialShell?: boolean;
  disableGlassContent?: boolean;
  onLogout: () => void;
  children?: React.ReactNode;
}

/**
 * أيقونات ثنائية اللون (كحلي داكن + كهرماني دافئ) مطابقة لبطاقات الخيارات في التصميم المرجعي
 */
export const TileTwoToneIcon: React.FC<{ kind: DashboardIconKind }> = ({ kind }) => {
  switch (kind) {
    case 'issue_transfer':
      // إصدار الحوالات (إرسال مع سهم ذهبي)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="13" width="25" height="25" rx="3.5" stroke="#13212a" strokeWidth="2.6" />
          <path d="M14 23h13M14 29h9" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="33.5" cy="15.5" r="8.5" fill="#00d2be" />
          <path
            d="M30 15.5h7M34 12l3.5 3.5L34 19"
            stroke="#071115"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'payout_transfer':
      // تسليم الحوالات النقدية (استلام نقدي)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="16" width="32" height="22" rx="3.5" stroke="#13212a" strokeWidth="2.6" />
          <circle cx="24" cy="27" r="4.5" stroke="#13212a" strokeWidth="2.3" />
          <circle cx="34" cy="14" r="8" fill="#00d2be" />
          <path
            d="M34 10.5v7M30.8 14.5 34 17.7l3.2-3.2"
            stroke="#071115"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'accounts_boxes':
      // الحسابات والصناديق
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="11" width="32" height="26" rx="4" stroke="#13212a" strokeWidth="2.6" />
          <path d="M8 19h32" stroke="#13212a" strokeWidth="2.4" />
          <rect x="27" y="23" width="13" height="8" rx="2" fill="#00d2be" />
          <circle cx="31.5" cy="27" r="1.7" fill="#071115" />
        </svg>
      );

    case 'temporary_accounts':
      // الحسابات المؤقتة (ساعة تسوية + دفتر)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="22" cy="24" r="13" stroke="#13212a" strokeWidth="2.6" />
          <path d="M22 16v8l5 3" stroke="#13212a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="35" cy="34" r="7.5" fill="#00d2be" />
          <path d="M32 34h6M35 31v6" stroke="#071115" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'commissions_expenses':
      // العمولات والإيرادات والمصروفات
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path d="M9 37h30" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="11" y="24" width="6" height="13" rx="1.5" fill="#13212a" />
          <rect x="21" y="16" width="6" height="21" rx="1.5" fill="#00d2be" />
          <rect x="31" y="11" width="6" height="26" rx="1.5" fill="#13212a" />
          <path d="M12 17l9-6 11-3" stroke="#00d2be" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'clients_directory':
      // إدارة العملاء
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="20" cy="17" r="6" stroke="#13212a" strokeWidth="2.6" />
          <path d="M9 36c0-5.5 4.8-9.5 11-9.5s11 4 11 9.5" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="34.5" cy="18" r="4.5" fill="#00d2be" />
          <path d="M32 33c2.8.4 5.5 1.8 7 4.2" stroke="#00d2be" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'archive_book':
      // نظام الأرشفة والمستندات
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path
            d="M11 8h16l7 7v23a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3Z"
            stroke="#13212a"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M27 8v7h7" stroke="#13212a" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M14 19h11M14 25h8" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="33.5" cy="32.5" r="8.5" fill="#00d2be" />
          <path d="M33.5 28.5v8M29.5 32.5h8" stroke="#071115" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'books_log':
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="10" width="12" height="28" rx="2" fill="#00d2be" />
          <rect x="11" y="14" width="6" height="5" rx="1" fill="#071115" />
          <circle cx="14" cy="31" r="2.2" fill="#071115" />
          <rect x="24" y="10" width="13" height="28" rx="2" fill="#13212a" />
          <rect x="27.5" y="14" width="6" height="5" rx="1" fill="#2ee6d5" />
          <circle cx="30.5" cy="31" r="2.2" fill="#2ee6d5" />
          <path d="M6 40h34" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'transactions_log':
      // البحث في الأرشيف
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="21" cy="20" r="11.5" stroke="#13212a" strokeWidth="3" />
          <circle cx="21" cy="20" r="6" stroke="#13212a" strokeWidth="2" strokeOpacity="0.28" />
          <path d="M29.5 28.5 39 38" stroke="#00d2be" strokeWidth="4.2" strokeLinecap="round" />
        </svg>
      );

    case 'folders_manage':
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="9" y="10" width="13" height="13" rx="3" fill="#13212a" />
          <rect x="26" y="10" width="13" height="13" rx="3" fill="#00d2be" />
          <rect x="9" y="27" width="13" height="13" rx="3" fill="#13212a" />
          <rect x="26" y="27" width="13" height="13" rx="3" stroke="#13212a" strokeWidth="2.8" />
        </svg>
      );

    case 'template_pdf':
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="11" y="10" width="26" height="30" rx="3" stroke="#13212a" strokeWidth="2.6" />
          <rect x="18" y="6" width="12" height="6" rx="2" fill="#13212a" />
          <rect x="17" y="25" width="3.5" height="9" rx="1" fill="#00d2be" />
          <rect x="22.5" y="20" width="3.5" height="14" rx="1" fill="#13212a" />
          <rect x="28" y="23" width="3.5" height="11" rx="1" fill="#00d2be" />
        </svg>
      );

    case 'users_perms':
      // المستخدمون والصلاحيات
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path
            d="M14 34 33 15a5.5 5.5 0 0 0 3.5-8.5l-4 4-3-3 4-4A5.5 5.5 0 0 0 25 10L11 24l-2 9 9-2Z"
            fill="#13212a"
            fillOpacity="0.14"
            stroke="#13212a"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="m16 14 18 18 4 4-4-1-19-19a4 4 0 0 1 1-2Z"
            fill="#00d2be"
            stroke="#008e86"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="34" cy="34" r="3" fill="#13212a" />
        </svg>
      );

    case 'scanner_docs':
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="11" width="32" height="22" rx="3" stroke="#13212a" strokeWidth="2.6" />
          <circle cx="17" cy="21" r="3.2" fill="#13212a" />
          <path d="M24 19h10M24 24h7" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M6 27h36" stroke="#00d2be" strokeWidth="3" strokeLinecap="round" />
          <path d="M18 39h12M24 33v6" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'transfers_log':
      // سجل الحوالات العام
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="10" width="32" height="28" rx="4" stroke="#13212a" strokeWidth="2.6" />
          <path d="M15 20h18M28 15l5 5-5 5" stroke="#00d2be" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M33 30H15M20 25l-5 5 5 5" stroke="#13212a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'deposit_withdrawal':
      // سحب وإيداع نقدي
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="15" width="32" height="22" rx="4" stroke="#13212a" strokeWidth="2.6" />
          <path d="M16 9v10M12 15l4 4 4-4" stroke="#00d2be" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M32 21V11M28 15l4-4 4 4" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="27" r="4" fill="#00d2be" />
        </svg>
      );

    case 'exchange':
      // الصرافة وتبديل العملات
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="19" cy="21" r="10" stroke="#13212a" strokeWidth="2.6" />
          <path d="M19 15.5v11M16.5 18.5c0-1.1 1.1-1.8 2.5-1.8s2.5.7 2.5 1.8-1.1 1.6-2.5 1.9-2.5.8-2.5 1.9 1.1 1.8 2.5 1.8 2.5-.7 2.5-1.8" stroke="#13212a" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="31" cy="29" r="9.5" fill="#00d2be" />
          <path d="M27.5 29h7M31 25.5l3.5 3.5-3.5 3.5" stroke="#071115" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'double_entry':
      // قيد مزدوج
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="7" y="10" width="15" height="28" rx="3" stroke="#13212a" strokeWidth="2.6" />
          <rect x="26" y="10" width="15" height="28" rx="3" stroke="#13212a" strokeWidth="2.6" />
          <path d="M11 18h7M11 24h7M11 30h5" stroke="#13212a" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M30 18h7M30 24h7M30 30h5" stroke="#00d2be" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="24" r="3.5" fill="#00d2be" />
        </svg>
      );

    case 'fund_transfer':
      // مناقلة الصناديق
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="6" y="13" width="14" height="14" rx="3" fill="#13212a" />
          <rect x="28" y="21" width="14" height="14" rx="3" fill="#00d2be" />
          <path d="M22 18h10M29 14l4 4-4 4" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 30H16M19 26l-4 4 4 4" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'account_statement':
      // كشف حساب
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="9" y="8" width="30" height="32" rx="3.5" stroke="#13212a" strokeWidth="2.6" />
          <path d="M15 16h18M15 22h18M15 28h11" stroke="#13212a" strokeWidth="2.3" strokeLinecap="round" />
          <rect x="28" y="27" width="7" height="7" rx="1.5" fill="#00d2be" />
        </svg>
      );

    case 'trial_balance':
      // الحسابات والعمولات (ميزان المراجعة)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path d="M24 9v28M14 37h20" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M10 16h28" stroke="#13212a" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M12 16l-5 10h10l-5-10Z" fill="#13212a" fillOpacity="0.2" stroke="#13212a" strokeWidth="2" strokeLinejoin="round" />
          <path d="M36 16l-5 10h10l-5-10Z" fill="#00d2be" stroke="#008e86" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    case 'agents_network':
      // الوكلاء والمكاتب
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="17" y="9" width="14" height="12" rx="2.5" fill="#00d2be" />
          <rect x="7" y="29" width="13" height="10" rx="2.5" stroke="#13212a" strokeWidth="2.5" />
          <rect x="28" y="29" width="13" height="10" rx="2.5" stroke="#13212a" strokeWidth="2.5" />
          <path d="M24 21v4M13.5 29v-4h21v4" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'rate_display':
    case 'rate_screen':
      // شاشة عرض أسعار الصرف المباشرة (TV)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="6" y="10" width="36" height="24" rx="3.5" stroke="#13212a" strokeWidth="2.6" />
          <path d="M18 39h12M24 34v5" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M12 26l6-6 5 4 7-8" stroke="#00d2be" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="33.5" cy="16.5" r="3" fill="#00d2be" />
        </svg>
      );

    case 'rate_usd':
      // سعر صرف الدولار
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="14" stroke="#13212a" strokeWidth="2.6" />
          <path d="M24 14v20M20 19c0-1.9 1.8-3 4-3s4 1.1 4 3c0 2-1.8 2.7-4 3.2s-4 1.2-4 3.2c0 1.9 1.8 3 4 3s4-1.1 4-3" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="36" cy="13" r="6" fill="#00d2be" />
          <path d="M33.5 13h5M36 10.5v5" stroke="#071115" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'rate_currencies':
      // أسعار العملات الأجنبية في النشرة
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="7" y="10" width="34" height="28" rx="3.5" stroke="#13212a" strokeWidth="2.6" />
          <path d="M7 18h34M19 18v20" stroke="#13212a" strokeWidth="2.2" />
          <path d="M24 24h11M24 31h8" stroke="#00d2be" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="13" cy="24" r="2.2" fill="#00d2be" />
          <circle cx="13" cy="31" r="2.2" fill="#13212a" />
        </svg>
      );

    case 'rate_shop':
      // بيانات النشرة والشريط الإخباري
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="11" width="32" height="20" rx="3" stroke="#13212a" strokeWidth="2.6" />
          <path d="M13 18h14M13 24h9" stroke="#13212a" strokeWidth="2.3" strokeLinecap="round" />
          <rect x="7" y="33" width="34" height="7" rx="2.5" fill="#00d2be" />
          <path d="M13 36.5h22" stroke="#071115" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'rate_typography':
      // مظهر وخط الشاشة
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path d="M12 13h18M21 13v22M16 35h10" stroke="#13212a" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="34" cy="30" r="8" fill="#00d2be" />
          <circle cx="31.5" cy="28" r="1.4" fill="#071115" />
          <circle cx="36" cy="28" r="1.4" fill="#071115" />
          <circle cx="34" cy="32.5" r="1.4" fill="#071115" />
        </svg>
      );

    case 'rate_ads':
      // إعلانات الشاشة التلفزيونية
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path d="M10 21v6l10 3 13 6V12l-13 6-10 3Z" stroke="#13212a" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M15 28v8h4v-7" stroke="#13212a" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M37 19c2.5 2.5 2.5 7.5 0 10M41 15.5c4 4.5 4 12.5 0 17" stroke="#00d2be" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'rate_branches':
      // شركات وفروع النشرة
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="14" width="14" height="24" rx="2.5" stroke="#13212a" strokeWidth="2.6" />
          <rect x="26" y="9" width="14" height="29" rx="2.5" stroke="#13212a" strokeWidth="2.6" />
          <path d="M13 20h4M13 26h4M31 16h4M31 22h4M31 28h4" stroke="#00d2be" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M5 38h38" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'rate_logs':
      // سجل تعديلات الأسعار
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="14" stroke="#13212a" strokeWidth="2.6" />
          <path d="M24 15v9l6 4" stroke="#00d2be" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 17l3-6 4 4" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'rate_links':
      // روابط العرض و QR
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="9" y="9" width="12" height="12" rx="2" stroke="#13212a" strokeWidth="2.6" />
          <rect x="27" y="9" width="12" height="12" rx="2" stroke="#13212a" strokeWidth="2.6" />
          <rect x="9" y="27" width="12" height="12" rx="2" stroke="#13212a" strokeWidth="2.6" />
          <rect x="13" y="13" width="4" height="4" fill="#13212a" />
          <rect x="31" y="13" width="4" height="4" fill="#00d2be" />
          <rect x="13" y="31" width="4" height="4" fill="#00d2be" />
          <path d="M27 28h5v5h7v6H27v-11Z" fill="#00d2be" />
        </svg>
      );

    case 'report_designer':
      // مصمم الجداول والتقارير
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="7" y="10" width="34" height="28" rx="3.5" stroke="#13212a" strokeWidth="2.6" />
          <path d="M7 18h34M18 18v20M30 18v20M7 28h34" stroke="#13212a" strokeWidth="2.2" />
          <rect x="8.5" y="11.5" width="31" height="5.5" rx="1.5" fill="#00d2be" />
          <circle cx="35.5" cy="34.5" r="7" fill="#00d2be" stroke="#071115" strokeWidth="1.4" />
          <path d="M32.8 37.2l5.4-5.4M36 31.8h2.2V34" stroke="#071115" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'settings':
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path d="M10 15h28M10 24h28M10 33h28" stroke="#13212a" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="18" cy="15" r="4" fill="#00d2be" stroke="#071115" strokeWidth="1.5" />
          <circle cx="31" cy="24" r="4" fill="#13212a" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="21" cy="33" r="4" fill="#00d2be" stroke="#071115" strokeWidth="1.5" />
        </svg>
      );

    case 'mobile_app':
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="13" y="6" width="22" height="36" rx="4.5" stroke="#13212a" strokeWidth="2.8" />
          <path d="M21 10.5h6" stroke="#13212a" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="17" y="14.5" width="14" height="19" rx="2" fill="#00d2be" fillOpacity="0.28" stroke="#00a68a" strokeWidth="1.8" />
          <circle cx="24" cy="37.5" r="2" fill="#00d2be" />
          <path d="M20.5 24h7M24 20.5v7" stroke="#071115" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
};

export const OptionsShell: React.FC<OptionsShellProps> = ({
  currentUser,
  options,
  activeId,
  activeLabelOverride,
  brandTitleOverride,
  brandLogoOverride,
  userSubtitleOverride,
  homeSummaryContent,
  headerRightExtra,
  footerTextOverride,
  totalSystemDocs,
  onSelect,
  onBack,
  fullBleed = false,
  hideHeader = false,
  useFinancialShell = true,
  disableGlassContent = false,
  onLogout,
  children,
}) => {
  const [globalSettings, setGlobalSettings] = useState(() => GlobalSystemSettingsService.getSettings());

  React.useEffect(() => {
    const unsub = GlobalSystemSettingsService.subscribe((next) => setGlobalSettings(next));
    return unsub;
  }, []);

  const isHome = activeId === 'home';
  const activeOption = options.find((o) => o.id === activeId);
  const activeLabel = activeLabelOverride || activeOption?.label || 'مساحة العمل';
  const hasSettingsOption = options.some((o) => o.id === 'settings');
  const systemTitle = brandTitleOverride?.trim() || globalSettings.companyName?.trim() || 'الصيرفة والحوالات والأرشفة';
  const systemLogo = brandLogoOverride?.trim() || globalSettings.companyLogo || '';

  const handleNavigate = (id: string) => {
    onSelect(id);
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col print:block">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
        {isHome ? (
          /* واجهة الرئيسية — شبكة البطاقات الموحدة بنفس ثيم إصدار الحوالات (فحمي وذهبي وفضي 3D) */
          <div className="options-home-canvas fin-theme f1-studio-backdrop relative flex-1 flex flex-col min-h-[100dvh] overflow-x-hidden overflow-y-auto">
            {/* Luminous horizontal studio horizon beam separating teal sky and reflective asphalt floor */}
            <div
              aria-hidden="true"
              className="f1-studio-horizon-line no-print absolute left-0 right-0 top-[42.8%] h-[3px] pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="no-print absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 80% 18% at 72% 43%, rgba(234, 239, 236, 0.28) 0%, rgba(189, 249, 242, 0.14) 36%, transparent 72%), radial-gradient(ellipse 46% 36% at 10% 20%, rgba(0, 210, 190, 0.12) 0%, transparent 66%)',
              }}
            />

            {/* الشريط العلوي داخل الرئيسية — كاربون فايبر + شريط سباق بتروناس/فضي/فولت */}
            <header className="options-home-chrome fin-dark-chrome f1-carbon-chrome no-print relative z-20 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 shrink-0 shadow-lg">
              <span aria-hidden="true" className="f1-racing-border absolute bottom-0 left-0 right-0 h-[3px] pointer-events-none" />
              <div className="flex items-center gap-3 min-w-0">
                <div className="fin-header-badge w-10 h-10 rounded-xl flex items-center justify-center shrink-0 overflow-hidden">
                  {systemLogo ? (
                    <img
                      src={systemLogo}
                      alt={systemTitle}
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <FolderArchive className="w-5 h-5 text-[#071115] stroke-[2.2]" />
                  )}
                </div>
                <div className="leading-tight min-w-0">
                  <h1 className="text-base sm:text-lg font-black text-white truncate">
                    {systemTitle}
                  </h1>
                  {(userSubtitleOverride || currentUser.branchName || currentUser.linkedCashBoxName) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#2ee6d5] mt-0.5 font-bold">
                      {userSubtitleOverride ? (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {userSubtitleOverride}
                        </span>
                      ) : (
                        <>
                          {currentUser.branchName && (
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="w-3 h-3" />
                              {currentUser.branchName}
                            </span>
                          )}
                          {currentUser.linkedCashBoxName && (
                            <span className="inline-flex items-center gap-1 text-slate-200">
                              <Wallet className="w-3 h-3 text-[#2ee6d5]" />
                              {currentUser.linkedCashBoxName}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {headerRightExtra}
                {hasSettingsOption ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('settings')}
                    title="الإعدادات والحساب"
                    className="h-9 px-3.5 rounded-lg bg-[#243947] hover:bg-[#30495a] border border-white/20 text-white flex items-center gap-2 transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d2be] cursor-pointer shadow-sm"
                  >
                    <User className="w-4 h-4 text-[#2ee6d5] shrink-0" />
                    <span className="text-xs font-bold hidden sm:inline max-w-[160px] truncate">
                      {currentUser.displayName || currentUser.username}
                    </span>
                  </button>
                ) : (
                  <div className="h-9 px-3.5 rounded-lg bg-[#091015] border border-white/15 text-white flex items-center gap-2 shrink-0">
                    <User className="w-4 h-4 text-[#2ee6d5] shrink-0" />
                    <span className="text-xs font-bold hidden sm:inline max-w-[160px] truncate">
                      {currentUser.displayName || currentUser.username}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onLogout}
                  title="تسجيل الخروج"
                  className="fin-btn-danger h-9 px-3.5 rounded-lg text-white flex items-center gap-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">تسجيل الخروج</span>
                </button>
              </div>
            </header>

            {/* المحتوى المركزي: عداد الوثائق + شبكة بطاقات الخيارات بنفس ثيم إصدار الحوالات */}
            <main className="relative z-10 flex-1 flex flex-col items-center px-4 sm:px-6 lg:px-10 xl:px-14 py-3 sm:py-4 w-full">
              <div className="my-auto w-full flex flex-col items-center space-y-3 sm:space-y-4">
                {homeSummaryContent ? (
                  homeSummaryContent
                ) : (
                  <div className="fin-total-dark rounded-2xl px-6 sm:px-9 py-2 sm:py-2.5 flex items-center gap-4 sm:gap-5 shadow-[0_14px_30px_rgba(0,0,0,0.45)]">
                    <span className="text-xs sm:text-sm md:text-base font-extrabold text-white whitespace-nowrap">
                      عدد الوثائق والمستندات المؤرشفة
                    </span>
                    <span className="w-px h-6 bg-[#00d2be]/40 shrink-0" aria-hidden="true" />
                    <span className="text-xl sm:text-2xl font-black text-[#2ee6d5] font-mono tabular-nums">
                      {totalSystemDocs}
                    </span>
                    <div className="fin-header-badge w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-[#071115] stroke-[2.3]" />
                    </div>
                  </div>
                )}

                <div
                  className={
                    options.length <= 6
                      ? 'flex flex-wrap items-stretch justify-center gap-3 sm:gap-4 w-full max-w-5xl mx-auto'
                      : 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-2.5 sm:gap-3 w-full'
                  }
                >
                  {options.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`group relative ${
                        options.length <= 6
                          ? 'w-[calc(50%-0.375rem)] sm:w-[176px] md:w-[190px] h-[clamp(112px,17dvh,144px)]'
                          : 'w-full h-[clamp(94px,16dvh,134px)]'
                      } bg-[linear-gradient(158deg,#f3f5f6_0%,#e2e6e8_34%,#cfd5d9_68%,#b9c2c8_100%)] hover:bg-[linear-gradient(158deg,#ffffff_0%,#eef2f4_34%,#dce2e6_72%,#c6cfd4_100%)] border border-[#7c8890]/55 border-t-[3.5px] border-t-[#00d2be] hover:border-t-[#42f0df] hover:border-[#00d2be] rounded-tl-[28px] rounded-br-[28px] rounded-tr-[4px] rounded-bl-[4px] shadow-[0_14px_28px_rgba(2,10,13,0.48),inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(89,98,104,0.28)] hover:shadow-[0_18px_36px_rgba(2,10,13,0.6),0_0_0_1.5px_rgba(66,240,223,0.65),0_0_18px_rgba(0,210,190,0.22)] hover:-translate-y-1 active:translate-y-0 transition-all duration-150 p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d8f236] cursor-pointer overflow-hidden`}
                    >
                      {/* Authentic tiny T-Cam acid-volt racing dot accent on hover */}
                      <span
                        aria-hidden="true"
                        className="f1-volt-dot absolute bottom-2 left-2.5 w-1.5 h-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                      />
                      {typeof item.count === 'number' && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[linear-gradient(145deg,#17343b_0%,#0b1418_100%)] text-[#42f0df] border border-[#00d2be]/55 text-[10px] font-black font-mono tabular-nums shadow-xs">
                          {item.count}
                        </span>
                      )}
                      <div className="transform transition-transform duration-150 group-hover:scale-105 [&_svg]:w-9 [&_svg]:h-9 sm:[&_svg]:w-10 sm:[&_svg]:h-10 2xl:[&_svg]:w-12 2xl:[&_svg]:h-12">
                        <TileTwoToneIcon kind={item.iconKind} />
                      </div>
                      <span className="text-xs sm:text-[13px] font-black text-[#051114] leading-tight">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </main>

            <footer className="options-home-chrome no-print relative z-10 border-t border-white/10 bg-[#050708]/80 py-2 text-center text-[11px] text-[#c2cfcc] shrink-0 flex items-center justify-center gap-2">
              <span aria-hidden="true" className="f1-volt-dot w-1.5 h-1.5 rounded-full inline-block" />
              <span>{footerTextOverride || 'منظومة الصيرفة والحوالات والأرشفة · قاعدة بيانات وصلاحيات موحدة'}</span>
            </footer>
          </div>
        ) : (
          /* عرض الصفحة الفرعية مع الشريط العلوي الموحد بنفس ثيم مرسيدس بتروناس الكامل */
          <div
            className="f1-studio-subpage-bg relative flex-1 flex flex-col min-h-[100dvh] overflow-x-hidden"
          >
            <div
              aria-hidden="true"
              className="no-print absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_75%_34%_at_75%_0%,rgba(194,207,204,0.16),transparent_60%),radial-gradient(ellipse_55%_28%_at_15%_0%,rgba(0,210,190,0.14),transparent_65%)]"
            />

            {!hideHeader && (
              <header
                className="options-home-chrome fin-dark-chrome f1-carbon-chrome no-print relative z-30 backdrop-blur-md sticky top-0 px-3 sm:px-5 py-2 shadow-lg"
              >
                <span aria-hidden="true" className="f1-racing-border absolute bottom-0 left-0 right-0 h-[3px] pointer-events-none" />
                {/* صف علوي واحد أنيق: رجوع + سطح المكتب + اسم القسم + معلومات الموظف/الفرع + إعدادات + خروج */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                    <button
                      type="button"
                      onClick={() => (onBack ? onBack() : handleNavigate('home'))}
                      title="رجوع للصفحة السابقة"
                      className="px-3 py-1.5 rounded-lg border text-white transition flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer bg-[#243947] hover:bg-[#30495a] border-white/20 shadow-sm"
                    >
                      <ArrowRight className="w-3.5 h-3.5 text-[#2ee6d5]" />
                      <span>رجوع</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('home')}
                      className="px-3 py-1.5 rounded-lg border text-white/95 hover:text-[#2ee6d5] transition flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer bg-[#243947] hover:bg-[#30495a] border-white/20 shadow-sm"
                    >
                      <Home className="w-3.5 h-3.5 text-[#2ee6d5]" />
                      <span>سطح المكتب</span>
                    </button>
                    <span className="text-white/40 select-none">/</span>
                    <span className="font-black truncate px-2.5 py-1 rounded-md bg-[#00d2be] text-[#071115] shadow-xs">
                      {activeLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {headerRightExtra}
                    <div className="hidden md:flex items-center gap-2 px-3 py-1 border text-[11px] text-white/90 rounded-lg bg-[#091015] border-white/15">
                      <User className="w-3.5 h-3.5 text-[#2ee6d5]" />
                      <span className="font-bold">{currentUser.displayName || currentUser.username}</span>
                      {userSubtitleOverride ? (
                        <span className="text-[#2ee6d5]">· {userSubtitleOverride}</span>
                      ) : (
                        <>
                          {currentUser.branchName && (
                            <span className="text-white/60">· {currentUser.branchName}</span>
                          )}
                          {currentUser.linkedCashBoxName && (
                            <span className="text-[#2ee6d5]">· {currentUser.linkedCashBoxName}</span>
                          )}
                        </>
                      )}
                    </div>

                    {hasSettingsOption && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('settings')}
                        className={`px-2.5 py-1.5 border text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer rounded-lg ${
                          activeId === 'settings'
                            ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] border-[#007673] text-[#071115] font-black shadow-xs'
                            : 'bg-[#243947] hover:bg-[#30495a] border-white/20 text-white'
                        }`}
                      >
                        <SettingsIcon className={`w-3.5 h-3.5 ${activeId === 'settings' ? 'text-[#071115]' : 'text-[#2ee6d5]'}`} />
                        <span className="hidden sm:inline">الإعدادات</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onLogout}
                      title="تسجيل الخروج"
                      className="fin-btn-danger px-2.5 py-1.5 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer rounded-lg"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">خروج</span>
                    </button>
                  </div>
                </div>
              </header>
            )}

            <main
              className={
                fullBleed
                  ? `${!hideHeader && !disableGlassContent && useFinancialShell ? 'fin-theme fin-archive-surface ' : ''}relative z-10 flex-1 flex flex-col min-h-0 w-full print:p-0`
                  : `${!hideHeader && !disableGlassContent && useFinancialShell ? 'fin-theme fin-archive-surface ' : ''}relative z-10 flex-1 flex flex-col min-h-0 w-full px-3 sm:px-5 lg:px-6 py-3 sm:py-4 print:p-0 print:max-w-none`
              }
            >
              {children}
            </main>

            {!fullBleed && !hideHeader && (
              <footer className="options-home-chrome no-print relative z-10 border-t border-white/10 bg-[#0a1217]/60 py-2.5 text-center text-[11px] text-slate-300">
                النظام الموحد للصيرفة والحوالات والأرشفة الإلكترونية
              </footer>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
