<template><a-breadcrumb v-if="crumbs.length" class="global-breadcrumb"><a-breadcrumb-item v-for="(crumb,index) in crumbs" :key="`${crumb.label}-${index}`"><router-link v-if="crumb.to && index < crumbs.length-1" :to="crumb.to">{{crumb.label}}</router-link><a-tooltip v-else-if="crumb.dynamic" :title="crumb.label"><span class="current-crumb">{{crumb.label}}</span></a-tooltip><span v-else class="current-crumb">{{crumb.label}}</span></a-breadcrumb-item></a-breadcrumb></template>
<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { navigation, pageMetadata, visibleNavigation } from '@/navigation/config';
import { useAuthStore } from '@/stores/auth';
import { buildBreadcrumbTrail } from '@/navigation/breadcrumbModel.mjs';

const route = useRoute();
const auth = useAuthStore();
interface DisplayCrumb { label: string; to?: { name: string; params: Record<string, string> }; dynamic?: boolean }
const crumbs = computed<DisplayCrumb[]>(() => {
  const name = String(route.name || '');
  const meta = pageMetadata[name];
  if (!meta || name === 'login') return [];
  if (name === 'change-password') return [{ label: 'Account' }, { label: meta.title }];

  const groups = visibleNavigation(auth.user?.role === 'ADMIN');
  const item = groups.flatMap(group => group.children).find(entry => entry.key === meta.menuKey);
  const group = navigation.find(entry => entry.children.some(child => child.key === meta.menuKey));
  if (!item || !group) return [];

  const dynamicKey = name === 'document-detail' ? 'documentName'
    : name.startsWith('evaluation-dataset') || name.startsWith('evaluation-case-') ? 'datasetName'
      : name.startsWith('evaluation-task') || name === 'evaluation-result-detail' ? 'taskName' : undefined;
  const dynamic = dynamicKey ? route.meta[dynamicKey] as string | undefined : undefined;
  const parents = (meta.parent || []).map(parent => ({ ...parent, routeName: parent.routeName ? String(parent.routeName) : undefined }));
  return buildBreadcrumbTrail({ groupLabel: group.label, menuLabel: item.label, menuRouteName: String(item.routeName), parents, routeParams: route.params, currentLabel: dynamic || meta.title }).map((crumb, index, all) => ({
    label: crumb.label,
    to: crumb.routeName && index < all.length - 1 ? { name: crumb.routeName, params: crumb.params || {} } : undefined,
    dynamic: !!dynamic && index === all.length - 1,
  }));
});
</script>
<style scoped>.global-breadcrumb{min-height:28px;margin:0 0 12px;line-height:24px;overflow-wrap:anywhere}.current-crumb{color:rgba(0,0,0,.72);font-weight:500}.global-breadcrumb :deep(a){color:#1677ff}.global-breadcrumb :deep(a:focus-visible){outline:2px solid #1677ff;outline-offset:2px}</style>
