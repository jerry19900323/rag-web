import type { DimensionCapability, EvaluatorCapability, PolicyDimension } from '@/api/evaluationPolicies';

export interface DimensionScore {
  dimensionCode: string;
  evaluatorCode?: string;
  evaluatorVersion?: string;
  rawScore?: number | null;
  normalizedScore?: number | null;
  configuredWeight?: number | null;
  configuredThreshold?: number | null;
  required?: boolean;
  hardGate?: boolean;
  applicable?: boolean;
  status?: string;
  reason?: string | null;
  expectedValue?: unknown;
  actualValue?: unknown;
  durationMs?: number | null;
  modelProvider?: string | null;
  modelId?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
}

export interface ScoringDiagnostics {
  judgeCallCount?: number | null;
  embeddingRequestCount?: number | null;
  judgeDurationMs?: number | null;
  embeddingDurationMs?: number | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  reasoningTokens?: number | null;
  totalTokens?: number | null;
  judgePromptVersion?: string | null;
}

export interface AggregationDetail {
  status?: string;
  normalizedScore?: number | null;
  weightedNumerator?: number | null;
  weightDenominator?: number | null;
  decisionCode?: string;
  reasons?: string[];
  dimensionConflicts?: string[];
  dimensions?: DimensionScore[];
  scoringDiagnostics?: ScoringDiagnostics;
}

export function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'N/A';
  return String(value);
}

export function scoreStatusLabel(status: string | undefined, executionStatus?: string) {
  if (executionStatus === 'ERROR') return 'RAG execution error';
  if (executionStatus === 'CANCELLED') return 'Cancelled';
  if (status === 'ERROR') return 'Evaluator error';
  if (status === 'REVIEW_REQUIRED') return 'Manual review required';
  if (status === 'NOT_APPLICABLE') return 'Not applicable';
  if (status === 'SKIPPED') return 'Skipped';
  if (status === 'FAIL') return 'Scoring failed';
  if (status === 'PASS') return 'Passed';
  return displayValue(status);
}

export function capabilityStatus(status: string, reason?: string | null) {
  const names: Record<string, string> = {
    AVAILABLE: 'Available', NOT_IMPLEMENTED: 'Not implemented', MODEL_NOT_CONFIGURED: 'Model not configured',
    MODEL_DISABLED: 'Model connection disabled', UNSUPPORTED_PROVIDER: 'Provider adapter unavailable',
    PERMISSION_DENIED: 'External evaluation data not authorized', INVALID_CONFIGURATION: 'Invalid configuration',
  };
  return `${names[status] || status}${reason ? ` · ${reason}` : ''}`;
}

export function evaluatorChoices(dimensionCode: string, catalog: EvaluatorCapability[]) {
  return catalog.filter(item => item.dimensions.includes(dimensionCode));
}

export function selectedEvaluators(dimensions: PolicyDimension[], catalog: EvaluatorCapability[]) {
  return [...new Set(dimensions.filter(item => item.enabled).map(item => item.evaluatorCode))]
    .map(code => catalog.find(item => item.code === code))
    .filter((item): item is EvaluatorCapability => !!item);
}

export function scoreScale(dimension: DimensionCapability) {
  return `Raw ${displayValue(dimension.minimum)} to ${displayValue(dimension.maximum)} · Normalized ${displayValue(dimension.normalizedMinimum)} to ${displayValue(dimension.normalizedMaximum)} · ${dimension.direction}`;
}

export function judgeFindings(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const array = (key: string) => Array.isArray(data[key]) ? (data[key] as unknown[]).filter(item => typeof item === 'string') as string[] : [];
  return {
    verdict: typeof data.verdict === 'string' ? data.verdict : undefined,
    reasonCode: typeof data.reasonCode === 'string' ? data.reasonCode : undefined,
    selfEvaluationModel: data.selfEvaluationModel === true,
    verdictScoreConflict: data.verdictScoreConflict === true,
    supportedEvidenceReferences: array('supportedEvidenceReferences'),
    unsupportedClaims: array('unsupportedClaims'),
    missingFacts: array('missingFacts'),
    criticalErrors: array('criticalErrors'),
  };
}
