import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answerParts, scoreText, sourceCards, sourceDomId, sourceLabel, stableReference } from '../src/utils/chatSources.ts';

const source = (documentId, ingestionId, chunkIndex, fileName = 'guide.pdf') => ({
  documentId, ingestionId, chunkIndex, fileName, documentType: 'PDF', content: 'Original passage',
  sourceReferences: [{ pageNumber: 2, slideNumber: null, sheetName: null, sectionTitle: null }], score: 0.8,
});
const event = (step, data) => ({ step, message: step, details: data });
const candidate = (documentId, ingestionId, chunkIndex, overrides = {}) => ({
  documentId, ingestionId, chunkIndex, fileName: 'guide.pdf', globalKeywordRank: 1,
  globalVectorRank: null, effectiveKeywordRank: 1, effectiveVectorRank: null,
  keywordRawScore: 10.4, vectorRawScore: null, keywordRrfContribution: 0.0163934426,
  vectorRrfContribution: 0, rrfScore: 0.0163934426, finalRank: 1, selected: true, ...overrides,
});
const steps = (candidates, citations = [], extra = []) => [
  event('retrieval_fusion', { diagnostics: { candidateDetails: candidates, vectorThreshold: 0.8 } }),
  event('answer_citation_mapping', { mode: 'DIRECT', citedSources: citations, providedReferences: candidates.map(stableReference) }),
  ...extra,
];
const citation = (documentId, ingestionId, chunkIndex, number) => ({ documentId, ingestionId, chunkIndex, citation: number, reference: `${documentId}:${ingestionId}:${chunkIndex}` });

test('citation parser links only mapped numbers, including repeated and adjacent citations', () => {
  const cards = sourceCards([source('a', 'v1', 4), source('b', 'v1', 9)], steps([candidate('a', 'v1', 4), candidate('b', 'v1', 9)], [citation('a', 'v1', 4, 1), citation('b', 'v1', 9, 2)])).cited;
  const linked = answerParts('Fact [1][2] and again [1]. Unknown [3].', cards).filter(part => part.reference);
  assert.deepEqual(linked.map(part => part.citation), [1, 2, 1]);
  assert.deepEqual(linked.map(part => part.reference), ['a:v1:4', 'b:v1:9', 'a:v1:4']);
});

test('citation number is independent of chunk number and answer source array order', () => {
  const cards = sourceCards([source('b', 'v1', 9), source('a', 'v1', 4)], steps([candidate('a', 'v1', 4), candidate('b', 'v1', 9)], [citation('a', 'v1', 4, 7)])).cited;
  assert.equal(cards[0].citation, 7);
  assert.equal(cards[0].source.chunkIndex, 4);
  assert.equal(answerParts('See [7].', cards).find(part => part.reference).reference, 'a:v1:4');
});

test('same document chunks and versions retain distinct stable keys', () => {
  const result = sourceCards([source('a', 'v1', 0), source('a', 'v1', 1), source('a', 'v2', 0)], steps([
    candidate('a', 'v1', 0), candidate('a', 'v1', 1), candidate('a', 'v2', 0),
  ], [citation('a', 'v1', 1, 1), citation('a', 'v2', 0, 2)]));
  assert.deepEqual(result.cited.map(card => card.reference), ['a:v1:1', 'a:v2:0']);
  assert.deepEqual(result.other.map(card => card.reference), ['a:v1:0']);
});

test('different messages keep separate maps and DOM targets', () => {
  const first = sourceCards([source('a', 'v1', 0)], steps([candidate('a', 'v1', 0)], [citation('a', 'v1', 0, 1)])).cited;
  const second = sourceCards([source('b', 'v1', 0)], steps([candidate('b', 'v1', 0)], [citation('b', 'v1', 0, 1)])).cited;
  assert.equal(answerParts('See [1]', first).find(part => part.reference).reference, 'a:v1:0');
  assert.equal(answerParts('See [1]', second).find(part => part.reference).reference, 'b:v1:0');
  assert.notEqual(sourceDomId(1, first[0].reference), sourceDomId(2, second[0].reference));
});

test('unmapped numbers, code, Markdown links, and array indexes stay literal', () => {
  const cards = sourceCards([source('a', 'v1', 0)], steps([candidate('a', 'v1', 0)], [citation('a', 'v1', 0, 1)])).cited;
  const answer = 'See [1]. array[1] and [1](https://example.test), [text][1], ![1]. `code [1]`\n```js\n[1]\n```\n    [1]\n[1]: https://example.test\n[2]';
  assert.equal(answerParts(answer, cards).filter(part => part.reference).length, 1);
  assert.equal(answerParts(answer, cards).map(part => part.text).join(''), answer);
});

test('delayed mapping changes a plain citation into a linked citation', () => {
  const sources = [source('a', 'v1', 0)];
  assert.equal(answerParts('See [1]', sourceCards(sources, []).cited).some(part => part.reference), false);
  assert.equal(answerParts('See [1]', sourceCards(sources, steps([], [citation('a', 'v1', 0, 1)])).cited).some(part => part.reference), true);
});

test('citation and other retrieved passages are grouped without marking all candidates cited', () => {
  const result = sourceCards([source('a', 'v1', 0), source('b', 'v1', 0)], steps([candidate('a', 'v1', 0), candidate('b', 'v1', 0)], [citation('a', 'v1', 0, 1)]));
  assert.equal(result.cited.length, 1);
  assert.equal(result.other.length, 1);
  assert.equal(sourceCards([source('a', 'v1', 0)], steps([candidate('a', 'v1', 0)])).cited.length, 0);
});

test('effective keyword, vector, combined, and unknown channels are distinct', () => {
  const result = sourceCards([
    source('a', 'v1', 0), source('b', 'v1', 0), source('c', 'v1', 0), source('d', 'v1', 0),
  ], steps([
    candidate('a', 'v1', 0),
    candidate('b', 'v1', 0, { globalKeywordRank: null, effectiveKeywordRank: null, globalVectorRank: 1, effectiveVectorRank: 1 }),
    candidate('c', 'v1', 0, { globalVectorRank: 2, effectiveVectorRank: 2 }),
  ])).other;
  assert.deepEqual(result.map(sourceLabel), ['Keyword', 'Vector', 'Keyword + Vector', 'Unknown']);
});

test('raw vector hit removed by threshold is not labeled as effective vector', () => {
  const card = sourceCards([source('a', 'v1', 0)], steps([candidate('a', 'v1', 0, { globalVectorRank: 1, vectorRawScore: 0.4, effectiveVectorRank: null })])).other[0];
  assert.equal(sourceLabel(card), 'Keyword');
  assert.equal(card.channels.includes('Global Vector'), true);
  assert.equal(card.effectiveVector, false);
});

test('RRF scores retain precision and null similarity is not invented', () => {
  const card = sourceCards([source('a', 'v1', 0)], steps([candidate('a', 'v1', 0, { vectorSimilarity: null })])).other[0];
  assert.equal(scoreText(card.candidate.rrfScore, true), '0.01639344');
  assert.equal(scoreText(card.candidate.vectorSimilarity), undefined);
  assert.equal(scoreText(0), '0');
  assert.equal(card.candidate.selected, true);
});

test('root-level historical trace and nested live SSE trace produce the same mapping', () => {
  const base = [candidate('a', 'v1', 0)];
  const live = sourceCards([source('a', 'v1', 0)], steps(base, [citation('a', 'v1', 0, 1)]));
  const history = sourceCards([source('a', 'v1', 0)], [
    { step: 'retrieval_fusion', message: 'Fusion', diagnostics: { candidateDetails: base } },
    { step: 'answer_citation_mapping', message: 'Citations', citedSources: [citation('a', 'v1', 0, 1)] },
  ]);
  assert.deepEqual(history.cited.map(card => card.reference), live.cited.map(card => card.reference));
});

test('history can show final reference metadata without inventing original text', () => {
  const history = sourceCards([], steps([candidate('a', 'v1', 0)], [citation('a', 'v1', 0, 1)]));
  assert.equal(history.cited[0].candidate.fileName, 'guide.pdf');
  assert.equal(history.cited[0].source, undefined);
  assert.equal(history.cited[0].reference, 'a:v1:0');
});

test('DIRECT vector recovery uses its real channel diagnostics without an RRF score', () => {
  const reference = 'a:v1:0';
  const result = sourceCards([source('a', 'v1', 0)], [
    event('vector_fallback', { triggered: true, recoveredCandidateCount: 1, selectedReferences: [reference], candidates: [{ reference, documentId: 'a', ingestionId: 'v1', chunkIndex: 0, fileName: 'guide.pdf', rawVectorScore: 0.77, rawVectorRank: 2, channelRanks: { global_vector: 2 }, recovered: true }] }),
    event('answer_context_sources', { mode: 'DIRECT', sources: [{ reference, documentId: 'a', ingestionId: 'v1', chunkIndex: 0, retrievalStatus: 'VECTOR_FALLBACK' }] }),
    event('answer_citation_mapping', { mode: 'DIRECT', citedSources: [{ ...citation('a', 'v1', 0, 1), retrievalStatus: 'VECTOR_FALLBACK' }] }),
  ]);
  const card = result.cited[0];
  assert.equal(sourceLabel(card), 'Vector fallback');
  assert.equal(card.evidenceMode, 'DIRECT');
  assert.deepEqual(card.channels, ['Global Vector']);
  assert.equal(card.recovery.rawVectorScore, 0.77);
  assert.equal(card.candidate, undefined);
});

test('REVIEWED supplemental source retains review result without fabricating fusion rank', () => {
  const reference = 'b:v2:3';
  const result = sourceCards([source('b', 'v2', 3)], [
    { step: 'review_supplemental', message: 'Supplemental', candidates: [{ reference, documentId: 'b', ingestionId: 'v2', chunkIndex: 3, rawVectorScore: 0.76, rawVectorRank: 4, channelRanks: { scoped_vector: 4 }, retrievalStatus: 'REVIEW_SUPPLEMENTAL', selected: true }] },
    { step: 'answer_context_sources', message: 'Context', mode: 'REVIEWED', sources: [{ reference, documentId: 'b', ingestionId: 'v2', chunkIndex: 3, retrievalStatus: 'REVIEW_SUPPLEMENTAL', reviewStatus: 'SUPPORTED', supportedNeedIds: ['N1'] }] },
    { step: 'answer_citation_mapping', message: 'Citations', mode: 'REVIEWED', citedSources: [{ ...citation('b', 'v2', 3, 1), retrievalStatus: 'REVIEW_SUPPLEMENTAL' }] },
  ]);
  const card = result.cited[0];
  assert.equal(sourceLabel(card), 'Vector · review supplemental');
  assert.equal(card.reviewStatus, 'SUPPORTED');
  assert.deepEqual(card.supportedNeedIds, ['N1']);
  assert.equal(card.evidenceMode, 'REVIEWED');
  assert.equal(card.candidate, undefined);
  assert.equal(card.recovery.rawVectorScore, 0.76);
});

test('a supplemental candidate submitted for review is not a source unless provided', () => {
  const result = sourceCards([], [event('review_supplemental', { triggered: true, candidates: [{ reference: 'a:v1:0', retrievalStatus: 'REVIEW_SUPPLEMENTAL', selected: true }] })]);
  assert.deepEqual(result, { cited: [], other: [] });
});

test('DIRECT mode never creates reviewed or verified labels', () => {
  const card = sourceCards([source('a', 'v1', 0)], steps([candidate('a', 'v1', 0)], [citation('a', 'v1', 0, 1)])).cited[0];
  assert.equal(card.citation, 1);
  assert.equal(card.evidenceMode, 'DIRECT');
  const view = readFileSync(new URL('../src/components/ChatSourceCard.vue', import.meta.url), 'utf8');
  assert.equal(/Verified evidence|Confirmed evidence|Accepted evidence/.test(view), false);
  assert.match(view, /Direct · not independently reviewed/);
});

test('source card template uses text interpolation for original passage and a copy action', () => {
  const view = readFileSync(new URL('../src/components/ChatSourceCard.vue', import.meta.url), 'utf8');
  assert.match(view, /\{\{ card\.source\.content \}\}/);
  assert.match(view, /Copy original text/);
  assert.equal(view.includes('v-html'), false);
});

test('answer click handler opens and scrolls the current card', () => {
  const view = readFileSync(new URL('../src/views/AskView.vue', import.meta.url), 'utf8');
  assert.match(view, /@click="focusCitation\(turn, part\.reference\)"/);
  assert.match(view, /group\.open = true/);
  assert.match(view, /scrollIntoView/);
  assert.match(view, /chat-source-highlight/);
});
