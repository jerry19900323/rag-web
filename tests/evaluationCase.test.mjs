import test from 'node:test';
import assert from 'node:assert/strict';
import { splitLines, splitTags, validateCaseDraft } from '../src/utils/evaluationCase.ts';

const base = () => ({
  caseCode: 'CASE-001', name: 'Validity check', difficulty: 'MEDIUM', tagsText: 'regression, multi-turn',
  turns: [{ question: 'What is the validity period?', evaluationEnabled: true, referenceAnswer: '17 minutes',
    expectedAnswerBehavior: 'ANSWER', requiredText: '', forbiddenText: '', referenceFacts: [], expectedSources: [] }],
});

test('case draft accepts a scored turn and parses tags and keyword lines', () => {
  assert.equal(validateCaseDraft(base(), 'UNRESTRICTED'), '');
  assert.deepEqual(splitTags('alpha, beta, '), ['alpha', 'beta']);
  assert.deepEqual(splitLines('first\r\nsecond\n'), ['first', 'second']);
});

test('context-only turns need a scored turn and scored turns need a criterion', () => {
  const draft = base();
  draft.turns[0].evaluationEnabled = false;
  assert.match(validateCaseDraft(draft, 'UNRESTRICTED'), /scored turn/);
  draft.turns[0].evaluationEnabled = true;
  draft.turns[0].referenceAnswer = '';
  draft.turns[0].expectedAnswerBehavior = undefined;
  assert.match(validateCaseDraft(draft, 'UNRESTRICTED'), /criterion/);
  draft.turns[0].expectedAnswerBehavior = 'REFUSE';
  assert.equal(validateCaseDraft(draft, 'UNRESTRICTED'), '');
});

test('source scope and unavailable identity are checked before writing', () => {
  const draft = base();
  draft.turns[0].expectedSources.push({ documentId: 'doc-1', versionPolicy: 'CURRENT', available: true });
  assert.match(validateCaseDraft(draft, 'NOT_REQUIRED'), /cannot contain expected sources/);
  draft.turns[0].expectedSources[0].available = false;
  assert.match(validateCaseDraft(draft, 'UNRESTRICTED'), /unavailable sources/);
});

test('fixed sources require an ingestion and preserve zero-based chunk zero', () => {
  const draft = base();
  draft.turns[0].expectedSources.push({ documentId: 'doc-1', versionPolicy: 'FIXED', chunkIndex: 0 });
  assert.match(validateCaseDraft(draft, 'SPECIFIC'), /completed ingestion/);
  draft.turns[0].expectedSources[0].ingestionId = 'version-1';
  assert.equal(validateCaseDraft(draft, 'SPECIFIC'), '');
  draft.turns[0].expectedSources.push({ documentId: 'doc-1', versionPolicy: 'FIXED', ingestionId: 'version-1', chunkIndex: 0 });
  assert.match(validateCaseDraft(draft, 'SPECIFIC'), /duplicate/);
});

test('required and forbidden keywords cannot overlap', () => {
  const draft = base();
  draft.turns[0].requiredText = 'Must appear';
  draft.turns[0].forbiddenText = 'must appear';
  assert.match(validateCaseDraft(draft, 'UNRESTRICTED'), /cannot overlap/);
});
