import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('report view maps advanced report fields to structured sections without merging null and zero', async () => {
  const source = await readFile(new URL('../src/views/evaluation/EvaluationReportDetailView.vue', import.meta.url), 'utf8');
  for (const field of ['dimensionMetrics', 'retrieval', 'groups', 'failureAttributions', 'requestPerformance', 'modelUsage', 'runtimeSnapshot']) assert.ok(source.includes(field));
  assert.match(source, /displayAnalyticsValue/);
  assert.match(source, /record\.value\.meanNormalizedScore/);
});

test('deep configuration comparison preserves nested values and removes sensitive keys', async () => {
  const source = await readFile(new URL('../src/utils/evaluationAnalyticsView.ts', import.meta.url), 'utf8');
  assert.match(source, /sensitiveKey/);
  assert.match(source, /stableArrayKeys/);
  assert.match(source, /<MISSING>/);
  assert.match(source, /JSON\.stringify\(value\)/);
});

test('configuration arrays use stable identity only when a documented identifier is present', async () => {
  const source = await readFile(new URL('../src/utils/evaluationAnalyticsView.ts', import.meta.url), 'utf8');
  assert.match(source, /value\.every\(item => item && typeof item === 'object'/);
  assert.match(source, /result\.set\(prefix, JSON\.stringify\(value\)\)/);
});

test('experiment page has multiple control pairs, case pagination and linked result inspection', async () => {
  const source = await readFile(new URL('../src/views/evaluation/EvaluationExperimentDetailView.vue', import.meta.url), 'utf8');
  assert.match(source, /:data-source="pairs"/);
  assert.match(source, /comparisonDifferences/);
  assert.match(source, /title="Case differences"/);
  assert.match(source, /Compare all control tasks/);
  assert.match(source, /visibleColumns/);
  assert.match(source, /controlsForStableTurn/);
  assert.match(source, /getTurnResult\(/);
  assert.match(source, /getResultDimensions\(/);
  assert.match(source, /listReviews\(/);
  assert.match(source, /listTaskResults\(/);
  assert.match(source, /isCurrentDetailRequest\(/);
  assert.match(source, /Math\.min\(3, columns\.length\)/);
  assert.match(source, /Retrieved Sources/);
  assert.match(source, /Answer Context Sources/);
  assert.match(source, /Cited Sources/);
  assert.match(source, /Expected Sources/);
  assert.match(source, /evaluation-result-detail/);
});

test('multi-task case details use stable turn keys and isolate result ids by task', async () => {
  const source = await readFile(new URL('../src/utils/evaluationExperiment.ts', import.meta.url), 'utf8');
  const ts = await import('typescript');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const util = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  const pairs = [
    { baselineTaskId: 'base', controlTaskId: 'one', caseDifferences: [{ stableTurnKey: 'CASE-A/1', control: { turnResultId: 'one-r1' } }] },
    { baselineTaskId: 'base', controlTaskId: 'two', caseDifferences: [{ stableTurnKey: 'CASE-A/1', control: { turnResultId: 'two-r1' } }] },
    { baselineTaskId: 'base', controlTaskId: 'three', caseDifferences: [{ stableTurnKey: 'CASE-A/2', control: { turnResultId: 'three-r2' } }] },
  ];
  const controls = [{ taskId: 'one', name: 'Control one' }, { taskId: 'two', name: 'Control two' }, { taskId: 'three', name: 'Control three' }];
  const values = util.controlsForStableTurn('CASE-A/1', pairs, controls);
  assert.equal(values.length, 3);
  assert.equal(values[0].difference.control.turnResultId, 'one-r1');
  assert.equal(values[1].difference.control.turnResultId, 'two-r1');
  assert.equal(values[2].difference, undefined);
  assert.equal(util.resultRequestKey('one', 'same-result'), 'one:same-result');
  assert.notEqual(util.resultRequestKey('one', 'same-result'), util.resultRequestKey('two', 'same-result'));
  assert.equal(util.isCurrentDetailRequest(4, 4), true);
  assert.equal(util.isCurrentDetailRequest(4, 5), false);
});
