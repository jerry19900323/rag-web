import { http } from '@/utils/http';
import type { PageResult } from '@/api/documents';
import type { EvaluationCaseInput } from '@/api/evaluation';

const root = '/api/evaluation-case-drafts';
const draftPath = (id: string) => `${root}/${encodeURIComponent(id)}`;

export interface EvaluationDraft extends Record<string, unknown> {
  draftId: string; targetDatasetId: string; originType: string; reviewStatus: string; revision: number;
  caseInput: Record<string, unknown>; sourceSnapshot?: Record<string, unknown> | null; shareOriginContent?: boolean;
}
export interface DraftPageQuery { datasetId: string; page: number; size: number; status?: string; originType?: string }
export interface DraftSearchQuery { datasetId?: string; datasetIds?: string[]; status?: string; reviewStatus?: string; originType?: string; createdBy?: number; keyword?: string; createdFrom?: string; createdTo?: string; updatedFrom?: string; updatedTo?: string; sort?: 'updatedAt'|'createdAt'|'status'|'originType'; direction?: 'ASC'|'DESC'; page: number; size: number }
export interface AuthoredDraftRequest { datasetId: string; originType: 'MANUAL'; caseInput: EvaluationCaseInput; sourceReference?: Record<string, unknown> }
export interface PublishedCaseSource { caseId: string; draftId: string; originType: string; originReference?: Record<string, unknown>; sourceSnapshot?: Record<string, unknown> }
export interface HistoryEligibilityTurn { turnId: string; requestId: string; turnIndex: number; createdAt: string; status: string; originalQuestion: string; hasOriginalAnswer: boolean }
export interface HistoryEligibility { conversationIdPresent: boolean; eligibleTurnCount: number; maxSelectableTurns: number; turns: HistoryEligibilityTurn[]; legacyTurnsUnavailable?: string }
export interface ChatDraftPreviewTurn { turnIndex: number; requestId: string; turnId?: string | null; originalQuestion: string; retrievalQuestion?: string | null; originalAnswer?: string | null; originalAnswerAvailable: boolean; actualRoute?: string | null; actualAnswerBehavior?: string | null; traceStatus: string; traceAvailable: boolean; evaluationEnabled: boolean }
export interface ChatDraftSourceOption { turnIndex: number; documentId?: string | null; ingestionId?: string | null; chunkIndex?: number | null; fileNameSnapshot?: string | null; citationNumber?: number | null; sourceType: string; available: boolean; unavailableReason?: string | null; defaultVersionPolicy: string }
export interface ChatDraftPreview { originType: string; dataset: { datasetId: string; revision: number; scopeMode: string; knowledgeBaseIds: string[] }; conversationId: string; turns: ChatDraftPreviewTurn[]; sourceOptions: ChatDraftSourceOption[]; duplicate: { sameOrigin: boolean; sameQuestionSequence: boolean; questionHash: string }; warnings: { code: string; message: string }[]; caseDefaults: { caseCode: string; name: string }; referenceAnswerPolicy: string }
export type DraftSourceStatus = 'VALID' | 'NO_ACCESS' | 'DOCUMENT_DELETED' | 'SCOPE_CONFLICT' | 'VERSION_INVALID' | 'CHUNK_NOT_FOUND' | 'CHUNK_REQUIRED' | 'UNVERIFIABLE';
export interface DraftSourceValidationTurn { turnIndex: number; sources: Array<{ documentId?: string; fileName?: string; versionPolicy: string; ingestionId?: string; chunkIndex?: number }> }
export interface DraftSourceValidationResult { turnIndex: number; sourceIndex: number; status: DraftSourceStatus; reason?: string; documentId?: string; fileName?: string; ingestionId?: string; chunkIndex?: number }
export interface DraftSourceValidationResponse { datasetId: string; draftId: string; validatedAt: string; results: DraftSourceValidationResult[] }
export interface DraftSourcePreviewLocator { turnIndex: number; sourceIndex: number }
export interface DraftSourcePreviewItem extends DraftSourceValidationResult { contentAvailable: boolean; content?: string | null; contentLength?: number; truncated?: boolean; fileName?: string; pageNumber?: number; page?: number; chapter?: string; chunkIndex?: number; startOffset?: number; endOffset?: number; reason?: string }
export interface DraftSourcePreviewResponse { draftId: string; previewedAt: string; items: DraftSourcePreviewItem[] }
export interface RevisionedPublishItem { draftId: string; expectedDraftRevision: number }
export interface RevisionedBatchPublishResponse { results: Record<string, unknown>[]; finalDatasetRevisions: Record<string, number> }
export const listEvaluationDrafts = async (params: DraftPageQuery) => (await http.get<PageResult<EvaluationDraft>>(root, { params })).data;
export const searchEvaluationDrafts = async (params: DraftSearchQuery) => {
  const result = (await http.get<PageResult<EvaluationDraft>>(`${root}/search`, { params, paramsSerializer: { serialize: values => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined || value === null || value === '') continue;
      for (const item of Array.isArray(value) ? value : [value]) query.append(key, String(item));
    }
    return query.toString();
  } } })).data;
  return { ...result, items: result.items.map(item => ({ ...item, targetDatasetId: item.targetDatasetId || String(item.datasetId || '') })) };
};
export const getEvaluationDraft = async (id: string) => (await http.get<EvaluationDraft>(draftPath(id))).data;
export const createManualEvaluationDraft = async (body: AuthoredDraftRequest) => (await http.post<EvaluationDraft>(root, body)).data;
export const getPublishedEvaluationCaseSource = async (caseId: string) => (await http.get<PublishedCaseSource>(`${root}/published-cases/${encodeURIComponent(caseId)}/source`)).data;
export const deleteEvaluationDraft = async (id: string, expectedRevision: number) => { await http.delete(draftPath(id), { params: { expectedRevision } }); };
export const getChatDraftEligibility = async (conversationId: string) => (await http.get<HistoryEligibility>(`${root}/history/${encodeURIComponent(conversationId)}/eligibility`)).data;
export const previewChatDraft = async (body: { datasetId: string; conversationId: string; requestIds: string[]; scoredRequestIds: string[]; includeOriginalContent: boolean }) => (await http.post<ChatDraftPreview>(`${root}/history/preview`, body)).data;
export const createChatDraft = async (body: { history: { datasetId: string; conversationId: string; requestIds: string[]; scoredRequestIds: string[]; includeOriginalContent: boolean }; caseInput: EvaluationCaseInput; useOriginalAnswersAsReference: boolean }) => (await http.post<EvaluationDraft>(`${root}/history`, body)).data;
export const createResultDraft = async (body: Record<string, unknown>) => (await http.post<EvaluationDraft>(`${root}/evaluation-results`, body)).data;
export const updateEvaluationDraft = async (id: string, revision: number, body: EvaluationCaseInput, shareOriginContent?: boolean) => (await http.put<EvaluationDraft>(draftPath(id), body, { params: { expectedRevision: revision, ...(shareOriginContent === undefined ? {} : { shareOriginContent }) } })).data;
export const submitEvaluationDraft = async (id: string, revision: number) => (await http.post<EvaluationDraft>(`${draftPath(id)}/submit`, undefined, { params: { expectedRevision: revision } })).data;
export const batchSubmitEvaluationDrafts = async (items: { draftId: string; expectedRevision: number }[]) => (await http.post<Record<string, unknown>[]>(`${root}/batch/submit`, items)).data;
export const reviewEvaluationDraft = async (id: string, revision: number, body: { decision: string; note?: string }) => (await http.post<EvaluationDraft>(`${draftPath(id)}/review`, body, { params: { expectedRevision: revision } })).data;
export const batchReviewEvaluationDrafts = async (items: { draftId: string; expectedRevision: number; review: { decision: string; note?: string } }[]) => (await http.post<Record<string, unknown>[]>(`${root}/batch/review`, { items })).data;
export const publishEvaluationDraft = async (id: string, body: { expectedDraftRevision: number; expectedDatasetRevision: number; confirmSharedPublication: boolean }) => (await http.post<Record<string, unknown>>(`${draftPath(id)}/publish`, body)).data;
export const batchPublishEvaluationDrafts = async (items: { draftId: string; expectedDraftRevision: number; expectedDatasetRevision: number }[], confirmSharedPublication: boolean) => (await http.post<Record<string, unknown>[]>(`${root}/batch/publish`, { items, confirmSharedPublication })).data;
export const validateEvaluationDraftSources = async (body: { draftId?: string; datasetId?: string; turns?: DraftSourceValidationTurn[] }) => (await http.post<DraftSourceValidationResponse>(`${root}/sources/validate`, body)).data;
export const previewEvaluationDraftSources = async (body: { draftId: string; sources: DraftSourcePreviewLocator[]; maxCharacters?: number }) => (await http.post<DraftSourcePreviewResponse>(`${root}/sources/preview`, body)).data;
export const batchPublishEvaluationDraftsV2 = async (items: RevisionedPublishItem[], expectedDatasetRevisions: Record<string, number>, confirmSharedPublication: boolean) => (await http.post<RevisionedBatchPublishResponse>(`${root}/batch/publish/v2`, { items, expectedDatasetRevisions, confirmSharedPublication })).data;
export const listEvaluationDraftReviews = async (id: string) => (await http.get<Record<string, unknown>[]>(`${draftPath(id)}/reviews`)).data;
export const checkEvaluationDraftDuplicates = async (body: Record<string, unknown>) => (await http.post<Record<string, unknown>>(`${root}/duplicates/check`, body)).data;
