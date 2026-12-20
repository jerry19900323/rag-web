import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const helperSource = await source('src/utils/evaluationExperiment.ts');
const helper = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64')}`);

test('baseline and multiple control tasks stay visible with task names and IDs', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  assert.match(view, /BASELINE/);
  assert.match(view, /CONTROL/);
  assert.match(view, /Compare all control tasks/);
  assert.match(view, /v-for="column in visibleColumns"/);
  const columns = helper.controlsForStableTurn('CASE-X/1', [
    { baselineTaskId: 'b', controlTaskId: 'c1', caseDifferences: [] },
    { baselineTaskId: 'b', controlTaskId: 'c2', caseDifferences: [] },
  ], [{ taskId: 'c1', name: 'Control A' }, { taskId: 'c2', name: 'Control B' }]);
  assert.deepEqual(columns.map(item => [item.taskId, item.name]), [['c1', 'Control A'], ['c2', 'Control B']]);
});

test('control switching is presentation-only and never pairs cases by question text', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  const helperText = await source('src/utils/evaluationExperiment.ts');
  assert.match(view, /v-model:value="controlFilter"/);
  assert.match(view, /visibleColumns = computed/);
  assert.match(helperText, /stableTurnKey === stableTurnKey/);
  assert.doesNotMatch(helperText, /question\.includes|question ===/);
});

test('multiple turns remain linked by stable case code and turn index', () => {
  const rows = helper.controlsForStableTurn('CASE-X/2', [
    { baselineTaskId: 'base', controlTaskId: 'a', caseDifferences: [{ stableTurnKey: 'CASE-X/2', turnIndex: 2, control: { turnResultId: 'a-2' } }] },
    { baselineTaskId: 'base', controlTaskId: 'b', caseDifferences: [{ stableTurnKey: 'CASE-X/1', turnIndex: 1, control: { turnResultId: 'b-1' } }] },
  ], []);
  assert.equal(rows[0].difference.control.turnResultId, 'a-2');
  assert.equal(rows[1].difference, undefined);
});

test('loaded result bodies are shown only when their task-specific turnResultId matches the selected stable turn', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  assert.match(view, /const resultFor = \(taskId: string, diff\?: Diff\)/);
  assert.match(view, /loaded\?\.turnResultId === expectedId/);
  assert.match(view, /result: resultFor\(item\.taskId, item\.difference\)/);
  assert.match(view, /for \(const column of selectedColumns\.value\) delete detailState\[column\.taskId\]/);
});

test('missing control result and technical failure remain distinct from zero score', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  assert.match(view, /Task result is missing or unavailable/);
  assert.match(view, /N\/A/);
  assert.match(view, /Technical error/);
  assert.match(view, /column\.result\.errorCode/);
  assert.match(view, /column\.result\.ruleScore \?\? 'N\/A'/);
  assert.match(view, /Full result details are unavailable; showing only the comparison snapshot/);
  assert.match(view, /snapshotFor\(column\)\?\.review/);
});

test('reference snapshot and expected behavior are loaded from each historical task result', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  assert.match(view, /column\.result\.expectedTurn\?\.question/);
  assert.match(view, /expectedTurn\?\.referenceAnswer/);
  assert.match(view, /expectedTurn\?\.referenceFacts/);
  assert.match(view, /expectedTurn\?\.expectedSources/);
  assert.match(view, /expectedTurn\?\.evaluationEnabled \? 'Scored Turn' : 'Context Only'/);
  assert.doesNotMatch(view, /getEvaluationCase\(|listEvaluationCases\(/);
  assert.match(view, /getTaskSnapshot\(column\.taskId\)/);
  assert.match(view, /caseMeta\?\.difficulty/);
  assert.match(view, /caseMeta\?\.tags/);
});

test('source categories stay separate and are not inferred from one another', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  for (const label of ['Retrieved Sources', 'Answer Context Sources', 'Cited Sources', 'Expected Sources']) assert.ok(view.includes(label));
  assert.match(view, /actualRetrievedSources/);
  assert.match(view, /actualContextSources/);
  assert.match(view, /actualCitedSources/);
  assert.match(view, /expectedTurn\?\.expectedSources/);
});

test('dimensions, judge assessment, review outcome and performance remain independently visible', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  for (const label of ['Scoring dimensions', 'Scoring details and judge diagnostics', 'Automatic score and human review', 'Model calls / tokens', 'Duration / first token']) assert.ok(view.includes(label));
  assert.match(view, /getResultDimensions\(/);
  assert.match(view, /listReviews\(/);
  assert.match(view, /column\.result\.review\?\.outcome/);
});

test('detail APIs are loaded only after selection with bounded concurrency and stale response guard', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  assert.match(view, /openDetails\(row: Diff\)/);
  assert.match(view, /getTurnResult\(/);
  assert.match(view, /getTaskSnapshot\(/);
  assert.match(view, /getResultDimensions\(/);
  assert.match(view, /listReviews\(/);
  assert.match(view, /listTaskResults\(/);
  assert.match(view, /Math\.min\(3, columns\.length\)/);
  assert.match(view, /isCurrentDetailRequest\(requestVersion, detailRequestVersion\)/);
  assert.match(view, /detailCache\.get\(key\)/);
});

test('task result link carries the exact task and turn result identifiers', async () => {
  const view = await source('src/views/evaluation/EvaluationExperimentDetailView.vue');
  assert.match(view, /params: \{ taskId, resultId \}/);
  assert.match(view, /name: 'evaluation-result-detail'/);
});
