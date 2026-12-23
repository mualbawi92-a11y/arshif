import { AuthSessionUser } from '../components/web/LoginScreen';
import { SectionActionKey, SystemUser } from '../../../types';
import { AuthArchiveService } from '../../../services/authArchive';
import { hasUnifiedPermission } from '../../../services/unifiedPermissions';

/**
 * فحص صلاحية المستخدم للوصول إلى أوبشن أو شاشة أو إجراء محدد في النظام الموحد
 */
export function canUserDoAction(
  user: AuthSessionUser | null,
  screenKey: string,
  action: SectionActionKey = 'view',
  archiveUser?: SystemUser | null
): boolean {
  const activeArchiveUser = archiveUser || AuthArchiveService.getCurrentUser();

  if (activeArchiveUser) {
    return hasUnifiedPermission(activeArchiveUser, screenKey, action);
  }

  return canUserAccessScreen(user, screenKey, archiveUser);
}

export function canUserAccessScreen(
  user: AuthSessionUser | null,
  screenKey: string,
  archiveUser?: SystemUser | null
): boolean {
  const activeArchiveUser = archiveUser || AuthArchiveService.getCurrentUser();

  if (activeArchiveUser) {
    return hasUnifiedPermission(activeArchiveUser, screenKey, 'view');
  }

  // محاولة استرجاع جلسة المستخدم من التخزين المحلي في حال عدم تمريرها
  if (!user) {
    try {
      const saved = localStorage.getItem('smart_ledger_current_auth_user');
      if (saved) {
        user = JSON.parse(saved);
      }
    } catch {
      // ignore
    }
  }

  if (!user) {
    return true;
  }

  const role = (user.userType || '').trim().toLowerCase();
  const username = (user.username || '').toLowerCase().trim();
  if (
    !role ||
    role === 'مدير' ||
    role === 'مدير فرع' ||
    role.includes('مدير') ||
    role.includes('ادارة') ||
    role.includes('إدارة') ||
    role === 'admin' ||
    username === 'admin'
  ) {
    return true;
  }

  const isSuperAdminScreen = screenKey === 'users' || screenKey === 'settings';
  return !isSuperAdminScreen;
}
