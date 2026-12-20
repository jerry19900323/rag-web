<template>
  <div class="page-heading"><div><h1>Upload document</h1><p>Preview document chunks, then submit the file for indexing.</p></div></div>
  <a-alert v-if="errorMessage" :message="errorMessage" type="error" show-icon closable class="page-alert" @close="errorMessage = ''" />
  <a-row :gutter="[20, 20]">
    <a-col :xs="24" :xl="8">
      <a-card title="Document settings" :bordered="false">
        <a-form layout="vertical">
          <a-form-item label="Upload mode"><a-radio-group v-model:value="uploadMode" @change="handleModeChange"><a-radio-button value="new">New document</a-radio-button><a-radio-button value="replace">Replace existing</a-radio-button></a-radio-group></a-form-item>
          <a-form-item v-if="uploadMode === 'new'" label="Knowledge base" required><a-select v-model:value="knowledgeBaseId" placeholder="Choose a base you can maintain"><a-select-option v-for="base in maintainableBases" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId">{{ base.name }}</a-select-option></a-select></a-form-item>
          <template v-else>
            <a-form-item label="Find document by name"><a-input-search v-model:value="targetQuery" placeholder="Search existing filenames" :loading="searchingTargets" @search="handleTargetSearch" /></a-form-item>
            <a-table row-key="documentId" size="small" :data-source="targets.items" :loading="searchingTargets" :pagination="targetPagination" :scroll="{ x: 520 }" @change="handleTargetPageChange">
              <a-table-column title="File name" data-index="fileName" />
              <a-table-column title="Knowledge base"><template #default="{ record }">{{ baseName(record.knowledgeBaseId) }}</template></a-table-column>
              <a-table-column title="Updated"><template #default="{ record }">{{ formatDate(record.updatedAt) }}</template></a-table-column>
              <a-table-column title=""><template #default="{ record }"><a-button type="link" :disabled="record.status === 'PROCESSING'" @click="selectedTarget = record">{{ record.status === 'PROCESSING' ? 'Processing' : selectedTarget?.documentId === record.documentId ? 'Selected' : 'Select' }}</a-button></template></a-table-column>
            </a-table>
            <a-alert v-if="selectedTarget" type="info" show-icon :message="`Replacing ${selectedTarget.fileName} in ${baseName(selectedTarget.knowledgeBaseId)}`" style="margin-bottom:16px" />
          </template>
          <a-form-item label="File" required>
            <a-upload-dragger :file-list="fileList" :before-upload="selectFile" :max-count="1" accept=".txt,.md,.markdown,.pdf,.docx,.pptx,.xlsx,.html,.htm" @remove="removeFile">
              <p class="ant-upload-drag-icon"><InboxOutlined /></p><p class="ant-upload-text">Drop a document here or click to browse</p><p class="ant-upload-hint">TXT, Markdown, PDF, DOCX, PPTX, XLSX, or HTML. Maximum file size: 50 MB.</p>
            </a-upload-dragger>
          </a-form-item>
          <a-row :gutter="12">
            <a-col :span="12"><a-form-item label="Maximum characters"><a-input-number v-model:value="settings.maxCharacters" :min="100" :max="10000" style="width: 100%" /></a-form-item></a-col>
            <a-col :span="12"><a-form-item label="Overlap characters"><a-input-number v-model:value="settings.overlapCharacters" :min="0" :max="9999" style="width: 100%" /></a-form-item></a-col>
          </a-row>
          <div class="form-actions">
            <a-button :loading="previewing" :disabled="!selectedFile" @click="handlePreview"><EyeOutlined /> Preview chunks</a-button>
            <a-button type="primary" :loading="indexing" :disabled="!selectedFile || uploadMode === 'new' && !knowledgeBaseId || uploadMode === 'replace' && !selectedTarget" @click="handleIndex"><DatabaseOutlined /> {{ uploadMode === 'replace' ? 'Replace document' : 'Start indexing' }}</a-button>
          </div>
        </a-form>
      </a-card>
    </a-col>
    <a-col :xs="24" :xl="16">
      <a-card title="Chunk preview" :bordered="false" :loading="previewing">
        <a-empty v-if="!preview" description="Select a document and preview it to inspect the generated chunks." />
        <template v-else>
          <a-descriptions bordered size="small" :column="4" class="preview-summary">
            <a-descriptions-item label="File">{{ preview.fileName }}</a-descriptions-item><a-descriptions-item label="Type">{{ preview.documentType }}</a-descriptions-item>
            <a-descriptions-item label="Characters">{{ preview.characterCount }}</a-descriptions-item><a-descriptions-item label="Chunks">{{ preview.chunkCount }}</a-descriptions-item>
          </a-descriptions>
          <a-collapse>
            <a-collapse-panel v-for="chunk in preview.chunks" :key="chunk.index" :header="`Chunk ${chunk.index + 1} · ${chunk.characterCount} characters · [${chunk.startOffset}, ${chunk.endOffset})`">
              <pre class="chunk-content">{{ chunk.content }}</pre>
              <div v-if="chunk.sourceReferences.length" class="source-references"><a-tag v-for="(source, index) in chunk.sourceReferences" :key="index">{{ sourceLabel(source) }}</a-tag></div>
            </a-collapse-panel>
          </a-collapse>
        </template>
      </a-card>
    </a-col>
  </a-row>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Upload, message, type TablePaginationConfig } from 'ant-design-vue';
import type { UploadFile } from 'ant-design-vue';
import { DatabaseOutlined, EyeOutlined, InboxOutlined } from '@ant-design/icons-vue';
import { indexDocumentAsync, listReplacementTargets, previewDocument, replaceDocumentAsync } from '@/api/documents';
import type { DocumentItem, DocumentPreview, PageResult, SourceReference } from '@/api/documents';
import { getApiErrorMessage } from '@/utils/http';
import { listKnowledgeBases } from '@/api/organization';
import type { KnowledgeBase } from '@/api/organization';
import { useTabDirty } from '@/navigation/useTabDirty';

const router = useRouter();
const selectedFile = ref<File | null>(null);
const fileList = ref<UploadFile[]>([]);
const uploadMode = ref<'new' | 'replace'>('new');
const targetQuery = ref('');
const appliedTargetQuery = ref('');
const searchingTargets = ref(false);
const selectedTarget = ref<DocumentItem | null>(null);
const targets = reactive<PageResult<DocumentItem>>({ items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
const targetPagination = computed<TablePaginationConfig>(() => ({ current: targets.page + 1, pageSize: targets.size, total: targets.totalElements, showSizeChanger: false }));
const settings = reactive({ maxCharacters: 800, overlapCharacters: 100 });
const preview = ref<DocumentPreview | null>(null);
const previewing = ref(false);
const indexing = ref(false);
const errorMessage = ref('');
const bases = ref<KnowledgeBase[]>([]);
const maintainableBases = computed(() => bases.value.filter(base => base.canMaintain));
const knowledgeBaseId = ref<string>();
useTabDirty(computed(()=>!!selectedFile.value||indexing.value));
onMounted(async () => { try { bases.value = await listKnowledgeBases(); if (maintainableBases.value.length === 1) knowledgeBaseId.value = maintainableBases.value[0]!.knowledgeBaseId; } catch (error) { errorMessage.value = getApiErrorMessage(error); } });
const baseName = (id: string) => bases.value.find(base => base.knowledgeBaseId === id)?.name || id;
const formatDate = (value: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function handleModeChange() {
  selectedTarget.value = null;
  if (uploadMode.value === 'replace') void loadTargets(0);
}
async function loadTargets(page: number) {
  searchingTargets.value = true;
  errorMessage.value = '';
  try { Object.assign(targets, await listReplacementTargets(page, targets.size, appliedTargetQuery.value)); }
  catch (error) { errorMessage.value = getApiErrorMessage(error, 'Existing documents could not be loaded.'); }
  finally { searchingTargets.value = false; }
}
function handleTargetSearch() {
  selectedTarget.value = null;
  appliedTargetQuery.value = targetQuery.value.trim();
  void loadTargets(0);
}
function handleTargetPageChange(page: TablePaginationConfig) {
  void loadTargets((page.current || 1) - 1);
}

function selectFile(file: File) {
  if (file.size > 50 * 1024 * 1024) {
    message.error('The file must be 50 MB or smaller.');
    return Upload.LIST_IGNORE;
  }
  selectedFile.value = file;
  fileList.value = [{ uid: file.name, name: file.name, status: 'done', originFileObj: file as UploadFile['originFileObj'] }];
  preview.value = null;
  return false;
}
function removeFile() { selectedFile.value = null; fileList.value = []; preview.value = null; return true; }
function validate() {
  if (!selectedFile.value) return 'Select a document first.';
  if (settings.overlapCharacters >= settings.maxCharacters) return 'Overlap characters must be smaller than maximum characters.';
  return '';
}
async function handlePreview() {
  const validation = validate();
  if (validation) return message.warning(validation);
  previewing.value = true; errorMessage.value = '';
  try { preview.value = await previewDocument(selectedFile.value!, settings); }
  catch (error) { errorMessage.value = getApiErrorMessage(error, 'The document could not be previewed.'); }
  finally { previewing.value = false; }
}
async function handleIndex() {
  const validation = validate();
  if (validation) return message.warning(validation);
  if (uploadMode.value === 'new' && !knowledgeBaseId.value) return message.warning('Choose a knowledge base.');
  if (uploadMode.value === 'replace' && !selectedTarget.value) return message.warning('Select a document to replace.');
  indexing.value = true; errorMessage.value = '';
  try {
    const result = uploadMode.value === 'replace'
      ? await replaceDocumentAsync(selectedTarget.value!.documentId, selectedFile.value!, settings)
      : await indexDocumentAsync(selectedFile.value!, settings, knowledgeBaseId.value!);
    await router.push({ name: 'documents', query: { upload: result.documentId } });
  } catch (error) { errorMessage.value = getApiErrorMessage(error, 'The document could not be submitted for indexing.'); }
  finally { indexing.value = false; }
}
function sourceLabel(source: SourceReference) {
  const location = source.pageNumber ? `Page ${source.pageNumber}` : source.slideNumber ? `Slide ${source.slideNumber}` : source.sheetName || source.sectionTitle;
  return [source.elementType, location].filter(Boolean).join(' · ');
}
</script>
