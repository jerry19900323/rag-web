import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatorCodeForDimension, evaluatorForDimension, isRevisionConflict, templateCapabilitiesAvailable, validatePolicyDraft } from '../src/utils/evaluationPolicy.ts';
import { activeTaskStatuses, buildCreateTaskInput, createProgressPoller, nextProgressDelay, percentComplete, terminalTaskStatuses, validateTaskDraft } from '../src/utils/evaluationTask.ts';
import { metricText } from '../src/utils/evaluationReport.ts';
import { usageOptionsFromServer, providerSupportsPurpose } from '../src/utils/modelPurpose.ts';
import { buildReviewSubmission, validateReview } from '../src/utils/evaluationReview.ts';

const dimension = { code: 'ROUTE_MATCH', name: 'Route match', evaluatorType: 'RULE', supportsWeight: true, supportsThreshold: true, supportsHardGate: true, availability: 'AVAILABLE' };
const policy = () => ({ code: null, name: 'Regression', description: '', aggregationMode: 'RULE_ONLY', missingMetricPolicy: 'REQUIRE_ALL', reviewPolicy: 'REVIEW_REQUIRED', overallPassThreshold: null, dimensions: [{ dimensionCode: 'ROUTE_MATCH', evaluatorCode: 'RULE_BASED', enabled: true, required: true, weight: 1, passThreshold: 1, hardGate: false, sortOrder: 0, configuration: {} }] });

test('policy validation accepts a draft and rejects duplicate dimensions and invalid gates', () => {
  const draft = policy();
  assert.equal(validatePolicyDraft(draft, [dimension]), '');
  draft.dimensions.push({ ...draft.dimensions[0] });
  assert.match(validatePolicyDraft(draft, [dimension]), /unique/);
  draft.dimensions.pop();
  draft.dimensions[0].required = false; draft.dimensions[0].hardGate = true;
  assert.match(validatePolicyDraft(draft, [dimension]), /hard gate/);
});

test('weighted policies need a threshold and positive weights', () => {
  const draft = policy(); draft.aggregationMode = 'WEIGHTED';
  assert.match(validatePolicyDraft(draft, [dimension]), /overall threshold/);
  draft.overallPassThreshold = 0.8; draft.dimensions[0].weight = 0;
  assert.match(validatePolicyDraft(draft, [dimension]), /positive total weight/);
  draft.dimensions[0].weight = 1;
  assert.equal(validatePolicyDraft(draft, [dimension]), '');
});

test('evaluator selection follows the server capability catalog', () => {
  const catalog = [{ code: 'RULE_BASED', type: 'RULE', dimensions: ['ROUTE_MATCH', 'RETRIEVAL_RECALL'] }, { code: 'RETRIEVAL_METRICS', type: 'RETRIEVAL', dimensions: ['RETRIEVAL_RECALL'] }];
  assert.equal(evaluatorForDimension(dimension, catalog)?.code, 'RULE_BASED');
  assert.equal(evaluatorForDimension({ ...dimension, code: 'RETRIEVAL_RECALL', evaluatorType: 'RETRIEVAL' }, catalog)?.code, 'RETRIEVAL_METRICS');
  assert.equal(evaluatorCodeForDimension({ ...dimension, code: 'FAITHFULNESS', evaluatorType: 'LLM_JUDGE', availability: 'NOT_IMPLEMENTED' }, catalog), 'LLM_JUDGE');
  assert.equal(evaluatorCodeForDimension({ ...dimension, code: 'SEMANTIC_SIMILARITY', evaluatorType: 'SEMANTIC', availability: 'NOT_IMPLEMENTED' }, catalog), 'EMBEDDING_SIMILARITY');
});

test('templates reflect the complete live capability catalog', () => {
  const template = { dimensions: [{ dimensionCode: 'ROUTE_MATCH', evaluatorCode: 'RULE_BASED', enabled: true }, { dimensionCode: 'FAITHFULNESS', evaluatorCode: 'LLM_JUDGE', enabled: true }] };
  const dimensions = [dimension, { ...dimension, code: 'FAITHFULNESS', availability: 'NOT_IMPLEMENTED' }];
  const evaluators = [{ code: 'RULE_BASED', implemented: true }, { code: 'LLM_JUDGE', implemented: false }];
  assert.equal(templateCapabilitiesAvailable(template, dimensions, evaluators), false);
  assert.equal(templateCapabilitiesAvailable({ dimensions: [template.dimensions[0]] }, dimensions, evaluators), true);
  assert.equal(templateCapabilitiesAvailable(template, [], []), false);
});

test('policy revision conflicts are identified without treating all failures as conflicts', () => {
  assert.equal(isRevisionConflict({ response: { status: 409 } }), true);
  assert.equal(isRevisionConflict({ response: { status: 400, data: { error: 'POLICY_REVISION_CONFLICT' } } }), true);
  assert.equal(isRevisionConflict({ response: { status: 403 } }), false);
});

test('task form enforces selected cases, concurrency, and policy compatibility', () => {
  const draft = { taskName: 'Regression', datasetId: 'dataset-1', caseSelection: 'all', caseIds: [], concurrency: 1, maxConcurrency: 2 };
  assert.equal(validateTaskDraft(draft), '');
  draft.caseSelection = 'selected'; assert.match(validateTaskDraft(draft), /case/);
  draft.caseIds = ['case-1']; draft.concurrency = 3; assert.match(validateTaskDraft(draft), /Concurrency/);
  draft.concurrency = 2;
  assert.match(validateTaskDraft({ ...draft, policyId: 'policy-1', compatibility: { valid: false, dimensions: [], errors: ['Unavailable'] } }), /compatible/);
  assert.equal(validateTaskDraft({ ...draft, policyId: 'policy-1', compatibility: { valid: true, dimensions: [], errors: [] } }), '');
});

test('task submission preserves optional policy and omits case IDs for all enabled cases', () => {
  const form = { taskName: '  Regression  ', description: '  Test  ', datasetId: 'dataset-1', caseIds: ['case-1'], questionMode: 'AUTO', concurrency: 1, scoringMode: 'RULE_BASED', evaluationPolicyId: 'policy-1' };
  const all = buildCreateTaskInput(form, 'all');
  assert.equal(all.taskName, 'Regression');
  assert.equal(all.evaluationPolicyId, 'policy-1');
  assert.equal('caseIds' in all, false);
  assert.deepEqual(buildCreateTaskInput(form, 'selected').caseIds, ['case-1']);
});

test('task progress keeps cancellation separate from completion and backs off failures', () => {
  assert.equal(activeTaskStatuses.has('CANCELLING'), true);
  assert.equal(terminalTaskStatuses.has('CANCELLED'), true);
  assert.equal(terminalTaskStatuses.has('FAILED'), true);
  assert.equal(nextProgressDelay(0), 3000);
  assert.equal(nextProgressDelay(5), 30000);
  assert.equal(percentComplete(3, 4), 75);
  assert.equal(percentComplete(0, 0), 0);
});

test('progress poller prevents duplicate in-flight requests and ignores an old task response', async () => {
  const requests = [];
  const resolvers = new Map();
  const updates = [];
  const timers = [];
  const poller = createProgressPoller(id => { requests.push(id); return new Promise(resolve => { resolvers.set(id, resolve); }); }, value => updates.push(value.taskId), () => {}, (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, () => {});
  poller.start('old');
  await poller.refresh();
  assert.deepEqual(requests, ['old']);
  poller.start('new');
  resolvers.get('old')({ taskId: 'old', status: 'RUNNING' });
  await Promise.resolve();
  assert.deepEqual(updates, []);
  resolvers.get('new')({ taskId: 'new', status: 'COMPLETED' });
  await Promise.resolve();
  assert.deepEqual(updates, ['new']);
  assert.equal(timers.length, 0);
  poller.stop();
});

test('progress poller schedules a retry with backoff after an error', async () => {
  const timers = [];
  const errors = [];
  const poller = createProgressPoller(async () => { throw Error('Network error'); }, () => {}, cause => errors.push(cause.message), (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, () => {});
  poller.start('task');
  await Promise.resolve();
  assert.deepEqual(errors, ['Network error']);
  assert.equal(timers[0].delay, 6000);
  poller.stop();
});

test('progress poller stops retrying on a permanent error', async () => {
  const timers = [];
  const poller = createProgressPoller(async () => { throw Error('Forbidden'); }, () => {}, () => false, (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, () => {});
  poller.start('task');
  await Promise.resolve();
  assert.equal(timers.length, 0);
  poller.stop();
});

test('report formatting keeps unavailable metrics distinct from measured zero', () => {
  assert.equal(metricText({ value: null, numerator: 0, denominator: 0, status: 'NOT_APPLICABLE' }, '%'), 'N/A');
  assert.equal(metricText({ value: 0, numerator: 0, denominator: 3, status: 'OK' }, '%'), '0 %');
});

test('model usage options are dynamic and constrained by provider support', () => {
  const options = usageOptionsFromServer([{ usageType: 'EVALUATION_JUDGE', displayName: 'Evaluation judge' }, { usageType: 'EVALUATION_GENERATION', displayName: 'Evaluation dataset generation' }]);
  assert.equal(options[0].label, 'Evaluation judge (EVALUATION_JUDGE)');
  const provider = { provider: 'CLOUDFLARE', supportedPurposes: ['CHAT', 'EVALUATION_JUDGE', 'EVALUATION_GENERATION'] };
  assert.equal(providerSupportsPurpose(provider, options[0].value), true);
  assert.equal(providerSupportsPurpose(provider, 'EMBEDDING'), false);
});

test('manual review validates outcome and backend note limit', () => {
  assert.equal(validateReview('PASS', 'Checked source.'), '');
  assert.match(validateReview('UNKNOWN', ''), /Pass or Fail/);
  assert.match(validateReview('FAIL', 'x'.repeat(4001)), /4000/);
  assert.deepEqual(buildReviewSubmission('FAIL', '  Checked source.  '), { outcome: 'FAIL', notes: 'Checked source.' });
});
