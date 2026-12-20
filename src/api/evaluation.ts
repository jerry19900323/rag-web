import { http } from '@/utils/http';
import type { PageResult, DocumentItem } from '@/api/documents';

const root = '/api/evaluation-datasets';
const path = (id: string) => `${root}/${encodeURIComponent(id)}`;
const casePath = (datasetId: string, caseId: string) => `${path(datasetId)}/cases/${encodeURIComponent(caseId)}`;

export interface EvaluationMetadata {
  datasetStatuses: string[];
  scopeModes: string[];
  difficulties: string[];
  expectedAnswerBehaviors: string[];
  expectedRoutes: string[];
  sourceVersionPolicies: string[];
  importStrategies: string[];
  sortFields: string[];
}
export interface EvaluationDataset {
  id: string; name: string; description: string; institutionId: string; ownerId: number;
  scopeMode: string; status: string; revision: number; knowledgeBaseIds: string[];
  caseCount: number; enabledCaseCount: number; turnCount: number; createdAt: string; updatedAt: string;
}
export interface DatasetInput { name: string; description: string; scopeMode: string; knowledgeBaseIds: string[]; expectedRevision?: number }
export interface DatasetStats { caseCount: number; enabledCaseCount: number; turnCount: number; scoredTurnCount: number; sourceCount: number; unavailableSourceCount: number }
export interface ReferenceFact { fact: string; expectedValue: string; expectedSupport: string }
export interface ExpectedSourceInput { documentId?: string; fileName?: string; versionPolicy: string; ingestionId?: string; chunkIndex?: number }
export interface ExpectedSourceView extends ExpectedSourceInput { id: string; fileNameSnapshot?: string | null; available: boolean; unavailableReason: string | null }
export interface EvaluationTurnInput {
  turnIndex: number; question: string; evaluationEnabled: boolean; referenceAnswer?: string;
  expectedAnswerBehavior?: string; expectedRoute?: string; requiredKeywords: string[];
  forbiddenKeywords: string[]; referenceFacts: ReferenceFact[]; notes: string;
  expectedSources: ExpectedSourceInput[];
}
export interface EvaluationTurn extends Omit<EvaluationTurnInput, 'expectedSources'> { id: string; expectedSources: ExpectedSourceView[] }
export interface EvaluationCaseInput {
  caseCode: string; name: string; description: string; difficulty: string; tags: string[];
  enabled: boolean; sortOrder: number; turns: EvaluationTurnInput[]; expectedRevision: number;
}
export interface EvaluationCase extends Omit<EvaluationCaseInput, 'expectedRevision' | 'turns'> {
  id: string; datasetId: string; multiTurn: boolean; expectedAnswerBehavior: string | null;
  turns: EvaluationTurn[]; createdAt: string; updatedAt: string;
}
export interface EvaluationCaseSummary extends Omit<EvaluationCase, 'turns' | 'description' | 'createdAt'> {
  turnCount: number; questionPreview: string;
}
export interface ImportIssue { location: string; field: string; reason: string; severity: string }
export interface ImportPreview {
  datasetRevision: number; totalCases: number; totalTurns: number;
  expectedNewCount: number; expectedUpdateCount: number; errorCount: number; warningCount: number;
  unresolvedSources: string[]; issues: ImportIssue[];
}
export interface ImportResult { createdCount: number; updatedCount: number; revision: number }
export interface DatasetFilters { page: number; size: number; query?: string; status?: string; knowledgeBaseId?: string; createdBy?: number; sort?: string }
export interface CaseFilters { page: number; size: number; caseCode?: string; query?: string; difficulty?: string; tag?: string; enabled?: boolean; multiTurn?: boolean; behavior?: string; sort?: string }

export const getEvaluationMetadata = async () => (await http.get<EvaluationMetadata>(`${root}/metadata`)).data;
export const listEvaluationDatasets = async (params: DatasetFilters) => (await http.get<PageResult<EvaluationDataset>>(root, { params })).data;
export const getEvaluationDataset = async (id: string) => (await http.get<EvaluationDataset>(path(id))).data;
export const createEvaluationDataset = async (body: DatasetInput) => (await http.post<EvaluationDataset>(root, body)).data;
export const updateEvaluationDataset = async (id: string, body: DatasetInput) => (await http.put<EvaluationDataset>(path(id), body)).data;
export const deleteEvaluationDataset = async (id: string, expectedRevision: number) => { await http.delete(path(id), { params: { expectedRevision } }); };
export const setEvaluationDatasetStatus = async (id: string, action: 'activate' | 'archive' | 'restore', expectedRevision: number) => (await http.post<EvaluationDataset>(`${path(id)}/${action}`, { expectedRevision })).data;
export const copyEvaluationDataset = async (id: string, name: string) => (await http.post<EvaluationDataset>(`${path(id)}/copy`, { name })).data;
export const getEvaluationStats = async (id: string) => (await http.get<DatasetStats>(`${path(id)}/stats`)).data;
export const listEvaluationCases = async (id: string, params: CaseFilters) => (await http.get<PageResult<EvaluationCaseSummary>>(`${path(id)}/cases`, { params })).data;
export const getEvaluationCase = async (id: string, caseId: string) => (await http.get<EvaluationCase>(casePath(id, caseId))).data;
export const createEvaluationCase = async (id: string, body: EvaluationCaseInput) => (await http.post<EvaluationCase>(`${path(id)}/cases`, body)).data;
export const updateEvaluationCase = async (id: string, caseId: string, body: EvaluationCaseInput) => (await http.put<EvaluationCase>(casePath(id, caseId), body)).data;
export const deleteEvaluationCase = async (id: string, caseId: string, expectedRevision: number) => { await http.delete(casePath(id, caseId), { params: { expectedRevision } }); };
export const copyEvaluationCase = async (id: string, caseId: string, caseCode: string, name: string, expectedRevision: number) => (await http.post<EvaluationCase>(`${casePath(id, caseId)}/copy`, { caseCode, name, expectedRevision })).data;
export const batchEvaluationCases = async (id: string, action: 'ENABLE' | 'DISABLE' | 'DELETE', caseIds: string[], expectedRevision: number) => { await http.post(`${path(id)}/cases/batch`, { caseIds, ...(action === 'DELETE' ? {} : { enabled: action === 'ENABLE' }), expectedRevision }, { params: { action } }); };
export const reorderEvaluationCases = async (id: string, caseIds: string[], expectedRevision: number) => { await http.post(`${path(id)}/cases/reorder`, { caseIds, expectedRevision }); };
export const listEvaluationTags = async (id: string) => (await http.get<string[]>(`${path(id)}/tags`)).data;
export const listAvailableEvaluationSources = async (id: string, page: number, size: number, query?: string) => (await http.get<PageResult<DocumentItem>>(`${path(id)}/available-sources`, { params: { page, size, query } })).data;
export const downloadEvaluationExport = async (id: string, format: 'json' | 'xlsx') => (await http.get<Blob>(`${path(id)}/export`, { params: { format }, responseType: 'blob' })).data;
export const downloadEvaluationTemplate = async () => (await http.get<Blob>(`${root}/template`, { params: { format: 'xlsx' }, responseType: 'blob' })).data;
const importForm = (file: File, strategy: string, expectedRevision?: number) => {
  const form = new FormData(); form.append('file', file); form.append('strategy', strategy);
  if (expectedRevision !== undefined) form.append('expectedRevision', String(expectedRevision));
  return form;
};
export const validateEvaluationImport = async (id: string, file: File, strategy: string) => (await http.post<ImportPreview>(`${path(id)}/imports/validate`, importForm(file, strategy))).data;
export const commitEvaluationImport = async (id: string, file: File, strategy: string, expectedRevision: number) => (await http.post<ImportResult>(`${path(id)}/imports`, importForm(file, strategy, expectedRevision))).data;
