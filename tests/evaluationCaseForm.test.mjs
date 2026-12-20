import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const compile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const evalCaseSource = await readFile(new URL('../src/utils/evaluationCase.ts', import.meta.url), 'utf8');
const evalCaseUrl = `data:text/javascript;base64,${Buffer.from(compile(evalCaseSource)).toString('base64')}`;
const formSource = await readFile(new URL('../src/utils/evaluationCaseForm.ts', import.meta.url), 'utf8');
const formModule = compile(formSource).replace("from '@/utils/evaluationCase'", `from '${evalCaseUrl}'`);
const formUrl = `data:text/javascript;base64,${Buffer.from(formModule).toString('base64')}`;
const { createCaseForm, hydrateCaseForm, moveCaseTurn, newTurnForm, toEvaluationCaseInput, validateCaseForm } = await import(formUrl);

const metadata = { expectedAnswerBehaviors: ['ANSWER', 'REFUSE'], expectedRoutes: ['GLOBAL', 'SCOPED'], difficulties: ['EASY', 'MEDIUM'], sourceVersionPolicies: ['CURRENT', 'FIXED'] };
const fixture = {
  id: 'server-case-id', caseCode: 'CASE-7', name: 'Multi-turn case', description: 'Description', difficulty: 'MEDIUM', tags: ['alpha', 'beta'],
  enabled: false, sortOrder: 9, revision: 83, datasetId: 'dataset-id', createdAt: 'server-time',
  turns: [
    { id: 'turn-a', turnIndex: 1, question: 'First question', evaluationEnabled: false, referenceAnswer: null, expectedAnswerBehavior: null, expectedRoute: null, requiredKeywords: ['one'], forbiddenKeywords: ['bad'], referenceFacts: [{ fact: 'Fact A', expectedValue: 'A', expectedSupport: 'SUPPORTED' }], notes: 'context note', expectedSources: [{ id: 'source-a', documentId: 'doc-a', fileNameSnapshot: 'A.txt', versionPolicy: 'FIXED', ingestionId: 'ing-a', chunkIndex: 0, available: true, unavailableReason: null }] },
    { id: 'turn-b', turnIndex: 2, question: 'Second question', evaluationEnabled: true, referenceAnswer: 'Verified answer', expectedAnswerBehavior: 'ANSWER', expectedRoute: 'SCOPED', requiredKeywords: ['two'], forbiddenKeywords: [], referenceFacts: [{ fact: 'Fact B', expectedValue: 'B', expectedSupport: 'UNKNOWN' }], notes: 'scored note', expectedSources: [{ id: 'source-b', documentId: 'doc-b', fileNameSnapshot: 'B.txt', versionPolicy: 'CURRENT', available: true, unavailableReason: null }] },
  ],
};

test('formal and draft DTOs hydrate every editable case and turn field without server-only fields', () => {
  const form = hydrateCaseForm(fixture, 'EASY');
  assert.deepEqual({ caseCode: form.caseCode, name: form.name, description: form.description, difficulty: form.difficulty, tagsText: form.tagsText, enabled: form.enabled, sortOrder: form.sortOrder }, {
    caseCode: 'CASE-7', name: 'Multi-turn case', description: 'Description', difficulty: 'MEDIUM', tagsText: 'alpha, beta', enabled: false, sortOrder: 9,
  });
  assert.equal(form.turns.length, 2);
  assert.equal(form.turns[0].evaluationEnabled, false);
  assert.equal(form.turns[0].referenceFacts[0].fact, 'Fact A');
  assert.equal(form.turns[0].expectedSources[0].chunkIndex, 0);
  assert.equal(form.turns[1].referenceAnswer, 'Verified answer');
  assert.notEqual(form.turns[0].localId, form.turns[1].localId);
  assert.equal('id' in form, false);
  assert.equal('createdAt' in form, false);
  assert.equal(form.turns[0].expectedSources[0].available, true);
});

test('empty, formal, and draft form initialization retain the shared defaults', () => {
  const empty = createCaseForm('EASY');
  assert.equal(empty.difficulty, 'EASY');
  assert.equal(empty.enabled, true);
  assert.equal(empty.turns.length, 1);
  assert.equal(empty.turns[0].evaluationEnabled, true);
  const draft = hydrateCaseForm({ caseCode: 'D-1', name: 'Draft', turns: [{ question: 'Draft question', evaluationEnabled: true, referenceFacts: [], expectedSources: [] }] });
  assert.equal(draft.caseCode, 'D-1');
  assert.equal(draft.turns[0].question, 'Draft question');
});

test('turn add, remove and reorder preserve stable identity and turn-specific facts and sources', () => {
  const form = createCaseForm();
  const second = newTurnForm();
  second.question = 'Second';
  second.referenceFacts.push({ fact: 'Second fact', expectedValue: '2', expectedSupport: 'SUPPORTED' });
  second.expectedSources.push({ documentId: 'doc-2', versionPolicy: 'FIXED', ingestionId: 'ing-2', chunkIndex: 0 });
  form.turns.push(second);
  const stableId = second.localId;
  moveCaseTurn(form, 1, -1);
  assert.equal(form.turns[0].localId, stableId);
  assert.equal(form.turns[0].referenceFacts[0].fact, 'Second fact');
  assert.equal(form.turns[0].expectedSources[0].documentId, 'doc-2');
  moveCaseTurn(form, 0, 1);
  form.turns.splice(0, 1);
  assert.equal(form.turns.length, 1);
  assert.equal(form.turns[0].localId, stableId);
});

test('scored and context-only turn validation keeps at least one scored turn', () => {
  const form = createCaseForm('MEDIUM');
  form.caseCode = 'CASE-1'; form.name = 'Case'; form.turns[0].question = 'Question'; form.turns[0].referenceAnswer = 'Answer';
  assert.equal(validateCaseForm(form, 'UNRESTRICTED', metadata), '');
  form.turns[0].evaluationEnabled = false;
  assert.match(validateCaseForm(form, 'UNRESTRICTED', metadata), /scored turn/i);
  form.turns.push({ ...newTurnForm(), question: 'Context', evaluationEnabled: false });
  assert.match(validateCaseForm(form, 'UNRESTRICTED', metadata), /scored turn/i);
  form.turns[1].evaluationEnabled = true;
  form.turns[1].expectedAnswerBehavior = 'ANSWER';
  assert.equal(validateCaseForm(form, 'UNRESTRICTED', metadata), '');
});

test('formal and draft update payload conversion preserves all editable data and revision while excluding response-only metadata', () => {
  const form = hydrateCaseForm(fixture);
  form.turns[1].referenceAnswer = 'Edited answer';
  const body = toEvaluationCaseInput(form, 17);
  assert.equal(body.expectedRevision, 17);
  assert.deepEqual(body.tags, ['alpha', 'beta']);
  assert.equal(body.turns[0].turnIndex, 1);
  assert.equal(body.turns[0].evaluationEnabled, false);
  assert.equal(body.turns[0].expectedSources[0].chunkIndex, 0);
  assert.equal(body.turns[1].referenceAnswer, 'Edited answer');
  assert.deepEqual(body.turns[1].referenceFacts, fixture.turns[1].referenceFacts);
  assert.equal('id' in body, false);
  assert.equal('datasetId' in body, false);
  assert.equal('createdAt' in body, false);
  assert.equal('available' in body.turns[0].expectedSources[0], false);
  assert.equal('fileNameSnapshot' in body.turns[0].expectedSources[0], false);
  assert.deepEqual(fixture.turns[1].referenceFacts, [{ fact: 'Fact B', expectedValue: 'B', expectedSupport: 'UNKNOWN' }]);
});

test('both business pages use the same public editor and draft updates pass the current revision', async () => {
  const caseView = await readFile(new URL('../src/views/evaluation/EvaluationCaseEditorView.vue', import.meta.url), 'utf8');
  const draftsView = await readFile(new URL('../src/views/evaluation/EvaluationDraftsView.vue', import.meta.url), 'utf8');
  const draftApi = await readFile(new URL('../src/api/evaluationDrafts.ts', import.meta.url), 'utf8');
  const formComponent = await readFile(new URL('../src/components/EvaluationCaseForm.vue', import.meta.url), 'utf8');
  assert.match(caseView, /<EvaluationCaseForm\b/);
  assert.match(draftsView, /<EvaluationCaseForm\b/);
  assert.match(caseView, /toEvaluationCaseInput\(form, dataset\.value\.revision\)/);
  assert.match(draftsView, /resolveShareOriginUpdate\(/);
  assert.match(draftsView, /updateEvaluationDraft\(selectedDraft\.value\.draftId,selectedDraft\.value\.revision,buildInput\(\),shareUpdate\)/);
  assert.match(draftApi, /expectedRevision: revision/);
  assert.match(draftsView, /status\s*===\s*409/);
  assert.match(formComponent, /:key="turn\.localId"/);
  assert.match(formComponent, /:disabled="disabled/);
});
