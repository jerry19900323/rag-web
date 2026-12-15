import { http } from '@/utils/http';

export type DocumentType = 'TEXT' | 'MARKDOWN' | 'PDF' | 'DOCX' | 'PPTX' | 'XLSX' | 'HTML';
export type ProcessingStatus = 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type SummaryStatus = 'GENERATED' | 'PARTIAL' | 'FALLBACK';
export type SummaryCoverage = 'FULL' | 'PARTIAL' | 'UNKNOWN';

export interface PageResult<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface SourceReference {
  pageNumber: number | null;
  slideNumber: number | null;
  sheetName: string | null;
  sectionTitle: string | null;
  elementType: string;
  sourceUrl?: string | null;
  sourceTitle?: string | null;
  webPageNumber?: number | null;
}

export interface DocumentChunk {
  index: number;
  startOffset: number;
  endOffset: number;
  characterCount: number;
  content: string;
  sourceReferences: SourceReference[];
}

export interface DocumentPreview {
  fileName: string;
  documentType: DocumentType;
  characterCount: number;
  chunkCount: number;
  maxCharacters: number;
  overlapCharacters: number;
  chunks: DocumentChunk[];
}

export interface IndexDocumentResult {
  documentId: string;
  knowledgeBaseId: string;
  ingestionId: string;
  fileName: string;
  documentType: DocumentType;
  documentHash: string;
  characterCount: number;
  chunkCount: number;
  summary?: string | null;
  summaryStatus?: SummaryStatus | null;
  summaryCoverage?: SummaryCoverage | null;
  indexedAt: string;
}

export type IndexJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

export interface IndexDocumentJob {
  jobId: string;
  status: IndexJobStatus;
  documentId: string;
  ingestionId: string;
  knowledgeBaseId: string;
  error: string | null;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface DocumentItem {
  documentId: string;
  knowledgeBaseId: string;
  fileName: string;
  documentType: DocumentType;
  documentHash: string;
  characterCount: number;
  chunkCount: number;
  summary?: string | null;
  summaryStatus?: SummaryStatus | null;
  summaryCoverage?: SummaryCoverage | null;
  currentIngestionId: string | null;
  status: ProcessingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RebuildSummaryResult {
  documentId: string;
  documentVersion: string;
  summary: string;
  status: SummaryStatus;
  coverage: SummaryCoverage;
  processedWindows: number;
  totalWindows: number;
}

export interface IngestionItem {
  ingestionId: string;
  documentId: string;
  documentHash: string;
  status: ProcessingStatus;
  characterCount: number;
  chunkCount: number;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ChunkSettings {
  maxCharacters: number;
  overlapCharacters: number;
}

function createUploadForm(file: File, settings: ChunkSettings, documentId?: string, knowledgeBaseId?: string) {
  const form = new FormData();
  form.append('file', file);
  form.append('maxCharacters', String(settings.maxCharacters));
  form.append('overlapCharacters', String(settings.overlapCharacters));
  if (documentId?.trim()) form.append('documentId', documentId.trim());
  if (knowledgeBaseId) form.append('knowledgeBaseId', knowledgeBaseId);
  return form;
}

export async function previewDocument(file: File, settings: ChunkSettings) {
  const { data } = await http.post<DocumentPreview>('/api/documents/preview', createUploadForm(file, settings));
  return data;
}

export async function indexDocument(file: File, settings: ChunkSettings, documentId?: string, knowledgeBaseId?: string) {
  const { data } = await http.post<IndexDocumentResult>('/api/documents/index', createUploadForm(file, settings, documentId, knowledgeBaseId));
  return data;
}

export async function indexDocumentAsync(file: File, settings: ChunkSettings, knowledgeBaseId: string) {
  const { data } = await http.post<IndexDocumentJob>('/api/documents/index/async', createUploadForm(file, settings, undefined, knowledgeBaseId));
  return data;
}

export async function listReplacementTargets(page = 0, size = 20, document?: string) {
  const { data } = await http.get<PageResult<DocumentItem>>('/api/documents/replacement-targets', {
    params: { page, size, ...(document?.trim() ? { document: document.trim() } : {}) },
  });
  return data;
}

export async function replaceDocumentAsync(documentId: string, file: File, settings: ChunkSettings) {
  const { data } = await http.post<IndexDocumentJob>(
    `/api/documents/${encodeURIComponent(documentId)}/index/async`,
    createUploadForm(file, settings),
  );
  return data;
}

export async function listDocuments(page = 0, size = 20, document?: string, knowledgeBaseId?: string) {
  const { data } = await http.get<PageResult<DocumentItem>>('/api/documents', {
    params: { page, size, ...(document?.trim() ? { document: document.trim() } : {}), ...(knowledgeBaseId ? { knowledgeBaseId } : {}) },
  });
  return data;
}

export async function getDocument(documentId: string) {
  const { data } = await http.get<DocumentItem>(`/api/documents/${encodeURIComponent(documentId)}`);
  return data;
}

export async function moveDocumentToKnowledgeBase(documentId: string, knowledgeBaseId: string) {
  const { data } = await http.put<DocumentItem>(`/api/documents/${encodeURIComponent(documentId)}/knowledge-base`, { knowledgeBaseId });
  return data;
}

export async function rebuildDocumentSummary(documentId: string) {
  const { data } = await http.post<RebuildSummaryResult>(`/api/documents/${encodeURIComponent(documentId)}/summary/rebuild`);
  return data;
}

export async function deleteDocument(documentId: string) {
  await http.delete(`/api/documents/${encodeURIComponent(documentId)}`);
}

export async function listDocumentIngestions(documentId: string, page = 0, size = 20) {
  const { data } = await http.get<PageResult<IngestionItem>>(`/api/documents/${encodeURIComponent(documentId)}/ingestions`, {
    params: { page, size },
  });
  return data;
}
