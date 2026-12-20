import type { RouteLocationRaw, RouteRecordName } from 'vue-router';

export type NavigationRole = 'ADMIN';
export interface NavigationGroup { key: string; label: string; icon: string; children: NavigationItem[] }
export interface NavigationItem { key: string; label: string; routeName: RouteRecordName; permission?: NavigationRole }
export interface RouteCrumb { label: string; routeName?: RouteRecordName; params?: string[] }
export interface PageMetadata { title: string; documentTitle: string; menuKey?: string; parent?: RouteCrumb[]; showBreadcrumb?: boolean; tabParams?: string[]; persistQuery?: string[]; cache?: boolean; fixed?: boolean }

export const pageMetadata: Record<string, PageMetadata> = {
  home: { title: 'Dashboard', documentTitle: 'Dashboard', menuKey: 'home', cache: true, fixed: true }, ask: { title: 'AI Chat', documentTitle: 'AI Chat', menuKey: 'ask', cache: true, persistQuery: ['documentId'] }, search: { title: 'Retrieval Testing', documentTitle: 'Retrieval Testing', menuKey: 'search', cache: true },
  'knowledge-bases': { title: 'Knowledge Bases', documentTitle: 'Knowledge Bases', menuKey: 'knowledge-bases', cache: true }, documents: { title: 'Documents', documentTitle: 'Documents', menuKey: 'documents', cache: true }, 'document-upload': { title: 'Upload Documents', documentTitle: 'Upload Documents', menuKey: 'document-upload', cache: true }, 'web-page-import': { title: 'Import Web Pages', documentTitle: 'Import Web Pages', menuKey: 'web-page-import', cache: true },
  'document-detail': { title: 'Document Details', documentTitle: 'Document Details', menuKey: 'documents', tabParams: ['documentId'], parent: [{ label: 'Documents', routeName: 'documents' }] },
  'evaluation-datasets': { title: 'Datasets', documentTitle: 'Evaluation Datasets', menuKey: 'evaluation-datasets', cache: true },
  'evaluation-generation': { title: 'AI Generation', documentTitle: 'AI Generation', menuKey: 'evaluation-generation', cache: true },
  'evaluation-generation-create': { title: 'New Generation Task', documentTitle: 'New Generation Task', menuKey: 'evaluation-generation', cache: true, parent: [{ label: 'AI Generation', routeName: 'evaluation-generation' }] },
  'evaluation-generation-detail': { title: 'Generation Task Details', documentTitle: 'Generation Task Details', menuKey: 'evaluation-generation', tabParams: ['taskId'], persistQuery: ['tab'], parent: [{ label: 'AI Generation', routeName: 'evaluation-generation' }] },
  'evaluation-dataset-detail': { title: 'Dataset Details', documentTitle: 'Dataset Details', menuKey: 'evaluation-datasets', tabParams: ['datasetId'], persistQuery: ['tab'], parent: [{ label: 'Datasets', routeName: 'evaluation-datasets' }] },
  'evaluation-case-new': { title: 'New Case', documentTitle: 'New Case', menuKey: 'evaluation-datasets', tabParams: ['datasetId'], cache: true, parent: [{ label: 'Datasets', routeName: 'evaluation-datasets' }, { label: 'Dataset Details', routeName: 'evaluation-dataset-detail', params: ['datasetId'] }] },
  'evaluation-case-edit': { title: 'Edit Case', documentTitle: 'Edit Case', menuKey: 'evaluation-datasets', tabParams: ['datasetId', 'caseId'], cache: true, parent: [{ label: 'Datasets', routeName: 'evaluation-datasets' }, { label: 'Dataset Details', routeName: 'evaluation-dataset-detail', params: ['datasetId'] }] },
  'evaluation-policies': { title: 'Policies', documentTitle: 'Evaluation Policies', menuKey: 'evaluation-policies', cache: true }, 'evaluation-policy-new': { title: 'New Policy', documentTitle: 'New Policy', menuKey: 'evaluation-policies', cache: true, parent: [{ label: 'Policies', routeName: 'evaluation-policies' }] }, 'evaluation-policy-edit': { title: 'Edit Policy', documentTitle: 'Edit Policy', menuKey: 'evaluation-policies', tabParams: ['policyId'], cache: true, parent: [{ label: 'Policies', routeName: 'evaluation-policies' }] }, 'evaluation-policy-detail': { title: 'Policy Details', documentTitle: 'Policy Details', menuKey: 'evaluation-policies', tabParams: ['policyId'], parent: [{ label: 'Policies', routeName: 'evaluation-policies' }] },
  'evaluation-tasks': { title: 'Tasks', documentTitle: 'Evaluation Tasks', menuKey: 'evaluation-tasks', cache: true }, 'evaluation-task-detail': { title: 'Task Details', documentTitle: 'Task Details', menuKey: 'evaluation-tasks', tabParams: ['taskId'], persistQuery: ['tab'], parent: [{ label: 'Tasks', routeName: 'evaluation-tasks' }] }, 'evaluation-result-detail': { title: 'Result Details', documentTitle: 'Result Details', menuKey: 'evaluation-tasks', tabParams: ['taskId', 'resultId'], parent: [{ label: 'Tasks', routeName: 'evaluation-tasks' }, { label: 'Task Details', routeName: 'evaluation-task-detail', params: ['taskId'] }] },
  'evaluation-reports': { title: 'Reports', documentTitle: 'Evaluation Reports', menuKey: 'evaluation-reports', cache: true }, 'evaluation-report-detail': { title: 'Report Details', documentTitle: 'Report Details', menuKey: 'evaluation-reports', tabParams: ['taskId'], parent: [{ label: 'Reports', routeName: 'evaluation-reports' }] },
  'evaluation-experiments': { title: 'Experiments', documentTitle: 'Evaluation Experiments', menuKey: 'evaluation-experiments', cache: true }, 'evaluation-experiment-new': { title: 'New Experiment', documentTitle: 'New Experiment', menuKey: 'evaluation-experiments', cache: true, parent: [{ label: 'Experiments', routeName: 'evaluation-experiments' }] }, 'evaluation-experiment-detail': { title: 'Experiment Details', documentTitle: 'Experiment Details', menuKey: 'evaluation-experiments', tabParams: ['comparisonId'], persistQuery: ['tab'], parent: [{ label: 'Experiments', routeName: 'evaluation-experiments' }] },
  'evaluation-reviews': { title: 'Reviews', documentTitle: 'Evaluation Reviews', menuKey: 'evaluation-reviews', cache: true }, 'evaluation-drafts': { title: 'Drafts', documentTitle: 'Evaluation Drafts', menuKey: 'evaluation-drafts', cache: true }, 'model-settings': { title: 'Model Settings', documentTitle: 'Model Settings', menuKey: 'model-settings', cache: true }, institutions: { title: 'Institutions', documentTitle: 'Institutions', menuKey: 'institutions', cache: true }, users: { title: 'Users', documentTitle: 'Users', menuKey: 'users', cache: true }, 'change-password': { title: 'Change Password', documentTitle: 'Change Password', parent: [{ label: 'Account' }] },
};

export const navigation: NavigationGroup[] = [
  { key: 'workspace', label: 'Workspace', icon: 'AppstoreOutlined', children: [
    { key: 'home', label: 'Dashboard', routeName: 'home' }, { key: 'ask', label: 'AI Chat', routeName: 'ask' }, { key: 'search', label: 'Retrieval Testing', routeName: 'search' },
  ] },
  { key: 'knowledge-management', label: 'Knowledge Management', icon: 'DatabaseOutlined', children: [
    { key: 'knowledge-bases', label: 'Knowledge Bases', routeName: 'knowledge-bases', permission: 'ADMIN' }, { key: 'documents', label: 'Documents', routeName: 'documents' }, { key: 'document-upload', label: 'Upload Documents', routeName: 'document-upload' }, { key: 'web-page-import', label: 'Import Web Pages', routeName: 'web-page-import' },
  ] },
    { key: 'evaluation', label: 'Evaluation', icon: 'ExperimentOutlined', children: [
    { key: 'evaluation-datasets', label: 'Datasets', routeName: 'evaluation-datasets' }, { key: 'evaluation-generation', label: 'AI Generation', routeName: 'evaluation-generation' }, { key: 'evaluation-drafts', label: 'Drafts', routeName: 'evaluation-drafts' }, { key: 'evaluation-policies', label: 'Policies', routeName: 'evaluation-policies' }, { key: 'evaluation-tasks', label: 'Tasks', routeName: 'evaluation-tasks' }, { key: 'evaluation-reports', label: 'Reports', routeName: 'evaluation-reports' }, { key: 'evaluation-experiments', label: 'Experiments', routeName: 'evaluation-experiments' }, { key: 'evaluation-reviews', label: 'Reviews', routeName: 'evaluation-reviews' },
  ] },
  { key: 'model-management', label: 'Model Management', icon: 'RobotOutlined', children: [
    { key: 'model-settings', label: 'Model Settings', routeName: 'model-settings', permission: 'ADMIN' },
  ] },
  { key: 'settings', label: 'Settings', icon: 'SettingOutlined', children: [
    { key: 'institutions', label: 'Institutions', routeName: 'institutions', permission: 'ADMIN' }, { key: 'users', label: 'Users', routeName: 'users', permission: 'ADMIN' },
  ] },
];

export const hiddenRouteMenu: Record<string, string> = {
  'document-detail': 'documents',
  'evaluation-dataset-detail': 'evaluation-datasets', 'evaluation-case-new': 'evaluation-datasets', 'evaluation-case-edit': 'evaluation-datasets',
  'evaluation-policy-new': 'evaluation-policies', 'evaluation-policy-edit': 'evaluation-policies', 'evaluation-policy-detail': 'evaluation-policies',
  'evaluation-task-detail': 'evaluation-tasks', 'evaluation-result-detail': 'evaluation-tasks',
  'evaluation-report-detail': 'evaluation-reports',
  'evaluation-draft-detail': 'evaluation-drafts',
  'evaluation-generation-create': 'evaluation-generation', 'evaluation-generation-detail': 'evaluation-generation',
  'evaluation-experiment-new': 'evaluation-experiments', 'evaluation-experiment-detail': 'evaluation-experiments',
};

export function visibleNavigation(isAdmin: boolean, groups = navigation): NavigationGroup[] {
  return groups.map(group => ({ ...group, children: group.children.filter(item => !item.permission || (item.permission === 'ADMIN' && isAdmin)) })).filter(group => group.children.length > 0);
}

export function findMenuForRoute(routeName: string, groups = navigation): NavigationItem | undefined {
  const hiddenKey = hiddenRouteMenu[routeName];
  for (const group of groups) for (const item of group.children) if (item.key === (hiddenKey || routeName)) return item;
  return undefined;
}

export function parentKeysForRoute(routeName: string, groups = navigation): string[] {
  return groups.filter(group => group.children.some(item => item.key === (hiddenRouteMenu[routeName] || routeName))).map(group => group.key);
}

export function navigationTarget(item: NavigationItem): RouteLocationRaw { return { name: item.routeName }; }

export function validateNavigation(groups = navigation) {
  const keys = new Set<string>(); const names = new Set<string>(); const errors: string[] = [];
  for (const group of groups) {
    if (keys.has(group.key)) errors.push(`Duplicate navigation key: ${group.key}`); keys.add(group.key);
    for (const item of group.children) {
      if (keys.has(item.key)) errors.push(`Duplicate navigation key: ${item.key}`); keys.add(item.key);
      if (names.has(String(item.routeName))) errors.push(`Duplicate route mapping: ${String(item.routeName)}`); names.add(String(item.routeName));
    }
  }
  return errors;
}
