<template>
  <div class="page-heading">
    <div><a-button type="link" class="back-link" @click="$router.push({ name: 'documents' })"><ArrowLeftOutlined /> Documents</a-button><h1>{{ document?.fileName || 'Document details' }}</h1><p>{{ documentId }}</p></div>
    <a-space wrap><a-button @click="$router.push({ name: 'search', query: { documentId } })"><SearchOutlined /> Search passages</a-button><a-button @click="$router.push({ name: 'ask', query: { documentId } })"><CommentOutlined /> Ask about document</a-button><a-button v-if="canMaintain && document" :disabled="loading || deleting || rebuilding" @click="openBindingEditor">Edit binding</a-button><a-button v-if="canMaintain" :disabled="!document || document.status !== 'COMPLETED' || loading || deleting" :loading="rebuilding" @click="rebuildSummary"><ReloadOutlined /> Rebuild summary</a-button><a-button @click="load"><ReloadOutlined /> Refresh</a-button><a-button v-if="canMaintain && document" danger :loading="deleting" @click="confirmDelete">Delete document</a-button></a-space>
  </div>
  <a-alert v-if="errorMessage" :message="errorMessage" type="error" show-icon class="page-alert" />
  <a-spin :spinning="loading || deleting || rebuilding">
    <a-card v-if="document" title="Metadata" :bordered="false" class="detail-card">
      <a-descriptions bordered :column="2">
        <a-descriptions-item label="Document ID">{{ document.documentId }}</a-descriptions-item><a-descriptions-item label="Status"><a-badge :status="badgeStatus(document.status)" :text="document.status" /></a-descriptions-item>
        <a-descriptions-item label="File name">{{ document.fileName }}</a-descriptions-item><a-descriptions-item label="Type">{{ document.documentType }}</a-descriptions-item>
        <a-descriptions-item label="Summary" :span="2">{{ document.summary || 'No summary available.' }}</a-descriptions-item>
        <a-descriptions-item label="Summary status"><a-tag v-if="document.summaryStatus" :color="document.summaryStatus === 'GENERATED' ? 'green' : 'orange'">{{ document.summaryStatus }}</a-tag><span v-else>Unknown</span></a-descriptions-item>
        <a-descriptions-item label="Summary coverage"><a-tag v-if="document.summaryCoverage" :color="document.summaryCoverage === 'FULL' ? 'green' : 'orange'">{{ document.summaryCoverage }}</a-tag><span v-else>Unknown</span></a-descriptions-item>
        <a-descriptions-item v-if="summaryResult" label="Last rebuild" :span="2">{{ summaryResult.processedWindows }} / {{ summaryResult.totalWindows }} windows processed for {{ summaryResult.documentVersion }}</a-descriptions-item>
        <a-descriptions-item label="Characters">{{ document.characterCount }}</a-descriptions-item><a-descriptions-item label="Chunks">{{ document.chunkCount }}</a-descriptions-item>
        <a-descriptions-item label="Current ingestion">{{ document.currentIngestionId || (document.status === 'PROCESSING' ? 'Indexing in progress' : '—') }}</a-descriptions-item><a-descriptions-item label="Updated">{{ formatDate(document.updatedAt) }}</a-descriptions-item>
        <a-descriptions-item label="Document hash" :span="2"><code class="hash-value">{{ document.documentHash }}</code></a-descriptions-item>
      </a-descriptions>
    </a-card>
    <a-card title="Ingestion history" :bordered="false">
      <a-table row-key="ingestionId" :columns="columns" :data-source="ingestions.items" :pagination="pagination" @change="handleTableChange">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'"><a-badge :status="badgeStatus(record.status)" :text="record.status" /></template>
          <template v-else-if="column.key === 'startedAt'">{{ formatDate(record.startedAt) }}</template>
          <template v-else-if="column.key === 'completedAt'">{{ record.completedAt ? formatDate(record.completedAt) : '—' }}</template>
          <template v-else-if="column.key === 'errorMessage'"><span :class="{ 'error-text': record.errorMessage }">{{ record.errorMessage || '—' }}</span></template>
        </template>
        <template #emptyText><a-empty description="No ingestion attempts were found." /></template>
      </a-table>
    </a-card>
  </a-spin>
  <a-modal v-model:open="bindingEditorOpen" title="Edit document binding" :confirm-loading="savingBinding" :ok-button-props="{ disabled: !targetBaseId || targetBaseId === document?.knowledgeBaseId }" @ok="saveBinding">
    <a-alert v-if="errorMessage" :message="errorMessage" type="error" show-icon style="margin-bottom:16px" />
    <a-descriptions v-if="document" :column="1" bordered style="margin-bottom:16px">
      <a-descriptions-item label="Document">{{ document.fileName }}</a-descriptions-item>
      <a-descriptions-item label="Document ID">{{ document.documentId }}</a-descriptions-item>
      <a-descriptions-item label="Status">{{ document.status }}</a-descriptions-item>
      <a-descriptions-item label="Type">{{ document.documentType }}</a-descriptions-item>
      <a-descriptions-item label="Summary">{{ document.summary || 'No summary available.' }}</a-descriptions-item>
      <a-descriptions-item label="Current knowledge base">{{ baseName(document.knowledgeBaseId) }}</a-descriptions-item>
    </a-descriptions>
    <a-form-item label="Move to knowledge base" required><a-select v-model:value="targetBaseId" placeholder="Choose a knowledge base you can maintain"><a-select-option v-for="base in maintainableBases" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId">{{ base.name }}</a-select-option></a-select></a-form-item>
  </a-modal>
</template>

<script setup lang="ts">
import axios from 'axios';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Modal, message, type TablePaginationConfig } from 'ant-design-vue';
import { ArrowLeftOutlined, CommentOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons-vue';
import { deleteDocument, getDocument, listDocumentIngestions, moveDocumentToKnowledgeBase, rebuildDocumentSummary } from '@/api/documents';
import type { DocumentItem, IngestionItem, PageResult, ProcessingStatus, RebuildSummaryResult } from '@/api/documents';
import { listKnowledgeBases } from '@/api/organization';
import type { KnowledgeBase } from '@/api/organization';
import { getApiErrorMessage } from '@/utils/http';

const route = useRoute();
const router = useRouter();
const bases = ref<KnowledgeBase[]>([]);
const canMaintain = computed(() => bases.value.find(base => base.knowledgeBaseId === document.value?.knowledgeBaseId)?.canMaintain === true);
const documentId = computed(() => String(route.params.documentId));
const document = ref<DocumentItem | null>(null);
const loading = ref(false);
const deleting = ref(false);
const rebuilding = ref(false);
const bindingEditorOpen = ref(false), savingBinding = ref(false), targetBaseId = ref<string>();
const maintainableBases = computed(() => bases.value.filter(base => base.canMaintain));
const baseName = (id: string) => bases.value.find(base => base.knowledgeBaseId === id)?.name || id;
const summaryResult = ref<RebuildSummaryResult | null>(null);
const errorMessage = ref('');
const ingestions = reactive<PageResult<IngestionItem>>({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const columns = [
  { title: 'Ingestion ID', dataIndex: 'ingestionId' }, { title: 'Status', key: 'status', dataIndex: 'status', width: 130 },
  { title: 'Characters', dataIndex: 'characterCount', width: 120 }, { title: 'Chunks', dataIndex: 'chunkCount', width: 90 },
  { title: 'Started', key: 'startedAt', dataIndex: 'startedAt', width: 190 }, { title: 'Completed', key: 'completedAt', dataIndex: 'completedAt', width: 190 },
  { title: 'Error', key: 'errorMessage', dataIndex: 'errorMessage' },
];
const pagination = computed<TablePaginationConfig>(() => ({ current: ingestions.page + 1, pageSize: ingestions.size, total: ingestions.totalElements, showSizeChanger: true }));
const badgeStatus = (status: ProcessingStatus) => ({ PROCESSING: 'processing', COMPLETED: 'success', FAILED: 'error' } as const)[status];
const formatDate = (value: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

async function load(page = 0, size = ingestions.size) {
  loading.value = true; errorMessage.value = '';
  try {
    const [metadata, history, availableBases] = await Promise.all([getDocument(documentId.value), listDocumentIngestions(documentId.value, page, size), listKnowledgeBases()]);
    bases.value = availableBases;
    document.value = metadata; Object.assign(ingestions, history);
  } catch (error) { errorMessage.value = getApiErrorMessage(error, 'Document details could not be loaded.'); }
  finally { loading.value = false; }
}
function handleTableChange(page: TablePaginationConfig) { void load((page.current || 1) - 1, page.pageSize || 20); }
async function rebuildSummary() {
  if (!document.value || document.value.status !== 'COMPLETED' || rebuilding.value) return;
  rebuilding.value = true; errorMessage.value = '';
  try {
    const result = await rebuildDocumentSummary(documentId.value);
    summaryResult.value = result;
    document.value = await getDocument(documentId.value);
    message.success(result.coverage === 'FULL' ? 'Summary rebuilt.' : 'Summary rebuilt with partial or fallback coverage.');
  } catch (error) { errorMessage.value = getApiErrorMessage(error, 'The summary could not be rebuilt.'); }
  finally { rebuilding.value = false; }
}
function openBindingEditor() {
  if (!document.value) return;
  targetBaseId.value = document.value.knowledgeBaseId;
  errorMessage.value = '';
  bindingEditorOpen.value = true;
}
async function saveBinding() {
  if (!document.value || !targetBaseId.value || targetBaseId.value === document.value.knowledgeBaseId) return;
  savingBinding.value = true;
  errorMessage.value = '';
  try {
    document.value = await moveDocumentToKnowledgeBase(documentId.value, targetBaseId.value);
    bindingEditorOpen.value = false;
    message.success('Document binding updated.');
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    const failure = getApiErrorMessage(error, 'The document binding could not be updated.');
    if (status === 403 || status === 404) {
      try { bases.value = await listKnowledgeBases(); } catch { /* Preserve the original error. */ }
    }
    if (status === 404 || status === 409) {
      try { document.value = await getDocument(documentId.value); } catch { document.value = null; }
    }
    errorMessage.value = failure;
  }
  finally { savingBinding.value = false; }
}
function confirmDelete() {
  if (!document.value) return;
  Modal.confirm({
    title: `Delete ${document.value.fileName}?`,
    content: `This permanently deletes document ${documentId.value}, all indexed passages, and its ingestion history.`,
    okText: 'Delete permanently', okType: 'danger',
    onOk: removeDocument,
  });
}
async function removeDocument() {
  deleting.value = true; errorMessage.value = '';
  try {
    await deleteDocument(documentId.value);
    message.success('Document deleted.');
    await router.replace({ name: 'documents' });
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (status === 404) { message.info('The document was already removed.'); await router.replace({ name: 'documents' }); }
    else errorMessage.value = status === 403 ? 'Maintenance access changed. Refresh the page and try again.' : getApiErrorMessage(error, 'The document could not be deleted. Please retry.');
  } finally { deleting.value = false; }
}
watch(documentId, () => { summaryResult.value = null; void load(); });
onMounted(() => load());
</script>
