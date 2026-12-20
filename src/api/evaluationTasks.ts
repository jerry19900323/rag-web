import { http } from '@/utils/http';
import type { PageResult } from '@/api/documents';
import type { AggregationDetail } from '@/utils/evaluationScoring';

const root = '/api/evaluation-tasks';
const taskPath = (taskId: string) => `${root}/${encodeURIComponent(taskId)}`;
const resultPath = (taskId: string, resultId: string) => `${taskPath(taskId)}/results/${encodeURIComponent(resultId)}`;

export type TaskStatus = 'CREATED' | 'QUEUED' | 'RUNNING' | 'CANCELLING' | 'CANCELLED' | 'COMPLETED' | 'COMPLETED_WITH_ERRORS' | 'FAILED';
export type ExecutionStatus = 'SUCCESS' | 'ERROR' | 'SKIPPED' | 'CANCELLED';
export type ScoreStatus = 'PASS' | 'FAIL' | 'REVIEW_REQUIRED' | 'ERROR' | 'SKIPPED' | 'NOT_APPLICABLE';
export interface TaskMetadata { statuses: TaskStatus[]; questionModes: string[]; evidenceProcessingModes: string[]; scoringModes: string[]; defaultConcurrency: number; maxConcurrency: number; maxConcurrentCases: number; maxCases: number }
export interface CreateTaskInput { taskName: string; description: string; datasetId: string; caseIds?: string[]; questionMode: string; evidenceProcessingMode?: string; concurrency: number; scoringMode: string; evaluationPolicyId?: string }
export interface EvaluationTask {
  id: string; taskName: string; description: string; datasetId: string; datasetNameSnapshot: string; datasetRevision: number;
  institutionId: string; createdBy: number; status: TaskStatus; questionMode: string; evidenceProcessingMode: string;
  scoringMode: string; evaluationPolicyId: string | null; evaluationPolicyRevision: number | null; concurrency: number;
  totalCases: number; totalTurns: number; totalScoredTurns: number; completedCases: number; completedTurns: number;
  passedCount: number; failedCount: number; reviewRequiredCount: number; errorCount: number; cancelledCount: number; skippedCount: number;
  startedAt: string | null; finishedAt: string | null; createdAt: string; updatedAt: string; failureReason: string | null;
}
export interface TaskProgress { taskId: string; status: TaskStatus; totalCases: number; totalTurns: number; completedCases: number; completedTurns: number; passedCount: number; failedCount: number; reviewRequiredCount: number; errorCount: number; skippedCount: number; cancelledCount: number; updatedAt: string }
export interface SnapshotTurn { originalTurnId: string; turnIndex: number; question: string; evaluationEnabled: boolean; referenceAnswer: string | null; expectedAnswerBehavior: string | null; expectedRoute: string | null; requiredKeywords: string[]; forbiddenKeywords: string[]; referenceFacts: Array<{ fact: string; expectedValue: string; expectedSupport: string }>; notes: string; expectedSources: Array<Record<string, unknown>> }
export interface SnapshotCase { originalCaseId: string; caseCode: string; name: string; difficulty: string; tags: string[]; sortOrder: number; turns: SnapshotTurn[] }
export interface TaskSnapshot { schemaVersion: string; datasetScopeMode: string; knowledgeBaseIds: string[]; questionMode: string; evidenceProcessingMode: string; scoringMode: string; evaluatorVersion: string; cases: SnapshotCase[]; runtimeSnapshot: Record<string, unknown> }
export interface RuleResult { ruleCode: string; expectedValue: unknown; actualValue: unknown; result: ScoreStatus; reason: string; scored: boolean }
export interface ReviewRecord { outcome: 'PASS' | 'FAIL'; notes: string; reviewerId: number; createdAt: string }
export interface TurnResult {
  turnResultId: string; caseCode: string; caseName: string; turnIndex: number; executionStatus: ExecutionStatus; scoringStatus: ScoreStatus;
  actualAnswer: string | null; actualRoute: string | null; actualAnswerBehavior: string | null; evidenceStatus: string | null;
  actualRetrievedSources: Array<Record<string, unknown>>; actualContextSources: Array<Record<string, unknown>>; actualCitedSources: Array<Record<string, unknown>>;
  scoringDetails: RuleResult[]; ruleScore: number | null; durationMs: number | null; firstTokenMs: number | null;
  promptTokens: number | null; completionTokens: number | null; totalTokens: number | null; observedModelCallCount: number | null;
  errorCode: string | null; errorMessage: string | null; startedAt: string | null; finishedAt: string | null;
  review: ReviewRecord | null; traceSummary: Record<string, unknown>; expectedTurn: SnapshotTurn;
}
export interface Metric { value: number | null; numerator: number; denominator: number; status: string }
export interface TaskReport { taskId: string; status: TaskStatus; totalCases: number; totalTurns: number; totalScoredTurns: number; executedTurns: number; observedModelCalls: number | null; metrics: Record<string, Metric>; statusCounts: Record<string, number>; failureReasons: Record<string, number>; totalDurationMs: number | null; generatedAt: string }

export const getTaskMetadata = async () => (await http.get<TaskMetadata>(`${root}/metadata`)).data;
export const listTasks = async (params: { page: number; size: number; query?: string; status?: string }) => (await http.get<PageResult<EvaluationTask>>(root, { params })).data;
export const createTask = async (body: CreateTaskInput) => (await http.post<EvaluationTask>(root, body)).data;
export const getTask = async (id: string) => (await http.get<EvaluationTask>(taskPath(id))).data;
export const getTaskSnapshot = async (id: string) => (await http.get<TaskSnapshot>(`${taskPath(id)}/snapshot`)).data;
export const getTaskProgress = async (id: string) => (await http.get<TaskProgress>(`${taskPath(id)}/progress`)).data;
export const getTaskReport = async (id: string) => (await http.get<TaskReport>(`${taskPath(id)}/report`)).data;
export const startTask = async (id: string) => (await http.post<EvaluationTask>(`${taskPath(id)}/start`)).data;
export const cancelTask = async (id: string) => (await http.post<EvaluationTask>(`${taskPath(id)}/cancel`)).data;
export const rerunTask = async (id: string, body: { taskName: string; useLatestDataset: boolean; evaluationPolicyId?: string }) => (await http.post<EvaluationTask>(`${taskPath(id)}/rerun`, body)).data;
export const deleteTask = async (id: string) => { await http.delete(taskPath(id)); };
export const listTaskResults = async (id: string, params: { page: number; size: number; caseCode?: string; scoringStatus?: string; executionStatus?: string }) => (await http.get<PageResult<TurnResult>>(`${taskPath(id)}/results`, { params })).data;
export const getCaseResults = async (id: string, caseResultId: string) => (await http.get<TurnResult[]>(`${taskPath(id)}/cases/${encodeURIComponent(caseResultId)}`)).data;
export const getTurnResult = async (id: string, resultId: string) => (await http.get<TurnResult>(resultPath(id, resultId))).data;
export const getResultDimensions = async (id: string, resultId: string) => (await http.get<AggregationDetail>(`${resultPath(id, resultId)}/dimensions`)).data;
export const listReviews = async (id: string, resultId: string) => (await http.get<ReviewRecord[]>(`${resultPath(id, resultId)}/reviews`)).data;
export const submitReview = async (id: string, resultId: string, body: { outcome: 'PASS' | 'FAIL'; notes: string }) => (await http.post<ReviewRecord>(`${resultPath(id, resultId)}/reviews`, body)).data;
