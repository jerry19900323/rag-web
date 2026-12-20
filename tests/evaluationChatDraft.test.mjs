import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const validatorSource = await readFile(new URL('../src/utils/evaluationCase.ts', import.meta.url), 'utf8');
const validatorUrl = `data:text/javascript;base64,${Buffer.from(compile(validatorSource)).toString('base64')}`;
const formSource = await readFile(new URL('../src/utils/evaluationCaseForm.ts', import.meta.url), 'utf8');
const formUrl = `data:text/javascript;base64,${Buffer.from(compile(formSource).replace("from '@/utils/evaluationCase'", `from '${validatorUrl}'`)).toString('base64')}`;
const draftSource = await readFile(new URL('../src/utils/evaluationChatDraft.ts', import.meta.url), 'utf8');
const draftModule = compile(draftSource).replace("from '@/utils/evaluationCaseForm'", `from '${formUrl}'`);
const draftUrl = `data:text/javascript;base64,${Buffer.from(draftModule).toString('base64')}`;
const { buildChatDraftCreateRequest, contiguousEligibilityRange, createChatCaseForm, recentEligibilityRange, sourceOptionToDraft } = await import(draftUrl);

const eligible = [1, 2, 3, 4].map(turnIndex => ({ turnId: `turn-${turnIndex}`, requestId: `req-${turnIndex}`, turnIndex, createdAt: `2026-01-0${turnIndex}T00:00:00Z`, status: 'AVAILABLE', originalQuestion: `Question ${turnIndex}`, hasOriginalAnswer: true }));
const previewTurns = eligible.slice(1, 4).map((turn, index) => ({ turnIndex: index + 1, requestId: turn.requestId, turnId: turn.turnId, originalQuestion: ` ${turn.originalQuestion} `, originalAnswer: `Answer ${turn.turnIndex}`, originalAnswerAvailable: true, actualRoute: 'DOCUMENT', actualAnswerBehavior: 'ANSWER', traceStatus: 'COMPLETED', traceAvailable: true, evaluationEnabled: index === 2 }));

test('single turn selection remains pinned to the clicked stable request ID', () => {
  assert.deepEqual(contiguousEligibilityRange(eligible, 'req-3', 'req-3').map(item => item.requestId), ['req-3']);
});

test('multi-turn start and end selection preserves backend conversation order and contiguous IDs', () => {
  assert.deepEqual(contiguousEligibilityRange(eligible, 'req-2', 'req-4').map(item => item.requestId), ['req-2', 'req-3', 'req-4']);
  assert.deepEqual(recentEligibilityRange(eligible, 'req-4', 3).map(item => item.turnIndex), [2, 3, 4]);
  assert.throws(() => contiguousEligibilityRange(eligible, 'req-4', 'req-2'), /start and end/i);
});

test('ranges cannot bridge unavailable stable history turns or select another conversation implicitly', () => {
  const withGap = [eligible[0], { ...eligible[1], status: 'EXPIRED' }, eligible[2], eligible[3]];
  assert.throws(() => contiguousEligibilityRange(withGap, 'req-1', 'req-3'), /not available/i);
  assert.throws(() => contiguousEligibilityRange(eligible, 'not-this-conversation', 'req-4'), /valid start and end/i);
  assert.throws(() => recentEligibilityRange(eligible, 'req-4', 5), /unavailable/i);
});

test('preview questions retain original wording and order; preceding turns default to context and final turn to scored', () => {
  const form = createChatCaseForm(previewTurns, 'MEDIUM');
  assert.deepEqual(form.turns.map(turn => turn.question), [' Question 2 ', ' Question 3 ', ' Question 4 ']);
  assert.deepEqual(form.turns.map(turn => turn.evaluationEnabled), [false, false, true]);
  assert.deepEqual(form.turns.map(turn => turn.referenceAnswer), ['', '', '']);
  assert.deepEqual(form.turns.map(turn => turn.expectedSources), [[], [], []]);
  form.turns[0].evaluationEnabled = true;
  form.turns[0].referenceAnswer = 'Explicit copy only';
  assert.equal(form.turns[0].referenceAnswer, 'Explicit copy only');
  assert.equal(form.turns[1].referenceAnswer, '');
});

test('historical source options retain exact document version and chunk association', () => {
  const source = sourceOptionToDraft({ turnIndex: 2, documentId: 'doc-1', ingestionId: 'ing-9', chunkIndex: 0, fileNameSnapshot: 'manual.pdf', citationNumber: 1, sourceType: 'ACTUAL_CITATION', available: true, defaultVersionPolicy: 'FIXED' });
  assert.deepEqual(source, { documentId: 'doc-1', fileName: 'manual.pdf', fileNameSnapshot: 'manual.pdf', versionPolicy: 'FIXED', ingestionId: 'ing-9', chunkIndex: 0, available: true });
  assert.throws(() => sourceOptionToDraft({ turnIndex: 2, sourceType: 'FINAL_CONTEXT_SOURCE', available: false, unavailableReason: 'DOCUMENT_PERMISSION_OR_DELETION', defaultVersionPolicy: 'FIXED' }), /DOCUMENT_PERMISSION_OR_DELETION/);
});

test('create payload follows stable request order, per-turn scoring and explicit privacy without auto-copying answers', () => {
  const form = createChatCaseForm(previewTurns, 'MEDIUM');
  form.turns[0].evaluationEnabled = true;
  form.turns[0].referenceAnswer = 'Manually confirmed first answer';
  const preview = { conversationId: 'conversation-1', dataset: { datasetId: 'dataset-1', revision: 12, scopeMode: 'SPECIFIC', knowledgeBaseIds: ['kb-1'] }, turns: previewTurns };
  const request = buildChatDraftCreateRequest(preview, form, false);
  assert.deepEqual(request.history.requestIds, ['req-2', 'req-3', 'req-4']);
  assert.deepEqual(request.history.scoredRequestIds, ['req-2', 'req-4']);
  assert.equal(request.history.includeOriginalContent, false);
  assert.equal(request.caseInput.expectedRevision, 12);
  assert.equal(request.caseInput.turns[0].referenceAnswer, 'Manually confirmed first answer');
  assert.equal(request.caseInput.turns[1].referenceAnswer, undefined);
  assert.equal(request.useOriginalAnswersAsReference, false);
  const reordered = { ...form, turns: [...form.turns].reverse() };
  assert.throws(() => buildChatDraftCreateRequest(preview, reordered, false), /historical turn identities/i);
});

test('chat dialog uses the shared editor, stable eligibility and preview APIs, and explicit opt-in privacy flags', async () => {
  const component = await readFile(new URL('../src/components/EvaluationChatDraftDialog.vue', import.meta.url), 'utf8');
  const ask = await readFile(new URL('../src/views/AskView.vue', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/api/evaluationDrafts.ts', import.meta.url), 'utf8');
  assert.match(component, /<EvaluationCaseForm\b/);
  assert.match(component, /getChatDraftEligibility\(props\.conversationId\)/);
  assert.match(component, /requestIds:ids/);
  assert.match(component, /includeOriginalContent:shareOriginContent\.value/);
  assert.match(component, /buildChatDraftCreateRequest\(/);
  const draftUtils = await readFile(new URL('../src/utils/evaluationChatDraft.ts', import.meta.url), 'utf8');
  assert.match(draftUtils, /useOriginalAnswersAsReference: false/);
  assert.match(component, /@change="changeMode"/);
  assert.match(component, /applyRecent\(2\)/);
  assert.match(component, /loadAllDatasets/);
  assert.match(component, /:allow-turn-structure-edits="false"/);
  assert.match(component, /!caseForm\.turns\[turn\.turnIndex-1\]\?\.evaluationEnabled/);
  assert.match(component, /createdDraft\.value\)return/);
  assert.match(component, /shareOriginContent=ref\(false\)/);
  assert.match(component, /sourceType/);
  assert.match(ask, /EvaluationChatDraftDialog/);
  assert.match(ask, /draftConversationId\.value=activeConversationId\.value/);
  assert.match(ask, /streamQuestion\(/);
  assert.match(api, /history\/\$\{encodeURIComponent\(conversationId\)\}\/eligibility/);
  assert.match(api, /history\/preview/);
  assert.match(api, /const root = '\/api\/evaluation-case-drafts'/);
  assert.match(api, /\/history\/preview/);
});

test('draft navigation supports opening the saved draft and missing share flags are not guessed', async () => {
  const drafts = await readFile(new URL('../src/views/evaluation/EvaluationDraftsView.vue', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/api/evaluationDrafts.ts', import.meta.url), 'utf8');
  assert.match(drafts, /route\.query\.draftId/);
  assert.match(drafts, /shareSettingKnown/);
  assert.match(drafts, /Keep current backend value/);
  assert.match(drafts, /unknownShareChoice/);
  assert.match(api, /shareOriginContent\?: boolean/);
  assert.match(api, /shareOriginContent === undefined \? \{\}/);
});

test('Ask conversation and SSE lifecycle remains outside the draft workflow', async () => {
  const ask = await readFile(new URL('../src/views/AskView.vue', import.meta.url), 'utf8');
  assert.match(ask, /streamQuestion\(\{ question: text, conversationId/);
  assert.match(ask, /onActivated/);
  assert.match(ask, /onUnmounted/);
  assert.match(ask, /activeController\?\.abort\(\)/);
  assert.match(ask, /openDraftDialog\(turn:ChatTurn\)/);
});
