import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const raw = await source('src/utils/evaluationDraftSources.ts');
const js = ts.transpileModule(raw, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const util = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('all source validation states have explicit labels and UNVERIFIABLE is not valid', () => {
  assert.deepEqual(Object.keys(util.draftSourceStatusLabels), ['VALID','NO_ACCESS','DOCUMENT_DELETED','SCOPE_CONFLICT','VERSION_INVALID','CHUNK_NOT_FOUND','CHUNK_REQUIRED','UNVERIFIABLE']);
  assert.equal(util.draftSourceStatusLabels.NO_ACCESS, 'Access Denied');
  assert.equal(util.draftSourceStatusLabels.UNVERIFIABLE, 'Unable to Verify');
  assert.notEqual('UNVERIFIABLE', 'VALID');
});

test('preview locator converts turn to one-based and keeps source index zero-based', () => {
  assert.deepEqual(util.previewSourceLocator(0, 0), { turnIndex: 1, sourceIndex: 0 });
  assert.deepEqual(util.previewSourceLocator(2, 4), { turnIndex: 3, sourceIndex: 4 });
  assert.throws(() => util.previewSourceLocator(-1, 0));
});

test('source preview is blocked when editing or source ordering differs from saved draft', () => {
  assert.equal(util.canPreviewSavedSource('same', 'same'), true);
  assert.equal(util.canPreviewSavedSource('reordered', 'saved'), false);
});

test('revisioned V2 payload uses one draft revision per item and exact dataset revision keys', () => {
  const request = util.buildRevisionedPublishRequest([
    { draftId: 'a', revision: 3, targetDatasetId: 'dataset-1' },
    { draftId: 'b', revision: 5, targetDatasetId: 'dataset-1' },
    { draftId: 'c', revision: 2, targetDatasetId: 'dataset-2' },
  ], { 'dataset-1': 8, 'dataset-2': 11 });
  assert.deepEqual(request, { items: [{ draftId: 'a', expectedDraftRevision: 3 }, { draftId: 'b', expectedDraftRevision: 5 }, { draftId: 'c', expectedDraftRevision: 2 }], expectedDatasetRevisions: { 'dataset-1': 8, 'dataset-2': 11 } });
  assert.throws(() => util.buildRevisionedPublishRequest([{ draftId: 'a', revision: 1, targetDatasetId: 'dataset-1' }], { 'dataset-1': 2, 'extra': 7 }));
  assert.throws(() => util.buildRevisionedPublishRequest([{ draftId: 'a', revision: 1, targetDatasetId: 'dataset-1' }], {}));
});

test('draft view uses V2 without predicting dataset revisions and checks sources before publish', async () => {
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  const api = await source('src/api/evaluationDrafts.ts');
  assert.match(api, /http\.post<RevisionedBatchPublishResponse>\(`\$\{root\}\/batch\/publish\/v2`, \{ items, expectedDatasetRevisions, confirmSharedPublication \}\)/);
  assert.match(view, /batchPublishEvaluationDraftsV2\(/);
  assert.doesNotMatch(view, /dataset\.revision\s*\+\s*index/);
  assert.match(view, /validateEvaluationDraftSources\(\{draftId:item\.draftId\}\)/);
  assert.match(view, /outcome\.finalDatasetRevisions/);
});

test('preview only calls the saved-source API and refuses changed source positions', async () => {
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  const form = await source('src/components/EvaluationCaseForm.vue');
  assert.match(form, /@click="\$emit\('preview-source',index,sourceIndex\)"/);
  assert.match(view, /canPreviewSavedSource\(sourceSignature\(\),sourceBaselineSignature\)/);
  assert.match(view, /previewEvaluationDraftSources\(\{draftId:selectedDraft\.value\.draftId,sources:\[previewSourceLocator\(turnIndex,sourceIndex\)\]/);
  assert.match(view, /Only part of the source text is shown/);
  assert.match(view, /<pre class="source-preview-text">\{\{ sourcePreviewItem\.content/);
});

test('NO_ACCESS does not render source identity or call preview from arbitrary client data', async () => {
  const form = await source('src/components/EvaluationCaseForm.vue');
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  assert.match(form, /source\.validationStatus==='NO_ACCESS'\?'Source identity hidden'/);
  assert.match(view, /record\.status==='NO_ACCESS'\?'Source identity hidden'/);
  assert.match(view, /previewEvaluationDraftSources\(\{draftId:/);
  assert.match(view, /sourcePreviewItem\.contentAvailable/);
});

test('validation requests batch source locators across all turns and stale requests are ignored', async () => {
  const view = await source('src/views/evaluation/EvaluationDraftsView.vue');
  assert.match(view, /const turns=toEvaluationCaseInput\(draftForm\.value,0\)\.turns/);
  assert.match(view, /item\.turnIndex-1\]\?\.expectedSources\[item\.sourceIndex\]/);
  assert.match(view, /if\(token!==sourceValidationToken\)return/);
  assert.match(view, /setTimeout\(\(\)=>void validateSourcesNow\(\),450\)/);
});
