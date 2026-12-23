import React, { useState } from 'react';
import {
  Building2,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  AlertCircle,
  Folder,
  FolderPlus,
  CornerDownLeft,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Department, OrgDepartment, SystemUser } from '../types';
import { ArchiveStorage } from '../services/storage';
import { hasUnifiedPermission } from '../services/unifiedPermissions';
import {
  flattenDepartmentsTree,
  getChildDepartments,
  getDescendantDeptIds,
  getOrgDepartmentIdForFolder,
} from '../utils/departmentTree';

interface DepartmentsManagerProps {
  currentUser?: SystemUser;
  orgDepartments: OrgDepartment[];
  departments: Department[];
  onRefresh: () => void;
}

export const DepartmentsManager: React.FC<DepartmentsManagerProps> = ({
  currentUser,
  orgDepartments,
  departments,
  onRefresh,
}) => {
  const canCreate = !currentUser || hasUnifiedPermission(currentUser, 'departments', 'create');
  const canEdit = !currentUser || hasUnifiedPermission(currentUser, 'departments', 'edit');
  const canDelete = !currentUser || hasUnifiedPermission(currentUser, 'departments', 'delete');
  // --- 1. إنشاء وإدارة الأقسام (كيانات تنظيمية مستقلة وليست مجلدات) ---
  const [newOrgDeptName, setNewOrgDeptName] = useState('');
  const [isCreatingOrgDept, setIsCreatingOrgDept] = useState(false);
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [editingOrgName, setEditingOrgName] = useState('');
  const [confirmDeleteOrgId, setConfirmDeleteOrgId] = useState<string | null>(null);
  const [orgError, setOrgError] = useState('');

  // تتبع الأقسام المطوية فقط (الافتراضي: كل الأقسام مفتوحة ومنظمة بوضوح)
  const [collapsedOrgIds, setCollapsedOrgIds] = useState<Record<string, boolean>>({});

  // --- 2. إضافة مجلد مباشرة داخل أي قسم ---
  const [addingFolderOrgId, setAddingFolderOrgId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  // --- 3. تعديل وحذف وإضافة مجلد فرعي داخل أي مجلد ---
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [addingSubForId, setAddingSubForId] = useState<string | null>(null);
  const [subFolderName, setSubFolderName] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [folderError, setFolderError] = useState('');
  const [assigningOrgByFolderId, setAssigningOrgByFolderId] = useState<Record<string, string>>({});

  const validOrgIds = new Set(orgDepartments.map((o) => o.id));

  const unassignedFolders = departments.filter((d) => {
    const oid = getOrgDepartmentIdForFolder(d, departments);
    return !oid || !validOrgIds.has(oid);
  });

  const hasDuplicateFolderInLevel = (
    name: string,
    parentId: string | null,
    orgId: string | null
  ) => {
    const normalized = name.trim().toLowerCase();
    return departments.some((d) => {
      const dOrg = getOrgDepartmentIdForFolder(d, departments);
      return (
        (d.parentId || null) === (parentId || null) &&
        (dOrg || null) === (orgId || null) &&
        d.name.trim().toLowerCase() === normalized
      );
    });
  };

  const toggleOrgCollapse = (orgId: string) => {
    setCollapsedOrgIds((prev) => ({ ...prev, [orgId]: !prev[orgId] }));
  };

  // 1. إنشاء قسم جديد
  const handleAddOrgDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) {
      setOrgError('ليس لديك صلاحية إنشاء أقسام جديدة.');
      return;
    }
    setOrgError('');
    const trimmed = newOrgDeptName.trim();
    if (!trimmed) {
      setOrgError('يرجى إدخال اسم القسم أولاً.');
      return;
    }
    if (orgDepartments.some((o) => o.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setOrgError('يوجد قسم بهذا الاسم مسبقاً.');
      return;
    }

    setIsCreatingOrgDept(true);
    try {
      const created = await ArchiveStorage.addOrgDepartment(trimmed);
      setNewOrgDeptName('');
      // فتح نموذج إضافة أول مجلد داخل القسم الجديد مباشرة لتسريع العمل
      setCollapsedOrgIds((prev) => ({ ...prev, [created.id]: false }));
      setAddingFolderOrgId(created.id);
      setNewFolderName('');
      setFolderError('');
      onRefresh();
    } catch (err: any) {
      setOrgError(err?.message || 'تعذر إنشاء القسم');
    } finally {
      setIsCreatingOrgDept(false);
    }
  };

  // 2. تعديل اسم قسم
  const handleSaveOrgEdit = async (id: string) => {
    if (!canEdit) {
      setOrgError('ليس لديك صلاحية تعديل أسماء الأقسام.');
      return;
    }
    const trimmed = editingOrgName.trim();
    if (!trimmed) return;
    setOrgError('');
    try {
      await ArchiveStorage.updateOrgDepartment(id, trimmed);
      setEditingOrgId(null);
      setEditingOrgName('');
      onRefresh();
    } catch (err: any) {
      setOrgError(err?.message || 'تعذر تعديل اسم القسم');
    }
  };

  // 3. حذف قسم (والمجلدات التابعة له)
  const handleConfirmDeleteOrg = async (id: string) => {
    if (!canDelete) {
      setOrgError('ليس لديك صلاحية حذف الأقسام.');
      return;
    }
    setOrgError('');
    try {
      await ArchiveStorage.deleteOrgDepartment(id);
      setConfirmDeleteOrgId(null);
      if (addingFolderOrgId === id) {
        setAddingFolderOrgId(null);
      }
      onRefresh();
    } catch (err: any) {
      setOrgError(err?.message || 'تعذر حذف القسم');
    }
  };

  // 4. إنشاء مجلد رئيسي داخل قسم محدد
  const handleAddFolderToOrg = async (e: React.FormEvent, orgId: string) => {
    e.preventDefault();
    if (!canCreate) {
      setFolderError('ليس لديك صلاحية إنشاء المجلدات.');
      return;
    }
    setFolderError('');

    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setFolderError('يرجى إدخال اسم المجلد.');
      return;
    }

    if (hasDuplicateFolderInLevel(trimmed, null, orgId)) {
      setFolderError('يوجد مجلد بنفس الاسم داخل هذا القسم مسبقاً.');
      return;
    }

    setIsCreatingFolder(true);
    try {
      await ArchiveStorage.addDepartment(trimmed, null, 'books', orgId);
      setNewFolderName('');
      setAddingFolderOrgId(null);
      onRefresh();
    } catch (err: any) {
      setFolderError(err?.message || 'تعذر إنشاء المجلد');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  // 5. إنشاء مجلد فرعي مباشر تحت مجلد داخل القسم
  const handleSaveInlineSubFolder = async (parentDept: Department) => {
    if (!canCreate) {
      setFolderError('ليس لديك صلاحية إنشاء المجلدات الفرعية.');
      return;
    }
    setFolderError('');
    const trimmed = subFolderName.trim();
    if (!trimmed) {
      setFolderError('يرجى إدخال اسم المجلد الفرعي.');
      return;
    }

    const parentOrgId = getOrgDepartmentIdForFolder(parentDept, departments);

    if (hasDuplicateFolderInLevel(trimmed, parentDept.id, parentOrgId)) {
      setFolderError('هذا المجلد الفرعي موجود مسبقاً داخل نفس المجلد.');
      return;
    }

    try {
      await ArchiveStorage.addDepartment(trimmed, parentDept.id, 'books', parentOrgId);
      setSubFolderName('');
      setAddingSubForId(null);
      onRefresh();
    } catch (err: any) {
      setFolderError(err?.message || 'تعذر إضافة المجلد الفرعي');
    }
  };

  // 6. تعديل اسم مجلد
  const handleSaveFolderEdit = async (id: string) => {
    if (!canEdit) {
      setFolderError('ليس لديك صلاحية تعديل أسماء المجلدات.');
      return;
    }
    const trimmed = editingFolderName.trim();
    if (!trimmed) return;
    setFolderError('');
    try {
      await ArchiveStorage.updateDepartment(id, trimmed);
      setEditingFolderId(null);
      setEditingFolderName('');
      onRefresh();
    } catch (err: any) {
      setFolderError(err?.message || 'تعذر تعديل اسم المجلد');
    }
  };

  // 7. حذف مجلد
  const handleConfirmDeleteFolder = async (id: string) => {
    if (!canDelete) {
      setFolderError('ليس لديك صلاحية حذف المجلدات.');
      return;
    }
    setFolderError('');
    try {
      await ArchiveStorage.deleteDepartment(id);
      setConfirmDeleteFolderId(null);
      onRefresh();
    } catch (err: any) {
      setFolderError(err?.message || 'تعذر حذف المجلد');
    }
  };

  // 8. ربط مجلد سابق بقسم
  const handleAssignFolderToOrg = async (folder: Department, targetOrgId: string) => {
    if (!canEdit) {
      setFolderError('ليس لديك صلاحية نقل أو ربط المجلدات.');
      return;
    }
    if (!targetOrgId) return;
    setFolderError('');
    try {
      await ArchiveStorage.updateDepartment(folder.id, folder.name, targetOrgId);
      onRefresh();
    } catch (err: any) {
      setFolderError(err?.message || 'تعذر ربط المجلد بالقسم');
    }
  };

  const renderFolderRow = (
    dept: Department,
    depth: number,
    scopeList: Department[]
  ) => {
    const directChildrenCount = getChildDepartments(dept.id, scopeList).length;
    const isAddingSub = addingSubForId === dept.id;
    const rowIndentClass =
      depth === 0 ? 'pr-4' : depth === 1 ? 'pr-10' : depth === 2 ? 'pr-16' : 'pr-20';
    const subFormIndentClass =
      depth === 0 ? 'pr-10' : depth === 1 ? 'pr-16' : 'pr-20';

    return (
      <div key={dept.id} className="transition hover:bg-slate-800/30">
        <div className={`py-3 pl-4 flex items-center justify-between gap-3 ${rowIndentClass}`}>
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            {depth > 0 && <CornerDownLeft className="w-4 h-4 text-slate-500 shrink-0" />}

            <Folder
              className={`w-4 h-4 shrink-0 ${
                depth === 0
                  ? 'text-amber-400 fill-amber-400/20'
                  : 'text-amber-300/90'
              }`}
            />

            {editingFolderId === dept.id ? (
              <input
                type="text"
                autoFocus
                value={editingFolderName}
                onChange={(e) => setEditingFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSaveFolderEdit(dept.id);
                  if (e.key === 'Escape') setEditingFolderId(null);
                }}
                className="flex-1 px-3 py-1 rounded-lg bg-[#0a121e] border border-amber-500 text-xs text-white focus:outline-none"
              />
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`text-xs font-bold truncate ${
                    depth === 0 ? 'text-white' : 'text-slate-200'
                  }`}
                >
                  {dept.name}
                </span>
                {directChildrenCount > 0 && (
                  <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                    ({directChildrenCount} فرعي)
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {editingFolderId === dept.id ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleSaveFolderEdit(dept.id)}
                  className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition"
                  title="حفظ التعديل"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingFolderId(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                  title="إلغاء التعديل"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isAddingSub) {
                        setAddingSubForId(null);
                        setSubFolderName('');
                      } else {
                        setAddingSubForId(dept.id);
                        setSubFolderName('');
                        setFolderError('');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 ${
                      isAddingSub
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 hover:bg-amber-500/20 text-amber-300 border border-slate-700 hover:border-amber-500/40'
                    }`}
                    title="إضافة مجلد فرعي داخل هذا المجلد"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">مجلد فرعي</span>
                  </button>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFolderId(dept.id);
                      setEditingFolderName(dept.name);
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                    title="تعديل اسم المجلد"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                )}

                {canDelete && (confirmDeleteFolderId === dept.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleConfirmDeleteFolder(dept.id)}
                      className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                      title={
                        getDescendantDeptIds(dept.id, departments).length > 1
                          ? 'سيتم حذف المجلد والمجلدات الفرعية التابعة له'
                          : 'تأكيد الحذف'
                      }
                    >
                      تأكيد
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFolderId(null)}
                      className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px]"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFolderId(dept.id)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                    title="حذف المجلد"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {isAddingSub && (
          <div className={`pb-3.5 pl-4 flex items-center gap-2 ${subFormIndentClass}`}>
            <input
              type="text"
              autoFocus
              value={subFolderName}
              onChange={(e) => setSubFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveInlineSubFolder(dept);
                } else if (e.key === 'Escape') {
                  setAddingSubForId(null);
                  setSubFolderName('');
                }
              }}
              placeholder={`اكتب اسم المجلد الفرعي داخل "${dept.name}"...`}
              className="flex-1 px-3 py-2 rounded-lg bg-[#0a121e] border border-amber-500/60 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => void handleSaveInlineSubFolder(dept)}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition whitespace-nowrap"
            >
              حفظ الفرعي
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingSubForId(null);
                setSubFolderName('');
              }}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="إلغاء"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 w-full max-w-[1220px] mx-auto text-right">
      {/* شريط العنوان + نموذج إنشاء قسم جديد */}
      <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-400" />
              <span>إدارة الأقسام والمجلدات</span>
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-[#0a121e] border border-slate-700 text-amber-300 font-bold tabular-nums">
              {orgDepartments.length} قسم
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#0a121e] border border-slate-700 text-slate-300 font-bold tabular-nums">
              {departments.length} مجلد
            </span>
          </div>
        </div>

        {canCreate && (
          <form
            onSubmit={handleAddOrgDepartment}
            className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="flex-1 relative">
              <Building2 className="w-4 h-4 text-amber-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={newOrgDeptName}
                onChange={(e) => setNewOrgDeptName(e.target.value)}
                placeholder="اكتب اسم القسم الجديد (مثال: القسم المالي، الموارد البشرية، القسم القانوني...)"
                className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={isCreatingOrgDept}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap shadow"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء قسم جديد</span>
            </button>
          </form>
        )}

        {(orgError || folderError) && (
          <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{orgError || folderError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOrgError('');
                setFolderError('');
              }}
              className="text-rose-300 hover:text-white font-bold"
            >
              إغلاق
            </button>
          </div>
        )}
      </div>

      {/* قائمة الأقسام المنظمة: كل قسم بطاقة مستقلة مع زر إضافة مجلد وشجرة مجلداته */}
      {orgDepartments.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#142238] border border-slate-800 text-center space-y-2.5">
          <Building2 className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">لا توجد أقسام مضافة في النظام بعد</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            اكتب اسم القسم الأول في الشريط بالأعلى واضغط <strong>«إنشاء قسم جديد»</strong>، ثم ستتمكن فوراً من إضافة المجلدات الخاصة بكل قسم.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orgDepartments.map((org, idx) => {
            const orgFolders = departments.filter(
              (d) => getOrgDepartmentIdForFolder(d, departments) === org.id
            );
            const flattenedFolders = flattenDepartmentsTree(orgFolders);

            const isCollapsed = Boolean(collapsedOrgIds[org.id]);
            const isAddingHere = addingFolderOrgId === org.id;

            return (
              <div
                key={org.id}
                className="rounded-2xl bg-[#142238] border border-slate-800 overflow-hidden shadow-xl"
              >
                {/* رأس بطاقة القسم */}
                <div className="p-4 bg-[#0e192a] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>

                    {editingOrgId === org.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingOrgName}
                        onChange={(e) => setEditingOrgName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSaveOrgEdit(org.id);
                          if (e.key === 'Escape') setEditingOrgId(null);
                        }}
                        className="flex-1 max-w-sm px-3 py-1.5 rounded-lg bg-[#0a121e] border border-amber-500 text-xs text-white focus:outline-none"
                      />
                    ) : (
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono font-bold text-amber-400/80">
                            #{idx + 1}
                          </span>
                          <h3 className="text-sm font-extrabold text-white truncate">
                            {org.name}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            <span>
                              {orgFolders.length === 0
                                ? 'لا توجد مجلدات بعد'
                                : orgFolders.length === 1
                                ? 'مجلد واحد'
                                : `${orgFolders.length} مجلد`}
                            </span>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* أزرار القسم */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {editingOrgId === org.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleSaveOrgEdit(org.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>حفظ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOrgId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                        >
                          إلغاء
                        </button>
                      </>
                    ) : (
                      <>
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              setCollapsedOrgIds((prev) => ({ ...prev, [org.id]: false }));
                              if (isAddingHere) {
                                setAddingFolderOrgId(null);
                                setNewFolderName('');
                              } else {
                                setAddingFolderOrgId(org.id);
                                setNewFolderName('');
                                setFolderError('');
                              }
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-sm ${
                              isAddingHere
                                ? 'bg-slate-800 text-amber-300 border border-amber-500/50'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            }`}
                          >
                            <FolderPlus className="w-4 h-4" />
                            <span>{isAddingHere ? 'إغلاق الإضافة' : 'إضافة مجلد لهذا القسم'}</span>
                          </button>
                        )}

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOrgId(org.id);
                              setEditingOrgName(org.name);
                            }}
                            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                            title="تعديل اسم القسم"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}

                        {canDelete && (confirmDeleteOrgId === org.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleConfirmDeleteOrg(org.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                              title={
                                orgFolders.length > 0
                                  ? `سيتم حذف القسم مع (${orgFolders.length}) مجلد تابع له`
                                  : 'تأكيد الحذف'
                              }
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOrgId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOrgId(org.id)}
                            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                            title="حذف القسم"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => toggleOrgCollapse(org.id)}
                          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                          title={isCollapsed ? 'إظهار مجلدات القسم' : 'طي القسم'}
                        >
                          {isCollapsed ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronUp className="w-4 h-4" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* محتوى القسم: نموذج إضافة مجلد + شجرة المجلدات التابعة له */}
                {!isCollapsed && (
                  <div>
                    {isAddingHere && (
                      <form
                        onSubmit={(e) => void handleAddFolderToOrg(e, org.id)}
                        className="p-4 bg-[#101c2e] border-b border-amber-500/30 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                            <FolderPlus className="w-4 h-4" />
                            <span>إضافة مجلد جديد داخل «{org.name}»:</span>
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            autoFocus
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                            placeholder={`اسم المجلد الجديد داخل "${org.name}" (مثال: الصادر، الوارد، الحوالات، المسافرين...)`}
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={isCreatingFolder}
                              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs transition whitespace-nowrap"
                            >
                              {isCreatingFolder ? 'جاري الحفظ...' : 'حفظ المجلد'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAddingFolderOrgId(null);
                                setNewFolderName('');
                              }}
                              className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    {orgFolders.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                        <span>لا توجد مجلدات داخل هذا القسم حالياً.</span>
                        {!isAddingHere && canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddingFolderOrgId(org.id);
                              setNewFolderName('');
                              setFolderError('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500/20 border border-slate-700 hover:border-amber-500/40 text-amber-300 font-bold text-[11px] transition inline-flex items-center gap-1"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            <span>أضف أول مجلد الآن</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800/80">
                        {flattenedFolders.map(({ dept, depth }) =>
                          renderFolderRow(dept, depth, orgFolders)
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* قسم احتياطي للمجلدات السابقة غير المرتبطة بقسم بعد (يظهر فقط عند وجودها) */}
      {unassignedFolders.length > 0 && (
        <div className="rounded-2xl bg-[#142238] border border-amber-500/35 overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 bg-[#0e192a] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-amber-300 flex items-center gap-2">
                <Folder className="w-4 h-4" />
                <span>مجلدات سابقة غير مربوطة بقسم بعد ({unassignedFolders.length})</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                يمكنك نقل أي مجلد سابق إلى أحد الأقسام ليظهر ضمن تبويبه في السجل.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-800/80">
            {flattenDepartmentsTree(unassignedFolders).map(({ dept, depth }) => {
              const selectedTargetOrg =
                assigningOrgByFolderId[dept.id] ?? orgDepartments[0]?.id ?? '';
              return (
                <div
                  key={dept.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-800/30"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Folder className="w-4 h-4 shrink-0 text-amber-400" />
                    <span className="text-xs font-bold text-white truncate">
                      {depth > 0 ? `${'— '.repeat(depth)}↳ ${dept.name}` : dept.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {canEdit && orgDepartments.length > 0 && depth === 0 && (
                      <>
                        <select
                          value={selectedTargetOrg}
                          onChange={(e) =>
                            setAssigningOrgByFolderId((prev) => ({
                              ...prev,
                              [dept.id]: e.target.value,
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                        >
                          {orgDepartments.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleAssignFolderToOrg(dept, selectedTargetOrg)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] transition"
                        >
                          نقل للقسم
                        </button>
                      </>
                    )}

                    {canDelete && (confirmDeleteFolderId === dept.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleConfirmDeleteFolder(dept.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                        >
                          تأكيد
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFolderId(null)}
                          className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px]"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolderId(dept.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                        title="حذف المجلد"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
