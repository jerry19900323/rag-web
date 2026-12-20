<template>
  <div class="page-heading">
    <div><h1>Documents</h1><p>Manage indexed source documents and inspect their current status.</p></div>
    <a-space><a-button :loading="loading" @click="refreshList"><ReloadOutlined /> Refresh</a-button><a-button v-if="bases.some(base => base.canMaintain)" type="primary" @click="$router.push({ name: 'document-upload' })"><PlusOutlined /> Upload document</a-button></a-space>
  </div>
  <a-alert v-if="acceptedUploadId" type="info" show-icon class="page-alert" :message="`Document ${acceptedUploadId} has been accepted and is being processed. Refresh the document list manually to check its status.`" />
  <a-alert v-if="errorMessage" :message="errorMessage" type="error" show-icon closable class="page-alert" @close="errorMessage = ''" />
  <a-card :bordered="false" class="query-card">
    <a-form layout="inline" @submit.prevent="handleSearch">
      <a-form-item label="Document">
        <a-input v-model:value="queryDocument" allow-clear placeholder="Enter a document name" class="document-query-input" @press-enter="handleSearch" />
      </a-form-item>
      <a-form-item label="Knowledge base"><a-select v-model:value="selectedBaseId" allow-clear placeholder="All readable bases" style="min-width:190px" @change="handleSearch"><a-select-option v-for="base in bases.filter(base => base.canRead)" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId">{{ base.name }}</a-select-option></a-select></a-form-item>
      <a-form-item>
        <a-space>
          <a-button type="primary" :loading="loading" @click="handleSearch"><SearchOutlined /> Search</a-button>
          <a-button :disabled="loading" @click="handleReset">Reset</a-button>
        </a-space>
      </a-form-item>
    </a-form>
  </a-card>
  <a-card :bordered="false">
    <a-table row-key="documentId" :columns="columns" :data-source="data.items" :loading="loading" :pagination="pagination" @change="handleTableChange">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'fileName'"><a-button type="link" class="table-link" @click="$router.push({ name: 'document-detail', params: { documentId: record.documentId } })">{{ record.fileName }}</a-button><small class="document-id">{{ record.documentId }}</small><a-tooltip v-if="record.summary" :title="record.summary"><p class="document-summary">{{ record.summary }}</p></a-tooltip><a-tag v-if="record.summaryStatus === 'FALLBACK' || record.summaryCoverage === 'PARTIAL'" color="orange">{{ record.summaryStatus === 'FALLBACK' ? 'Fallback summary' : 'Partial summary' }}</a-tag></template>
        <template v-else-if="column.key === 'documentType'"><a-tag>{{ record.documentType }}</a-tag></template>
        <template v-else-if="column.key === 'status'"><a-badge :status="badgeStatus(record.status)" :text="record.status" /></template>
        <template v-else-if="column.key === 'updatedAt'">{{ formatDate(record.updatedAt) }}</template>
        <template v-else-if="column.key === 'actions'"><a-space><a-button type="link" :disabled="deletingId === record.documentId" @click="$router.push({ name: 'document-detail', params: { documentId: record.documentId } })">View</a-button><a-button v-if="bases.find(base => base.knowledgeBaseId === record.knowledgeBaseId)?.canMaintain" type="link" :disabled="!!deletingId" @click="openBindingEditor(record)">Edit</a-button><a-button v-if="bases.find(base => base.knowledgeBaseId === record.knowledgeBaseId)?.canMaintain" type="link" danger :loading="deletingId === record.documentId" :disabled="!!deletingId && deletingId !== record.documentId" @click="confirmDelete(record)">Delete</a-button></a-space></template>
      </template>
      <template #emptyText><a-empty description="No documents have been indexed yet." /></template>
    </a-table>
  </a-card>
  <a-modal v-model:open="bindingEditorOpen" title="Edit document binding" :confirm-loading="savingBinding" :ok-button-props="{ disabled: !targetBaseId || targetBaseId === editingDocument?.knowledgeBaseId }" @ok="saveBinding">
    <a-alert v-if="errorMessage" :message="errorMessage" type="error" show-icon style="margin-bottom:16px" />
    <a-descriptions v-if="editingDocument" :column="1" bordered style="margin-bottom:16px">
      <a-descriptions-item label="Document">{{ editingDocument.fileName }}</a-descriptions-item>
      <a-descriptions-item label="Document ID">{{ editingDocument.documentId }}</a-descriptions-item>
      <a-descriptions-item label="Status">{{ editingDocument.status }}</a-descriptions-item>
      <a-descriptions-item label="Type">{{ editingDocument.documentType }}</a-descriptions-item>
      <a-descriptions-item label="Summary">{{ editingDocument.summary || 'No summary available.' }}</a-descriptions-item>
      <a-descriptions-item label="Current knowledge base">{{ baseName(editingDocument.knowledgeBaseId) }}</a-descriptions-item>
    </a-descriptions>
    <a-form-item label="Move to knowledge base" required><a-select v-model:value="targetBaseId" placeholder="Choose a knowledge base you can maintain"><a-select-option v-for="base in maintainableBases" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId">{{ base.name }}</a-select-option></a-select></a-form-item>
  </a-modal>
</template>

<script setup lang="ts">
import axios from 'axios';
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons-vue';
import { Modal, message, type TablePaginationConfig } from 'ant-design-vue';
import { deleteDocument, getDocument, listDocuments, moveDocumentToKnowledgeBase } from '@/api/documents';
import type { DocumentItem, PageResult, ProcessingStatus } from '@/api/documents';
import { listKnowledgeBases } from '@/api/organization';
import type { KnowledgeBase } from '@/api/organization';
import { getApiErrorMessage } from '@/utils/http';

const loading = ref(false);
const route = useRoute();
const router = useRouter();
const acceptedUploadId = computed(() => typeof route.query.upload === 'string' ? route.query.upload : '');
const bases = ref<KnowledgeBase[]>([]);
const selectedBaseId = ref<string>();
const deletingId = ref('');
const bindingEditorOpen = ref(false), savingBinding = ref(false), editingDocument = ref<DocumentItem | null>(null), targetBaseId = ref<string>();
const maintainableBases = computed(() => bases.value.filter(base => base.canMaintain));
const baseName = (id: string) => bases.value.find(base => base.knowledgeBaseId === id)?.name || id;
const errorMessage = ref('');
const queryDocument = ref('');
const appliedFilter = ref('');
const data = reactive<PageResult<DocumentItem>>({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const columns = [
  { title: 'Document', key: 'fileName', dataIndex: 'fileName' },
  { title: 'Type', key: 'documentType', dataIndex: 'documentType', width: 110 },
  { title: 'Status', key: 'status', dataIndex: 'status', width: 130 },
  { title: 'Characters', dataIndex: 'characterCount', width: 120 },
  { title: 'Chunks', dataIndex: 'chunkCount', width: 90 },
  { title: 'Updated', key: 'updatedAt', dataIndex: 'updatedAt', width: 190 },
  { title: '', key: 'actions', width: 230 },
];
const pagination = computed<TablePaginationConfig>(() => ({ current: data.page + 1, pageSize: data.size, total: data.totalElements, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }));
const badgeStatus = (status: ProcessingStatus) => ({ PROCESSING: 'processing', COMPLETED: 'success', FAILED: 'error' } as const)[status];
const formatDate = (value: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

async function load(page = data.page, size = data.size) {
  loading.value = true;
  errorMessage.value = '';
  try { Object.assign(data, await listDocuments(page, size, appliedFilter.value, selectedBaseId.value)); }
  catch (error) { errorMessage.value = getApiErrorMessage(error, 'Documents could not be loaded.'); }
  finally { loading.value = false; }
}
async function refreshList() {
  await load();
  if (acceptedUploadId.value) await router.replace({ query: { ...route.query, upload: undefined } });
}
async function handleSearch() {
  appliedFilter.value = queryDocument.value.trim();
  await load(0, data.size);
}
function handleReset() {
  queryDocument.value = '';
  appliedFilter.value = '';
  selectedBaseId.value = undefined;
  void load(0, 20);
}
function handleTableChange(page: TablePaginationConfig) {
  void load((page.current || 1) - 1, page.pageSize || 20);
}
function openBindingEditor(item: DocumentItem) {
  editingDocument.value = item;
  targetBaseId.value = item.knowledgeBaseId;
  errorMessage.value = '';
  bindingEditorOpen.value = true;
}
async function saveBinding() {
  const item = editingDocument.value;
  if (!item || !targetBaseId.value || targetBaseId.value === item.knowledgeBaseId) return;
  savingBinding.value = true;
  errorMessage.value = '';
  try {
    await moveDocumentToKnowledgeBase(item.documentId, targetBaseId.value);
    bindingEditorOpen.value = false;
    await load(data.page, data.size);
    if (!data.items.length && data.page > 0 && !errorMessage.value) await load(data.page - 1, data.size);
    message.success('Document binding updated.');
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    const failure = getApiErrorMessage(error, 'The document binding could not be updated.');
    if (status === 403 || status === 404) {
      try { bases.value = await listKnowledgeBases(); } catch { /* Preserve the original error. */ }
    }
    if (status === 404) await load(data.page, data.size);
    if (status === 409) {
      try { editingDocument.value = await getDocument(item.documentId); } catch { await load(data.page, data.size); }
    }
    errorMessage.value = failure;
  }
  finally { savingBinding.value = false; }
}
function confirmDelete(item: DocumentItem) {
  Modal.confirm({
    title: `Delete ${item.fileName}?`,
    content: `This permanently deletes document ${item.documentId}, all indexed passages, and its ingestion history.`,
    okText: 'Delete permanently', okType: 'danger',
    onOk: () => removeDocument(item.documentId),
  });
}
async function removeDocument(id: string) {
  deletingId.value = id; errorMessage.value = '';
  try {
    await deleteDocument(id);
    await refreshAfterRemoval();
    message.success('Document deleted.');
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (status === 404) { await refreshAfterRemoval(); errorMessage.value = 'The document was already removed. The list has been refreshed.'; }
    else errorMessage.value = status === 403 ? 'Maintenance access changed. Refresh the page and try again.' : getApiErrorMessage(error, 'The document could not be deleted. Please retry.');
  } finally { deletingId.value = ''; }
}
async function refreshAfterRemoval() {
  await load(data.page, data.size);
  if (!data.items.length && data.page > 0 && !errorMessage.value) await load(data.page - 1, data.size);
}
onMounted(async () => { try { bases.value = await listKnowledgeBases(); } catch (error) { errorMessage.value = getApiErrorMessage(error); } await load(); });
</script>
