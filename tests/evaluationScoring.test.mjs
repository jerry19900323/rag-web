import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capabilityStatus, displayValue, evaluatorChoices, judgeFindings, scoreScale, scoreStatusLabel, selectedEvaluators } from '../src/utils/evaluationScoring.ts';
import { metricDetails, metricText } from '../src/utils/evaluationReport.ts';
import { validatePolicyDraft } from '../src/utils/evaluationPolicy.ts';
import { providerSupportsPurpose, usageOptionsFromServer } from '../src/utils/modelPurpose.ts';

const evaluators = [
  { code: 'RULE_BASED', dimensions: ['ANSWER_BEHAVIOR'], implemented: true },
  { code: 'EMBEDDING_SIMILARITY', dimensions: ['SEMANTIC_SIMILARITY'], implemented: true, requiredPurpose: 'EMBEDDING' },
  { code: 'LLM_JUDGE', dimensions: ['ANSWER_BEHAVIOR', 'FAITHFULNESS'], implemented: true, requiredPurpose: 'EVALUATION_JUDGE' },
];

test('live evaluator catalog offers compatible choices and selected mixed evaluators', () => {
  assert.deepEqual(evaluatorChoices('ANSWER_BEHAVIOR', evaluators).map(item => item.code), ['RULE_BASED', 'LLM_JUDGE']);
  assert.deepEqual(selectedEvaluators([{ enabled: true, evaluatorCode: 'EMBEDDING_SIMILARITY' }, { enabled: true, evaluatorCode: 'LLM_JUDGE' }, { enabled: false, evaluatorCode: 'RULE_BASED' }], evaluators).map(item => item.code), ['EMBEDDING_SIMILARITY', 'LLM_JUDGE']);
});

test('capability labels distinguish model configuration, disabled connection, permission and implementation', () => {
  assert.match(capabilityStatus('MODEL_NOT_CONFIGURED'), /not configured/i);
  assert.match(capabilityStatus('MODEL_DISABLED'), /disabled/i);
  assert.match(capabilityStatus('PERMISSION_DENIED', 'EXTERNAL_EVALUATION_DATA_DISABLED'), /authorized/i);
  assert.match(capabilityStatus('NOT_IMPLEMENTED'), /implemented/i);
  assert.match(capabilityStatus('UNSUPPORTED_PROVIDER'), /provider/i);
});

test('raw cosine scale remains distinct from normalized score and correctness', () => {
  const value = scoreScale({ minimum: -1, maximum: 1, normalizedMinimum: 0, normalizedMaximum: 1, direction: 'HIGHER_IS_BETTER' });
  assert.match(value, /Raw -1 to 1/);
  assert.match(value, /Normalized 0 to 1/);
  assert.doesNotMatch(value, /accuracy/i);
});

test('mixed policy validation checks weights and hard gates', () => {
  const dimension = { dimensionCode: 'SEMANTIC_SIMILARITY', evaluatorCode: 'EMBEDDING_SIMILARITY', enabled: true, required: true, weight: 0, passThreshold: 0.8, hardGate: false, configuration: {} };
  const input = { name: 'Mixed', aggregationMode: 'HARD_GATE_AND_WEIGHTED', overallPassThreshold: 0.7, dimensions: [dimension] };
  const capabilities = [{ code: 'SEMANTIC_SIMILARITY', supportsWeight: true }];
  assert.match(validatePolicyDraft(input, capabilities), /positive total weight/);
  dimension.weight = 1;
  dimension.hardGate = true;
  assert.equal(validatePolicyDraft(input, capabilities), '');
  dimension.required = false;
  assert.match(validatePolicyDraft(input, capabilities), /hard gate/);
});

test('scorer errors do not hide an otherwise successful RAG answer', () => {
  assert.equal(scoreStatusLabel('ERROR', 'SUCCESS'), 'Evaluator error');
  assert.equal(scoreStatusLabel('ERROR', 'ERROR'), 'RAG execution error');
  assert.equal(scoreStatusLabel('REVIEW_REQUIRED', 'SUCCESS'), 'Manual review required');
  assert.equal(scoreStatusLabel('NOT_APPLICABLE', 'SUCCESS'), 'Not applicable');
});

test('missing metrics retain N/A while measured zero remains zero', () => {
  assert.equal(displayValue(null), 'N/A');
  assert.equal(displayValue(0), '0');
  assert.equal(displayValue(false), 'false');
  assert.equal(metricText({ value: null, status: 'NOT_APPLICABLE' }, 'ms'), 'N/A');
  assert.equal(metricText({ value: 0, status: 'OK' }, 'ms'), '0 ms');
});

test('judge findings expose only documented public fields', () => {
  const result = judgeFindings({ verdict: 'REVIEW_REQUIRED', reasonCode: 'MISSING_EVIDENCE', selfEvaluationModel: true, supportedEvidenceReferences: ['doc:1'], unsupportedClaims: ['claim'], missingFacts: [], criticalErrors: ['unit'], chainOfThought: 'secret' });
  assert.equal(result.selfEvaluationModel, true);
  assert.deepEqual(result.supportedEvidenceReferences, ['doc:1']);
  assert.equal('chainOfThought' in result, false);
});

test('report catalog separates RAG time from judge and embedding scoring time', () => {
  assert.match(metricDetails('evaluationJudgeDurationMs')[0], /Judge scoring/);
  assert.match(metricDetails('evaluationEmbeddingDurationMs')[0], /Embedding scoring/);
  assert.match(metricDetails('evaluationJudgePromptTokens')[0], /Judge prompt/);
});

test('model settings keeps evaluation and embedding purposes dynamic and provider constrained', () => {
  const options = usageOptionsFromServer(['EVALUATION_JUDGE', 'EVALUATION_GENERATION', 'EMBEDDING'].map(usageType => ({ usageType, displayName: usageType })));
  assert.deepEqual(options.map(item => item.value), ['EVALUATION_JUDGE', 'EVALUATION_GENERATION', 'EMBEDDING']);
  assert.equal(providerSupportsPurpose({ supportedPurposes: ['EMBEDDING'] }, 'EVALUATION_JUDGE'), false);
  assert.equal(providerSupportsPurpose({ supportedPurposes: ['EMBEDDING'] }, 'EMBEDDING'), true);
});

test('result view renders untrusted answer and judge findings as Vue text', () => {
  const source = readFileSync(new URL('../src/views/evaluation/EvaluationResultDetailView.vue', import.meta.url), 'utf8');
  assert.match(source, /\{\{ result\.actualAnswer \?\? 'N\/A' \}\}/);
  assert.match(source, /\{\{ value \}\}/);
  assert.doesNotMatch(source, /v-html/);
});
