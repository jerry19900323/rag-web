<template>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <a-card :bordered="false" class="query-card">
    <a-form layout="inline" class="evaluation-filters" @submit.prevent="load(0)">
      <a-form-item label="Case"><a-input v-model:value="filters.query" allow-clear placeholder="Name, code, or question" class="case-filter" /></a-form-item>
      <a-form-item label="Difficulty"><a-select v-model:value="filters.difficulty" allow-clear placeholder="All" class="case-filter"><a-select-option v-for="value in metadata?.difficulties || []" :key="value" :value="value">{{ value }}</a-select-option></a-select></a-form-item>
      <a-form-item label="Behavior"><a-select v-model:value="filters.behavior" allow-clear placeholder="All" class="case-filter"><a-select-option v-for="value in metadata?.expectedAnswerBehaviors || []" :key="value" :value="value">{{ value }}</a-select-option></a-select></a-form-item>
      <a-form-item label="Tag"><a-select v-model:value="filters.tag" allow-clear placeholder="All" class="case-filter"><a-select-option v-for="value in tags" :key="value" :value="value">{{ value }}</a-select-option></a-select></a-form-item>
      <a-form-item label="Enabled"><a-select v-model:value="filters.enabled" allow-clear placeholder="All" class="case-filter"><a-select-option :value="true">Yes</a-select-option><a-select-option :value="false">No</a-select-option></a-select></a-form-item>
      <a-form-item label="Turns"><a-select v-model:value="filters.multiTurn" allow-clear placeholder="All" class="case-filter"><a-select-option :value="true">Multiple</a-select-option><a-select-option :value="false">Single</a-select-option></a-select></a-form-item>
      <a-form-item label="Sort"><a-select v-model:value="filters.sort" class="case-filter"><a-select-option v-for="value in metadata?.sortFields || []" :key="value" :value="value">{{ value }}</a-select-option></a-select></a-form-item>
      <a-form-item><a-space><a-button type="primary" html-type="submit" :loading="loading">Search</a-button><a-button html-type="button" @click="resetFilters">Reset</a-button></a-space></a-form-item>
    </a-form>
  </a-card>
  <a-card :bordered="false">
    <template #title>Evaluation cases <span class="model-subtext">({{ cases.totalElements }})</span></template>
    <template #extra><a-button v-if="dataset.status !== 'ARCHIVED'" type="primary" @click="openCase()">Add case manually</a-button></template>
    <a-space v-if="selectedIds.length && dataset.status !== 'ARCHIVED'" wrap class="case-actions"><span>{{ selectedIds.length }} selected</span><a-button size="small" @click="batch('ENABLE')">Enable</a-button><a-button size="small" @click="batch('DISABLE')">Disable</a-button><a-button size="small" danger @click="batch('DELETE')">Delete</a-button></a-space>
    <a-table row-key="id" :loading="loading" :data-source="cases.items" :pagination="pagination" :scroll="{ x: 900 }" @change="changePage">
      <a-table-column v-if="dataset.status !== 'ARCHIVED'" title="" width="42"><template #default="{ record }"><a-checkbox :checked="selectedIds.includes(record.id)" @change="toggleSelected(record.id)" /></template></a-table-column>
      <a-table-column title="Case" key="case"><template #default="{ record }"><a-button type="link" class="table-link" @click="openCase(record.id)">{{ record.caseCode }} · {{ record.name }}</a-button><p v-if="record.questionPreview" class="case-preview">{{ record.questionPreview }}</p></template></a-table-column>
      <a-table-column title="Difficulty" data-index="difficulty" width="110" />
      <a-table-column title="Behavior" data-index="expectedAnswerBehavior" width="125" />
      <a-table-column title="Turns" data-index="turnCount" width="80" />
      <a-table-column title="Enabled" key="enabled" width="90"><template #default="{ record }">{{ record.enabled ? 'Yes' : 'No' }}</template></a-table-column>
      <a-table-column title="Tags" key="tags" width="150"><template #default="{ record }">{{ record.tags.join(', ') }}</template></a-table-column>
      <a-table-column title="Origin" key="origin" width="130"><template #default="{ record }"><a-button type="link" size="small" :loading="originLoading===record.id" @click="viewOrigin(record)">View Origin</a-button></template></a-table-column>
      <a-table-column v-if="dataset.status !== 'ARCHIVED'" title="Actions" key="actions" width="230"><template #default="{ record }"><a-space><a-button type="link" size="small" @click="openCase(record.id)">Edit</a-button><a-button type="link" size="small" @click="openCopy(record)">Copy</a-button><a-button v-if="canReorder" type="link" size="small" :disabled="busy" @click="move(record.id, -1)">↑</a-button><a-button v-if="canReorder" type="link" size="small" :disabled="busy" @click="move(record.id, 1)">↓</a-button><a-button type="link" size="small" danger @click="remove(record)">Delete</a-button></a-space></template></a-table-column>
      <template #emptyText><a-empty description="No cases match the current filters." /></template>
    </a-table>
  </a-card>
  <a-modal v-model:open="originOpen" title="Published case origin" width="760px" :footer="null"><a-alert v-if="originError" type="warning" show-icon :message="originError"/><a-spin :spinning="!!originLoading"><template v-if="origin"><a-descriptions bordered size="small" :column="1"><a-descriptions-item label="Case">{{ origin.caseId }}</a-descriptions-item><a-descriptions-item label="Source type">{{ origin.originType||'Not returned' }}</a-descriptions-item><a-descriptions-item label="Source draft">{{ origin.draftId||'Not returned' }}</a-descriptions-item><a-descriptions-item label="Origin reference"><pre class="origin-payload">{{ safeJson(origin.originReference) }}</pre></a-descriptions-item><a-descriptions-item label="Source snapshot"><pre class="origin-payload">{{ safeJson(origin.sourceSnapshot) }}</pre></a-descriptions-item></a-descriptions></template><a-empty v-else-if="!originLoading&&!originError" description="No source information was returned for this case."/></a-spin></a-modal>
  <a-modal v-model:open="copyOpen" title="Copy case" :confirm-loading="busy" ok-text="Copy" @ok="copyCase">
    <a-form layout="vertical"><a-form-item label="New case code" required><a-input v-model:value="copyCode" :maxlength="100" /></a-form-item><a-form-item label="Name"><a-input v-model:value="copyName" :maxlength="200" /></a-form-item></a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Modal, message, type TablePaginationConfig } from 'ant-design-vue';
import { batchEvaluationCases, copyEvaluationCase, deleteEvaluationCase, getEvaluationDataset, getEvaluationMetadata, listEvaluationCases, listEvaluationTags, reorderEvaluationCases, type EvaluationCaseSummary, type EvaluationDataset, type EvaluationMetadata } from '@/api/evaluation';
import { getPublishedEvaluationCaseSource, type PublishedCaseSource } from '@/api/evaluationDrafts';
import type { PageResult } from '@/api/documents';
import { getApiErrorMessage } from '@/utils/http';

const { dataset } = defineProps<{ dataset: EvaluationDataset }>();
const emit = defineEmits<{ changed: [] }>();
const router = useRouter();
const metadata = ref<EvaluationMetadata>();
const tags = ref<string[]>([]);
const cases = reactive<PageResult<EvaluationCaseSummary>>({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const filters = reactive<{ query: string; difficulty?: string; behavior?: string; tag?: string; enabled?: boolean; multiTurn?: boolean; sort: string }>({ query: '', sort: 'sortOrder' });
const pagination = computed<TablePaginationConfig>(() => ({ current: cases.page + 1, pageSize: cases.size, total: cases.totalElements, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }));
const canReorder = computed(() => filters.sort === 'sortOrder' && !filters.query.trim() && !filters.difficulty && !filters.behavior && !filters.tag && filters.enabled === undefined && filters.multiTurn === undefined);
const selectedIds = ref<string[]>([]);
const loading = ref(false);
const busy = ref(false);
const error = ref('');
const revision = ref(dataset.revision);
const copyOpen = ref(false);
const copyId = ref('');
const copyCode = ref('');
const copyName = ref('');
const originOpen=ref(false),origin=ref<PublishedCaseSource>(),originError=ref(''),originLoading=ref<string>();
const safeJson=(value:unknown)=>value&&typeof value==='object'?JSON.stringify(value,null,2):'No source information was returned.';
async function viewOrigin(item:EvaluationCaseSummary){originOpen.value=true;origin.value=undefined;originError.value='';originLoading.value=item.id;try{origin.value=await getPublishedEvaluationCaseSource(item.id)}catch(cause){const status=(cause as {response?:{status?:number}})?.response?.status;if(status===404)originError.value='No published draft source is available for this case.';else if(status===403)originError.value='You do not have permission to view this case origin.';else originError.value=getApiErrorMessage(cause,'Case origin could not be loaded.')}finally{originLoading.value=undefined}}
watch(() => dataset.revision, value => { revision.value = value; });
const openCase = (caseId?: string) => void router.push({ name: caseId ? 'evaluation-case-edit' : 'evaluation-case-new', params: { datasetId: dataset.id, ...(caseId ? { caseId } : {}) } });
function changePage(value: TablePaginationConfig) { void load((value.current || 1) - 1, value.pageSize || cases.size); }
function resetFilters() { Object.assign(filters, { query: '', difficulty: undefined, behavior: undefined, tag: undefined, enabled: undefined, multiTurn: undefined, sort: 'sortOrder' }); void load(0); }
function toggleSelected(id: string) { selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter(value => value !== id) : [...selectedIds.value, id]; }
async function load(index = 0, size = cases.size) {
  loading.value = true; error.value = ''; selectedIds.value = [];
  try { Object.assign(cases, await listEvaluationCases(dataset.id, { page: index, size, query: filters.query.trim() || undefined, difficulty: filters.difficulty, behavior: filters.behavior, tag: filters.tag, enabled: filters.enabled, multiTurn: filters.multiTurn, sort: filters.sort })); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Cases could not be loaded.'); }
  finally { loading.value = false; }
}
async function afterMutation() { revision.value = (await getEvaluationDataset(dataset.id)).revision; await load(cases.page); tags.value = await listEvaluationTags(dataset.id); emit('changed'); }
function onMutationError(cause: unknown, fallback: string) {
  error.value = getApiErrorMessage(cause, fallback);
  void getEvaluationDataset(dataset.id).then(value => { revision.value = value.revision; emit('changed'); }).catch(() => {});
}
function batch(action: 'ENABLE' | 'DISABLE' | 'DELETE') {
  if (!selectedIds.value.length) return;
  Modal.confirm({ title: `${action} ${selectedIds.value.length} cases?`, okType: action === 'DELETE' ? 'danger' : 'primary', onOk: async () => {
    busy.value = true;
    try { await batchEvaluationCases(dataset.id, action, selectedIds.value, revision.value); await afterMutation(); message.success('Cases updated.'); }
    catch (cause) { onMutationError(cause, 'Cases could not be updated.'); }
    finally { busy.value = false; }
  } });
}
function remove(item: EvaluationCaseSummary) {
  Modal.confirm({ title: `Delete ${item.caseCode}?`, okType: 'danger', onOk: async () => {
    busy.value = true;
    try { await deleteEvaluationCase(dataset.id, item.id, revision.value); await afterMutation(); message.success('Case deleted.'); }
    catch (cause) { onMutationError(cause, 'Case could not be deleted.'); }
    finally { busy.value = false; }
  } });
}
function openCopy(item: EvaluationCaseSummary) { copyId.value = item.id; copyCode.value = `${item.caseCode}-COPY`; copyName.value = `${item.name} copy`; copyOpen.value = true; }
async function copyCase() {
  if (!copyCode.value.trim()) { error.value = 'Enter a unique case code.'; return; }
  busy.value = true;
  try { await copyEvaluationCase(dataset.id, copyId.value, copyCode.value.trim(), copyName.value.trim(), revision.value); copyOpen.value = false; await afterMutation(); message.success('Case copied.'); }
  catch (cause) { onMutationError(cause, 'Case could not be copied.'); }
  finally { busy.value = false; }
}
async function move(caseId: string, direction: number) {
  if (busy.value || !canReorder.value) return;
  busy.value = true;
  try {
    const first = await listEvaluationCases(dataset.id, { page: 0, size: 100, sort: 'sortOrder' });
    const ids = [...first.items.map(item => item.id)];
    for (let index = 1; index < first.totalPages; index += 1) ids.push(...(await listEvaluationCases(dataset.id, { page: index, size: 100, sort: 'sortOrder' })).items.map(item => item.id));
    const from = ids.indexOf(caseId); const to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    await reorderEvaluationCases(dataset.id, ids, revision.value);
    await afterMutation();
  } catch (cause) { onMutationError(cause, 'Cases could not be reordered.'); }
  finally { busy.value = false; }
}
onMounted(async () => {
  try { [metadata.value, tags.value] = await Promise.all([getEvaluationMetadata(), listEvaluationTags(dataset.id)]); await load(); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Case filters could not be loaded.'); }
});
</script>

<style scoped>
.case-filter { min-width: 140px; width: 175px; }
.case-actions { margin-bottom: 14px; }
.case-preview { max-width: 360px; margin: 2px 0 0; overflow: hidden; color: #7b879b; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 700px) { .case-filter { width: 100%; min-width: 0; } }
</style>
