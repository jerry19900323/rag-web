import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Reviews page uses global queue and stats APIs instead of scanning tasks for results', async () => {
  const view = await source('src/views/evaluation/EvaluationReviewsView.vue');
  const api = await source('src/api/evaluationReviews.ts');
  assert.match(api, /http\.get<PageResult<ReviewQueueItem>>\(root/);
  assert.match(api, /http\.get<ReviewQueueStats>\(`\$\{root\}\/stats`/);
  assert.match(view, /listEvaluationReviews\(query\)/);
  assert.match(view, /getEvaluationReviewStats\(filtersPayload\(false\)\)/);
  assert.doesNotMatch(view, /for\s*\([^)]*task[^)]*\).*listTaskResults/s);
});

test('global queue maps all backend filters and real pagination, with Pending as the default', async () => {
  const view = await source('src/views/evaluation/EvaluationReviewsView.vue');
  for (const field of ['reviewStatus','datasetId','taskId','policyId','reviewReason','evaluatorCode','dimensionCode','caseCode','questionKeyword','from','to','page','size','sort']) assert.ok(view.includes(field));
  assert.match(view, /reviewStatus:'PENDING'/);
  assert.match(view, /total:page\.totalElements/);
  assert.match(view, /Review Status/);
});

test('review details use row task/result identity and retain score, model assessment, human decision separately', async () => {
  const view = await source('src/views/evaluation/EvaluationReviewsView.vue');
  assert.match(view, /getTurnResult\(row\.taskId,row\.turnResultId\)/);
  assert.match(view, /getResultDimensions\(row\.taskId,row\.turnResultId\)/);
  assert.match(view, /listReviews\(row\.taskId,row\.turnResultId\)/);
  assert.match(view, /submitTaskReview\(selected\.value\.taskId,selected\.value\.turnResultId/);
  assert.match(view, /Automated scores remain unchanged/);
  assert.match(view, /Model judge \/ aggregation/);
  assert.match(view, /latestReviewDecision/);
});

test('redacted queue rows stop before any result detail API request', async () => {
  const view = await source('src/views/evaluation/EvaluationReviewsView.vue');
  assert.match(view, /if\(row\.contentRedacted\)return/);
  assert.match(view, /No detail APIs were called for this row/);
  assert.match(view, /contentRedacted\?'Content redacted'/);
});

test('successful review refreshes the cross-task queue and permission-scoped statistics', async () => {
  const view = await source('src/views/evaluation/EvaluationReviewsView.vue');
  assert.match(view, /await load\(page\.page\)/);
  assert.match(view, /stats\.value=counts/);
  assert.match(view, /selected\.value=\{\.\.\.selected\.value,reviewStatus:saved\.outcome/);
});

test('queue API paths and supported status values match the documented Controller', async () => {
  const api = await source('src/api/evaluationReviews.ts');
  assert.match(api, /const root = '\/api\/evaluation-reviews'/);
  assert.match(api, /PENDING' \| 'REVIEWED' \| 'PASS' \| 'FAIL' \| 'ALL'/);
  assert.match(api, /total: number; pending: number; reviewed: number; passed: number; failed: number/);
});
