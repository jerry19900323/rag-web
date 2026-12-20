<template>
  <div class="page-heading"><div><h1>Datasets</h1><p>Evaluation / Datasets · Author reusable evaluation cases.</p></div></div>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <a-card :bordered="false" class="query-card">
    <a-form layout="inline" class="evaluation-filters" @submit.prevent="handleSearch">
      <a-form-item label="Dataset"><a-input v-model:value="filters.query" allow-clear placeholder="Search by dataset name" class="evaluation-query-input" /></a-form-item>
      <a-form-item label="Status"><a-select v-model:value="filters.status" allow-clear placeholder="All statuses" class="evaluation-query-select"><a-select-option v-for="status in metadata?.datasetStatuses || []" :key="status" :value="status">{{ status }}</a-select-option></a-select></a-form-item>
      <a-form-item label="Knowledge base"><a-select v-model:value="filters.knowledgeBaseId" allow-clear show-search option-filter-prop="label" placeholder="All readable bases" class="evaluation-query-select"><a-select-option v-for="base in bases" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId" :label="base.name">{{ base.name }}</a-select-option></a-select></a-form-item>
      <a-form-item label="Sort"><a-select v-model:value="filters.sort" class="evaluation-query-select"><a-select-option value="updatedAt">Recently updated</a-select-option><a-select-option value="createdAt">Recently created</a-select-option><a-select-option value="name">Name</a-select-option></a-select></a-form-item>
      <a-form-item><a-checkbox v-model:checked="mineOnly">Created by me</a-checkbox></a-form-item>
      <a-form-item><a-space><a-button type="primary" html-type="submit" :loading="loading">Search</a-button><a-button html-type="button" :disabled="loading" @click="handleReset">Reset</a-button></a-space></a-form-item>
    </a-form>
  </a-card>
  <a-card :bordered="false">
    <template #title>Datasets <span class="model-subtext">({{ page.totalElements }})</span></template>
    <template #extra><a-space><a-button :loading="loading" @click="load(page.page)">Refresh</a-button><a-button type="primary" :disabled="!metadata" @click="openCreate">New dataset</a-button></a-space></template>
    <a-table row-key="id" :loading="loading" :data-source="page.items" :pagination="pagination" :scroll="{ x: 1000 }" :row-class-name="datasetRowClass" @change="handleTableChange">
      <a-table-column title="Dataset" key="name"><template #default="{ record }"><a-button type="link" class="table-link" @click="openDataset(record.id)">{{ record.name }}</a-button><a-tooltip v-if="record.description" :title="record.description"><p class="evaluation-description">{{ record.description }}</p></a-tooltip></template></a-table-column>
      <a-table-column title="Status" key="status" width="120"><template #default="{ record }"><a-tag :color="record.status === 'ACTIVE' ? 'green' : record.status === 'ARCHIVED' ? 'default' : 'blue'">{{ record.status }}</a-tag></template></a-table-column>
      <a-table-column title="Scope" key="scope" width="190"><template #default="{ record }">{{ record.scopeMode }}<a-tooltip v-if="record.scopeMode === 'SPECIFIC'" :title="record.knowledgeBaseIds.map(baseName).join(', ')"><div class="evaluation-scope-bases">{{ record.knowledgeBaseIds.map(baseName).join(', ') }}</div></a-tooltip></template></a-table-column>
      <a-table-column title="Enabled / total" key="cases" width="130"><template #default="{ record }">{{ record.enabledCaseCount }} / {{ record.caseCount }}</template></a-table-column>
      <a-table-column title="Turns" data-index="turnCount" width="80" />
      <a-table-column title="Updated" key="updated" width="170"><template #default="{ record }">{{ formatDate(record.updatedAt) }}</template></a-table-column>
      <a-table-column title="Actions" key="actions" width="210"><template #default="{ record }"><a-space><a-button v-if="record.status !== 'ARCHIVED'" type="link" size="small" @click="openEdit(record)">Edit</a-button><a-button type="link" size="small" @click="copyDataset(record)">Copy</a-button><a-button v-if="record.status !== 'ARCHIVED'" type="link" size="small" danger @click="removeDataset(record)">Delete</a-button></a-space></template></a-table-column>
      <template #emptyText><a-empty description="No datasets match the current filters." /></template>
    </a-table>
  </a-card>
  <a-modal v-model:open="formOpen" :title="editingDataset ? 'Edit evaluation dataset' : 'New evaluation dataset'" :confirm-loading="saving" :closable="false" :mask-closable="false" :footer="null">
    <a-alert v-if="formError" type="error" show-icon :message="formError" class="page-alert" />
    <a-form layout="vertical">
      <a-form-item label="Name" required><a-input v-model:value="form.name" :maxlength="160" /></a-form-item>
      <a-form-item label="Description"><a-textarea v-model:value="form.description" :maxlength="2000" :rows="3" /></a-form-item>
      <a-form-item label="Knowledge-base scope" required><a-select v-model:value="form.scopeMode"><a-select-option v-for="mode in metadata?.scopeModes || []" :key="mode" :value="mode">{{ mode }}</a-select-option></a-select></a-form-item>
      <a-form-item v-if="form.scopeMode === 'SPECIFIC'" label="Knowledge bases" required><a-select v-model:value="form.knowledgeBaseIds" mode="multiple" show-search option-filter-prop="label"><a-select-option v-for="base in bases" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId" :label="base.name">{{ base.name }}</a-select-option></a-select></a-form-item>
      <p v-if="form.scopeMode === 'NOT_REQUIRED'" class="model-subtext">General and history cases cannot have expected document sources.</p>
    </a-form>
    <a-space><a-button :disabled="saving" @click="requestCloseForm">Cancel</a-button><a-button type="primary" :loading="saving" @click="saveDataset">{{ editingDataset ? 'Save' : 'Create' }}</a-button></a-space>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Modal, message, type TablePaginationConfig } from 'ant-design-vue';
import { createEvaluationDataset, copyEvaluationDataset, deleteEvaluationDataset, getEvaluationMetadata, listEvaluationDatasets, updateEvaluationDataset, type EvaluationDataset, type EvaluationMetadata } from '@/api/evaluation';
import type { PageResult } from '@/api/documents';
import { listKnowledgeBases, type KnowledgeBase } from '@/api/organization';
import { getApiErrorMessage } from '@/utils/http';
import { useAuthStore } from '@/stores/auth';
import { useTabDirty } from '@/navigation/useTabDirty';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const metadata = ref<EvaluationMetadata>();
const bases = ref<KnowledgeBase[]>([]);
const page = reactive<PageResult<EvaluationDataset>>({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const filters = reactive<{ query: string; status?: string; knowledgeBaseId?: string; sort: string }>({ query: '', sort: 'updatedAt' });
const loading = ref(false);
const mineOnly = ref(false);
const saving = ref(false);
const error = ref('');
const formError = ref('');
const formOpen = ref(false);
const editingDataset = ref<EvaluationDataset | null>(null);
const newlyCreatedDatasetId = ref('');
const form = reactive({ name: '', description: '', scopeMode: 'UNRESTRICTED', knowledgeBaseIds: [] as string[] });
const formBaseline=ref('');
useTabDirty(computed(()=>formOpen.value&&JSON.stringify(form)!==formBaseline.value));
const pagination = computed<TablePaginationConfig>(() => ({ current: page.page + 1, pageSize: page.size, total: page.totalElements, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }));
const baseName = (id: string) => bases.value.find(item => item.knowledgeBaseId === id)?.name || id;
const formatDate = (value: string) => new Date(value).toLocaleString();
const openDataset = (id: string) => void router.push({ name: 'evaluation-dataset-detail', params: { datasetId: id } });
const datasetRowClass = (record: EvaluationDataset) => record.id === newlyCreatedDatasetId.value ? 'evaluation-new-dataset' : '';
function handleSearch() { void load(0); }
function handleReset() { Object.assign(filters, { query: '', status: undefined, knowledgeBaseId: undefined, sort: 'updatedAt' }); mineOnly.value = false; void load(0); }
function handleTableChange(value: TablePaginationConfig) { void load((value.current || 1) - 1, value.pageSize || page.size); }

async function load(index = 0, size = page.size) {
  loading.value = true; error.value = '';
  try { Object.assign(page, await listEvaluationDatasets({ page: index, size, query: filters.query.trim() || undefined, status: filters.status, knowledgeBaseId: filters.knowledgeBaseId, createdBy: mineOnly.value ? auth.user?.userId : undefined, sort: filters.sort })); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Datasets could not be loaded.'); }
  finally { loading.value = false; }
}
function openCreate() { editingDataset.value = null; Object.assign(form, { name: '', description: '', scopeMode: metadata.value?.scopeModes.includes('UNRESTRICTED') ? 'UNRESTRICTED' : metadata.value?.scopeModes[0] || '', knowledgeBaseIds: [] }); formError.value = ''; formBaseline.value=JSON.stringify(form); formOpen.value = true; }
function openEdit(item: EvaluationDataset) { editingDataset.value = item; Object.assign(form, { name: item.name, description: item.description || '', scopeMode: item.scopeMode, knowledgeBaseIds: [...item.knowledgeBaseIds] }); formError.value = ''; formBaseline.value=JSON.stringify(form); formOpen.value = true; }
function requestCloseForm(){if(JSON.stringify(form)!==formBaseline.value&&!window.confirm('Discard unsaved dataset changes?'))return;formOpen.value=false}
async function saveDataset() {
  if (!form.name.trim()) { formError.value = 'Enter a dataset name.'; return; }
  if (form.scopeMode === 'SPECIFIC' && !form.knowledgeBaseIds.length) { formError.value = 'Choose at least one knowledge base.'; return; }
  saving.value = true; formError.value = '';
  try {
    const body = { name: form.name.trim(), description: form.description.trim(), scopeMode: form.scopeMode, knowledgeBaseIds: form.scopeMode === 'SPECIFIC' ? form.knowledgeBaseIds : [] };
    if (editingDataset.value) {
      await updateEvaluationDataset(editingDataset.value.id, { ...body, expectedRevision: editingDataset.value.revision });
      formOpen.value = false;
      await load(page.page);
      message.success('Dataset updated.');
    } else {
      const created = await createEvaluationDataset(body);
      formOpen.value = false;
      newlyCreatedDatasetId.value = created.id;
      Object.assign(filters, { query: '', status: undefined, knowledgeBaseId: undefined, sort: 'updatedAt' });
      mineOnly.value = false;
      await load(0);
      message.success('Dataset created.');
    }
  } catch (cause) { formError.value = getApiErrorMessage(cause, editingDataset.value ? 'Dataset could not be updated.' : 'Dataset could not be created.'); }
  finally { saving.value = false; }
}
function copyDataset(item: EvaluationDataset) {
  Modal.confirm({ title: `Copy ${item.name}?`, content: 'A new draft will contain the accessible cases and sources.', onOk: async () => {
    try { const copy = await copyEvaluationDataset(item.id, `${item.name} copy`); newlyCreatedDatasetId.value = copy.id; Object.assign(filters, { query: '', status: undefined, knowledgeBaseId: undefined, sort: 'updatedAt' }); mineOnly.value = false; await load(0); message.success('Dataset copied.'); }
    catch (cause) { error.value = getApiErrorMessage(cause, 'Dataset could not be copied.'); }
  } });
}
function removeDataset(item: EvaluationDataset) {
  Modal.confirm({ title: `Delete ${item.name}?`, content: 'This permanently deletes the dataset and its evaluation cases.', okType: 'danger', okText: 'Delete', onOk: async () => {
    try { await deleteEvaluationDataset(item.id, item.revision); message.success('Dataset deleted.'); await load(page.page); }
    catch (cause) { const reason = getApiErrorMessage(cause, 'Dataset could not be deleted.'); await load(page.page); error.value = `${reason} Refresh the list if the revision changed.`; }
  } });
}
onMounted(async () => {
  try { metadata.value = await getEvaluationMetadata(); bases.value = await listKnowledgeBases(); if (typeof route.query.query === 'string') filters.query = route.query.query; await load(); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Evaluation metadata could not be loaded.'); }
});
</script>

<style scoped>
.evaluation-query-input { width: 230px; }
.evaluation-query-select { min-width: 165px; }
.evaluation-description { margin: 2px 0 0; color: #7b879b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 350px; }
.evaluation-scope-bases { color: #7b879b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:deep(.evaluation-new-dataset > td) { background: #f0f7ff !important; }
@media (max-width: 700px) { .evaluation-query-input, .evaluation-query-select { width: 100%; min-width: 0; } }
</style>
