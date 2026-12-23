import { SectionActionKey, SectionActionPerms, SystemUser } from '../types';

export type UnifiedSectionGroup = 'exchange' | 'archive' | 'system';

export interface UnifiedSectionDef {
  id: string;
  label: string;
  group: UnifiedSectionGroup;
  description: string;
  supportedActions: SectionActionKey[];
}

export const UNIFIED_PERMISSION_SECTIONS: UnifiedSectionDef[] = [
  // Exchange & Transfers Sections
  {
    id: 'issue_transfer',
    label: 'إصدار الحوالات',
    group: 'exchange',
    description: 'إصدار الحوالات المالية وإرفاق مستندات المرسل',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'payout_transfer',
    label: 'تسليم الحوالات النقدية',
    group: 'exchange',
    description: 'تسليم وصرف الحوالات النقدية وأرشفة هوية المستلم',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'transfers',
    label: 'الحوالات',
    group: 'exchange',
    description: 'سجل الحوالات والاستعلام والمتابعة',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'deposit_withdrawal',
    label: 'سحب وإيداع',
    group: 'exchange',
    description: 'عمليات القبض والصرف وسندات السحب والإيداع',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'exchange',
    label: 'الصرافة',
    group: 'exchange',
    description: 'بيع وشراء العملات الأجنبية وأسعار الصرف',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'double_entry',
    label: 'قيد مزدوج',
    group: 'exchange',
    description: 'القيود المحاسبية المركبة واليومية',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'fund_transfer',
    label: 'مناقلة الصناديق',
    group: 'exchange',
    description: 'المناقلات والتحويلات الداخلية بين الصناديق والخزائن',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'statement',
    label: 'كشف حساب',
    group: 'exchange',
    description: 'كشوفات الحسابات والحركات التفصيلية',
    supportedActions: ['view', 'print'],
  },
  {
    id: 'temporary_accounts',
    label: 'الحسابات المؤقتة',
    group: 'exchange',
    description: 'تسوية ومراقبة الحسابات المؤقتة والمعلقة',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'accounts',
    label: 'الحسابات والصناديق',
    group: 'exchange',
    description: 'إدارة الصناديق الرئيسية والفرعية والخزائن',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'trial_balance',
    label: 'الحسابات والعمولات',
    group: 'exchange',
    description: 'أرصدة الحسابات وميزان المراجعة والمطابقات',
    supportedActions: ['view', 'print'],
  },
  {
    id: 'clients_directory',
    label: 'العملاء',
    group: 'exchange',
    description: 'دليل العملاء وأرصدتهم ووثائقهم المرتبطة',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'commissions_expenses',
    label: 'العمولات والمصاريف',
    group: 'exchange',
    description: 'حسابات العمولات والإيرادات والمصروفات التشغيلية',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'bank_accounts',
    label: 'الوكلاء',
    group: 'exchange',
    description: 'شبكة الوكلاء والمكاتب والمصارف المعتمدة',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'report_designer',
    label: 'مصمم الجداول والتقارير',
    group: 'exchange',
    description: 'تصميم الجداول والكشوفات والتقارير المطبوعة وتصدير PDF وExcel',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'rate_display',
    label: 'نشرة الأسعار (كامل الصلاحية)',
    group: 'exchange',
    description: 'صلاحية شاملة لجميع أقسام وشاشات نشرة الأسعار',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'rate_screen',
    label: 'شاشة عرض الأسعار (TV)',
    group: 'exchange',
    description: 'فتح ومعاينة شاشة عرض أسعار الصرف والعملات المباشرة',
    supportedActions: ['view', 'print'],
  },
  {
    id: 'rate_usd',
    label: 'سعر صرف الدولار (النشرة)',
    group: 'exchange',
    description: 'تحديث سعر الدولار الأساسي والمركزي على شاشة النشرة',
    supportedActions: ['view', 'edit'],
  },
  {
    id: 'rate_currencies',
    label: 'أسعار العملات (النشرة)',
    group: 'exchange',
    description: 'تعديل وإظهار وترتيب أسعار العملات الأجنبية والذهب في النشرة',
    supportedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    id: 'rate_ads',
    label: 'إعلانات الشاشة (TV)',
    group: 'exchange',
    description: 'إدارة وتشغيل الإعلانات التجارية كاملة الشاشة على التلفزيون',
    supportedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    id: 'rate_logs',
    label: 'سجل تعديلات الأسعار',
    group: 'exchange',
    description: 'مراجعة سجل التعديلات السعرية على شاشة النشرة',
    supportedActions: ['view', 'print'],
  },
  {
    id: 'rate_links',
    label: 'روابط العرض و QR',
    group: 'exchange',
    description: 'نسخ روابط شاشات العرض ورموز QR وتصدير تطبيق التلفزيون',
    supportedActions: ['view', 'print'],
  },

  // Archive Sections
  {
    id: 'archive_documents',
    label: 'الأرشفة',
    group: 'archive',
    description: 'مسح وأرشفة الهويات والجوازات والمستندات عبر السكنر و Regula',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'archive_books',
    label: 'أرشفة الكتب الرسمية',
    group: 'archive',
    description: 'إدخال وفهرسة الكتب الرسمية وقراءتها بالذكاء الاصطناعي',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },
  {
    id: 'explorer',
    label: 'البحث في الأرشيف',
    group: 'archive',
    description: 'تصفح الأرشيف المركزي والمستندات والكتب والبحث الشامل',
    supportedActions: ['view', 'edit', 'delete', 'print'],
  },
  {
    id: 'departments',
    label: 'الأقسام والمجلدات',
    group: 'archive',
    description: 'هيكلة الأقسام التنظيمية والمجلدات والأضابير',
    supportedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    id: 'template',
    label: 'إنشاء كتاب رسمي',
    group: 'archive',
    description: 'توليد وطباعة الكتب الصادرة على القالب الرسمي',
    supportedActions: ['view', 'create', 'edit', 'delete', 'print'],
  },

  // System Administration Sections
  {
    id: 'users',
    label: 'المستخدمون والصلاحيات',
    group: 'system',
    description: 'إدارة حسابات الموظفين والمصفوفة الموحدة للصلاحيات',
    supportedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    id: 'settings',
    label: 'الإعدادات العامة للنظام',
    group: 'system',
    description: 'إعدادات الدومين والشبكة و SSL والفروع والأجهزة والصيرفة والنسخ',
    supportedActions: ['view', 'edit', 'print'],
  },
  {
    id: 'audit_logs',
    label: 'سجل التدقيق والرقابة',
    group: 'system',
    description: 'مراقبة حركات المستخدمين والتعديلات والعمليات الحساسة',
    supportedActions: ['view', 'print'],
  },
];

export const EMPTY_SECTION_PERMS: SectionActionPerms = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  print: false,
};

export const FULL_SECTION_PERMS: SectionActionPerms = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  print: true,
};

export function buildPresetSectionPermissions(
  preset: 'full' | 'exchange_only' | 'archive_only' | 'view_only' | 'none'
): Record<string, SectionActionPerms> {
  const result: Record<string, SectionActionPerms> = {};
  for (const sec of UNIFIED_PERMISSION_SECTIONS) {
    const canSupport = (act: SectionActionKey) => sec.supportedActions.includes(act);
    if (preset === 'none') {
      result[sec.id] = { ...EMPTY_SECTION_PERMS };
    } else if (preset === 'full') {
      result[sec.id] = {
        view: canSupport('view'),
        create: canSupport('create'),
        edit: canSupport('edit'),
        delete: canSupport('delete'),
        print: canSupport('print'),
      };
    } else if (preset === 'view_only') {
      result[sec.id] = {
        view: sec.group !== 'system' && canSupport('view'),
        create: false,
        edit: false,
        delete: false,
        print: sec.group !== 'system' && canSupport('print'),
      };
    } else if (preset === 'exchange_only') {
      const match = sec.group === 'exchange';
      result[sec.id] = {
        view: match && canSupport('view'),
        create: match && canSupport('create'),
        edit: match && canSupport('edit'),
        delete: false,
        print: match && canSupport('print'),
      };
    } else if (preset === 'archive_only') {
      const match = sec.group === 'archive';
      result[sec.id] = {
        view: match && canSupport('view'),
        create: match && canSupport('create'),
        edit: match && canSupport('edit'),
        delete: false,
        print: match && canSupport('print'),
      };
    }
  }
  return result;
}

export function deriveSectionPermissionsFromUser(
  user: SystemUser | null | undefined
): Record<string, SectionActionPerms> {
  if (!user) return buildPresetSectionPermissions('none');
  if (user.role === 'admin' || user.username === 'admin') {
    return buildPresetSectionPermissions('full');
  }
  if (user.permissions?.sectionPermissions) {
    const out: Record<string, SectionActionPerms> = {};
    for (const sec of UNIFIED_PERMISSION_SECTIONS) {
      const raw = user.permissions.sectionPermissions[sec.id];
      out[sec.id] = raw ? { ...raw } : { ...EMPTY_SECTION_PERMS };
    }
    return out;
  }

  // Fallback mapping from legacy permissions
  const perms = user.permissions;
  const out = buildPresetSectionPermissions('none');
  const legacyScreens = Array.isArray(perms?.ledgerScreens) ? perms.ledgerScreens : [];
  for (const sec of UNIFIED_PERMISSION_SECTIONS) {
    if (sec.group === 'exchange') {
      const enabled =
        Boolean(perms?.canAccessSmartLedger) &&
        (legacyScreens.length === 0 || legacyScreens.includes(sec.id));
      out[sec.id] = {
        view: enabled,
        create: enabled,
        edit: enabled,
        delete: false,
        print: enabled,
      };
    }
  }
  if (perms?.canArchiveDocuments || perms?.canViewSensitiveDocs) {
    out.archive_documents = {
      view: true,
      create: Boolean(perms?.canScan),
      edit: Boolean(perms?.canScan),
      delete: Boolean(perms?.canDeleteSensitiveDocs),
      print: true,
    };
  }
  if (perms?.canArchiveBooks) {
    out.archive_books = {
      view: true,
      create: true,
      edit: true,
      delete: Boolean(perms?.canDeleteSensitiveDocs),
      print: true,
    };
  }
  if (perms?.canSearchSharedArchive || perms?.canArchiveDocuments || perms?.canArchiveBooks) {
    out.explorer = {
      view: true,
      create: false,
      edit: Boolean(perms?.canArchiveBooks),
      delete: Boolean(perms?.canDeleteSensitiveDocs),
      print: true,
    };
  }
  if (perms?.canManageArchiveFolders) {
    out.departments = { view: true, create: true, edit: true, delete: true, print: false };
  }
  if (perms?.canViewAuditLogs) {
    out.audit_logs = { view: true, create: false, edit: false, delete: false, print: true };
  }
  return out;
}

export function hasUnifiedPermission(
  user: SystemUser | null | undefined,
  sectionId: string,
  action: SectionActionKey = 'view'
): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'admin' || user.username === 'admin') return true;

  // Special combined/hub routes
  if (sectionId === 'archive') {
    return (
      hasUnifiedPermission(user, 'archive_documents', action) ||
      hasUnifiedPermission(user, 'archive_books', action)
    );
  }
  if (sectionId === 'users_archive') {
    return hasUnifiedPermission(user, 'users', action);
  }

  const sp = user.permissions?.sectionPermissions;
  if (sp && sp[sectionId]) {
    return Boolean(sp[sectionId][action]);
  }
  if (sectionId.startsWith('rate_') && sectionId !== 'rate_display' && sp && sp.rate_display) {
    return Boolean(sp.rate_display[action]);
  }

  const derived = deriveSectionPermissionsFromUser(user);
  return Boolean(derived[sectionId]?.[action]);
}

export function hasAnyExchangePermission(user: SystemUser | null | undefined): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'admin' || user.username === 'admin') return true;
  return UNIFIED_PERMISSION_SECTIONS.some(
    (sec) => sec.group === 'exchange' && hasUnifiedPermission(user, sec.id, 'view')
  );
}

export function hasAnyArchivePermission(user: SystemUser | null | undefined): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'admin' || user.username === 'admin') return true;
  return UNIFIED_PERMISSION_SECTIONS.some(
    (sec) => sec.group === 'archive' && hasUnifiedPermission(user, sec.id, 'view')
  );
}
