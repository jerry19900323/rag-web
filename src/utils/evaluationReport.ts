import type { Metric } from '@/api/evaluationTasks';

const labels: Record<string, [string, string, string]> = {
  rulePassRate: ['Rule pass rate', '%', 'PASS / (PASS + FAIL) scored turns; not semantic answer accuracy.'],
  technicalSuccessRate: ['Technical success rate', '%', 'Successful execution / non-skipped, non-cancelled turns.'],
  routeMatchRate: ['Route match rate', '%', 'Passing configured route checks / route checks.'],
  requiredKeywordRate: ['Required keyword rate', '%', 'Passing required keyword checks / configured checks.'],
  forbiddenKeywordViolationRate: ['Forbidden keyword violation rate', '%', 'Violation rate among configured forbidden keyword checks.'],
  correctRefusalRate: ['Correct refusal rate', '%', 'Correct refusals among technically successful expected-refusal turns.'],
  incorrectRefusalRate: ['Incorrect refusal rate', '%', 'Unexpected refusals among technically successful non-refusal turns.'],
  chunkMrr: ['Chunk MRR', '', 'Mean reciprocal rank of the first expected chunk source.'],
  documentMrr: ['Document MRR', '', 'Mean reciprocal rank after document deduplication.'],
  meanDurationMs: ['Average duration', 'ms', 'Mean duration of turns with a measured duration.'],
  p50DurationMs: ['P50 duration', 'ms', 'Nearest-rank median turn duration.'],
  p95DurationMs: ['P95 duration', 'ms', 'Nearest-rank 95th percentile turn duration.'],
  maxDurationMs: ['Maximum duration', 'ms', 'Maximum measured turn duration.'],
  meanFirstTokenMs: ['Average first token', 'ms', 'Mean of available provider first-token measurements.'],
  promptTokens: ['Prompt tokens', 'tokens', 'Sum of provider-reported prompt tokens.'],
  completionTokens: ['Completion tokens', 'tokens', 'Sum of provider-reported completion tokens.'],
  totalTokens: ['Total tokens', 'tokens', 'Sum of provider-reported total tokens.'],
  taskDurationMs: ['Task duration', 'ms', 'Elapsed task time when available.'],
  evaluationJudgeCalls: ['Judge scoring calls', 'calls', 'Observed independent judge calls; separate from tested RAG model calls.'],
  evaluationEmbeddingRequests: ['Embedding scoring requests', 'requests', 'Observed evaluation embedding requests; may include cached requests.'],
  evaluationJudgeDurationMs: ['Judge scoring time', 'ms', 'Observed judge scoring duration; not included in RAG answer time.'],
  evaluationEmbeddingDurationMs: ['Embedding scoring time', 'ms', 'Observed semantic scoring duration; not included in RAG answer time.'],
  evaluationJudgePromptTokens: ['Judge prompt tokens', 'tokens', 'Provider-reported judge input tokens when available.'],
  evaluationJudgeCompletionTokens: ['Judge completion tokens', 'tokens', 'Provider-reported judge output tokens when available.'],
  evaluationJudgeReasoningTokens: ['Judge reasoning tokens', 'tokens', 'Provider-reported reasoning tokens when available.'],
  evaluationJudgeTotalTokens: ['Judge total tokens', 'tokens', 'Provider-reported judge total tokens when available.'],
};
export function metricDetails(key: string) {
  if (labels[key]) return labels[key];
  if (/^(chunk|document)RecallAt\d+$/.test(key)) return [key.replace(/([A-Z])/g, ' $1'), '%', 'Expected-source recall among ranked retrieved candidates.'] as const;
  if (key.startsWith('expectedSource')) return [key.replace(/([A-Z])/g, ' $1'), '%', 'Stable-ID expected-source match rate for this source stage.'] as const;
  return [key.replace(/([A-Z])/g, ' $1'), '', 'Backend metric.'] as const;
}
export function metricText(metric: Metric | undefined, unit: string) {
  if (!metric || metric.value == null || metric.status === 'NOT_APPLICABLE') return 'N/A';
  return `${Number(metric.value.toFixed(3))}${unit ? ` ${unit}` : ''}`;
}
