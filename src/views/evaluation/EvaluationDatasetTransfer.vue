<template>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <a-card v-if="dataset.status !== 'ARCHIVED'" title="Add a case manually" :bordered="false" class="transfer-section">
    <p class="model-subtext">Create one case with its question, expected answer, scoring criteria, and optional sources. No file is needed.</p>
    <a-button type="primary" @click="emit('manual')">Add case manually</a-button>
  </a-card>
  <a-card title="Export" :bordered="false" class="transfer-section">
    <p class="model-subtext">Download the dataset and its accessible cases.</p>
    <a-space wrap><a-button @click="download('json')">Export JSON</a-button><a-button @click="download('xlsx')">Export XLSX</a-button><a-button @click="downloadTemplate">Download XLSX template</a-button></a-space>
  </a-card>
  <a-card v-if="dataset.status !== 'ARCHIVED'" title="Bulk import cases" :bordered="false">
    <p class="model-subtext">Choose a JSON or XLSX file, validate it, then review the result before committing.</p>
    <a-space wrap class="transfer-controls">
      <input type="file" accept=".json,.xlsx" aria-label="Evaluation import file" @change="chooseFile" />
      <a-select v-model:value="strategy" class="strategy-select" @change="preview = null"><a-select-option v-for="value in metadata?.importStrategies || []" :key="value" :value="value">{{ value }}</a-select-option></a-select>
      <a-button :loading="busy" :disabled="!file" @click="validate">Validate import</a-button>
    </a-space>
    <p class="model-subtext">Maximum file size: 5 MiB. Validation does not change the dataset.</p>
    <template v-if="preview">
      <a-alert :type="preview.errorCount ? 'error' : 'info'" show-icon :message="`Revision ${preview.datasetRevision}: ${preview.expectedNewCount} new, ${preview.expectedUpdateCount} updates, ${preview.errorCount} errors, ${preview.warningCount} warnings`" class="page-alert" />
      <p>Cases: {{ preview.totalCases }} · Turns: {{ preview.totalTurns }}</p>
      <p v-if="preview.unresolvedSources.length">Unresolved sources: {{ preview.unresolvedSources.join(', ') }}</p>
      <a-table v-if="preview.issues.length" size="small" :data-source="preview.issues" :pagination="{ pageSize: 10 }" :scroll="{ x: 650 }" :row-key="issueKey"><a-table-column title="Severity" data-index="severity" width="90" /><a-table-column title="Location" data-index="location" /><a-table-column title="Field" data-index="field" /><a-table-column title="Reason" data-index="reason" /></a-table>
      <a-button type="primary" :loading="busy" :disabled="preview.errorCount > 0 || preview.datasetRevision !== dataset.revision" @click="commit">Commit validated import</a-button>
    </template>
  </a-card>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Modal, message } from 'ant-design-vue';
import { commitEvaluationImport, downloadEvaluationExport, downloadEvaluationTemplate, getEvaluationMetadata, validateEvaluationImport, type EvaluationDataset, type EvaluationMetadata, type ImportIssue, type ImportPreview } from '@/api/evaluation';
import { getApiErrorMessage } from '@/utils/http';

const { dataset } = defineProps<{ dataset: EvaluationDataset }>();
const emit = defineEmits<{ changed: []; manual: [] }>();
const metadata = ref<EvaluationMetadata>();
const strategy = ref('ADD_ONLY');
const file = ref<File | null>(null);
const preview = ref<ImportPreview | null>(null);
const busy = ref(false);
const error = ref('');
const issueKey = (_: ImportIssue, index: number) => index;
watch(() => dataset.revision, () => { preview.value = null; });
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function download(format: 'json' | 'xlsx') {
  error.value = '';
  try { saveBlob(await downloadEvaluationExport(dataset.id, format), `evaluation-dataset-${dataset.id}.${format}`); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Export could not be downloaded.'); }
}
async function downloadTemplate() {
  error.value = '';
  try { saveBlob(await downloadEvaluationTemplate(), 'evaluation-dataset-template.xlsx'); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Template could not be downloaded.'); }
}
function chooseFile(event: Event) {
  const selected = (event.target as HTMLInputElement).files?.[0] || null;
  error.value = ''; preview.value = null; file.value = null;
  if (selected && selected.size > 5 * 1024 * 1024) { error.value = 'Import file must be 5 MiB or smaller.'; return; }
  if (selected && !/\.(json|xlsx)$/i.test(selected.name)) { error.value = 'Choose a JSON or XLSX file.'; return; }
  file.value = selected;
}
async function validate() {
  if (!file.value) return;
  busy.value = true; error.value = ''; preview.value = null;
  try { preview.value = await validateEvaluationImport(dataset.id, file.value, strategy.value); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Import validation failed.'); }
  finally { busy.value = false; }
}
function commit() {
  if (!file.value || !preview.value || preview.value.errorCount || preview.value.datasetRevision !== dataset.revision) return;
  Modal.confirm({ title: 'Commit validated import?', content: `${preview.value.expectedNewCount} new cases and ${preview.value.expectedUpdateCount} updates will be written.`, onOk: async () => {
    busy.value = true; error.value = '';
    try {
      const result = await commitEvaluationImport(dataset.id, file.value!, strategy.value, preview.value!.datasetRevision);
      message.success(`Imported ${result.createdCount} new and ${result.updatedCount} updated cases.`);
      preview.value = null; file.value = null; emit('changed');
    } catch (cause) { preview.value = null; error.value = `${getApiErrorMessage(cause, 'Import failed.')} Validate the file again before retrying.`; emit('changed'); }
    finally { busy.value = false; }
  } });
}
onMounted(async () => {
  try { metadata.value = await getEvaluationMetadata(); strategy.value = metadata.value.importStrategies[0] || 'ADD_ONLY'; }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Import options could not be loaded.'); }
});
</script>

<style scoped>
.transfer-section { margin-bottom: 18px; }
.transfer-controls { margin: 10px 0; }
.strategy-select { width: 230px; }
</style>
