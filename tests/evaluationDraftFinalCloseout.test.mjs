import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('manual draft creation uses the shared case form and MANUAL authored-draft DTO', async () => {
  const view = await read('src/views/evaluation/EvaluationDraftsView.vue');
  const api = await read('src/api/evaluationDrafts.ts');
  assert.match(view, /<EvaluationCaseForm[^>]+v-model="createForm"/);
  assert.match(view, /createManualEvaluationDraft\(\{datasetId:targetId,originType:'MANUAL',caseInput:input\}\)/);
  assert.match(view, /Save Draft/);
  assert.match(view, /Save and Submit for Review/);
  assert.match(view, /await submitEvaluationDraft\(created\.draftId,created\.revision\)/);
  assert.match(api, /http\.post<EvaluationDraft>\(root, body\)/);
  assert.match(view, /Case code, name, and every turn question are required/);
  assert.match(view, /selectedDraft\.reviewStatus==='APPROVED'.{0,100}Publish to dataset/);
});

test('global draft search uses backend paging, real totals, multi-dataset filters and ignores stale responses', async () => {
  const controller = await read('../rag-lab/src/main/java/com/example/raglab/api/EvaluationCaseDraftController.java').catch(() => '');
  const view = await read('src/views/evaluation/EvaluationDraftsView.vue');
  const api = await read('src/api/evaluationDrafts.ts');
  assert.match(api, /http\.get<PageResult<EvaluationDraft>>\(`\$\{root\}\/search`, \{ params, paramsSerializer:/);
  assert.match(api, /datasetIds\?: string\[\].*keyword\?: string/);
  assert.match(view, /searchEvaluationDrafts\(\{datasetIds:datasetScopeIds\.value\.length\?datasetScopeIds\.value:undefined,page:index,size,status:status\.value,originType:originType\.value,keyword:/);
  assert.match(view, /Object\.assign\(page,result\)/);
  assert.match(view, /const token=\+\+listRequestToken/);
  assert.match(view, /selected\.value=\[\]/);
  assert.doesNotMatch(view, /listEvaluationDrafts\(\{datasetId:[^}]+page:0,size:100/);
  assert.doesNotMatch(view, /chunks\.flatMap|datasetScopeIds\.value\.map\(id=>listEvaluationDrafts/);
  if (controller) {
    assert.match(controller, /@GetMapping\("\/search"\)/);
    for (const field of ['datasetIds', 'reviewStatus', 'originType', 'keyword', 'sort', 'direction', 'page', 'size']) assert.match(controller, new RegExp(`${field}[^,\\n]*`), field);
  }
});

test('published case origin is fetched lazily and permission or missing-origin errors stay local to the drawer', async () => {
  const view = await read('src/views/evaluation/EvaluationDatasetCases.vue');
  const api = await read('src/api/evaluationDrafts.ts');
  assert.match(view, /View Origin/);
  assert.match(view, /getPublishedEvaluationCaseSource\(item\.id\)/);
  assert.match(view, /status===404/);
  assert.match(view, /status===403/);
  assert.match(view, /originReference/);
  assert.match(view, /sourceSnapshot/);
  assert.match(api, /published-cases\/\$\{encodeURIComponent\(caseId\)\}\/source/);
});

test('draft deletion requires ownership and an unpublished state, confirms, and sends revision', async () => {
  const view = await read('src/views/evaluation/EvaluationDraftsView.vue');
  const api = await read('src/api/evaluationDrafts.ts');
  assert.match(view, /Number\(record\.createdBy\)===auth\.user\?\.userId&&record\.reviewStatus!=='PUBLISHED'/);
  assert.match(view, /Modal\.confirm\(\{title:'Delete evaluation draft\?'/);
  assert.match(view, /deleteEvaluationDraft\(item\.draftId,item\.revision\)/);
  assert.match(view, /statusCode===409/);
  assert.match(view, /await load\(page\.page\)/);
  assert.match(api, /http\.delete\(draftPath\(id\), \{ params: \{ expectedRevision \} \}\)/);
});

test('batch publish V2 remains page-scoped and does not synthesize dataset revisions', async () => {
  const view = await read('src/views/evaluation/EvaluationDraftsView.vue');
  const source = await read('src/utils/evaluationDraftSources.ts');
  assert.match(view, /batchPublishEvaluationDraftsV2\(payload\.items,payload\.expectedDatasetRevisions,true\)/);
  assert.match(view, /selection is limited to the currently loaded page/i);
  assert.match(source, /expectedDatasetRevisions/);
  assert.doesNotMatch(view, /expectedDatasetRevision\s*:\s*[^,}]*\+\s*index/);
});
