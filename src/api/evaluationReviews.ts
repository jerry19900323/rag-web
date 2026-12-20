import { http } from '@/utils/http';
import type { PageResult } from '@/api/documents';

const root = '/api/evaluation-reviews';

export type ReviewQueueStatus = 'PENDING' | 'REVIEWED' | 'PASS' | 'FAIL' | 'ALL';
export interface ReviewQueueQuery {
  datasetId?: string; taskId?: string; policyId?: string; reviewStatus?: ReviewQueueStatus;
  reviewReason?: string; evaluatorCode?: string; dimensionCode?: string; caseCode?: string;
  questionKeyword?: string; from?: string; to?: string; page: number; size: number;
  sort?: 'createdAt' | 'caseCode' | 'scoringStatus';
}
export interface ReviewQueueItem {
  taskId: string; taskName: string; datasetId: string; datasetName: string; caseId: string;
  caseCode: string; caseName: string; turnResultId: string; turnIndex: number;
  questionPreview: string | null; actualAnswerPreview: string | null; referenceAnswerPreview: string | null;
  scoringStatus: string; reviewStatus: string; reviewReasons: string[]; originalScore: number | null;
  latestReviewDecision: string | null; reviewedBy: number | null; reviewedAt: string | null;
  createdAt: string | null; finalDecision: string; contentRedacted: boolean; redactionReason?: string;
}
export interface ReviewQueueStats { total: number; pending: number; reviewed: number; passed: number; failed: number }
type ReviewFilters = Omit<ReviewQueueQuery, 'page' | 'size' | 'sort'>;

export const listEvaluationReviews = async (params: ReviewQueueQuery) => (await http.get<PageResult<ReviewQueueItem>>(root, { params })).data;
export const getEvaluationReviewStats = async (params: ReviewFilters = {}) => (await http.get<ReviewQueueStats>(`${root}/stats`, { params })).data;
