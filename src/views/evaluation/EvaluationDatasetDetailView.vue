<template>
  <div class="page-heading">
    <div>
      <a-button type="link" @click="router.push({ name: 'evaluation-datasets' })">← Back to datasets list</a-button>
      <h1>{{ dataset?.name || 'Evaluation dataset' }}</h1>
      <p v-if="dataset">{{ dataset.description || 'No description' }}</p>
    </div>
    <a-button v-if="dataset && dataset.status !== 'ARCHIVED'" type="primary" @click="openNewCase">Add case manually</a-button>
  </div>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <a-spin :spinning="loading">
    <a-tabs v-if="dataset" v-model:active-key="activeTab" @change="changeTab">
      <a-tab-pane key="overview" tab="Overview">
        <a-card :bordered="false">
          <a-descriptions :column="{ xs: 1, md: 3 }" size="small">
            <a-descriptions-item label="Status"><a-tag>{{ dataset.status }}</a-tag></a-descriptions-item>
            <a-descriptions-item label="Revision">{{ dataset.revision }}</a-descriptions-item>
            <a-descriptions-item label="Scope">{{ dataset.scopeMode }}</a-descriptions-item>
            <a-descriptions-item v-if="dataset.scopeMode === 'SPECIFIC'" label="Knowledge bases">{{ dataset.knowledgeBaseIds.map(baseName).join(', ') }}</a-descriptions-item>
            <a-descriptions-item label="Cases">{{ stats?.enabledCaseCount ?? dataset.enabledCaseCount }} / {{ stats?.caseCount ?? dataset.caseCount }} enabled</a-descriptions-item>
            <a-descriptions-item label="Turns">{{ stats?.turnCount ?? dataset.turnCount }} total · {{ stats?.scoredTurnCount ?? '—' }} scored</a-descriptions-item>
            <a-descriptions-item label="Sources">{{ stats?.sourceCount ?? '—' }} total · {{ stats?.unavailableSourceCount ?? '—' }} unavailable</a-descriptions-item>
          </a-descriptions>
          <div v-if="dataset.caseCount === 0 && dataset.status !== 'ARCHIVED'" class="manual-case-prompt">
            <strong>No evaluation cases yet</strong>
            <p>Create the first case in the form, including its question, expected answer, scoring criteria, and optional sources.</p>
            <a-button type="primary" @click="openNewCase">Add case manually</a-button>
          </div>
          <a-space wrap>
            <a-button v-if="dataset.status === 'DRAFT'" :loading="statusBusy" @click="changeStatus('activate')">Activate</a-button>
            <a-button v-if="dataset.status !== 'ARCHIVED'" :loading="statusBusy" @click="changeStatus('archive')">Archive</a-button>
            <a-button v-if="dataset.status === 'ARCHIVED'" :loading="statusBusy" @click="changeStatus('restore')">Restore to draft</a-button>
          </a-space>
        </a-card>
      </a-tab-pane>
      <a-tab-pane key="cases" :tab="`Cases (${dataset.caseCount})`">
        <EvaluationDatasetCases :dataset="dataset" @changed="reload" />
      </a-tab-pane>
      <a-tab-pane key="transfer" tab="Bulk import / export">
        <EvaluationDatasetTransfer :dataset="dataset" @changed="reload" @manual="openNewCase" />
      </a-tab-pane>
    </a-tabs>
  </a-spin>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Modal, message } from 'ant-design-vue';
import { getEvaluationDataset, getEvaluationStats, setEvaluationDatasetStatus, type DatasetStats, type EvaluationDataset } from '@/api/evaluation';
import { listKnowledgeBases, type KnowledgeBase } from '@/api/organization';
import { getApiErrorMessage } from '@/utils/http';
import EvaluationDatasetCases from './EvaluationDatasetCases.vue';
import EvaluationDatasetTransfer from './EvaluationDatasetTransfer.vue';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.datasetId));
const dataset = ref<EvaluationDataset>();
const stats = ref<DatasetStats>();
const bases = ref<KnowledgeBase[]>([]);
const loading = ref(false);
const statusBusy = ref(false);
const error = ref('');
const activeTab = ref('overview');
const baseName = (baseId: string) => bases.value.find(base => base.knowledgeBaseId === baseId)?.name || baseId;
const openNewCase = () => void router.push({ name: 'evaluation-case-new', params: { datasetId: id.value } });
function changeTab(value: string | number) { void router.replace({ query: { ...route.query, tab: String(value) } }); }
watch(() => route.query.tab, value => { activeTab.value = value === 'cases' || value === 'transfer' ? value : 'overview'; }, { immediate: true });

async function reload() {
  loading.value = true;
  try {
    [dataset.value, stats.value, bases.value] = await Promise.all([
      getEvaluationDataset(id.value),
      getEvaluationStats(id.value),
      listKnowledgeBases(),
    ]);
  } catch (cause) {
    error.value = getApiErrorMessage(cause, 'Dataset details could not be loaded.');
  } finally {
    loading.value = false;
  }
}
function changeStatus(action: 'activate' | 'archive' | 'restore') {
  if (!dataset.value) return;
  Modal.confirm({ title: `${action[0]?.toUpperCase()}${action.slice(1)} dataset?`, onOk: async () => {
    statusBusy.value = true;
    try {
      await setEvaluationDatasetStatus(id.value, action, dataset.value!.revision);
      message.success('Dataset status updated.');
      await reload();
    } catch (cause) { error.value = getApiErrorMessage(cause, 'Dataset status could not be changed.'); await reload(); }
    finally { statusBusy.value = false; }
  } });
}
onMounted(reload);
</script>

<style scoped>
.manual-case-prompt { margin: 8px 0 20px; padding: 18px; border: 1px solid #d7e7ff; border-radius: 8px; background: #f4f8ff; }
.manual-case-prompt p { margin: 6px 0 14px; color: #667085; }
</style>
