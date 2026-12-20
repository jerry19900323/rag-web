export interface BreadcrumbParent { label: string; routeName?: string; params?: string[] }
export interface BreadcrumbEntry { label: string; routeName?: string; params?: Record<string, string> }
export function buildBreadcrumbTrail(input: { groupLabel: string; menuLabel: string; menuRouteName: string; parents?: BreadcrumbParent[]; routeParams?: Record<string, unknown>; currentLabel: string }): BreadcrumbEntry[];
