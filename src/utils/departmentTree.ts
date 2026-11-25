import { Department, FolderSection, OrgDepartment } from '../types';

export interface FlattenedDepartment {
  dept: Department;
  depth: number;
  fullPath: string;
}

export interface OrgDepartmentFolderGroup {
  orgDept: OrgDepartment | null;
  folders: FlattenedDepartment[];
}

const LEGACY_TRANSACTION_IDS = new Set(['transfers', 'travelers']);
const LEGACY_TRANSACTION_NAMES = new Set(['الحوالات', 'المسافرين']);

/**
 * Resolves whether a folder belongs to 'books' (سجل الكتب) or 'transactions' (سجل المعاملات),
 * inheriting from ancestors when nested and preserving legacy defaults.
 */
export function getDepartmentSection(
  dept: Department,
  allDepartments: Department[]
): FolderSection {
  if (dept.section === 'books' || dept.section === 'transactions') {
    return dept.section;
  }

  const chain = getDepartmentPath(dept.id, allDepartments);
  for (const node of chain) {
    if (node.section === 'books' || node.section === 'transactions') {
      return node.section;
    }
    if (
      LEGACY_TRANSACTION_IDS.has(node.id) ||
      LEGACY_TRANSACTION_NAMES.has(String(node.name || '').trim())
    ) {
      return 'transactions';
    }
  }

  return 'books';
}

export function filterDepartmentsBySection(
  departments: Department[],
  section: FolderSection
): Department[] {
  return departments.filter((d) => getDepartmentSection(d, departments) === section);
}

/**
 * Returns the direct children of a given parentId (null/undefined for root departments)
 */
export function getChildDepartments(
  parentId: string | null | undefined,
  departments: Department[]
): Department[] {
  const normalizedTarget = parentId || null;
  const validIds = new Set(departments.map((d) => d.id));
  return departments.filter((d) => {
    const p = d.parentId && validIds.has(d.parentId) ? d.parentId : null;
    return p === normalizedTarget;
  });
}

/**
 * Returns the ancestor chain from root down to deptId
 */
export function getDepartmentPath(
  deptId: string,
  departments: Department[]
): Department[] {
  const byId = new Map(departments.map((d) => [d.id, d]));
  const chain: Department[] = [];
  const visited = new Set<string>();

  let current = byId.get(deptId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return chain;
}

/**
 * Returns readable full path name like: "البنك المركزي / صادر البنك المركزي"
 */
export function getDepartmentFullPathName(
  deptId: string,
  departments: Department[],
  separator = ' / '
): string {
  const path = getDepartmentPath(deptId, departments);
  return path.map((d) => d.name).join(separator);
}

/**
 * Returns deptId + all nested sub-department IDs beneath it
 */
export function getDescendantDeptIds(
  deptId: string,
  departments: Department[]
): string[] {
  const result: string[] = [];
  const visited = new Set<string>();

  const walk = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    result.push(id);
    const children = departments.filter((d) => d.parentId === id);
    for (const child of children) {
      walk(child.id);
    }
  };

  walk(deptId);
  return result;
}

/**
 * Flattens departments in depth-first tree order with depth & fullPath
 */
export function flattenDepartmentsTree(
  departments: Department[]
): FlattenedDepartment[] {
  const result: FlattenedDepartment[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, depth: number) => {
    const children = getChildDepartments(parentId, departments);
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      result.push({
        dept: child,
        depth,
        fullPath: getDepartmentFullPathName(child.id, departments),
      });
      walk(child.id, depth + 1);
    }
  };

  walk(null, 0);
  return result;
}

/**
 * Resolves the OrgDepartment id for a folder (walking ancestors if nested)
 */
export function getOrgDepartmentIdForFolder(
  dept: Department,
  allDepartments: Department[]
): string | null {
  if (dept.orgDepartmentId) return dept.orgDepartmentId;
  const chain = getDepartmentPath(dept.id, allDepartments);
  for (const node of chain) {
    if (node.orgDepartmentId) return node.orgDepartmentId;
  }
  return null;
}

/**
 * Returns the OrgDepartment display name for a folder (if assigned)
 */
export function getOrgDepartmentName(
  dept: Department,
  allDepartments: Department[],
  orgDepartments: OrgDepartment[]
): string {
  const orgId = getOrgDepartmentIdForFolder(dept, allDepartments);
  if (!orgId) return '';
  return orgDepartments.find((o) => o.id === orgId)?.name || '';
}

/**
 * Groups flattened folders by their parent OrgDepartment (preserving tree nesting within each department)
 */
export function groupFoldersByOrgDepartment(
  folders: Department[],
  orgDepartments: OrgDepartment[]
): OrgDepartmentFolderGroup[] {
  const validOrgIds = new Set(orgDepartments.map((o) => o.id));
  const groups: OrgDepartmentFolderGroup[] = [];

  for (const org of orgDepartments) {
    const orgFolders = folders.filter(
      (f) => getOrgDepartmentIdForFolder(f, folders) === org.id
    );
    if (orgFolders.length > 0) {
      groups.push({
        orgDept: org,
        folders: flattenDepartmentsTree(orgFolders),
      });
    }
  }

  const unassigned = folders.filter((f) => {
    const oid = getOrgDepartmentIdForFolder(f, folders);
    return !oid || !validOrgIds.has(oid);
  });

  if (unassigned.length > 0) {
    groups.push({
      orgDept: null,
      folders: flattenDepartmentsTree(unassigned),
    });
  }

  return groups;
}
