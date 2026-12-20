export const TAB_STATE_VERSION: number;
export interface TabIdentityRecord { key: string; fixed?: boolean; lastVisited: number }
export function tabIdentity(routeName: string, params?: Record<string, unknown>, parameterKeys?: string[]): string;
export function keysToClose(tabs: TabIdentityRecord[], targetKey: string, action: 'close'|'others'|'left'|'right'|'all'|'refresh'): string[];
export function latestFallback(tabs: TabIdentityRecord[], excludedKeys: Set<string>, defaultKey?: string): string;
export function closePlan(tabs: Array<TabIdentityRecord & { dirty?: boolean }>, requestedKeys: string[], currentKey: string, defaultKey?: string, preferredKey?: string): { closing: string[]; dirty: string[]; nextKey: string; closesCurrent: boolean };
export function safeEvictionCandidate(tabs: Array<TabIdentityRecord & { dirty?: boolean }>, activeKey: string): string | undefined;
export function sanitizeTabForStorage(tab: { name: string; params: Record<string, unknown>; query: Record<string, unknown>; lastVisited: number }, policy?: { tabParams?: string[]; persistQuery?: string[] }): { name: string; params: Record<string, string>; query: Record<string, string|string[]>; lastVisited: number };
export function restoreTabSnapshot(raw: string | null, expectedScope: string, policies: Record<string, {tabParams?: string[]; persistQuery?: string[]}>, allowed: (routeName: string) => boolean): Array<{name: string;params:Record<string,string>;query:Record<string,string|string[]>;lastVisited:number}>;
