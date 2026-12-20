<template>
  <div class="page-heading"><div><a-button type="link" @click="back">← Evaluation / Datasets / {{ dataset?.name || 'Dataset' }}</a-button><h1>{{ editing ? 'Edit evaluation case' : 'New evaluation case' }}</h1><p v-if="dataset">{{ dataset.name }} · Revision {{ dataset.revision }}</p></div><a-button v-if="editable" type="primary" :loading="saving" @click="save">Save case</a-button></div>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <a-alert v-if="dataset?.status === 'ARCHIVED'" type="info" show-icon message="This archived dataset is read-only. Restore it to draft before editing." class="page-alert" />
  <a-spin :spinning="loading">
    <EvaluationCaseForm v-if="dataset && metadata" v-model="form" :metadata="metadata" :scope-mode="dataset.scopeMode" :disabled="!editable" @add-source="openSourcePicker" />
    <div v-if="editable"><a-button type="primary" :loading="saving" @click="save">Save case</a-button></div>
  </a-spin>
  <a-modal v-model:open="sourcePickerOpen" title="Select an expected source" width="760px" :footer="null">
    <a-input-search v-model:value="sourceQuery" placeholder="Search readable document names" allow-clear class="evaluation-picker-search" @search="loadSources(0)" />
    <a-table row-key="documentId" size="small" :loading="sourceLoading" :data-source="sourcePage.items" :pagination="false" :scroll="{ x: 680 }"><a-table-column title="File" data-index="fileName" /><a-table-column title="Knowledge base" key="base"><template #default="{ record }">{{ baseName(record.knowledgeBaseId) }}</template></a-table-column><a-table-column title="Status" data-index="status" /><a-table-column title="Updated" key="updated"><template #default="{ record }">{{ new Date(record.updatedAt).toLocaleString() }}</template></a-table-column><a-table-column title=""><template #default="{ record }"><a-button type="link" :disabled="record.status !== 'COMPLETED'" @click="selectSource(record)">{{ chosenSource?.documentId === record.documentId ? 'Selected' : 'Select' }}</a-button></template></a-table-column></a-table>
    <a-pagination v-if="sourcePage.totalElements" size="small" :current="sourcePage.page + 1" :page-size="sourcePage.size" :total="sourcePage.totalElements" class="evaluation-picker-pagination" @change="changeSourcePage" />
    <template v-if="chosenSource"><a-divider /><p><strong>{{ chosenSource.fileName }}</strong> · {{ chosenSource.documentId }}</p><a-form layout="vertical"><a-form-item label="Version policy"><a-select v-model:value="sourceVersionPolicy" @change="onVersionChange"><a-select-option v-for="value in metadata?.sourceVersionPolicies || []" :key="value" :value="value">{{ value }}</a-select-option></a-select></a-form-item><template v-if="sourceVersionPolicy === 'FIXED'"><a-form-item label="Completed ingestion" required><a-select v-model:value="sourceIngestionId" :loading="ingestionsLoading" placeholder="Choose a completed version"><a-select-option v-for="ingestion in ingestions" :key="ingestion.ingestionId" :value="ingestion.ingestionId">{{ ingestion.ingestionId }} · {{ new Date(ingestion.completedAt || ingestion.startedAt).toLocaleString() }}</a-select-option></a-select></a-form-item><a-form-item label="Chunk index (zero-based, optional)"><a-input-number v-model:value="sourceChunkIndex" :min="0" :max="selectedIngestion ? selectedIngestion.chunkCount - 1 : undefined" style="width:100%" /></a-form-item></template></a-form><a-alert v-if="sourceError" type="error" show-icon :message="sourceError" class="page-alert" /><a-button type="primary" @click="addSelectedSource">Add selected source</a-button></template>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import EvaluationCaseForm from '@/components/EvaluationCaseForm.vue';
import { createCaseForm, hydrateCaseForm, toEvaluationCaseInput, validateCaseForm, type CaseForm, type SourceDraft } from '@/utils/evaluationCaseForm';
import { useRoute, useRouter } from 'vue-router';
import { message } from 'ant-design-vue';
import { createEvaluationCase, getEvaluationCase, getEvaluationDataset, getEvaluationMetadata, listAvailableEvaluationSources, updateEvaluationCase, type EvaluationCaseInput, type EvaluationDataset, type EvaluationMetadata, type ExpectedSourceInput, type ExpectedSourceView, type ReferenceFact } from '@/api/evaluation';
import { listDocumentIngestions, type DocumentItem, type IngestionItem, type PageResult } from '@/api/documents';
import { listKnowledgeBases, type KnowledgeBase } from '@/api/organization';
import { getApiErrorMessage } from '@/utils/http';
import { useTabDirty } from '@/navigation/useTabDirty';

const route = useRoute(); const router = useRouter();
const datasetId = computed(() => String(route.params.datasetId)); const caseId = computed(() => typeof route.params.caseId === 'string' ? route.params.caseId : undefined);
const editing = computed(() => !!caseId.value); const dataset = ref<EvaluationDataset>(); const metadata = ref<EvaluationMetadata>(); const bases = ref<KnowledgeBase[]>([]);
const editable = computed(() => dataset.value?.status !== 'ARCHIVED');
const loading = ref(false); const saving = ref(false); const error = ref('');
const form = reactive<CaseForm>(createCaseForm());
const dirtyTracking=ref(false),formBaseline=ref('');
useTabDirty(computed(()=>dirtyTracking.value&&JSON.stringify(form)!==formBaseline.value));
const sourcePickerOpen = ref(false); const sourceTurnIndex = ref(0); const sourceQuery = ref(''); const sourceLoading = ref(false); const sourceError = ref('');
const sourcePage = reactive<PageResult<DocumentItem>>({ items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
const chosenSource = ref<DocumentItem>(); const sourceVersionPolicy = ref('CURRENT'); const sourceIngestionId = ref<string>(); const sourceChunkIndex = ref<number>();
const ingestions = ref<IngestionItem[]>([]); const ingestionsLoading = ref(false);
const selectedIngestion = computed(() => ingestions.value.find(item => item.ingestionId === sourceIngestionId.value));
const baseName = (id: string) => bases.value.find(item => item.knowledgeBaseId === id)?.name || id;
const back = () => void router.push({ name: 'evaluation-dataset-detail', params: { datasetId: datasetId.value }, query: { tab: 'cases' } });
const changeSourcePage = (value: number) => void loadSources(value - 1);

async function load() {
  loading.value = true; error.value = '';
  try {
    metadata.value = await getEvaluationMetadata();
    dataset.value = await getEvaluationDataset(datasetId.value);
    bases.value = await listKnowledgeBases();
    Object.assign(form, createCaseForm(metadata.value.difficulties[0] || ''));
    if (caseId.value) {
      const item = await getEvaluationCase(datasetId.value, caseId.value);
      Object.assign(form, hydrateCaseForm(item, metadata.value.difficulties[0] || ''));
    }
    formBaseline.value=JSON.stringify(form);dirtyTracking.value=true;
  } catch (cause) { error.value = getApiErrorMessage(cause, 'Case could not be loaded.'); }
  finally { loading.value = false; }
}
async function save() {
  if (!dataset.value || !editable.value) return;
  const problem = validateCaseForm(form, dataset.value.scopeMode, metadata.value); if (problem) { error.value = problem; return; }
  const body: EvaluationCaseInput = toEvaluationCaseInput(form, dataset.value.revision);
  saving.value = true; error.value = '';
  try {
    if (caseId.value) await updateEvaluationCase(datasetId.value, caseId.value, body);
    else await createEvaluationCase(datasetId.value, body);
    formBaseline.value=JSON.stringify(form);
    message.success('Case saved.'); back();
  } catch (cause) { error.value = `${getApiErrorMessage(cause, 'Case could not be saved.')} If the dataset revision changed, reload before retrying.`; }
  finally { saving.value = false; }
}
function openSourcePicker(index: number) { sourceTurnIndex.value = index; chosenSource.value = undefined; sourceVersionPolicy.value = metadata.value?.sourceVersionPolicies.includes('CURRENT') ? 'CURRENT' : metadata.value?.sourceVersionPolicies[0] || 'CURRENT'; sourceIngestionId.value = undefined; sourceChunkIndex.value = undefined; sourceQuery.value = ''; sourceError.value = ''; sourcePickerOpen.value = true; void loadSources(0); }
async function loadSources(index: number) { sourceLoading.value = true; sourceError.value = ''; try { Object.assign(sourcePage, await listAvailableEvaluationSources(datasetId.value, index, sourcePage.size, sourceQuery.value.trim() || undefined)); } catch (cause) { sourceError.value = getApiErrorMessage(cause, 'Sources could not be loaded.'); } finally { sourceLoading.value = false; } }
async function selectSource(item: DocumentItem) { chosenSource.value = item; sourceIngestionId.value = undefined; sourceChunkIndex.value = undefined; if (sourceVersionPolicy.value === 'FIXED') await loadIngestions(item.documentId); }
function onVersionChange() { sourceIngestionId.value = undefined; sourceChunkIndex.value = undefined; if (sourceVersionPolicy.value === 'FIXED' && chosenSource.value) void loadIngestions(chosenSource.value.documentId); }
async function loadIngestions(documentId: string) {
  ingestionsLoading.value = true; sourceError.value = ''; ingestions.value = [];
  try { let pageIndex = 0; while (true) { const result = await listDocumentIngestions(documentId, pageIndex, 100); ingestions.value.push(...result.items.filter(item => item.status === 'COMPLETED')); if (pageIndex + 1 >= result.totalPages) break; pageIndex += 1; } }
  catch (cause) { sourceError.value = getApiErrorMessage(cause, 'Document versions could not be loaded.'); }
  finally { ingestionsLoading.value = false; }
}
function addSelectedSource() {
  const item = chosenSource.value; if (!item) return;
  if (sourceVersionPolicy.value === 'FIXED' && !selectedIngestion.value) { sourceError.value = 'Choose a completed ingestion.'; return; }
  if (sourceChunkIndex.value != null && (!selectedIngestion.value || sourceChunkIndex.value >= selectedIngestion.value.chunkCount)) { sourceError.value = 'Chunk index is outside the selected ingestion.'; return; }
  const source: SourceDraft = { documentId: item.documentId, fileName: item.fileName, versionPolicy: sourceVersionPolicy.value, ...(sourceVersionPolicy.value === 'FIXED' ? { ingestionId: sourceIngestionId.value, ...(sourceChunkIndex.value != null ? { chunkIndex: sourceChunkIndex.value } : {}) } : {}) };
  const turn = form.turns[sourceTurnIndex.value]; if (!turn) return;
  if (turn.expectedSources.some(existing => existing.documentId === source.documentId && existing.versionPolicy === source.versionPolicy && existing.ingestionId === source.ingestionId && existing.chunkIndex === source.chunkIndex)) { sourceError.value = 'This source is already selected for the turn.'; return; }
  turn.expectedSources.push(source); sourcePickerOpen.value = false;
}
onMounted(load);
</script>

<style scoped>
.evaluation-section { margin-bottom: 18px; }
.evaluation-row-remove { margin-top: 30px; }
.evaluation-notes { margin-top: 16px; }
.evaluation-source-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 5px 0; }
.evaluation-picker-search { margin-bottom: 12px; }
.evaluation-picker-pagination { margin-top: 12px; text-align: right; }
</style>
