<template>
  <div class="chat-page">
    <aside class="chat-sidebar">
      <a-button block class="chat-new-button" :loading="creatingConversation" @click="newConversation">＋ New chat</a-button>
      <div class="chat-sidebar-label">Conversations</div>
      <div class="chat-conversation-list">
        <button v-for="item in conversations" :key="item.conversationId" type="button" class="chat-conversation-item" :class="{ active: item.conversationId === activeConversationId }" :disabled="conversationLoading || creatingConversation" @click="selectConversation(item.conversationId)">
          <span class="chat-conversation-name">{{ conversationTitle(item) }}</span>
          <small v-if="item.lastQuestion" class="chat-conversation-preview">{{ item.lastQuestion }}</small>
          <small>{{ new Date(item.updatedAt).toLocaleString() }}</small>
        </button>
        <p v-if="!conversations.length" class="chat-sidebar-empty">No conversations yet.</p>
      </div>
      <a-button v-if="hasMoreConversations" block :loading="loadingMoreConversations" @click="loadMoreConversations">Load more conversations</a-button>
      <a-button v-if="activeConversationId" block danger class="chat-delete-button" :loading="deletingConversation" @click="removeConversation">Delete current chat</a-button>
    </aside>
    <div class="chat-main">
    <header class="chat-header">
      <div><h1>Ask a question</h1><p>Continue a conversation or start a new one.</p></div>
    </header>
    <a-alert v-if="conversationError" type="error" :message="conversationError" show-icon class="chat-conversation-alert" />
    <div v-if="activeConversationId && hasOlderTurns" class="chat-history-more"><a-button size="small" :loading="loadingOlderTurns" @click="loadOlderTurns">Load older messages</a-button><span>{{ turns.length }} of {{ totalTurns }} turns</span></div>
    <main ref="transcript" class="chat-transcript" aria-live="polite">
      <div v-if="!turns.length" class="chat-empty"><h2>What would you like to know?</h2><p>{{ activeConversationId ? 'Ask a question about your indexed documents.' : 'Start a new chat to ask a question.' }}</p></div>
      <section v-for="turn in turns" :key="turn.id" class="chat-turn">
        <div class="chat-message chat-user"><div class="chat-bubble">{{ turn.question }}</div></div>
        <div v-if="turn.loading && !turn.answer" class="chat-live-steps" aria-live="polite">
          <div v-for="(step, index) in turn.steps" :key="`${turn.id}-step-${index}`" class="chat-live-step">
            <span class="chat-step-mark">{{ index === turn.steps.length - 1 ? '●' : '✓' }}</span><span>{{ step.message }}</span><small v-if="step.durationMs != null">Task {{ step.durationMs }} ms</small>
          </div>
          <div class="chat-live-current"><span class="chat-pulse" />{{ turn.progress || 'Preparing answer' }}</div>
        </div>
        <details v-if="turn.question.trim()" class="chat-turn-steps" @toggle="onTurnTraceToggle(turn, $event)">
          <summary><span>Execution details</span><span class="chat-detail-actions"><a-button size="small" @click.prevent.stop="copyAllDetails(turn)">Copy all details</a-button><a-button size="small" @click.prevent.stop="copyRetrievalDetails(turn)">Copy retrieval details</a-button></span></summary>
          <div v-if="turn.traceLoading" class="chat-trace-state">Loading execution details…</div>
          <div v-else-if="turn.traceError" class="chat-trace-state error-text">{{ turn.traceError }}</div>
          <template v-else>
            <div v-if="turn.trace" class="chat-turn-trace-meta"><a-tag :color="turn.trace.status === 'COMPLETED' ? 'green' : 'red'">{{ turn.trace.status }}</a-tag><span>{{ new Date(turn.trace.startedAt).toLocaleString() }}</span></div>
            <ol><li v-for="(step, index) in (turn.trace?.steps || turn.steps)" :key="`${turn.id}-detail-${index}`">
              <b>{{ step.message || step.step }}</b><span v-if="step.durationMs != null"> · Task {{ step.durationMs }} ms</span><span v-if="step.eventIntervalMs != null"> · Since previous event {{ step.eventIntervalMs }} ms</span><span v-if="step.elapsedMs != null"> · Elapsed {{ step.elapsedMs }} ms</span>
              <p v-if="step.details?.route || step.route">Route: {{ step.details?.route || step.route }}</p>
              <p v-if="step.details?.reason || step.reason">{{ step.details?.reason || step.reason }}</p>
              <p v-if="step.details?.searchQuery || step.details?.query || step.searchQuery || step.query">Retrieval query: {{ step.details?.searchQuery || step.details?.query || step.searchQuery || step.query }}</p>
              <p v-if="step.details?.decisions || step.details?.candidates || step.decisions || step.candidates">{{ JSON.stringify(step.details?.decisions || step.details?.candidates || step.decisions || step.candidates) }}</p>
              <div v-if="step.step === 'retrieval_summary'" class="chat-retrieval-summary">
                <div v-for="metric in retrievalMetrics" :key="metric.key"><a-tooltip :title="metric.description"><span>{{ metric.label }} ⓘ</span></a-tooltip><b>{{ displayMetric(retrievalSummaryValue(step, metric.key)) }}</b></div>
              </div>
              <p v-if="step.step === 'retrieval_summary' && (eventPayload(step).vectorFallback || eventPayload(step).reviewSupplemental)" class="chat-retrieval-note">Normal fusion counts exclude recovered or supplemental vector candidates. See the dedicated event and Event data for their diagnostics.</p>
              <div v-if="['route_decided', 'evidence_needs', 'evidence_recovery', 'evidence_recovery_skipped', 'vector_fallback', 'review_supplemental', 'evidence_model_selected', 'evidence_assessment_call', 'evidence_validation', 'final_answer_model_selected'].includes(step.step)" class="chat-retrieval-summary">
                <div v-for="metric in eventMetrics(step)" :key="metric.key"><span>{{ metric.label }}</span><b>{{ displayMetric(eventPayload(step)[metric.key]) }}</b></div>
              </div>
              <details v-if="step.step === 'evidence_needs' && eventRecords(step, 'needs').length" class="chat-step-diagnostics"><summary>Evidence needs ({{ eventRecords(step, 'needs').length }})</summary><div class="chat-fusion-scroll"><table><thead><tr><th>Need</th><th>Scope</th><th>Open</th><th>Completeness required</th><th>Structure degraded</th><th>Degradation reason</th><th>Subject status</th><th>Subject source</th><th>Independently verifiable</th></tr></thead><tbody><tr v-for="(need, needIndex) in eventRecords(step, 'needs')" :key="needIndex"><td>{{ displayMetric(need.id) }}</td><td>{{ displayMetric(need.scope) }}</td><td>{{ displayMetric(need.open) }}</td><td>{{ displayMetric(need.completenessRequired) }}</td><td>{{ displayMetric(need.structureDegraded) }}</td><td>{{ displayMetric(need.degradationReason) }}</td><td>{{ displayMetric(need.subjectFieldStatus) }}</td><td>{{ displayMetric(need.subjectSource) }}</td><td>{{ displayMetric(need.independentlyVerifiable) }}</td></tr></tbody></table></div></details>
              <details v-if="step.step === 'model_stream_diagnostics' && eventMetrics(step).length" class="chat-step-diagnostics"><summary>Model stream diagnostics</summary><div class="chat-retrieval-summary"><div v-for="metric in eventMetrics(step)" :key="metric.key"><span>{{ metric.label }}</span><b>{{ displayMetric(eventPayload(step)[metric.key]) }}</b></div></div></details>
              <details v-if="['vector_fallback', 'review_supplemental'].includes(step.step) && eventRecords(step, 'candidates').length" class="chat-step-diagnostics"><summary>Vector candidate diagnostics ({{ eventRecords(step, 'candidates').length }})<span v-if="eventPayload(step).candidateDetailsTruncated"> · truncated</span></summary><div class="chat-fusion-scroll"><table><thead><tr><th>File</th><th>Reference</th><th>Raw vector score</th><th>Raw rank</th><th>Channels</th><th>{{ step.step === 'review_supplemental' ? 'Submitted for review' : 'Recovered' }}</th><th>Reason</th></tr></thead><tbody><tr v-for="(candidate, candidateIndex) in eventRecords(step, 'candidates')" :key="candidateIndex"><td>{{ displayMetric(candidate.fileName) }}</td><td>{{ displayMetric(candidate.reference) }}</td><td>{{ displayScore(candidate.rawVectorScore) }}</td><td>{{ displayMetric(candidate.rawVectorRank) }}</td><td>{{ displayMetric(candidate.channelRanks ? JSON.stringify(candidate.channelRanks) : undefined) }}</td><td>{{ displayMetric(candidate.recovered ?? candidate.selected) }}</td><td>{{ displayMetric(candidate.filterReason ?? candidate.reason) }}</td></tr></tbody></table></div></details>
              <details v-if="step.step === 'evidence_validation' && eventRecords(step, 'relationJudgments').length" class="chat-step-diagnostics"><summary>Validated evidence relations ({{ eventRecords(step, 'relationJudgments').length }})</summary><div class="chat-fusion-scroll"><table><thead><tr><th>Need</th><th>Reference</th><th>Relation</th><th>Validation</th><th>Reason</th><th>Dimensions and errors</th></tr></thead><tbody><tr v-for="(judgment, judgmentIndex) in eventRecords(step, 'relationJudgments')" :key="judgmentIndex"><td>{{ displayMetric(judgment.needId) }}</td><td>{{ displayMetric(judgment.reference) }}</td><td>{{ displayMetric(judgment.relation) }}</td><td>{{ displayMetric(judgment.validationStatus) }}</td><td>{{ displayMetric(judgment.validationReason ?? judgment.reason) }}</td><td><details><summary>Details</summary><dl><template v-for="field in relationFields" :key="field.key"><template v-if="Object.hasOwn(judgment, field.key)"><dt>{{ field.label }}</dt><dd>{{ displayMetric(judgment[field.key]) }}</dd></template></template></dl></details></td></tr></tbody></table></div></details>
              <details v-if="step.step === 'evidence_validation' && eventRecords(step, 'candidateNeedCoverage').length" class="chat-step-diagnostics"><summary>Candidate coverage ({{ eventRecords(step, 'candidateNeedCoverage').length }})</summary><div class="chat-fusion-scroll"><table><thead><tr><th>Reference</th><th>Relation accepted</th><th>Relation validated</th><th>Coverage eligible</th><th>Final answer source</th><th>Supported needs</th><th>Need completeness</th><th>Retrieval status</th></tr></thead><tbody><tr v-for="(candidate, candidateIndex) in eventRecords(step, 'candidateNeedCoverage')" :key="candidateIndex"><td>{{ displayMetric(candidate.reference) }}</td><td>{{ displayMetric(candidate.accepted) }}</td><td>{{ displayMetric(candidate.relationValidated) }}</td><td>{{ displayMetric(candidate.coverageEligible) }}</td><td>{{ displayMetric(candidate.finalSource) }}</td><td>{{ displayMetric(candidate.supportedNeedIds) }}</td><td>{{ displayMetric(candidate.needCoverage ? JSON.stringify(candidate.needCoverage) : undefined) }}</td><td>{{ displayMetric(candidate.retrievalStatus) }}</td></tr></tbody></table></div></details>
              <details v-if="step.step === 'retrieval_fusion' && fusionCandidates(step).length" class="chat-step-diagnostics"><summary>RRF fusion candidates ({{ fusionCandidates(step).length }})</summary><div class="chat-fusion-scroll"><table><thead><tr><th>Final rank</th><th>File</th><th>Chunk</th><th>Effective source</th><th>RRF score</th><th>TopK</th><th>Cited</th><th>More</th></tr></thead><tbody><tr v-for="(candidate, candidateIndex) in fusionCandidates(step)" :key="candidateIndex"><td>{{ displayMetric(candidate.finalRank) }}</td><td>{{ displayMetric(candidate.fileName) }}</td><td>{{ displayMetric(candidate.chunkIndex) }}</td><td>{{ candidateSourceLabel(candidate) }}</td><td>{{ displayScore(candidate.rrfScore, true) }}</td><td>{{ displayMetric(candidate.selected) }}</td><td>{{ isCitedCandidate(turn, candidate) ? 'Yes' : 'No' }}</td><td><details><summary>Details</summary><dl><template v-for="column in fusionColumns" :key="column.key"><dt>{{ column.label }}</dt><dd>{{ displayMetric(candidate[column.key]) }}</dd></template></dl></details></td></tr></tbody></table></div></details>
              <details v-if="hasStepDiagnostics(step)" class="chat-step-diagnostics"><summary>Event data</summary><pre>{{ JSON.stringify(eventPayload(step), null, 2) }}</pre></details>
            </li></ol>
            <p v-if="turn.trace?.error" class="error-text">{{ turn.trace.error }}</p>
            <div v-if="!(turn.trace?.steps.length || turn.steps.length)" class="chat-trace-state">No execution details available for this question.</div>
          </template>
        </details>
        <div class="chat-message chat-assistant">
          <div class="chat-avatar">R</div>
          <div class="chat-response">
            <div v-if="turn.answer" class="chat-answer"><template v-for="(part, partIndex) in answerParts(turn.answer, turnSources(turn).cited)" :key="partIndex"><a-tooltip v-if="part.reference" :title="citationTitle(turn, part.reference)"><button type="button" class="chat-citation" @click="focusCitation(turn, part.reference)">{{ part.text }}</button></a-tooltip><template v-else>{{ part.text }}</template></template><span v-if="turn.loading" class="chat-cursor" aria-hidden="true" /></div>
            <div v-else-if="turn.loading" class="chat-progress"><span class="chat-pulse" />{{ turn.progress || 'Preparing answer' }}</div>
            <div v-if="turn.loading && turn.answer && turn.progress" class="chat-progress-secondary">{{ turn.progress }}</div>
            <a-alert v-if="turn.error" type="error" :message="turn.error" show-icon class="chat-error">
              <template #description>
                <a-space wrap><span v-if="turn.errorCode">Code: {{ turn.errorCode }}</span><span v-if="turn.timeoutType">Timeout type: {{ turn.timeoutType }}</span><a-button size="small" @click="retryTurn(turn)">Retry</a-button><a-button v-if="turn.modelSettingsNeeded && isAdmin" size="small" type="link" @click="$router.push({ name: 'model-settings' })">Model settings</a-button></a-space>
              </template>
            </a-alert>
            <details v-if="turnSources(turn).cited.length" class="chat-sources" open>
              <summary>References ({{ turnSources(turn).cited.length }})</summary>
              <ChatSourceCard v-for="card in turnSources(turn).cited" :key="card.reference" :card="card" :card-id="sourceDomId(turn, card.reference)" :threshold="turnThreshold(turn)" />
            </details>
            <details v-if="turnSources(turn).other.length" class="chat-sources chat-other-sources">
              <summary>Other retrieved passages ({{ turnSources(turn).other.length }})</summary>
              <p class="model-subtext">Retrieved or included in answer context. These passages are not cited by the final answer.</p>
              <ChatSourceCard v-for="card in turnSources(turn).other" :key="card.reference" :card="card" :card-id="sourceDomId(turn, card.reference)" :threshold="turnThreshold(turn)" />
            </details>
            <a-button v-if="turn.requestId && activeConversationId && !turn.loading" class="chat-save-draft" size="small" @click="openDraftDialog(turn)">Add to Evaluation Dataset</a-button>
          </div>
        </div>
      </section>
    </main>
    <a-modal v-model:open="manualCopyOpen" title="Copy details manually" :footer="null"><p>Clipboard access failed. Select the text below and copy it manually.</p><a-textarea :value="manualCopyText" readonly :auto-size="{ minRows: 8, maxRows: 16 }" /></a-modal>
    <EvaluationChatDraftDialog v-model:open="draftOpen" :conversation-id="draftConversationId" :current-conversation-id="activeConversationId" :request-id="draftRequestId" :original-question="draftOriginalQuestion" />
    <div class="chat-composer-wrap">
      <div v-if="documentId" class="chat-filter"><a-tag color="blue">Document: {{ documentId }}</a-tag><a-button type="link" size="small" @click="clearDocumentFilter">Ask across all documents</a-button></div>
      <div class="chat-options"><label for="chat-knowledge-base">Knowledge base (optional)</label><a-select id="chat-knowledge-base" v-model:value="knowledgeBaseId" allow-clear placeholder="All accessible knowledge bases" style="min-width:190px" :disabled="loading || !!documentId"><a-select-option v-for="base in bases" :key="base.knowledgeBaseId" :value="base.knowledgeBaseId">{{ base.name }}</a-select-option></a-select></div>
      <div class="chat-options"><label for="chat-mode">Mode</label><a-select id="chat-mode" v-model:value="mode" :disabled="!!documentId || loading" class="chat-mode-select"><a-select-option value="AUTO">Automatic</a-select-option><a-select-option value="CHAT">Chat</a-select-option><a-select-option value="GENERAL">General</a-select-option><a-select-option value="DOCUMENT">Documents only</a-select-option><a-select-option value="HYBRID">Documents and general</a-select-option><a-select-option value="UNCERTAIN">Check documents if useful</a-select-option></a-select><template v-if="effectiveMode === 'DOCUMENT'"><label for="chat-top-k">Passages</label><a-input-number id="chat-top-k" v-model:value="topK" :min="1" :max="10" :disabled="loading" /></template></div>
      <div class="chat-composer">
        <a-textarea v-model:value="question" :maxlength="2000" :auto-size="{ minRows: 3, maxRows: 8 }" show-count placeholder="Ask a question..." :disabled="loading || conversationLoading" @press-enter="onPressEnter" />
        <a-button v-if="loading" html-type="button" @click="cancelQuestion">Cancel</a-button>
      </div>
      <div class="chat-composer-hint"><span v-if="validationError" class="error-text">{{ validationError }}</span><span v-else>Enter to send · Shift+Enter for a new line</span></div>
    </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { message, Modal } from 'ant-design-vue';
import { ChatHttpError, createConversation, deleteConversation, listConversationMessagePage, listConversationPage, listConversationTraces, streamQuestion, type ChatMode, type ChatTrace, type Conversation } from '@/api/chat';
import type { SearchHit } from '@/api/search';
import ChatSourceCard from '@/components/ChatSourceCard.vue';
import { useAuthStore } from '@/stores/auth';
import { getApiErrorMessage } from '@/utils/http';
import { useTabsStore } from '@/stores/tabs';
import { listKnowledgeBases } from '@/api/organization';
import type { KnowledgeBase } from '@/api/organization';
import { copyDiagnosticText, eventPayload, formatAllDetails, formatRetrievalDetails, legacyClipboardCopy, type DiagnosticEvent } from '@/utils/chatDiagnostics';
import { answerParts, scoreText, sourceCards, sourceDomId as sourceCardId, stableReference, traceEvent } from '@/utils/chatSources';
import { ChatSseError } from '@/utils/chatSse';
import EvaluationChatDraftDialog from '@/components/EvaluationChatDraftDialog.vue';

interface ChatStep { step: string; message: string; elapsedMs?: number; eventIntervalMs?: number; durationMs?: number; details: Record<string, unknown>; route?: string; reason?: string; query?: string; searchQuery?: string; decisions?: unknown; candidates?: unknown }
interface ChatTurn { id: number; question: string; answer: string; sources: SearchHit[]; steps: ChatStep[]; progress: string; loading: boolean; error: string; errorCode?: string; timeoutType?: string; modelSettingsNeeded: boolean; requestId?: string; trace?: ChatTrace; traceLoaded: boolean; traceLoading: boolean; traceError: string }
const route = useRoute();
const router = useRouter();
const navigationTabs=useTabsStore();
const auth = useAuthStore();
const isAdmin = computed(() => auth.user?.role === 'ADMIN');
const draftOpen=ref(false),draftConversationId=ref(''),draftRequestId=ref(''),draftOriginalQuestion=ref('');
function openDraftDialog(turn:ChatTurn){draftConversationId.value=activeConversationId.value;draftRequestId.value=turn.requestId||'';draftOriginalQuestion.value=turn.question;draftOpen.value=true;}
const documentId = ref('');
const knowledgeBaseId = ref<string>();
const bases = ref<KnowledgeBase[]>([]);
const mode = ref<ChatMode | 'AUTO'>('AUTO');
const topK = ref(5);
const effectiveMode = computed(() => documentId.value ? 'DOCUMENT' : mode.value);
const question = ref('');
const validationError = ref('');
const loading = ref(false);
const turns = ref<ChatTurn[]>([]);
const transcript = ref<HTMLElement | null>(null);
const conversations = ref<Conversation[]>([]);
const conversationPage = ref(0);
const conversationTotalPages = ref(0);
const loadingMoreConversations = ref(false);
const hasMoreConversations = computed(() => conversationPage.value + 1 < conversationTotalPages.value);
const activeConversationId = ref('');
const conversationLoading = ref(false);
const creatingConversation = ref(false);
const deletingConversation = ref(false);
const conversationError = ref('');
const nextOlderPage = ref(-1);
const totalTurns = ref(0);
const loadingOlderTurns = ref(false);
const hasOlderTurns = computed(() => nextOlderPage.value >= 0);
const turnCache = new Map<string, ChatTurn[]>();
const traceRequests = new Map<string, Promise<ChatTrace[]>>();
const manualCopyOpen = ref(false);
const manualCopyText = ref('');
const retrievalMetrics = [
  { key: 'keywordCandidateCount', label: 'Keyword candidates', description: 'Returned keyword hit rows before cross-scope deduplication.' },
  { key: 'vectorCandidateCount', label: 'Vector candidates', description: 'Returned vector hit rows before effective modality fusion.' },
  { key: 'keywordOnlyCount', label: 'Keyword only', description: 'Distinct stable Chunk identities with only an effective keyword signal.' },
  { key: 'vectorOnlyCount', label: 'Vector only', description: 'Distinct stable Chunk identities with only an effective vector signal.' },
  { key: 'bothCount', label: 'Both channels', description: 'Distinct stable Chunk identities with both effective signals.' },
  { key: 'vectorThresholdFilteredCount', label: 'Threshold filtered', description: 'Vector hit occurrences rejected by the raw-score threshold.' },
  { key: 'fusedCandidateCount', label: 'Normal fused candidates', description: 'Distinct normal RRF candidates before the final selection limit. Recovered and supplemental candidates are separate.' },
  { key: 'vectorChangedTopK', label: 'Vector changed TopK', description: 'Membership or ranking changed relative to the keyword-only baseline over retrieved candidates.' },
  { key: 'mixedAddedCount', label: 'TopK membership changed', description: 'Mixed TopK members absent from the keyword-only baseline.' },
  { key: 'topKRankChangedCount', label: 'TopK order changed', description: 'Shared TopK members whose rank changed.' },
];
const extraMetricDefinitions: Record<string, { key: string; label: string }[]> = {
  route_decided: [
    { key: 'routingProtocolVersion', label: 'Routing protocol' }, { key: 'evidenceRequirementsFieldPresent', label: 'Structured requirements present' },
    { key: 'structuredRequirementCount', label: 'Structured requirements' }, { key: 'validRequirementCount', label: 'Valid requirements' },
    { key: 'invalidRequirementCount', label: 'Invalid requirements' }, { key: 'legacyEvidenceFactsCount', label: 'Legacy facts' },
    { key: 'usedLegacyEvidenceFacts', label: 'Legacy facts used' }, { key: 'evidencePlanCompleteRawStatus', label: 'Plan field status' },
    { key: 'evidencePlanComplete', label: 'Whole plan complete' }, { key: 'planIncompleteReason', label: 'Incomplete reason' },
  ],
  evidence_needs: [
    { key: 'decompositionComplete', label: 'Whole plan complete' }, { key: 'decompositionSource', label: 'Plan completeness source' },
  ],
  evidence_recovery: [
    { key: 'missingNeedIds', label: 'Missing needs' }, { key: 'newCandidateCount', label: 'New candidates' },
    { key: 'duplicateContentCandidateCount', label: 'Duplicate content candidates' }, { key: 'unchangedCandidateCount', label: 'Unchanged candidates' },
  ],
  evidence_recovery_skipped: [
    { key: 'missingNeedIds', label: 'Missing needs' }, { key: 'newCandidateCount', label: 'New candidates' },
    { key: 'duplicateContentCandidateCount', label: 'Duplicate content candidates' }, { key: 'unchangedCandidateCount', label: 'Unchanged candidates' },
  ],
  vector_fallback: [
    { key: 'enabled', label: 'Enabled' }, { key: 'eligible', label: 'Eligible' }, { key: 'triggered', label: 'Triggered' },
    { key: 'reason', label: 'Reason' }, { key: 'normalThreshold', label: 'Normal threshold' },
    { key: 'fallbackThreshold', label: 'Recovery threshold' }, { key: 'rawVectorCandidateCount', label: 'Raw vector hits' },
    { key: 'eligibleFallbackCandidateCount', label: 'Eligible candidates' }, { key: 'recoveredCandidateCount', label: 'Recovered candidates' },
    { key: 'sourceRejectedCandidateCount', label: 'Source check exclusions' },
  ],
  review_supplemental: [
    { key: 'enabled', label: 'Enabled' }, { key: 'eligible', label: 'Eligible' }, { key: 'triggered', label: 'Triggered' },
    { key: 'reason', label: 'Reason' }, { key: 'normalThreshold', label: 'Normal threshold' },
    { key: 'minimumScore', label: 'Review score floor' }, { key: 'rawVectorCandidateCount', label: 'Raw vector hits' },
    { key: 'eligibleCandidateCount', label: 'Eligible candidates' }, { key: 'supplementalCandidateCount', label: 'Submitted for review' },
    { key: 'inputBudgetExcludedCandidateCount', label: 'Review budget exclusions' },
  ],
  evidence_validation: [
    { key: 'modelSuggestedSufficiency', label: 'Model suggestion' }, { key: 'relationCoverageStatus', label: 'Relation coverage' },
    { key: 'finalEvidenceStatus', label: 'Final evidence status' }, { key: 'coverageDecisionReason', label: 'Coverage decision reason' },
    { key: 'coverageConflict', label: 'Coverage conflict' }, { key: 'supportedNeedIds', label: 'Supported needs' },
    { key: 'uncoveredNeedIds', label: 'Uncovered needs' }, { key: 'partiallySupportedNeedIds', label: 'Partially supported needs' },
    { key: 'acceptedRelationCount', label: 'Accepted relations' }, { key: 'finalSourceCount', label: 'Final sources' },
    { key: 'validatedReferences', label: 'Validated references' }, { key: 'finalEvidenceReferences', label: 'Final references' },
    { key: 'coverageStatus', label: 'Validated coverage (legacy)' },
    { key: 'normalCandidateCount', label: 'Normal candidates' }, { key: 'reviewSupplementalCandidateCount', label: 'Supplemental candidates reviewed' },
    { key: 'requestedModelPurpose', label: 'Requested reviewer purpose' }, { key: 'actualModelPurpose', label: 'Actual reviewer purpose' },
    { key: 'modelProvider', label: 'Reviewer provider' }, { key: 'modelId', label: 'Reviewer model' },
    { key: 'modelFallbackUsed', label: 'Reviewer fallback used' }, { key: 'modelFallbackReason', label: 'Reviewer fallback reason' },
    { key: 'evidenceAssessmentCalls', label: 'Review calls' },
    { key: 'evidenceAssessmentDurationMs', label: 'Assessment task time (ms)' },
  ],
  evidence_model_selected: [
    { key: 'requestedPurpose', label: 'Requested purpose' }, { key: 'actualPurpose', label: 'Actual purpose' },
    { key: 'provider', label: 'Provider' }, { key: 'modelId', label: 'Model ID' },
    { key: 'fallbackUsed', label: 'Fallback used' }, { key: 'fallbackReason', label: 'Fallback reason' },
  ],
  evidence_assessment_call: [
    { key: 'callNumber', label: 'Call number' }, { key: 'requestedPurpose', label: 'Requested purpose' },
    { key: 'actualPurpose', label: 'Actual purpose' }, { key: 'provider', label: 'Provider' },
    { key: 'modelId', label: 'Model ID' }, { key: 'status', label: 'Call status' },
    { key: 'durationMs', label: 'Call duration (ms)' }, { key: 'promptVersion', label: 'Prompt version' },
  ],
  final_answer_model_selected: [
    { key: 'requestedPurpose', label: 'Requested purpose' }, { key: 'actualPurpose', label: 'Actual purpose' },
    { key: 'provider', label: 'Provider' }, { key: 'modelId', label: 'Model ID' },
    { key: 'fallbackUsed', label: 'Fallback used' }, { key: 'fallbackReason', label: 'Fallback reason' },
  ],
  model_stream_diagnostics: [
    { key: 'requestStartedAt', label: 'Model request started' }, { key: 'stage', label: 'Stage' },
    { key: 'provider', label: 'Provider' }, { key: 'modelId', label: 'Model ID' },
    { key: 'modelPurpose', label: 'Model purpose' }, { key: 'thinkingExplicit', label: 'Thinking explicitly set' },
    { key: 'thinkingMode', label: 'Thinking mode' }, { key: 'requestedOutputBudget', label: 'Requested output budget' },
    { key: 'httpStatus', label: 'HTTP status' }, { key: 'responseHeadersMs', label: 'Response headers (ms)' },
    { key: 'firstByteMs', label: 'First byte (ms)' }, { key: 'firstSseEventMs', label: 'First model event (ms)' },
    { key: 'firstReasoningMs', label: 'First reasoning event (ms)' }, { key: 'firstContentTokenMs', label: 'First answer token (ms)' },
    { key: 'lastReceiveElapsedMs', label: 'Last receive (ms)' }, { key: 'sseEventCount', label: 'Model events' },
    { key: 'reasoningEventCount', label: 'Reasoning events' }, { key: 'reasoningCharacters', label: 'Reasoning characters' },
    { key: 'contentEventCount', label: 'Content events' }, { key: 'unknownEventCount', label: 'Unknown events' },
    { key: 'receivedNormalEndMarker', label: 'Normal end marker' }, { key: 'finishReason', label: 'Finish reason' },
    { key: 'promptTokens', label: 'Prompt tokens' }, { key: 'completionTokens', label: 'Completion tokens' },
    { key: 'reasoningTokens', label: 'Reasoning tokens' }, { key: 'answerCharacters', label: 'Answer characters' },
    { key: 'totalDurationMs', label: 'Model duration (ms)' }, { key: 'terminationReason', label: 'Termination reason' },
  ],
};
const relationFields = [
  { key: 'passageIndex', label: 'Review input position' }, { key: 'subject', label: 'Subject' },
  { key: 'object', label: 'Object' }, { key: 'attribute', label: 'Attribute' },
  { key: 'condition', label: 'Condition' }, { key: 'reason', label: 'Model reason' },
  { key: 'errorField', label: 'Error field' }, { key: 'errorType', label: 'Error type' },
  { key: 'invalidValue', label: 'Invalid value' },
];
function eventMetrics(step: DiagnosticEvent) {
  const payload = eventPayload(step);
  return (extraMetricDefinitions[step.step] || []).filter(metric => Object.hasOwn(payload, metric.key));
}
function eventRecords(step: DiagnosticEvent, key: string): Record<string, unknown>[] {
  const value = eventPayload(step)[key];
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object' && !Array.isArray(item)) : [];
}
const fusionColumns = [
  { key: 'fileName', label: 'File' }, { key: 'documentId', label: 'Document ID' },
  { key: 'ingestionId', label: 'Version' }, { key: 'chunkIndex', label: 'Chunk' },
  { key: 'globalKeywordRank', label: 'Global keyword rank' }, { key: 'globalVectorRank', label: 'Global vector rank' },
  { key: 'scopedKeywordRank', label: 'Scoped keyword rank' }, { key: 'scopedVectorRank', label: 'Scoped vector rank' },
  { key: 'effectiveKeywordRank', label: 'Keyword rank' }, { key: 'effectiveVectorRank', label: 'Vector rank' },
  { key: 'keywordRawScore', label: 'Keyword score' }, { key: 'vectorRawScore', label: 'Vector score' },
  { key: 'keywordRrfContribution', label: 'Keyword RRF' }, { key: 'vectorRrfContribution', label: 'Vector RRF' },
  { key: 'rrfScore', label: 'Fusion score' }, { key: 'finalRank', label: 'Final rank' }, { key: 'selected', label: 'Selected' },
];
function displayMetric(value: unknown) { return value === undefined ? '—' : value === null ? 'null' : String(value); }
function displayScore(value: unknown, rrf = false) { return scoreText(value, rrf) ?? displayMetric(value); }
function candidateSourceLabel(candidate: Record<string, unknown>) {
  const keyword = candidate.effectiveKeywordRank != null;
  const vector = candidate.effectiveVectorRank != null;
  return keyword && vector ? 'Keyword + Vector' : keyword ? 'Keyword' : vector ? 'Vector' : 'Unknown';
}
function isCitedCandidate(turn: ChatTurn, candidate: Record<string, unknown>) {
  const key = stableReference(candidate);
  return !!key && turnSources(turn).cited.some(card => card.reference === key);
}
function retrievalSummaryValue(step: DiagnosticEvent, key: string): unknown {
  const payload = eventPayload(step);
  const diagnostics = payload.fusionDiagnostics;
  return Object.hasOwn(payload, key) ? payload[key] : diagnostics && typeof diagnostics === 'object' ? (diagnostics as Record<string, unknown>)[key] : undefined;
}
function fusionCandidates(step: DiagnosticEvent): Record<string, unknown>[] {
  const diagnostics = eventPayload(step).diagnostics;
  const candidates = diagnostics && typeof diagnostics === 'object' ? (diagnostics as Record<string, unknown>).candidateDetails : undefined;
  return Array.isArray(candidates) ? candidates.filter((candidate): candidate is Record<string, unknown> => candidate !== null && typeof candidate === 'object') : [];
}
function conversationTitle(item: Conversation) { return item.title || `Chat ${item.conversationId.slice(0, 8)}`; }
let requestId = 0;
let selectionId = 0;
let activeController: AbortController | null = null;
watch(()=>loading.value||creatingConversation.value||conversationLoading.value||!!question.value.trim()||draftOpen.value,dirty=>navigationTabs.setDirty('ask',dirty),{immediate:true});
async function handleNavigationRefresh(){const id=activeConversationId.value;cancelQuestion();if(id)await selectConversation(id);else await refreshConversations();}
function scrollToLatest() { void nextTick(() => { if (transcript.value) transcript.value.scrollTop = transcript.value.scrollHeight; }); }
function onPressEnter(event: KeyboardEvent) {
  if (event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (!loading.value && question.value.trim()) void sendQuestion();
}
function turnSteps(turn: ChatTurn) { return turn.trace?.steps || turn.steps; }
function turnSources(turn: ChatTurn) { return sourceCards(turn.sources, turnSteps(turn)); }
function turnThreshold(turn: ChatTurn) {
  const summary = traceEvent(turnSteps(turn), 'retrieval_summary');
  const diagnostics = summary?.fusionDiagnostics || traceEvent(turnSteps(turn), 'retrieval_fusion')?.diagnostics;
  return diagnostics && typeof diagnostics === 'object' ? (diagnostics as Record<string, unknown>).vectorThreshold : undefined;
}
function sourceDomId(turn: ChatTurn, reference: string) { return sourceCardId(turn.id, reference); }
function citationTitle(turn: ChatTurn, reference: string) {
  const card = turnSources(turn).cited.find(item => item.reference === reference);
  const name = card?.source?.fileName || (typeof card?.candidate?.fileName === 'string' ? card.candidate.fileName : 'File name unavailable');
  const chunk = card?.source?.chunkIndex ?? card?.candidate?.chunkIndex;
  return chunk != null ? `${name} · Chunk ${Number(chunk) + 1}` : name;
}
function focusCitation(turn: ChatTurn, reference: string) {
  const node = document.getElementById(sourceDomId(turn, reference));
  if (!node) return;
  const group = node.closest('details.chat-sources');
  if (group instanceof HTMLDetailsElement) group.open = true;
  const expand = node.querySelector<HTMLButtonElement>('.chat-source-actions button');
  if (expand?.textContent?.includes('Expand full text')) expand.click();
  node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  node.classList.add('chat-source-highlight');
  window.setTimeout(() => node.classList.remove('chat-source-highlight'), 2200);
}
function hasStepDiagnostics(step: ChatStep | ChatTrace['steps'][number]) { return Object.keys(step.details || step).some(key => !['step', 'message', 'requestId', 'elapsedMs', 'eventIntervalMs', 'durationMs'].includes(key)); }
async function refreshConversations() {
  const currentId = activeConversationId.value;
  const currentSelection = selectionId;
  const current = conversations.value.find(item => item.conversationId === currentId);
  const page = await listConversationPage(0, 20);
  if (currentSelection !== selectionId) return;
  conversations.value = current && !page.items.some(item => item.conversationId === currentId)
    ? [...page.items, current] : page.items;
  conversationPage.value = 0;
  conversationTotalPages.value = page.totalPages;
  if (currentId && !conversations.value.some(item => item.conversationId === currentId)) {
    activeConversationId.value = '';
    turns.value = [];
    if (page.items[0]) await selectConversation(page.items[0].conversationId);
  }
}
async function loadMoreConversations() {
  if (!hasMoreConversations.value || loadingMoreConversations.value) return;
  loadingMoreConversations.value = true;
  try {
    const page = await listConversationPage(conversationPage.value + 1, 20);
    const known = new Set(conversations.value.map(item => item.conversationId));
    conversations.value.push(...page.items.filter(item => !known.has(item.conversationId)));
    conversationPage.value = page.page;
    conversationTotalPages.value = page.totalPages;
  } catch (error) { conversationError.value = getApiErrorMessage(error, 'More conversations could not be loaded.'); }
  finally { loadingMoreConversations.value = false; }
}
async function selectConversation(id: string) {
  if (!id) return;
  cancelQuestion();
  const currentSelection = ++selectionId;
  conversationLoading.value = true; conversationError.value = '';
  try {
    const result = await listConversationMessagePage(id, 0, 20, 'newest');
    if (currentSelection !== selectionId) return;
    const previous = turnCache.get(id) || [];
    turns.value = [...result.items].reverse().map((item, index) => {
      const matches = previous.filter(turn => turn.question === item.question && turn.answer === item.answer);
      const live = matches.length === 1 ? matches[0] : undefined;
      return reactive<ChatTurn>({ id: live?.id ?? -(result.items.length - index), question: item.question, answer: item.answer, sources: live?.sources || [], steps: live?.steps || [], progress: '', loading: false, error: '', modelSettingsNeeded: false, requestId: live?.requestId, trace: live?.trace, traceLoaded: live?.traceLoaded || false, traceLoading: false, traceError: '' });
    });
    nextOlderPage.value = result.totalPages > 1 ? 1 : -1;
    totalTurns.value = result.totalElements;
    activeConversationId.value = id;
    turnCache.set(id, turns.value);
    void preloadTraces(id);
    scrollToLatest();
  } catch (error) {
    if (currentSelection === selectionId) {
      conversationError.value = getApiErrorMessage(error, 'Conversation could not be loaded.');
      await refreshConversations().catch(() => undefined);
    }
  } finally { if (currentSelection === selectionId) conversationLoading.value = false; }
}
async function loadOlderTurns() {
  const id = activeConversationId.value;
  if (!id || loadingOlderTurns.value || !hasOlderTurns.value) return;
  loadingOlderTurns.value = true;
  try {
    const page = nextOlderPage.value;
    const result = await listConversationMessagePage(id, page, 20, 'newest');
    if (id !== activeConversationId.value) return;
    const previous = turnCache.get(id) || [];
    const older = [...result.items].reverse().map((item, index) => {
      const matches = previous.filter(turn => turn.question === item.question && turn.answer === item.answer);
      const live = matches.length === 1 ? matches[0] : undefined;
      return reactive<ChatTurn>({ id: live?.id ?? -(page * 20 + result.items.length - index), question: item.question, answer: item.answer, sources: live?.sources || [], steps: live?.steps || [], progress: '', loading: false, error: '', modelSettingsNeeded: false, requestId: live?.requestId, trace: live?.trace, traceLoaded: live?.traceLoaded || false, traceLoading: false, traceError: '' });
    });
    turns.value.unshift(...older);
    nextOlderPage.value = page + 1 < result.totalPages ? page + 1 : -1;
    totalTurns.value = result.totalElements;
    turnCache.set(id, turns.value);
    void preloadTraces(id);
  } catch (error) { conversationError.value = getApiErrorMessage(error, 'Older messages could not be loaded.'); }
  finally { loadingOlderTurns.value = false; }
}
function loadTraces(id: string): Promise<ChatTrace[]> {
  const existing = traceRequests.get(id);
  if (existing) return existing;
  const request = listConversationTraces(id, 0, 100).then(page => page.items);
  traceRequests.set(id, request);
  void request.catch(() => traceRequests.delete(id));
  return request;
}
function matchTrace(turn: ChatTurn, traces: ChatTrace[]) {
  const matches = turn.requestId ? traces.filter(trace => trace.requestId === turn.requestId) : traces.filter(trace => trace.question === turn.question);
  if (matches.length === 1) { turn.trace = matches[0]; turn.requestId = matches[0].requestId; turn.traceLoaded = true; }
  else if (matches.length > 1) turn.traceError = 'Multiple traces match this question; a request ID is needed to identify its sources.';
  else turn.traceLoaded = true;
}
async function preloadTraces(id: string) {
  try {
    const traces = await loadTraces(id);
    if (id !== activeConversationId.value) return;
    for (const turn of turns.value) if (!turn.steps.length && !turn.traceLoaded && !turn.trace) matchTrace(turn, traces);
  } catch { /* The details control reports a load error when opened. */ }
}
async function ensureTurnTrace(turn: ChatTurn) {
  if (turn.loading || turn.steps.length || !activeConversationId.value || turn.traceLoaded || turn.traceError) return;
  const id = activeConversationId.value;
  turn.traceLoading = true; turn.traceError = '';
  try {
    const traces = await loadTraces(id);
    if (id !== activeConversationId.value) return;
    matchTrace(turn, traces);
  } catch (error) { turn.traceError = getApiErrorMessage(error, 'Execution details could not be loaded.'); }
  finally { turn.traceLoading = false; }
}
function onTurnTraceToggle(turn: ChatTurn, event: Event) {
  if ((event.target as HTMLDetailsElement).open) void ensureTurnTrace(turn);
}
async function copyTurnDetails(turn: ChatTurn, retrievalOnly: boolean) {
  await ensureTurnTrace(turn);
  if (turn.traceError) { message.error(turn.traceError); return; }
  const steps = turn.trace?.steps || turn.steps;
  if (!steps.length) { message.error('No execution details are available to copy.'); return; }
  const data = { question: turn.question, requestId: turn.trace?.requestId || turn.requestId,
    status: turn.trace?.status || (turn.loading ? 'PROCESSING' : turn.error ? 'FAILED' : 'COMPLETED'),
    error: turn.trace?.error || turn.error, steps, sources: turn.sources };
  const value = retrievalOnly ? formatRetrievalDetails(data) : formatAllDetails(data);
  try {
    await copyDiagnosticText(value, navigator.clipboard, legacyClipboardCopy);
    message.success(retrievalOnly ? 'Retrieval details copied.' : 'Execution details copied.');
  } catch {
    manualCopyText.value = value;
    manualCopyOpen.value = true;
    message.error('Clipboard access failed. Copy the details from the dialog.');
  }
}
function copyAllDetails(turn: ChatTurn) { void copyTurnDetails(turn, false); }
function copyRetrievalDetails(turn: ChatTurn) { void copyTurnDetails(turn, true); }
async function newConversation() {
  if (creatingConversation.value) return;
  cancelQuestion();
  ++selectionId;
  creatingConversation.value = true; conversationError.value = '';
  try {
    const created = await createConversation();
    conversations.value = [created, ...conversations.value];
    activeConversationId.value = created.conversationId;
    turns.value = [];
    nextOlderPage.value = -1; totalTurns.value = 0;
    turnCache.set(created.conversationId, turns.value);
  } catch (error) { conversationError.value = getApiErrorMessage(error, 'New chat could not be created.'); }
  finally { creatingConversation.value = false; }
}
function removeConversation() {
  const id = activeConversationId.value;
  if (!id) return;
  Modal.confirm({ title: 'Delete this conversation?', content: 'Its saved messages will be removed.', okText: 'Delete', okType: 'danger', onOk: async () => {
    cancelQuestion(); deletingConversation.value = true; conversationError.value = '';
    try {
      await deleteConversation(id);
      turnCache.delete(id);
      traceRequests.delete(id);
      conversations.value = conversations.value.filter(item => item.conversationId !== id);
      if (activeConversationId.value === id) { activeConversationId.value = ''; turns.value = []; nextOlderPage.value = -1; totalTurns.value = 0; if (conversations.value[0]) await selectConversation(conversations.value[0].conversationId); }
    } catch (error) { conversationError.value = getApiErrorMessage(error, 'Conversation could not be deleted.'); }
    finally { deletingConversation.value = false; }
  } });
}
function cancelQuestion() { ++requestId; activeController?.abort(); activeController = null; loading.value = false; const turn = turns.value.at(-1); if (turn?.loading) { turn.loading = false; turn.progress = ''; } }
function retryTurn(turn: ChatTurn) { question.value = turn.question; void sendQuestion(); }
async function sendQuestion() {
  if (loading.value || creatingConversation.value || conversationLoading.value) return;
  const text = question.value.trim();
  validationError.value = !text ? 'Enter a question.' : text.length > 2000 ? 'Use at most 2,000 characters.' : '';
  if (validationError.value) return;
  if (!activeConversationId.value) await newConversation();
  const conversationId = activeConversationId.value;
  if (!conversationId) return;
  question.value = '';
  const currentRequest = ++requestId;
  const controller = new AbortController();
  activeController = controller;
  loading.value = true;
  const turn = reactive<ChatTurn>({ id: currentRequest, question: text, answer: '', sources: [], steps: [], progress: 'Preparing question', loading: true, error: '', modelSettingsNeeded: false, traceLoaded: false, traceLoading: false, traceError: '' });
  turns.value.push(turn);
  turnCache.set(conversationId, turns.value);
  scrollToLatest();
  try {
    await streamQuestion({ question: text, conversationId, ...(effectiveMode.value !== 'AUTO' ? { mode: effectiveMode.value } : {}), ...(documentId.value ? { documentId: documentId.value } : {}), ...(!documentId.value && knowledgeBaseId.value ? { knowledgeBaseId: knowledgeBaseId.value } : {}), ...(effectiveMode.value === 'DOCUMENT' ? { topK: topK.value } : {}) }, controller.signal, event => {
      if (currentRequest !== requestId) return;
      if (event.type === 'status') { turn.progress = event.sourceCount == null ? event.message : `${event.message} · ${event.sourceCount} passages`; turn.steps.push({ step: event.step, message: event.message, elapsedMs: event.elapsedMs, eventIntervalMs: event.eventIntervalMs, durationMs: event.durationMs, details: event.details }); if (event.requestId) turn.requestId = event.requestId; }
      if (event.type === 'sources') turn.sources = event.sources;
      if (event.type === 'token') turn.answer += event.text;
      if (event.type === 'done') { turn.progress = ''; totalTurns.value += 1; traceRequests.delete(conversationId); void refreshConversations().catch(() => undefined); }
      scrollToLatest();
    });
  } catch (error) {
    if (currentRequest === requestId && !controller.signal.aborted) {
      turn.modelSettingsNeeded = error instanceof ChatHttpError && error.status === 503;
      turn.error = getApiErrorMessage(error, 'Question could not be answered.');
      if (error instanceof ChatSseError) { turn.errorCode = error.code; turn.timeoutType = error.timeoutType; }
      if (!question.value.trim()) question.value = text;
      if (error instanceof ChatHttpError && error.status === 400) void refreshConversations().catch(() => undefined);
    }
  } finally { if (currentRequest === requestId) { turn.loading = false; turn.progress = ''; loading.value = false; activeController = null; scrollToLatest(); } }
}
function clearDocumentFilter() { void router.push({ name: 'ask' }); }
watch(() => route.query.documentId, value => { cancelQuestion(); documentId.value = typeof value === 'string' ? value : ''; validationError.value = ''; }, { immediate: true });
async function refreshKnowledgeBases() {
  try {
    bases.value = (await listKnowledgeBases()).filter(base => base.canRead);
    if (knowledgeBaseId.value && !bases.value.some(base => base.knowledgeBaseId === knowledgeBaseId.value)) {
      knowledgeBaseId.value = undefined;
    }
  } catch (error) { conversationError.value = getApiErrorMessage(error, 'Knowledge bases could not be loaded.'); }
}
let activatedOnce = false;
onActivated(() => {
  if (activatedOnce) void refreshKnowledgeBases();
  activatedOnce = true;
});
onMounted(async () => {
  window.addEventListener('rag:refresh-active-chat',handleNavigationRefresh);
  await refreshKnowledgeBases();
  conversationLoading.value = true;
  try { await refreshConversations(); if (conversations.value[0]) await selectConversation(conversations.value[0].conversationId); }
  catch (error) { conversationError.value = getApiErrorMessage(error, 'Conversations could not be loaded.'); }
  finally { conversationLoading.value = false; }
});
onUnmounted(()=>{window.removeEventListener('rag:refresh-active-chat',handleNavigationRefresh);navigationTabs.setDirty('ask',false);cancelQuestion();});
</script>
