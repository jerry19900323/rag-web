import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copyDiagnosticText, formatAllDetails, formatRetrievalDetails } from '../src/utils/chatDiagnostics.ts';

const candidate = {
  documentId: 'doc-1', ingestionId: 'version-2', chunkIndex: 0, fileName: 'guide.pdf',
  globalKeywordRank: 1, globalVectorRank: 2, effectiveKeywordRank: 1,
  effectiveVectorRank: 2, keywordRawScore: 12.3, vectorRawScore: 0.91,
  keywordRrfContribution: 0.016, vectorRrfContribution: 0.015,
  rrfScore: 0.031, finalRank: 1, selected: true, content: 'LONG DOCUMENT BODY',
};
const diagnostics = {
  keywordOnlyCount: 0, vectorOnlyCount: 1, bothCount: 1,
  vectorThresholdFilteredCount: 0, vectorChangedTopK: false,
  keywordBaselineTopK: 1, mixedTopK: 2, topKIntersection: 1,
  candidateDetails: [candidate], nested: { score: 0, selected: false, missing: null },
};
const live = {
  question: 'What changed?', requestId: 'request-1', status: 'PROCESSING',
  sources: [{ documentId: 'doc-1', fileName: 'guide.pdf', content: 'LONG DOCUMENT BODY' }],
  steps: [
    { step: 'route_selected', message: 'Route', elapsedMs: 1, details: { searchQuery: 'updated policy', mode: 'AUTO' } },
    { step: 'document_selection', message: 'Selection', details: { decisions: [{ documentId: 'doc-1', fileName: 'guide.pdf', accepted: true, summary: 'LONG SUMMARY BODY' }, { documentId: 'doc-2', accepted: false }] } },
    { step: 'global_keyword', message: 'Keyword', durationMs: 4, eventIntervalMs: 2, details: { count: 0, hits: [{ documentId: 'doc-1', rank: 1, rawScore: 12.3 }], apiKey: 'SECRET' } },
    { step: 'global_vector', message: 'Vector', details: { count: 1 } },
    { step: 'query_embedding', message: 'Embedding', details: { vectorDimensions: 1024, embedding: [1, 2, 3] } },
    { step: 'scoped_keyword', message: 'Scoped keyword', details: { count: 1 } },
    { step: 'scoped_vector', message: 'Scoped vector', details: { count: 1 } },
    { step: 'retrieval_fusion', message: 'Fusion', details: { diagnostics } },
    { step: 'retrieval_summary', message: 'Summary', details: { retrievalMode: 'HYBRID', keywordCandidateCount: 1, vectorCandidateCount: 2, fusedCandidateCount: 2, vectorChangedTopK: false, fusionDiagnostics: diagnostics } },
    { step: 'evidence_candidate_snapshot', message: 'Snapshot', details: { mode: 'DIRECT', candidates: [{ documentId: 'doc-1', reference: 'doc-1:version-2:0', content: 'LONG DOCUMENT BODY' }] } },
    { step: 'answer_context_sources', message: 'Sources', details: { sources: [{ documentId: 'doc-1', content: 'LONG DOCUMENT BODY' }] } },
    { step: 'answer_citation_mapping', message: 'Citations', details: { citations: [{ documentId: 'doc-1', chunkIndex: 0 }] } },
    { step: 'answer_generated', message: 'Answer', details: { content: 'LONG ANSWER BODY', accessToken: 'SECRET' } },
  ],
};

test('both visible copy buttons appear in the Execution details header', () => {
  const view = readFileSync(new URL('../src/views/AskView.vue', import.meta.url), 'utf8');
  assert.match(view, /<summary>.*Execution details.*Copy all details.*Copy retrieval details.*<\/summary>/s);
  assert.match(view, /v-if="turn\.question\.trim\(\)" class="chat-turn-steps"/);
});

test('all details use saved live events while panels are collapsed', () => {
  const result = JSON.parse(formatAllDetails(live));
  assert.equal(result.requestId, 'request-1');
  assert.equal(result.status, 'PROCESSING');
  assert.equal(result.events[2].sequence, 3);
  assert.equal(result.events[2].durationMs, 4);
  assert.equal(result.events[2].eventIntervalMs, 2);
  assert.equal(result.events[7].diagnostics.candidateDetails[0].rrfScore, 0.031);
  assert.equal(result.events[11].citations[0].chunkIndex, 0);
  assert.equal(result.events[2].count, 0);
  assert.equal(result.sources[0].fileName, 'guide.pdf');
  assert.equal(result.sources[0].content, undefined);
});

test('retrieval copy includes all diagnostic events and nested statistics', () => {
  const result = JSON.parse(formatRetrievalDetails(live));
  assert.equal(result.retrievalQuestion, 'updated policy');
  assert.equal(result.retrievalMode, 'HYBRID');
  assert.equal(result.evidenceMode, 'DIRECT');
  assert.equal(result.selectedDocuments[0].documentId, 'doc-1');
  assert.deepEqual(result.events.filter(event => ['global_keyword', 'global_vector', 'query_embedding', 'scoped_keyword', 'scoped_vector', 'retrieval_fusion', 'retrieval_summary', 'evidence_candidate_snapshot', 'answer_context_sources', 'answer_citation_mapping'].includes(event.step)).map(event => event.step), ['global_keyword', 'global_vector', 'query_embedding', 'scoped_keyword', 'scoped_vector', 'retrieval_fusion', 'retrieval_summary', 'evidence_candidate_snapshot', 'answer_context_sources', 'answer_citation_mapping']);
  assert.equal(result.events.find(event => event.step === 'retrieval_summary').fusionDiagnostics.nested.selected, false);
  assert.equal(result.events.find(event => event.step === 'retrieval_fusion').diagnostics.candidateDetails[0].vectorRawScore, 0.91);
  assert.equal(result.events.find(event => event.step === 'retrieval_summary').fusionDiagnostics.vectorThresholdFilteredCount, 0);
});

test('copy excludes document bodies, metadata bodies, vectors, unrelated answers, and secrets', () => {
  const result = formatRetrievalDetails(live);
  for (const forbidden of ['LONG DOCUMENT BODY', 'LONG SUMMARY BODY', 'LONG ANSWER BODY', 'SECRET', '"embedding": [']) assert.equal(result.includes(forbidden), false);
  assert.equal(result.includes('guide.pdf'), true);
  assert.equal(result.includes('version-2'), true);
  assert.equal(result.includes('"selected": false'), true);
  assert.equal(result.includes('"missing": null'), true);
});

test('persisted history events with root-level fields retain their values', () => {
  const history = { question: 'Earlier question', requestId: 'historical-1', status: 'COMPLETED', steps: [{ step: 'retrieval_summary', message: 'Summary', keywordCandidateCount: 0, vectorChangedTopK: false, fusionDiagnostics: diagnostics }] };
  assert.equal(JSON.parse(formatAllDetails(history)).events[0].keywordCandidateCount, 0);
  assert.equal(JSON.parse(formatRetrievalDetails(history)).events[0].fusionDiagnostics.bothCount, 1);
});

test('coverage diagnostics keep relation acceptance separate from final source selection', () => {
  const step = { step: 'evidence_validation', modelSuggestedSufficiency: 'INSUFFICIENT', finalEvidenceStatus: 'SUFFICIENT', coverageConflict: true,
    acceptedRelationCount: 1, finalSourceCount: 0, candidateNeedCoverage: [{ reference: 'doc-1:version-2:0', accepted: true, relationValidated: true, coverageEligible: true, finalSource: false, needCoverage: { N1: 'COMPLETE' } }] };
  for (const event of [step, { step: 'evidence_validation', message: 'Coverage', details: step }]) {
    const result = JSON.parse(formatAllDetails({ question: 'Coverage?', status: 'COMPLETED', steps: [event] })).events[0];
    assert.equal(result.modelSuggestedSufficiency, 'INSUFFICIENT');
    assert.equal(result.finalEvidenceStatus, 'SUFFICIENT');
    assert.equal(result.finalSourceCount, 0);
    assert.equal(result.candidateNeedCoverage[0].accepted, true);
    assert.equal(result.candidateNeedCoverage[0].finalSource, false);
  }
});

test('retrieval copy adds cited file names only through a complete stable identity', () => {
  const source = { documentId: 'doc-1', ingestionId: 'version-2', chunkIndex: 0, fileName: 'guide.pdf', content: 'LONG DOCUMENT BODY' };
  const turn = { ...live, sources: [source], steps: [...live.steps, { step: 'answer_citation_mapping', message: 'Citations', details: { citedSources: [{ citation: 3, reference: 'doc-1:version-2:0', documentId: 'doc-1', ingestionId: 'version-2', chunkIndex: 0 }] } }] };
  const result = JSON.parse(formatRetrievalDetails(turn));
  assert.deepEqual(result.citedSourceFiles, [{ citation: 3, reference: 'doc-1:version-2:0', documentId: 'doc-1', ingestionId: 'version-2', chunkIndex: 0, fileName: 'guide.pdf' }]);
  assert.equal(JSON.stringify(result).includes('LONG DOCUMENT BODY'), false);
});

test('retrieval copy preserves recovery, supplemental review, and relation diagnostics', () => {
  const reference = 'doc-1:version-2:0';
  const turn = { question: 'Why?', requestId: 'new-request', status: 'COMPLETED', steps: [
    { step: 'vector_fallback', message: 'Fallback', enabled: true, triggered: false, recoveredCandidateCount: 0, reason: 'MODE_NOT_DIRECT' },
    { step: 'review_supplemental', message: 'Supplemental', details: { enabled: true, triggered: true, supplementalCandidateCount: 1, candidates: [{ reference, documentId: 'doc-1', ingestionId: 'version-2', chunkIndex: 0, fileName: 'guide.pdf', rawVectorScore: 0.77, retrievalStatus: 'REVIEW_SUPPLEMENTAL', selected: true }] } },
    { step: 'evidence_validation', message: 'Validation', details: { coverageStatus: 'SUFFICIENT', reviewSupplementalCandidateCount: 1, relationJudgments: [{ needId: 'N1', reference, relation: 'SUPPORTED', validationStatus: 'ACCEPTED', validationReason: null }] } },
    { step: 'answer_context_sources', message: 'Context', details: { mode: 'REVIEWED', sources: [{ reference, reviewStatus: 'SUPPORTED', supportedNeedIds: ['N1'], retrievalStatus: 'REVIEW_SUPPLEMENTAL' }] } },
    { step: 'answer_citation_mapping', message: 'Citations', details: { mode: 'REVIEWED', citedSources: [{ citation: 1, reference, documentId: 'doc-1', ingestionId: 'version-2', chunkIndex: 0, retrievalStatus: 'REVIEW_SUPPLEMENTAL' }] } },
  ] };
  const result = JSON.parse(formatRetrievalDetails(turn));
  assert.equal(result.evidenceMode, 'REVIEWED');
  assert.equal(result.events.find(item => item.step === 'vector_fallback').triggered, false);
  assert.equal(result.events.find(item => item.step === 'review_supplemental').supplementalCandidateCount, 1);
  assert.equal(result.events.find(item => item.step === 'evidence_validation').relationJudgments[0].validationReason, null);
  assert.equal(result.citedSourceFiles[0].fileName, 'guide.pdf');
  assert.equal(result.citedSourceFiles[0].retrievalStatus, 'REVIEW_SUPPLEMENTAL');
});

test('reviewer selection and each assessment call survive retrieval copying', () => {
  const turn = { question: 'Check the claim', requestId: 'review-request', status: 'COMPLETED', steps: [
    { step: 'evidence_model_selected', message: 'Selected reviewer', details: { requestedPurpose: 'EVIDENCE_REVIEW', actualPurpose: 'CHAT', provider: 'CLOUDFLARE', modelId: 'review-model', fallbackUsed: true, fallbackReason: 'NOT_CONFIGURED' } },
    { step: 'evidence_assessment_call', message: 'Review call', details: { callNumber: 1, requestedPurpose: 'EVIDENCE_REVIEW', actualPurpose: 'CHAT', status: 'FAILED', durationMs: 0, promptVersion: 'static-hash' } },
    { step: 'evidence_validation', message: 'Validated', details: { requestedModelPurpose: 'EVIDENCE_REVIEW', actualModelPurpose: 'CHAT', modelFallbackUsed: true, modelFallbackReason: 'NOT_CONFIGURED', coverageStatus: 'INSUFFICIENT', relationJudgments: [{ needId: 'N1', relation: 'SUPPORTED', attribute: 'MISMATCH', validationStatus: 'REJECTED', validationReason: 'LOGICAL_CONTRADICTION:ATTRIBUTE_MISMATCH', errorField: null }] } },
  ] };
  const result = JSON.parse(formatRetrievalDetails(turn));
  assert.deepEqual(result.events.map(item => item.step), ['evidence_model_selected', 'evidence_assessment_call', 'evidence_validation']);
  assert.equal(result.events[0].fallbackUsed, true);
  assert.equal(result.events[1].durationMs, 0);
  assert.equal(result.events[2].relationJudgments[0].validationReason, 'LOGICAL_CONTRADICTION:ATTRIBUTE_MISMATCH');
  assert.equal(result.events[2].relationJudgments[0].errorField, null);
});

test('reviewer fallback is visible in execution details and assignment uses server usage types', () => {
  const askView = readFileSync(new URL('../src/views/AskView.vue', import.meta.url), 'utf8');
  const settingsView = readFileSync(new URL('../src/views/ModelSettingsView.vue', import.meta.url), 'utf8');
  assert.match(askView, /evidence_model_selected/);
  assert.match(askView, /evidence_assessment_call/);
  assert.match(askView, /modelFallbackReason/);
  assert.match(settingsView, /usageOptionsFromServer\(usageTypes\.value\)/);
  assert.doesNotMatch(settingsView, /<a-select-option value="EVIDENCE_REVIEW"/);
  assert.match(settingsView, /selection\.usageType === 'EVIDENCE_REVIEW'/);
});

test('clipboard API failure uses fallback and reports failure if fallback also fails', async () => {
  let copied = '';
  await copyDiagnosticText('details', { writeText: async () => { throw Error('Denied'); } }, value => { copied = value; return true; });
  assert.equal(copied, 'details');
  await copyDiagnosticText('details', undefined, value => { copied = value; return true; });
  assert.equal(copied, 'details');
  await assert.rejects(copyDiagnosticText('details', { writeText: async () => { throw Error('Denied'); } }, () => false), /Clipboard access failed/);
});
