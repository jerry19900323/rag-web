import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('draft API wrapper uses documented endpoints and revision guards', async () => {
  const api = await source('src/api/evaluationDrafts.ts');
  for (const endpoint of ['/history/preview', '/history', '/evaluation-results', '/duplicates/check', '/batch/submit', '/batch/review', '/batch/publish']) {
    assert.ok(api.includes(endpoint), `Missing draft endpoint ${endpoint}`);
  }
  assert.match(api, /expectedRevision/);
  assert.match(api, /expectedDraftRevision/);
});

test('draft batch UI calls transactional submit, review and publish APIs with revision snapshots', async () => {
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  const api = await source('src/api/evaluationDrafts.ts');
  assert.match(view, /batchSubmitEvaluationDrafts\(rows\.map/);
  assert.match(view, /batchReviewEvaluationDrafts\(rows\.map/);
  assert.match(view, /action==='approve'\?'APPROVE':'REJECT'/);
  assert.match(view, /review:\{decision:/);
  assert.match(view, /batchPublishEvaluationDraftsV2\(/);
  assert.match(view, /expectedRevision:item\.revision/);
  assert.match(view, /buildRevisionedPublishRequest\(rows\.map\(item=>\(\{draftId:item\.draftId,revision:item\.revision,targetDatasetId:item\.targetDatasetId\}\)\),revisions\)/);
  assert.match(view, /expectedDatasetRevisions/);
  assert.doesNotMatch(view, /dataset\.revision\s*\+\s*index/);
  assert.match(view, /batch failed and was rolled back/);
  assert.match(view, /selection has been retained/i);
  assert.match(view, /if\(batching\.value\|\|!canBatch/);
  assert.match(api, /post<Record<string, unknown>\[]>\(`\$\{root\}\/batch\/submit`, items\)/);
  assert.match(api, /post<Record<string, unknown>\[]>\(`\$\{root\}\/batch\/review`, \{ items \}\)/);
  assert.match(api, /post<Record<string, unknown>\[]>\(`\$\{root\}\/batch\/publish`, \{ items, confirmSharedPublication \}\)/);
});

test('draft detail compares permission-filtered original turns with evaluation standards', async () => {
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  assert.match(view, /Original Content/);
  assert.match(view, /Evaluation Standard/);
  assert.match(view, /Unverified output/);
  assert.match(view, /source identities only; original document passage text is not returned/);
  assert.match(view, /Original content is redacted by the backend for this user/);
  assert.match(view, /Reference facts/);
  assert.match(view, /Expected sources/);
});

test('draft sources can be explicitly replaced without silently changing fixed versions', async () => {
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  const form = await source('src/components/EvaluationCaseForm.vue');
  assert.match(form, /replace-source/);
  assert.match(view, /Replace expected source/);
  assert.match(view, /Sources are never silently moved to a newer version/);
  assert.match(view, /validates source access and version when publishing; draft updates do not have a separate source-validation endpoint/);
  assert.match(view, /sourcePolicy==='FIXED'&&!sourceVersion/);
  assert.match(view, /existing\?\.versionPolicy==='FIXED'\)sourcePolicy\.value='FIXED'/);
  assert.match(view, /turn\.expectedSources\.splice\(replacement,1,value\)/);
});

test('sharing update preserves unknown values by omission and sends explicit revocation', async () => {
  const utilText = await source('src/utils/evaluationDraftWorkflow.ts');
  const ts = await import('typescript');
  const compiled = ts.transpileModule(utilText, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const util = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  assert.equal(util.resolveShareOriginUpdate({ relevant: true, known: false, desired: false, unknownChoice: 'UNCHANGED' }), undefined);
  assert.equal(util.resolveShareOriginUpdate({ relevant: true, known: false, desired: false, unknownChoice: true }), true);
  assert.equal(util.resolveShareOriginUpdate({ relevant: true, known: true, persisted: true, desired: false, unknownChoice: 'UNCHANGED' }), false);
  assert.equal(util.resolveShareOriginUpdate({ relevant: true, known: true, persisted: false, desired: false, unknownChoice: 'UNCHANGED' }), undefined);
});

test('batch state and owner eligibility is enforced before submission', async () => {
  const utilText = await source('src/utils/evaluationDraftWorkflow.ts');
  const ts = await import('typescript');
  const compiled = ts.transpileModule(utilText, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const util = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  const draft = { draftId: 'd1', targetDatasetId: 'ds', originType: 'MANUAL', reviewStatus: 'DRAFT', revision: 2, createdBy: 7, caseInput: {} };
  assert.equal(util.canRunDraftBatch([draft], 'submit', 7), true);
  assert.equal(util.canRunDraftBatch([draft], 'submit', 8), false);
  assert.equal(util.canRunDraftBatch([draft], 'approve', 7), false);
  assert.equal(util.canRunDraftBatch([{ ...draft, reviewStatus: 'PENDING_REVIEW' }], 'reject', 7), true);
  assert.equal(util.canRunDraftBatch([{ ...draft, reviewStatus: 'PENDING_REVIEW' }], 'approve', 7), true);
  assert.equal(util.canRunDraftBatch([{ ...draft, reviewStatus: 'PUBLISHED' }], 'publish', 7), false);
});

test('draft navigation route and menu entry share the same route name', async () => {
  const router = await source('src/router/index.ts');
  const nav = await source('src/navigation/config.ts');
  assert.match(router, /name: 'evaluation-drafts'.*EvaluationDraftsView/);
  assert.match(nav, /key: 'evaluation-drafts', label: 'Drafts', routeName: 'evaluation-drafts'/);
});

test('chat conversion starts with an empty reference answer and explicit opt-in', async () => {
  const chat = await source('src/views/AskView.vue');
  const dialog = await source('src/components/EvaluationChatDraftDialog.vue');
  const form = await source('src/utils/evaluationChatDraft.ts');
  assert.match(chat, /<EvaluationChatDraftDialog/);
  assert.match(form, /turn\.referenceAnswer = ''/);
  assert.match(dialog, /Use original answer as reference draft/);
  assert.match(dialog, /buildChatDraftCreateRequest\(/);
  assert.match(form, /useOriginalAnswersAsReference: false/);
  assert.match(dialog, /includeOriginalContent:shareOriginContent\.value/);
});

test('advanced report page calls persisted analytics endpoint and export', async () => {
  const view = await source('src/views/evaluation/EvaluationReportDetailView.vue');
  const api = await source('src/api/evaluationAnalytics.ts');
  assert.match(view, /advancedTaskReport\(id\.value\)/);
  assert.match(api, /\/tasks\/.*\/report/);
  assert.match(view, /\/export/);
});
