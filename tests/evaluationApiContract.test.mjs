import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const backendContract = new URL('../../rag-lab/evaluation-api-contract.json', import.meta.url);
const script = new URL('../scripts/check-evaluation-api-contract.mjs', import.meta.url);

test('frontend evaluation API calls match backend methods and route templates', async () => {
  const result = spawnSync(process.execPath, [script.pathname, '--contract', backendContract.pathname], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.ok(report.frontendCalls >= 80);
  assert.ok(report.matched >= 85);
  assert.deepEqual(report.mismatches, []);
  assert.equal(report.queryUnconfirmed, 0);
  assert.equal(report.calls.find(item => item.file === 'src/api/evaluation.ts' && item.path?.endsWith('/imports'))?.status, 'MATCHED');
  assert.deepEqual(report.backendEndpointsNotSeenInFrontend, []);
  assert.ok(report.calls.some(item => item.status === 'NOT_CONFIRMED'));
  assert.equal(report.contractEvaluationEndpointCount, 112);
  assert.equal(report.contractTotalEndpointCount, 122);
  assert.equal(report.contractModelEndpointCount, 10);
  for (const [method,path] of [['GET','/api/evaluation-reviews'], ['GET','/api/evaluation-reviews/stats'], ['POST','/api/evaluation-case-drafts'], ['GET','/api/evaluation-case-drafts/search'], ['GET','/api/evaluation-case-drafts/published-cases/{caseId}/source'], ['DELETE','/api/evaluation-case-drafts/{id}'], ['POST','/api/evaluation-case-drafts/sources/validate'], ['POST','/api/evaluation-case-drafts/sources/preview'], ['POST','/api/evaluation-case-drafts/batch/publish/v2']]) assert.ok(report.calls.some(item => item.method === method && item.path === path && item.status === 'MATCHED'), `${method} ${path}`);
});

test('dynamic status, analytics-section and download wrappers have explicit call-site mappings', async () => {
  const [evaluation, analytics, experiment, reportView] = await Promise.all([
    readFile(new URL('../src/api/evaluation.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/evaluationAnalytics.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/views/evaluation/EvaluationExperimentDetailView.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/views/evaluation/EvaluationReportDetailView.vue', import.meta.url), 'utf8'),
  ]);
  assert.match(evaluation, /action: 'activate' \| 'archive' \| 'restore'/);
  assert.match(analytics, /section:'dimensions'\|'groups'\|'performance'\|'tokens'\|'retrieval'\|'behavior'\|'failures'/);
  assert.match(experiment, /downloadAnalytics\(`\/api\/evaluation-analytics\/comparisons/);
  assert.match(reportView, /downloadAnalytics\(`\/api\/evaluation-analytics\/tasks/);
});

test('contract checker reports method and path changes without blessing dynamic paths', async () => {
  const contract = JSON.parse(await readFile(backendContract, 'utf8'));
  const endpoint = contract.endpoints.find(item => item.controller === 'EvaluationAnalyticsController' && item.operation === 'get' && item.path === '/api/evaluation-analytics/comparisons/{comparisonId}');
  assert.ok(endpoint);
  endpoint.method = 'POST';
  const directory = await mkdtemp(join(tmpdir(), 'evaluation-contract-'));
  try {
    const altered = join(directory, 'contract.json');
    await writeFile(altered, JSON.stringify(contract));
    const result = spawnSync(process.execPath, [script.pathname, '--contract', altered], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    const report = JSON.parse(result.stdout);
    assert.ok(report.mismatches.some(item => item.status === 'MISSING_IN_BACKEND_CONTRACT' && item.method === 'GET' && item.path === '/api/evaluation-analytics/comparisons/{id}'));
    assert.ok(report.calls.some(item => item.status === 'NOT_CONFIRMED' && item.path?.includes('{section}')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('checker documents API prefix, required query and body inspection scope', async () => {
  const source = await readFile(script, 'utf8');
  assert.match(source, /requiredParameters/);
  assert.match(source, /queryRequired/);
  assert.match(source, /missingBody/);
  assert.match(source, /routeSignature/);
  assert.match(source, /NOT_CONFIRMED/);
});
