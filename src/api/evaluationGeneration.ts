import { http } from '@/utils/http';
import type { PageResult } from '@/api/documents';

const root = '/api/evaluation-generation';
const taskPath = (id: string) => `${root}/tasks/${encodeURIComponent(id)}`;
export type GenerationStatus = 'CREATED' | 'QUEUED' | 'RUNNING' | 'PARTIAL' | 'COMPLETED' | 'FAILED' | 'CANCELLING' | 'CANCELLED';
export interface GenerationModelCapability { status: string; purpose?: string; provider?: string; modelId?: string; promptVersion?: string; reason?: string }
export interface GenerationCapabilities { model: GenerationModelCapability; semanticDuplicateDetection: { configuredEnabled: boolean; status: string; threshold: number; maxEmbeddingCallsPerTask: number; maxExistingCandidates: number; provider?: string; modelId?: string; reason?: string }; promptVersion: string; questionTypes: string[]; difficulty: string[]; expectedBehavior: string[]; limits: { maxTargetCases: number; maxChunks: number; maxCalls: number; chunksPerCall: number; maxTokensPerCall: number; maxTaskTokenBudget: number; maxSemanticEmbeddingCalls: number; maxSemanticCandidates: number } }
export interface ChunkRangeInput { documentId: string; startChunkIndex: number; endChunkIndex: number }
export interface GenerationCreateInput {
  taskName: string; description?: string; datasetId: string; knowledgeBaseIds?: string[]; documentIds?: string[]; targetCases: number;
  language?: string; questionTypes?: string[]; difficultyDistribution?: Record<string, number>; multiTurnRatio: number; maxTurns: number;
  allowCrossDocument: boolean; includeNoAnswer: boolean; includePartial: boolean; idempotencyKey?: string; seed?: number;
  maxModelCalls?: number; maxOutputTokens?: number; maxTokenBudget?: number; chunkRanges?: ChunkRangeInput[]; semanticDuplicateCheck?: boolean;
}
export interface GenerationSemanticResult { status: string; riskLevel?: 'HIGH' | 'LOW' | 'NONE' | 'UNKNOWN' | string; matchedType?: 'CASE' | 'DRAFT' | string | null; matchedId?: string | null; cosineSimilarity?: number | null; method?: string | null; modelKey?: string | null; reason?: string | null; embeddingCalls?: number | null; manualConfirmation?: boolean }
export interface GenerationTask extends Record<string, unknown> { task_id?: string; taskId?: string; id?: string; status: GenerationStatus; task_name?: string; taskName?: string; target_dataset_id?: string; targetDatasetId?: string; generated_count?: number; generatedCount?: number; failed_count?: number; failedCount?: number; duplicate_count?: number; duplicateCount?: number; invalid_count?: number; invalidCount?: number; semantic_risk_count?: number; semanticRiskCount?: number; semantic_status?: string; semanticStatus?: string; model_call_count?: number; modelCallCount?: number; total_chunks?: number; totalChunks?: number; qualityStatistics?: Record<string, unknown> }
export interface GenerationProgress { taskId: string; status: GenerationStatus; totalChunks: number; completedBatches: number; generatedCount: number; duplicateCount: number; semanticRiskCount?: number; semanticEmbeddingCallCount?: number; semanticStatus?: string; invalidCount: number; failedCount: number; modelCallCount: number; promptTokens?: number | null; completionTokens?: number | null }
export interface GenerationValidation { valid: boolean; datasetId: string; documentCount: number; sourceChunkCount: number; sourceSnapshot: Record<string, unknown>; estimatedMaximumCalls: number; model: Record<string, unknown>; warnings: string[] }
export const getGenerationCapabilities = async () => (await http.get<GenerationCapabilities>(`${root}/capabilities`)).data;
export const validateGeneration = async (body: GenerationCreateInput) => (await http.post<GenerationValidation>(`${root}/validate`, body)).data;
export const previewGenerationScope = async (body: GenerationCreateInput) => (await http.post<GenerationValidation>(`${root}/scope-preview`, body)).data;
export const createGenerationTask = async (body: GenerationCreateInput) => (await http.post<GenerationTask>(`${root}/tasks`, body)).data;
export const listGenerationTasks = async (params: { page: number; size: number; status?: string }) => (await http.get<PageResult<GenerationTask>>(`${root}/tasks`, { params })).data;
export const getGenerationTask = async (id: string) => (await http.get<GenerationTask>(taskPath(id))).data;
export const getGenerationProgress = async (id: string) => (await http.get<GenerationProgress>(`${taskPath(id)}/progress`)).data;
export const listGenerationResults = async (id: string, params: { page: number; size: number }) => (await http.get<PageResult<Record<string, unknown>>>(`${taskPath(id)}/results`, { params })).data;
export const listGenerationDrafts = async (id: string, params: { page: number; size: number }) => (await http.get<PageResult<Record<string, unknown>>>(`${taskPath(id)}/drafts`, { params })).data;
export const startGenerationTask = async (id: string, retryFailed = false) => (await http.post<GenerationTask>(`${taskPath(id)}/start`, undefined, { params: retryFailed ? { retryFailed: true } : undefined })).data;
export const cancelGenerationTask = async (id: string) => (await http.post<GenerationTask>(`${taskPath(id)}/cancel`)).data;
export const retryGenerationFailures = async (id: string) => (await http.post<GenerationTask>(`${taskPath(id)}/retry-failed`)).data;
export const copyGenerationTask = async (id: string, body: { name?: string; idempotencyKey: string; seed?: number; regenerateSeed?: boolean }) => (await http.post<GenerationTask>(`${taskPath(id)}/copy`, body)).data;
