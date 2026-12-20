import { onBeforeUnmount, watch, type Ref } from 'vue';
import { useRoute } from 'vue-router';
import { pageMetadata } from '@/navigation/config';
import { tabIdentity } from '@/navigation/tabModel.mjs';
import { useTabsStore } from '@/stores/tabs';

export function useTabDirty(isDirty: Ref<boolean>) {
  const route=useRoute();const tabs=useTabsStore();
  // A kept-alive page must retain the identity captured when its instance was created.
  const name=String(route.name||route.path);
  const key=tabIdentity(name,route.params as Record<string,unknown>,pageMetadata[name]?.tabParams||[]);
  watch(isDirty,dirty=>tabs.setDirty(key,dirty),{immediate:true,flush:'post'});
  onBeforeUnmount(()=>tabs.setDirty(key,false));
  return key;
}
