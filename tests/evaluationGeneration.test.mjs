import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = async path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const utilText = await source('src/utils/evaluationGeneration.ts');
const compiled = ts.transpileModule(utilText, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const utilUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const util = await import(utilUrl);

test('capability model must be the available EVALUATION_GENERATION assignment', () => {
  assert.equal(util.generationCapabilityMessage({ model: { status: 'AVAILABLE', purpose: 'EVALUATION_GENERATION' } }), undefined);
  assert.match(util.generationCapabilityMessage({ model: { status: 'MODEL_NOT_CONFIGURED' } }), /EVALUATION_GENERATION model is configured/i);
  assert.match(util.generationCapabilityMessage({ model: { status: 'EXTERNAL_DATA_NOT_AUTHORIZED' } }), /not authorized/i);
  assert.match(util.generationCapabilityMessage({ model: { status: 'MODEL_DISABLED' } }), /connection is disabled/i);
});

test('generation request validates dataset, target, turn and difficulty bounds', () => {
  const base = { taskName: ' Drafts ', datasetId: 'ds', targetCases: 5, questionTypes: ['SINGLE_FACT'], difficultyDistribution: { EASY: 50, MEDIUM: 30, HARD: 20 }, multiTurnRatio: 0.25, maxTurns: 5, allowCrossDocument: false, includeNoAnswer: false, includePartial: true };
  assert.equal(util.buildGenerationPayload(base).taskName, 'Drafts');
  assert.throws(() => util.buildGenerationPayload({ ...base, taskName: ' ' }), /Task name/i);
  assert.throws(() => util.buildGenerationPayload({ ...base, datasetId: '' }), /dataset/i);
  assert.throws(() => util.buildGenerationPayload({ ...base, targetCases: 0 }), /positive whole/i);
  assert.throws(() => util.buildGenerationPayload({ ...base, multiTurnRatio: 1.1 }), /between 0 and 1/i);
  assert.throws(() => util.buildGenerationPayload({ ...base, maxTurns: 31 }), /Maximum turns/i);
  assert.throws(() => util.buildGenerationPayload({ ...base, questionTypes: [] }), /question type/i);
});

test('difficulty distribution must be non-negative whole percentages totaling 100', () => {
  const base = { taskName: 'Drafts', datasetId: 'ds', targetCases: 5, questionTypes: ['SINGLE_FACT'], difficultyDistribution: { EASY: 50, MEDIUM: 30, HARD: 20 }, multiTurnRatio: 0, maxTurns: 1, allowCrossDocument: false, includeNoAnswer: false, includePartial: false };
  assert.doesNotThrow(() => util.buildGenerationPayload(base));
  assert.throws(() => util.buildGenerationPayload({ ...base, difficultyDistribution: { EASY: 80, MEDIUM: 30, HARD: 0 } }), /totaling 100/i);
  assert.throws(() => util.buildGenerationPayload({ ...base, difficultyDistribution: { EASY: -1, MEDIUM: 51, HARD: 50 } }), /non-negative/i);
});

test('chunk range preserves exact zero-based inclusive backend indexes', () => {
  assert.deepEqual(util.chunkRange('doc-a', 0, 0), { documentId: 'doc-a', startChunkIndex: 0, endChunkIndex: 0 });
  assert.deepEqual(util.chunkRange('doc-a', 2, 5), { documentId: 'doc-a', startChunkIndex: 2, endChunkIndex: 5 });
  assert.throws(() => util.chunkRange('doc-a', 5, 2), /chunk range/i);
  assert.throws(() => util.chunkRange('', 0, 1), /chunk range/i);
});

test('progress keeps missing target distinct and bounds generated-case ratio', () => {
  const progress = { generatedCount: 0, duplicateCount: 0, invalidCount: 0, failedCount: 0 };
  assert.equal(util.generationProgressPercent(progress, null), null);
  assert.equal(util.generationProgressPercent(progress, 10), 0);
  assert.equal(util.generationProgressPercent({ ...progress, generatedCount: 20 }, 10), 100);
});

test('persisted snake-case task rows and snapshots are mapped without losing zero values', () => {
  assert.equal(util.taskIdOf({ task_id: 'task-1', status: 'CREATED' }), 'task-1');
  assert.equal(util.taskNameOf({ task_name: 'Case drafts', status: 'CREATED' }), 'Case drafts');
  assert.equal(util.numberField({ generated_count: 0 }, 'generatedCount'), 0);
  assert.equal(util.numberField({}, 'generatedCount'), null);
  assert.deepEqual(util.objectValue('{"targetCases":12}'), { targetCases: 12 });
  assert.equal(util.objectValue('{bad'), undefined);
});

test('task state sets gate start, cancellation, retry, and terminal polling correctly', () => {
  assert.deepEqual(util.generationStatuses, ['CREATED', 'QUEUED', 'RUNNING', 'PARTIAL', 'COMPLETED', 'FAILED', 'CANCELLING', 'CANCELLED']);
  assert.equal(util.generationRunnableStatuses.has('CREATED'), true);
  assert.equal(util.generationRunnableStatuses.has('COMPLETED'), false);
  assert.equal(util.generationRunnableStatuses.has('FAILED'), false);
  assert.equal(util.generationCancellableStatuses.has('CANCELLING'), false);
  assert.equal(util.generationPollingStatuses.has('RUNNING'), true);
  assert.equal(util.generationPollingStatuses.has('CREATED'), false);
  assert.equal(util.generationTerminalStatuses.has('PARTIAL'), true);
  assert.equal(util.generationTerminalStatuses.has('CANCELLING'), false);
});

test('API wrapper exposes only documented generation endpoints and exact request path', async () => {
  const api = await source('src/api/evaluationGeneration.ts');
  for (const endpoint of ['/capabilities', '/validate', '/scope-preview', '/tasks', '/progress', '/results', '/drafts', '/start', '/cancel', '/retry-failed', '/copy']) assert.ok(api.includes(endpoint), endpoint);
  assert.match(api, /maxModelCalls\?: number; maxOutputTokens\?: number; maxTokenBudget\?: number/);
  assert.match(api, /startChunkIndex: number; endChunkIndex: number/);
  assert.match(api, /semanticDuplicateCheck\?: boolean/);
  assert.doesNotMatch(api, /\/semantic-dedup|\/deadline/);
});

test('navigation adds AI Generation in the specified Evaluation position and hidden pages share its menu', async () => {
  const config = await source('src/navigation/config.ts');
  const router = await source('src/router/index.ts');
  const labels = [...config.matchAll(/\{ key: 'evaluation-[^']+', label: '([^']+)', routeName:/g)].map(match => match[1]);
  assert.deepEqual(labels.slice(0, 3), ['Datasets', 'AI Generation', 'Drafts']);
  assert.match(config, /'evaluation-generation-create': 'evaluation-generation', 'evaluation-generation-detail': 'evaluation-generation'/);
  assert.match(config, /'evaluation-generation-detail': \{ title: 'Generation Task Details'.*menuKey: 'evaluation-generation'/);
  assert.match(router, /name: 'evaluation-generation'.*EvaluationGenerationTasksView/);
  assert.match(router, /name: 'evaluation-generation-create'.*EvaluationGenerationCreateView/);
  assert.match(router, /name: 'evaluation-generation-detail'.*EvaluationGenerationDetailView/);
});

test('creation page gets real capability, dataset, KB and document data and performs both previews', async () => {
  const view = await source('src/views/evaluation/EvaluationGenerationCreateView.vue');
  assert.match(view, /getGenerationCapabilities\(\)/);
  assert.match(view, /listEvaluationDatasets/);
  assert.match(view, /listKnowledgeBases\(\)/);
  assert.match(view, /listDocuments\(/);
  assert.match(view, /validateGeneration\(body\)/);
  assert.match(view, /previewGenerationScope\(body\)/);
  assert.ok(view.includes("chunkRange(rangeDocumentId.value||'',rangeStart.value,rangeEnd.value)"));
  assert.match(view, /chunkIndex 0–/);
});

test('source selection and target scope remain server validated rather than client-authorized', async () => {
  const view = await source('src/views/evaluation/EvaluationGenerationCreateView.vue');
  assert.match(view, /dataset.status==='ARCHIVED'/);
  assert.ok(view.includes('basesList.filter(item=>item.canRead)'));
  assert.ok(view.includes("item.status==='COMPLETED'"));
  assert.match(view, /previewGenerationScope\(body\)/);
  assert.ok(view.includes('validation.value?.sourceSnapshot?.documents'));
});

test('advanced controls expose backend semantic risk capability without overstating it', async () => {
  const view = await source('src/views/evaluation/EvaluationGenerationCreateView.vue');
  assert.match(view, /maxModelCalls/);
  assert.match(view, /maxOutputTokens/);
  assert.match(view, /maxTokenBudget/);
  assert.match(view, /idempotencyKey/);
  assert.match(view, /Matching seed, source versions, scope and algorithm reproduce chunk selection/);
  assert.match(view, /semanticDuplicateDetection.status!==\'AVAILABLE\'/);
  assert.match(view, /Request Embedding-based duplicate risk diagnostics/);
  assert.match(view, /does not remove cases/);
});

test('create then start sequence preserves created task if start fails', async () => {
  const view = await source('src/views/evaluation/EvaluationGenerationCreateView.vue');
  assert.ok(view.indexOf('createGenerationTask(payload())') < view.indexOf('startGenerationTask(createdId)'));
  assert.match(view, /Task was created, but start failed/);
  assert.match(view, /name:'evaluation-generation-detail'/);
  assert.match(view, /if\(creating\.value\)return/);
});

test('copy flow only sends fields accepted by the copy DTO and preserves output separation', async () => {
  const api = await source('src/api/evaluationGeneration.ts');
  const detail = await source('src/views/evaluation/EvaluationGenerationDetailView.vue');
  assert.match(api, /seed\?: number; regenerateSeed\?: boolean/);
  assert.match(detail, /v-model:open="copyOpen"/);
  assert.ok(detail.includes('regenerateSeed.value?{regenerateSeed:true}'));
  assert.match(detail, /previous results and drafts are not copied/i);
});

test('detail progress polling is single-flight, stops on deactivation and uses bounded backoff', async () => {
  const view = await source('src/views/evaluation/EvaluationGenerationDetailView.vue');
  assert.ok(view.includes('||inFlight||'));
  assert.ok(view.includes('onDeactivated(stopPolling)'));
  assert.ok(view.includes('onActivated('));
  assert.ok(view.includes('Math.min(15000,3000*2**(failures-1))'));
  assert.ok(view.includes('requestVersion'));
  assert.ok(view.includes('clearTimeout(timer)'));
});

test('generation draft results link into shared Evaluation Drafts workflow', async () => {
  const view = await source('src/views/evaluation/EvaluationGenerationDetailView.vue');
  const drafts = await source('src/views/evaluation/EvaluationDraftsView.vue');
  assert.match(view, /listGenerationDrafts\(/);
  assert.match(view, /query:\{\.{3}\(typeof datasetId==='string'\?\{datasetId\}:\{\}\),\.\.\.\(typeof draftId==='string'\?\{draftId\}:\{\}\)\}/);
  assert.match(drafts, /route.query.draftId/);
  assert.match(view, /AI-generated content. Human review required./);
});

test('create and detail pages use dynamic backend question types and status-driven actions', async () => {
  const create = await source('src/views/evaluation/EvaluationGenerationCreateView.vue');
  const list = await source('src/views/evaluation/EvaluationGenerationTasksView.vue');
  const detail = await source('src/views/evaluation/EvaluationGenerationDetailView.vue');
  assert.ok(create.includes('capabilities?.questionTypes'));
  assert.match(list, /generationRunnableStatuses.has/);
  assert.match(list, /generationCancellableStatuses.has/);
  assert.match(detail, /generationRunnableStatuses.has/);
  assert.match(detail, /retryGenerationFailures/);
  assert.match(detail, /cancelGenerationTask/);
});
