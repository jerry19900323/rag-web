<template>
  <a-layout class="app-shell">
    <a-layout-sider v-model:collapsed="appStore.collapsed" collapsible :width="256" :collapsed-width="80" class="sidebar">
      <div class="brand"><div class="brand-mark">R</div><span v-if="!appStore.collapsed">RAG Lab</span></div>
      <div class="sidebar-navigation"><SidebarNavigation /></div>
    </a-layout-sider>
    <a-layout>
      <a-layout-header class="header">
        <a-button type="text" class="collapse-button" @click="appStore.toggleCollapsed"><MenuUnfoldOutlined v-if="appStore.collapsed" /><MenuFoldOutlined v-else /></a-button>
        <a-dropdown>
          <button class="user-menu" type="button"><a-avatar size="small">{{ avatarText }}</a-avatar><span>{{ auth.user?.displayName || auth.user?.username }}</span><DownOutlined /></button>
          <template #overlay><a-menu><a-menu-item key="change-password" @click="router.push({ name: 'change-password' })"><LockOutlined /> Change password</a-menu-item><a-menu-item key="logout" @click="handleLogout"><LogoutOutlined /> Sign out</a-menu-item></a-menu></template>
        </a-dropdown>
      </a-layout-header>
      <a-layout-content class="content">
        <nav ref="tabBar" class="page-tabs" aria-label="Open pages">
          <div v-for="tab in tabs.tabs" :key="tab.key" :data-tab-key="tab.key" class="page-tab" :class="{ active: currentTabKey === tab.key, dirty: tab.dirty }" @contextmenu.prevent="contextKey = tab.key">
            <a-tooltip :title="tab.title"><button type="button" class="page-tab-link" :aria-current="currentTabKey === tab.key ? 'page' : undefined" @click="goToTab(tab)">{{ tab.title }}<span v-if="tab.dirty" class="dirty-indicator" aria-label="Unsaved changes"> •</span></button></a-tooltip>
            <a-dropdown :open="contextKey === tab.key" :trigger="['click']" @open-change="(value: boolean) => { if (!value && contextKey === tab.key) contextKey = '' }">
              <button type="button" class="page-tab-more" :aria-label="`Actions for ${tab.title}`" @click.stop="contextKey = contextKey === tab.key ? '' : tab.key"><EllipsisOutlined /></button>
              <template #overlay><a-menu @click="(info: { key: string|number }) => handleTabAction(String(info.key), tab.key)">
                <a-menu-item key="refresh">Refresh</a-menu-item><a-menu-divider />
                <a-menu-item key="close" :disabled="!tab.closable">Close</a-menu-item>
                <a-menu-item key="others">Close Others</a-menu-item><a-menu-item key="left">Close Left</a-menu-item><a-menu-item key="right">Close Right</a-menu-item><a-menu-item key="all">Close All</a-menu-item>
              </a-menu></template>
            </a-dropdown>
            <button v-if="tab.closable" type="button" class="page-tab-close" :aria-label="`Close ${tab.title}`" @click.stop="closeTabs([tab.key],tab.key)">×</button>
            <span v-else class="page-tab-pin" aria-label="Pinned page">●</span>
          </div>
        </nav>
        <GlobalBreadcrumb />
        <router-view v-slot="{ Component, route: viewRoute }">
          <keep-alive :include="cacheableComponentNames" :max="20">
            <component :is="Component" :key="viewKey(viewRoute)" />
          </keep-alive>
        </router-view>
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter, type RouteLocationNormalizedLoaded } from 'vue-router';
import { EllipsisOutlined, DownOutlined, LockOutlined, LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons-vue';
import SidebarNavigation from '@/components/SidebarNavigation.vue';
import GlobalBreadcrumb from '@/components/GlobalBreadcrumb.vue';
import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { useTabsStore, type ManagedTab } from '@/stores/tabs';
import { pageMetadata } from '@/navigation/config';
import { closePlan, keysToClose, tabIdentity } from '@/navigation/tabModel.mjs';
import { Modal } from 'ant-design-vue';
import { isNavigationFailure } from 'vue-router';

const route = useRoute(); const router = useRouter(); const appStore = useAppStore(); const auth = useAuthStore(); const tabs = useTabsStore();
const contextKey = ref(''); const tabBar = ref<HTMLElement>();
const cacheableComponentNames = computed(() => [...new Set(tabs.tabs.filter(tab => tab.cacheable).flatMap(tab => {
  const record = router.getRoutes().find(item => String(item.name || '') === tab.name);
  const component = record?.components?.default as { name?: string; __name?: string } | undefined;
  const name = component?.name || component?.__name;
  return name ? [name] : [];
}))]);
const avatarText = computed(() => (auth.user?.displayName || auth.user?.username || 'A').slice(0, 1).toUpperCase());
function routeKey(value: RouteLocationNormalizedLoaded) { const name=String(value.name||value.path);return tabIdentity(name,value.params as Record<string,unknown>,pageMetadata[name]?.tabParams||[]); }
const currentTabKey = computed(() => routeKey(route));
function resolveStoredLocation(name:string,params:Record<string,string>,query:Record<string,unknown>) { try{return router.resolve({name,params,query:query as never}).fullPath;}catch{return '/';} }
function allowedRoute(name:string) { const record=router.getRoutes().find(item=>item.name===name);return !!record&&(!record.meta.requiresAdmin||auth.user?.role==='ADMIN'); }
function initializeTabs() {
  const user=auth.user;if(!user)return;
  const identity=`${user.userId}:${user.departmentId||'no-department'}:${user.role}`;
  tabs.initialize(identity,resolveStoredLocation,allowedRoute);
  tabs.visit({name:String(route.name||'home'),fullPath:route.fullPath,params:route.params as Record<string,unknown>,query:route.query as Record<string,unknown>});
}
watch(()=>[auth.user?.userId,auth.user?.departmentId,auth.user?.role],initializeTabs,{immediate:true});
watch(()=>route.fullPath,()=>{if(auth.user)initializeTabs();void revealActiveTab();});
function viewKey(value:RouteLocationNormalizedLoaded) { const key=routeKey(value);return `${key}:${tabs.refreshVersions[key]||0}`; }
async function revealActiveTab(){await nextTick();const active=tabBar.value?.querySelector<HTMLElement>(`[data-tab-key="${CSS.escape(currentTabKey.value)}"]`);active?.scrollIntoView({block:'nearest',inline:'nearest'});}
async function goToTab(tab:ManagedTab){const result=await router.push(tab.location);if(isNavigationFailure(result)||routeKey(router.currentRoute.value)!==tab.key)return;tabs.activate(tab.key);contextKey.value='';}
function closeTabs(keys:string[],preferredKey?:string) {
  const plan=closePlan(tabs.tabs,keys,currentTabKey.value,'home',preferredKey);
  const selected=plan.closing;if(!selected.length)return;
  const protectedTabs=tabs.tabs.filter(tab=>plan.dirty.includes(tab.key));
  const perform=async()=>{
    const closing=new Set(selected);const targetKey=plan.nextKey;
    if(plan.closesCurrent){const destination=tabs.tabs.find(tab=>tab.key===targetKey);const result=await router.push(destination?.location||'/');if(isNavigationFailure(result)||routeKey(router.currentRoute.value)!==targetKey)return;}
    tabs.remove(selected);tabs.activate(targetKey);contextKey.value='';
  };
  if(protectedTabs.length){Modal.confirm({title:'Discard unsaved changes?',content:`The following pages contain unsaved changes: ${protectedTabs.map(tab=>tab.title).join(', ')}. Closing them discards those changes.`,okText:'Discard and close',okType:'danger',onOk:perform});return;}
  void perform();
}
async function handleTabAction(action:string,key:string){contextKey.value='';if(action==='refresh'){const tab=tabs.tabs.find(item=>item.key===key);if(!tab)return;if(tab.dirty&&!window.confirm(`Refresh ${tab.title}? Unsaved changes will be lost.`))return;if(tab.name==='ask'){window.dispatchEvent(new CustomEvent('rag:refresh-active-chat'));return;}if(key===currentTabKey.value)tabs.refresh(key);else{const result=await router.push(tab.location);if(isNavigationFailure(result)||routeKey(router.currentRoute.value)!==key)return;tabs.activate(key);tabs.refresh(key);}return;}if(action==='close'||action==='all'||action==='others'||action==='left'||action==='right'){closeTabs(keysToClose(tabs.tabs,key,action as 'close'|'all'|'others'|'left'|'right'),key);}}
function beforeUnload(event:BeforeUnloadEvent){if(tabs.tabs.some(tab=>tab.dirty)){event.preventDefault();event.returnValue='';}}
onMounted(()=>window.addEventListener('beforeunload',beforeUnload));
onBeforeUnmount(()=>window.removeEventListener('beforeunload',beforeUnload));
async function handleLogout(){try{await auth.signOut();}finally{tabs.clear();await router.replace({name:'login'});}}
</script>
<style scoped>
.sidebar-navigation { height: calc(100vh - 64px); overflow-y: auto; overflow-x: hidden; }
.page-tabs { display:flex; gap:4px; width:100%; min-height:38px; overflow-x:auto; overflow-y:hidden; white-space:nowrap; margin-bottom:10px; scrollbar-width:thin; }
.page-tab { flex:0 0 auto; display:inline-flex; align-items:center; max-width:260px; min-width:110px; height:34px; padding:0 7px 0 10px; border:1px solid #e5e7eb; border-radius:6px 6px 0 0; background:#f7f8fa; }
.page-tab.active { border-color:#1677ff; background:#eaf3ff; color:#0958d9; }
.page-tab-link { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; border:0; background:transparent; color:inherit; text-align:left; cursor:pointer; }
.page-tab-more,.page-tab-close { flex:0 0 auto; border:0; background:transparent; color:inherit; cursor:pointer; padding:2px 4px; }
.page-tab-more:hover,.page-tab-close:hover { color:#1677ff; }
.page-tab-pin { font-size:8px; color:#8c8c8c; padding:0 4px; }
.dirty-indicator { color:#fa8c16; }
</style>
