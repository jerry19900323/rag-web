<template>
  <article :id="cardId" class="chat-source chat-source-card">
    <div class="chat-source-heading">
      <a-tag v-if="card.citation != null" color="blue">[{{ card.citation }}] · Cited</a-tag>
      <a-tag v-else>Retrieved</a-tag>
      <a-tag v-if="card.source || card.context">Answer context</a-tag>
      <a-tag v-if="card.evidenceMode === 'REVIEWED'">Reviewed</a-tag>
      <a-tag v-else-if="card.evidenceMode === 'DIRECT'">Direct · not independently reviewed</a-tag>
      <a-tag v-if="card.retrievalStatus === 'VECTOR_FALLBACK'" color="orange">Low-score vector recovery</a-tag>
      <a-tag v-else-if="card.retrievalStatus === 'REVIEW_SUPPLEMENTAL'" color="blue">Supplemental vector candidate</a-tag>
      <a-tag v-if="card.reviewStatus">Review: {{ card.reviewStatus }}</a-tag>
      <a-button v-if="card.source?.documentId" type="link" class="table-link" @click="$router.push({ name: 'document-detail', params: { documentId: card.source.documentId } })">{{ fileName }}</a-button>
      <strong v-else>{{ fileName }}</strong>
      <span v-if="chunkIndex != null">Chunk {{ chunkIndex + 1 }}</span>
      <a-tag v-if="sourceLabel(card) !== 'Unknown'">{{ sourceLabel(card) }}</a-tag>
      <span v-if="card.candidate?.finalRank != null">Final rank {{ card.candidate.finalRank }}</span>
    </div>
    <div class="chat-source-meta">
      <span v-if="card.source?.documentType">{{ card.source.documentType }}</span>
      <span v-for="(location, index) in card.source?.sourceReferences || []" :key="index">
        <template v-if="location.pageNumber != null">Page {{ location.pageNumber }} </template>
        <template v-if="location.slideNumber != null">Slide {{ location.slideNumber }} </template>
        <template v-if="location.sheetName">Sheet {{ location.sheetName }} </template>
        <template v-if="location.sectionTitle">{{ location.sectionTitle }} </template>
        <template v-if="location.webPageNumber != null">Web page {{ location.webPageNumber }} </template>
        <template v-if="location.sourceTitle">{{ location.sourceTitle }}</template>
      </span>
    </div>
    <template v-if="card.source?.content">
      <p v-if="!expanded && card.source.content.length > 500" class="chat-source-content">{{ card.source.content.slice(0, 500) }}…</p>
      <p v-else class="chat-source-content">{{ card.source.content }}</p>
      <div class="chat-source-actions"><a-button v-if="card.source.content.length > 500" size="small" type="link" @click="expanded = !expanded">{{ expanded ? 'Collapse text' : 'Expand full text' }}</a-button><a-button size="small" type="link" @click="copyOriginal">Copy original text</a-button></div>
    </template>
    <p v-else class="chat-source-unavailable">Original passage is unavailable in the saved conversation.</p>
    <details v-if="card.candidate" class="chat-source-retrieval"><summary>Retrieval details</summary>
      <p>Effective channel: {{ sourceLabel(card) }}</p>
      <p v-if="card.channels.length">Returned channel ranks: {{ card.channels.join(' · ') }}</p>
      <dl><template v-for="field in detailFields" :key="field.key"><template v-if="card.candidate[field.key] != null"><dt>{{ field.label }}</dt><dd>{{ field.score ? scoreText(card.candidate[field.key], field.rrf) : card.candidate[field.key] }}</dd></template></template>
        <template v-if="threshold != null"><dt>Vector threshold</dt><dd>{{ scoreText(threshold) }}</dd></template>
        <template v-if="card.candidate.vectorRawScore != null"><dt>Vector used in RRF after threshold</dt><dd>{{ card.effectiveVector ? 'Yes' : 'No' }}</dd></template>
        <dt>Included in answer context</dt><dd>{{ card.context || card.source ? 'Yes' : 'Unknown' }}</dd>
        <dt>Cited</dt><dd>{{ card.citation != null ? 'Yes' : 'No' }}</dd>
      </dl>
    </details>
    <details v-if="card.recovery" class="chat-source-retrieval"><summary>Vector candidate details</summary>
      <dl>
        <template v-if="card.recovery.rawVectorScore != null"><dt>Raw vector ES score</dt><dd>{{ scoreText(card.recovery.rawVectorScore) }}</dd></template>
        <template v-if="card.recovery.rawVectorRank != null"><dt>Raw vector rank</dt><dd>{{ card.recovery.rawVectorRank }}</dd></template>
        <template v-if="card.channels.length"><dt>Returned channels</dt><dd>{{ card.channels.join(' · ') }}</dd></template>
        <template v-if="card.recovery.meetsFallbackThreshold != null"><dt>Recovery threshold met</dt><dd>{{ card.recovery.meetsFallbackThreshold ? 'Yes' : 'No' }}</dd></template>
        <template v-if="card.recovery.reason"><dt>Selection reason</dt><dd>{{ card.recovery.reason }}</dd></template>
      </dl>
      <p>These candidates have no RRF score unless the normal fusion diagnostics also include this Chunk.</p>
    </details>
    <p v-if="card.supportedNeedIds?.length" class="chat-source-meta">Supported needs: {{ card.supportedNeedIds.join(', ') }}</p>
  </article>
  <a-modal v-model:open="manualCopyOpen" title="Copy original text manually" :footer="null"><p>Clipboard access failed. Select the text below and copy it manually.</p><a-textarea :value="card.source?.content || ''" readonly :auto-size="{ minRows: 8, maxRows: 16 }" /></a-modal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { message } from 'ant-design-vue';
import { copyDiagnosticText, legacyClipboardCopy } from '@/utils/chatDiagnostics';
import { scoreText, sourceLabel, type SourceCard } from '@/utils/chatSources';

const props = defineProps<{ card: SourceCard; cardId: string; threshold?: unknown }>();
const expanded = ref(false);
const manualCopyOpen = ref(false);
const fileName = computed(() => props.card.source?.fileName || (typeof props.card.candidate?.fileName === 'string' ? props.card.candidate.fileName : 'File name unavailable'));
const chunkIndex = computed(() => props.card.source?.chunkIndex ?? (typeof props.card.candidate?.chunkIndex === 'number' ? props.card.candidate.chunkIndex : undefined));
const detailFields = [
  { key: 'globalKeywordRank', label: 'Global keyword rank' }, { key: 'globalVectorRank', label: 'Global vector rank' },
  { key: 'scopedKeywordRank', label: 'Scoped keyword rank' }, { key: 'scopedVectorRank', label: 'Scoped vector rank' },
  { key: 'effectiveKeywordRank', label: 'Effective keyword rank' }, { key: 'effectiveVectorRank', label: 'Effective vector rank' },
  { key: 'keywordRawScore', label: 'Keyword raw ES score', score: true }, { key: 'vectorRawScore', label: 'Vector raw ES score', score: true },
  { key: 'vectorSimilarity', label: 'Vector similarity', score: true },
  { key: 'keywordRrfContribution', label: 'Keyword RRF contribution', score: true, rrf: true },
  { key: 'vectorRrfContribution', label: 'Vector RRF contribution', score: true, rrf: true },
  { key: 'rrfScore', label: 'RRF fusion score', score: true, rrf: true },
  { key: 'finalRank', label: 'Final rank' }, { key: 'selected', label: 'Selected in final TopK' },
];
async function copyOriginal() {
  try { await copyDiagnosticText(props.card.source?.content || '', navigator.clipboard, legacyClipboardCopy); message.success('Original text copied.'); }
  catch { manualCopyOpen.value = true; message.error('Clipboard access failed. Copy the original text from the dialog.'); }
}
</script>
