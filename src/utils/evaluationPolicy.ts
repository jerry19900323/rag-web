import type { DimensionCapability, EvaluatorCapability, PolicyDimension, PolicyInput, PolicyTemplate } from '@/api/evaluationPolicies';

export function evaluatorForDimension(dimension: DimensionCapability, evaluators: EvaluatorCapability[]) {
  return evaluators.find(item => item.type === dimension.evaluatorType && item.dimensions.includes(dimension.code));
}

export function evaluatorCodeForDimension(dimension: DimensionCapability, evaluators: EvaluatorCapability[]) {
  const registered = evaluatorForDimension(dimension, evaluators);
  if (registered) return registered.code;
  if (dimension.evaluatorType === 'RULE') return 'RULE_BASED';
  if (dimension.evaluatorType === 'RETRIEVAL') return 'RETRIEVAL_METRICS';
  if (dimension.evaluatorType === 'LLM_JUDGE') return 'LLM_JUDGE';
  if (dimension.evaluatorType === 'SEMANTIC') return 'EMBEDDING_SIMILARITY';
  return '';
}

export function validatePolicyDraft(input: PolicyInput, capabilities: DimensionCapability[]) {
  if (!input.name.trim()) return 'Enter a policy name.';
  if (!input.dimensions.length) return 'Add at least one evaluation dimension.';
  const codes = new Set<string>();
  let positiveWeight = 0;
  for (const dimension of input.dimensions) {
    if (!dimension.dimensionCode || codes.has(dimension.dimensionCode)) return 'Choose unique evaluation dimensions.';
    codes.add(dimension.dimensionCode);
    if (!dimension.evaluatorCode) return `Choose an evaluator for ${dimension.dimensionCode}.`;
    if (dimension.weight != null && (!Number.isFinite(dimension.weight) || dimension.weight < 0 || dimension.weight > 1000)) return 'Dimension weights must be between 0 and 1000.';
    if (dimension.passThreshold != null && (dimension.passThreshold < 0 || dimension.passThreshold > 1)) return 'Dimension thresholds must be between 0 and 1.';
    if (dimension.hardGate && (!dimension.required || dimension.passThreshold == null)) return 'A hard gate requires a required dimension and a pass threshold.';
    if (dimension.enabled && dimension.weight != null && capabilities.find(item => item.code === dimension.dimensionCode)?.supportsWeight) positiveWeight += dimension.weight;
  }
  if (input.aggregationMode !== 'RULE_ONLY') {
    if (input.overallPassThreshold == null || input.overallPassThreshold < 0 || input.overallPassThreshold > 1) return 'Weighted aggregation requires an overall threshold between 0 and 1.';
    if (positiveWeight <= 0) return 'Weighted aggregation requires a positive total weight.';
  }
  return '';
}

export function orderedDimensions(dimensions: PolicyDimension[]) {
  return dimensions.map((item, index) => ({ ...item, sortOrder: index }));
}

export function templateCapabilitiesAvailable(template: PolicyTemplate, dimensions: DimensionCapability[], evaluators: EvaluatorCapability[]) {
  const enabled = template.dimensions.filter(item => item.enabled);
  return enabled.length > 0 && enabled.every(item =>
    dimensions.some(capability => capability.code === item.dimensionCode && capability.availability === 'AVAILABLE') &&
    evaluators.some(evaluator => evaluator.code === item.evaluatorCode && evaluator.implemented),
  );
}

export function isRevisionConflict(cause: unknown) {
  if (!cause || typeof cause !== 'object') return false;
  const error = cause as { response?: { status?: number; data?: { error?: string } } };
  return error.response?.status === 409 || error.response?.data?.error === 'POLICY_REVISION_CONFLICT';
}
