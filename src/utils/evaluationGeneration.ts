import type { GenerationCapabilities, GenerationCreateInput, GenerationProgress, GenerationStatus, GenerationTask } from '@/api/evaluationGeneration';

export const generationStatuses: GenerationStatus[] = ['CREATED', 'QUEUED', 'RUNNING', 'PARTIAL', 'COMPLETED', 'FAILED', 'CANCELLING', 'CANCELLED'];
export const generationTerminalStatuses = new Set<GenerationStatus>(['PARTIAL', 'COMPLETED', 'FAILED', 'CANCELLED']);
export const generationRunnableStatuses = new Set<GenerationStatus>(['CREATED']);
export const generationCancellableStatuses = new Set<GenerationStatus>(['QUEUED', 'RUNNING']);
export const generationPollingStatuses = new Set<GenerationStatus>(['QUEUED', 'RUNNING', 'CANCELLING']);
export function field(record: Record<string, unknown> | undefined, camel: string, snake = camel.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)): unknown { return record?.[camel] ?? record?.[snake]; }
export function stringField(record: Record<string, unknown> | undefined, camel: string, fallback = 'N/A'): string { const value = field(record, camel); return typeof value === 'string' && value ? value : fallback; }
export function numberField(record: Record<string, unknown> | undefined, camel: string): number | null { const value = field(record, camel); return typeof value === 'number' && Number.isFinite(value) ? value : null; }
export function objectValue(value: unknown): Record<string, unknown> | undefined { if (typeof value === 'string') { try { const parsed: unknown = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : undefined; } catch { return undefined; } } return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined; }
export function taskIdOf(task: GenerationTask): string { const id = field(task, 'taskId') ?? task.id; return typeof id === 'string' ? id : ''; }
export function taskNameOf(task: GenerationTask): string { return stringField(task, 'taskName', 'Generation task'); }
export function generationProgressPercent(progress: GenerationProgress | undefined, targetCases: number | null): number | null {
  if (!progress || !targetCases || targetCases < 1) return null;
  return Math.max(0, Math.min(100, Math.round((progress.generatedCount + progress.duplicateCount + progress.invalidCount + progress.failedCount) / targetCases * 100)));
}
export function generationCapabilityMessage(capabilities: GenerationCapabilities | undefined): string | undefined {
  const model = capabilities?.model;
  if (!model) return 'Generation model capability is unavailable.';
  if (model.status === 'AVAILABLE' && model.purpose === 'EVALUATION_GENERATION') return undefined;
  if (model.status === 'EXTERNAL_DATA_NOT_AUTHORIZED') return 'External evaluation data is not authorized for this model provider.';
  if (model.status === 'MODEL_NOT_CONFIGURED') return 'No EVALUATION_GENERATION model is configured.';
  if (model.status === 'MODEL_DISABLED') return 'The configured EVALUATION_GENERATION model connection is disabled.';
  return model.reason || `Generation model is unavailable (${model.status}).`;
}
export function buildGenerationPayload(input: GenerationCreateInput): GenerationCreateInput {
  const taskName = input.taskName.trim();
  if (!taskName) throw new Error('Task name is required.');
  if (!input.datasetId) throw new Error('Select a target evaluation dataset.');
  if (!Number.isInteger(input.targetCases) || input.targetCases < 1) throw new Error('Target cases must be a positive whole number.');
  if (!Number.isFinite(input.multiTurnRatio) || input.multiTurnRatio < 0 || input.multiTurnRatio > 1) throw new Error('Multi-turn ratio must be between 0 and 1.');
  if (!Number.isInteger(input.maxTurns) || input.maxTurns < 1 || input.maxTurns > 30) throw new Error('Maximum turns must be between 1 and 30.');
  const difficulty = input.difficultyDistribution || {};
  if (Object.values(difficulty).some(value => !Number.isInteger(value) || value < 0) || Object.values(difficulty).reduce((sum, value) => sum + value, 0) !== 100) throw new Error('Difficulty distribution must contain non-negative whole percentages totaling 100.');
  if (!input.questionTypes?.length) throw new Error('Select at least one question type.');
  if (input.maxModelCalls !== undefined && (!Number.isInteger(input.maxModelCalls) || input.maxModelCalls < 1)) throw new Error('Maximum model calls must be a positive whole number.');
  if (input.maxOutputTokens !== undefined && (!Number.isInteger(input.maxOutputTokens) || input.maxOutputTokens < 256)) throw new Error('Output tokens per call must be at least 256.');
  if (input.maxTokenBudget !== undefined && (!Number.isInteger(input.maxTokenBudget) || input.maxTokenBudget < 1000)) throw new Error('Task token budget must be at least 1000.');
  if (input.chunkRanges?.some(range => !range.documentId || !Number.isInteger(range.startChunkIndex) || !Number.isInteger(range.endChunkIndex) || range.startChunkIndex < 0 || range.endChunkIndex < range.startChunkIndex)) throw new Error('Chunk ranges must use valid inclusive zero-based chunk indexes.');
  return { ...input, taskName };
}
export function chunkRange(documentId: string, startChunkIndex: number, endChunkIndex: number) {
  if (!documentId || !Number.isInteger(startChunkIndex) || !Number.isInteger(endChunkIndex) || startChunkIndex < 0 || endChunkIndex < startChunkIndex) throw new Error('Enter a valid inclusive chunk range. Backend chunk indexes are zero-based.');
  return { documentId, startChunkIndex, endChunkIndex };
}
