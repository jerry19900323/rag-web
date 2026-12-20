<template>
  <a-menu v-model:openKeys="openKeys" theme="dark" mode="inline" :selected-keys="selectedKeys" class="sidebar-menu" @click="onClick">
    <a-sub-menu v-for="group in groups" :key="group.key">
      <template #icon><component :is="iconFor(group.icon)" /></template>
      <template #title>{{ group.label }}</template>
      <a-menu-item v-for="item in group.children" :key="item.key">{{ item.label }}</a-menu-item>
    </a-sub-menu>
  </a-menu>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { MenuProps } from 'ant-design-vue';
import { AppstoreOutlined, DatabaseOutlined, ExperimentOutlined, RobotOutlined, SettingOutlined } from '@ant-design/icons-vue';
import { findMenuForRoute, navigationTarget, parentKeysForRoute, visibleNavigation } from '@/navigation/config';
import { useAuthStore } from '@/stores/auth';

const route = useRoute(); const router = useRouter(); const auth = useAuthStore();
const icons = { AppstoreOutlined, DatabaseOutlined, ExperimentOutlined, RobotOutlined, SettingOutlined };
const groups = computed(() => visibleNavigation(auth.user?.role === 'ADMIN'));
const openKeys = ref<string[]>([]);
const selectedKeys = computed(() => { const item = findMenuForRoute(String(route.name || '')); return item && groups.value.some(group => group.children.some(child => child.key === item.key)) ? [item.key] : []; });
watch(() => [route.name, auth.user?.role], ([name]) => {
  const parents = parentKeysForRoute(String(name || ''));
  if (parents.length) openKeys.value = [...new Set([...openKeys.value, ...parents])];
}, { immediate: true });
function iconFor(name: string) { return icons[name as keyof typeof icons]; }
const onClick: MenuProps['onClick'] = ({ key }) => {
  const item = groups.value.flatMap(group => group.children).find(child => child.key === String(key));
  if (item) void router.push(navigationTarget(item));
};
</script>

<style scoped>
.sidebar-menu { min-height: 0; padding: 8px 8px 16px; }
:deep(.ant-menu-submenu-title) { min-height: 44px; margin: 4px 0; border-radius: 8px; font-weight: 600; }
:deep(.ant-menu-item) { min-height: 40px; margin: 3px 0 3px 12px !important; width: calc(100% - 12px); padding-left: 32px !important; border-radius: 7px; }
:deep(.ant-menu-item-selected) { font-weight: 600; }
:deep(.ant-menu-title-content) { overflow: visible; white-space: nowrap; }
</style>
