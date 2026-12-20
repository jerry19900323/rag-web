import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { pageMetadata } from '@/navigation/config';
import { restoreTabSnapshot, safeEvictionCandidate, sanitizeTabForStorage, tabIdentity, TAB_STATE_VERSION } from '@/navigation/tabModel.mjs';

export interface ManagedTab {
  key: string;
  name: string;
  title: string;
  location: string;
  params: Record<string, string>;
  query: Record<string, unknown>;
  fixed: boolean;
  closable: boolean;
  cacheable: boolean;
  dirty: boolean;
  lastVisited: number;
}
const PREFIX = 'rag-navigation-tabs:v1:';
const MAX_TABS = 20;
function storageAvailable() { try { return typeof window !== 'undefined' && !!window.sessionStorage; } catch { return false; } }
export function clearNavigationTabStorage() {
  if (!storageAvailable()) return;
  try { const keys: string[] = []; for (let i=0;i<sessionStorage.length;i++) { const key=sessionStorage.key(i); if (key?.startsWith(PREFIX)) keys.push(key); } keys.forEach(key=>sessionStorage.removeItem(key)); } catch { /* Storage may be disabled. */ }
}

export const useTabsStore = defineStore('navigation-tabs', () => {
  const tabs = ref<ManagedTab[]>([]);
  const scope = ref('');
  const activeKey = ref('home');
  const refreshVersions = ref<Record<string, number>>({});
  const cacheableNames = computed(() => [...new Set(tabs.value.filter(tab => tab.cacheable).map(tab => tab.name))]);
  const storageKey = computed(() => `${PREFIX}${encodeURIComponent(scope.value)}`);
  function persist() {
    if (!scope.value || !storageAvailable()) return;
    try {
      const safe = tabs.value.map(tab => sanitizeTabForStorage(tab, pageMetadata[tab.name]));
      sessionStorage.setItem(storageKey.value, JSON.stringify({ version: TAB_STATE_VERSION, scope: scope.value, tabs: safe }));
    } catch { /* Navigation must remain usable when session storage is unavailable. */ }
  }
  function initialize(nextScope: string, resolveLocation: (name: string, params: Record<string, string>, query: Record<string, unknown>) => string, allowed: (name: string) => boolean) {
    if (scope.value === nextScope && tabs.value.length) return;
    scope.value = nextScope; tabs.value = []; activeKey.value = 'home'; refreshVersions.value = {};
    const now = Date.now();
    tabs.value.push({ key:'home', name:'home', title:pageMetadata.home?.title||'Dashboard', location:'/', params:{}, query:{}, fixed:true, closable:false, cacheable:true, dirty:false, lastVisited:now });
    if (storageAvailable()) {
      let raw: string | null = null;
      try { raw = sessionStorage.getItem(storageKey.value); } catch { /* Storage may be disabled. */ }
      const restored = restoreTabSnapshot(raw, nextScope, pageMetadata, name => name !== 'home' && allowed(name));
      for (const item of restored) {
        const meta = pageMetadata[item.name]; const key = tabIdentity(item.name, item.params, meta.tabParams || []);
        if (tabs.value.some(tab => tab.key === key)) continue;
        tabs.value.push({ key, name: item.name, title: meta.title, location: resolveLocation(item.name, item.params, item.query), params: item.params, query: item.query, fixed: !!meta.fixed, closable: meta.fixed !== true, cacheable: meta.cache === true, dirty: false, lastVisited: item.lastVisited || now });
      }
    }
    tabs.value.sort((a,b)=>a.fixed===b.fixed?a.lastVisited-b.lastVisited:a.fixed?-1:1);
    persist();
  }
  function visit(route: { name: string; fullPath: string; params: Record<string,unknown>; query: Record<string,unknown> }) {
    const meta=pageMetadata[route.name]; if (!meta) return 'home';
    const params:Record<string,string>={}; for(const key of meta.tabParams||[]) {const value=route.params[key];if(typeof value==='string')params[key]=value;}
    const key=tabIdentity(route.name,params,meta.tabParams||[]); const now=Date.now();
    const existing=tabs.value.find(tab=>tab.key===key);
    if(existing){existing.location=route.fullPath;existing.query={...route.query};existing.lastVisited=now;activeKey.value=key;persist();return key;}
    if(tabs.value.length>=MAX_TABS){const candidate=safeEvictionCandidate(tabs.value,activeKey.value);if(candidate)tabs.value=tabs.value.filter(tab=>tab.key!==candidate);else return activeKey.value;}
    tabs.value.push({key,name:route.name,title:meta.title,location:route.fullPath,params,query:{...route.query},fixed:!!meta.fixed,closable:meta.fixed!==true,cacheable:meta.cache===true,dirty:false,lastVisited:now});activeKey.value=key;persist();return key;
  }
  function canVisit(name:string,params:Record<string,unknown>) { const meta=pageMetadata[name];if(!meta)return true;const safe:Record<string,string>={};for(const key of meta.tabParams||[])if(typeof params[key]==='string')safe[key]=params[key] as string;const key=tabIdentity(name,safe,meta.tabParams||[]);return tabs.value.some(tab=>tab.key===key)||tabs.value.length<MAX_TABS||!!safeEvictionCandidate(tabs.value,activeKey.value); }
  function setDirty(key:string, dirty:boolean) { const tab=tabs.value.find(item=>item.key===key);if(tab){tab.dirty=dirty;persist();} }
  function remove(keys:string[]) { const set=new Set(keys);tabs.value=tabs.value.filter(tab=>tab.fixed||!set.has(tab.key));for(const key of keys){setDirty(key,false);delete refreshVersions.value[key];}persist(); }
  function activate(key:string){const tab=tabs.value.find(item=>item.key===key);if(!tab)return;activeKey.value=key;tab.lastVisited=Date.now();persist();}
  function refresh(key:string){refreshVersions.value[key]=(refreshVersions.value[key]||0)+1;}
  function clear(){tabs.value=[];activeKey.value='home';scope.value='';refreshVersions.value={};}
  return {tabs,scope,activeKey,refreshVersions,cacheableNames,initialize,visit,canVisit,setDirty,remove,activate,refresh,clear};
});
