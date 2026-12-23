import React, { useEffect, useState } from 'react';
import { FolderArchive, Scan } from 'lucide-react';
import { Department, IdArchiveDocument, OrgDepartment, SystemUser } from '../types';
import { ArchiveBookView } from './ArchiveBookView';
import { EmployeeWorkspaceView } from './EmployeeWorkspaceView';
import { hasUnifiedPermission } from '../services/unifiedPermissions';

export type UnifiedArchiveMode = 'transaction' | 'book';

interface UnifiedArchiveViewProps {
  currentUser: SystemUser;
  orgDepartments?: OrgDepartment[];
  departments: Department[];
  preselectedDeptId?: string;
  initialMode?: UnifiedArchiveMode;
  onRefresh: () => void;
  onNavigateToDepartments: () => void;
  onNavigateToExplorer: () => void;
  onNavigateToSettings?: () => void;
}

export const UnifiedArchiveView: React.FC<UnifiedArchiveViewProps> = ({
  currentUser,
  orgDepartments = [],
  departments,
  preselectedDeptId,
  initialMode = 'transaction',
  onRefresh,
  onNavigateToDepartments,
  onNavigateToExplorer,
  onNavigateToSettings,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const canTransactions = isAdmin || hasUnifiedPermission(currentUser, 'archive_documents', 'view');
  const canBooks = isAdmin || hasUnifiedPermission(currentUser, 'archive_books', 'view');
  const canManageFolders = isAdmin || hasUnifiedPermission(currentUser, 'departments', 'view');

  const resolveMode = (preferred?: UnifiedArchiveMode): UnifiedArchiveMode => {
    if (preselectedDeptId && canBooks) return 'book';
    if (preferred === 'book' && canBooks) return 'book';
    if (preferred === 'transaction' && canTransactions) return 'transaction';
    return canTransactions ? 'transaction' : 'book';
  };

  const [mode, setMode] = useState<UnifiedArchiveMode>(() => resolveMode(initialMode));

  useEffect(() => {
    setMode(resolveMode(initialMode));
  }, [preselectedDeptId, initialMode, canTransactions, canBooks]);

  return (
    <div className="space-y-5 w-full max-w-[1240px] mx-auto">
      {canTransactions && canBooks && (
        <div className="bg-[#142238] border border-slate-800 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <button
              type="button"
              onClick={() => setMode('transaction')}
              className={`flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                mode === 'transaction'
                  ? 'bg-gradient-to-l from-amber-500 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20'
                  : 'bg-[#0a121e] text-slate-300 border border-slate-800 hover:text-white hover:border-slate-700'
              }`}
            >
              <Scan className="w-4 h-4" />
              <span>أخذ سكنر / أرشفة معاملة</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('book')}
              className={`flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                mode === 'book'
                  ? 'bg-gradient-to-l from-amber-500 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20'
                  : 'bg-[#0a121e] text-slate-300 border border-slate-800 hover:text-white hover:border-slate-700'
              }`}
            >
              <FolderArchive className="w-4 h-4" />
              <span>أرشفة كتاب</span>
            </button>
          </div>
        </div>
      )}

      {mode === 'transaction' && canTransactions ? (
        <EmployeeWorkspaceView
          user={currentUser}
          orgDepartments={orgDepartments}
          departments={departments}
          activeSection="scan"
          stayOnScanAfterSave={true}
          onScanSaved={(_doc: IdArchiveDocument) => {
            onRefresh();
          }}
          onSectionChange={(sec) => {
            if (sec === 'records') {
              onNavigateToExplorer();
            }
          }}
          onNavigateToSettings={onNavigateToSettings}
        />
      ) : canBooks ? (
        <ArchiveBookView
          orgDepartments={orgDepartments}
          departments={departments}
          preselectedDeptId={preselectedDeptId}
          canManageFolders={canManageFolders}
          onRefresh={onRefresh}
          onNavigateToDepartments={onNavigateToDepartments}
          onNavigateToExplorer={onNavigateToExplorer}
          onNavigateToSettings={onNavigateToSettings}
        />
      ) : null}
    </div>
  );
};
