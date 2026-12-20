<template>
  <div>
    <div class="page-heading"><div><a-button type="link" @click="router.push({ name: 'evaluation-experiments' })">← Experiments</a-button><h1>{{ comparison?.name || 'Comparison experiment' }}</h1><p>{{ comparison?.mode }} · {{ comparison?.algorithmVersion }} · {{ date(comparison?.createdAt) }}</p></div><a-space><a-button :loading="loading" @click="load">Refresh</a-button><a-button @click="download('json')">Export JSON</a-button><a-button type="primary" @click="download('xlsx')">Export XLSX</a-button></a-space></div>
    <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
    <a-spin :spinning="loading"><template v-if="comparison">
      <a-card title="Quality gates" :bordered="false" class="section"><a-tag :color="gateColor(gate.status)">{{ gate.status || comparison.gateStatus || 'INCONCLUSIVE' }}</a-tag><div v-for="reason in gate.reasons || []" :key="reason">{{ reason }}</div><a-empty v-if="!gate.reasons?.length" description="No gate reasons returned" /></a-card>
      <a-card title="Task comparison summary" :bordered="false" class="section"><a-table row-key="controlTaskId" :data-source="pairs" :pagination="false" :scroll="{ x: 1100 }"><a-table-column title="Control task" key="task"><template #default="{ record }"><strong>{{ taskName(record.controlTaskId) }}</strong><div class="subtext">{{ record.controlTaskId }}</div></template></a-table-column><a-table-column title="Coverage" key="coverage"><template #default="{ record }">{{ pct(record.comparisonCoverage) }}</template></a-table-column><a-table-column title="Matched / added / removed / changed / incomparable" key="counts"><template #default="{ record }">{{ record.matchedSamples }} / {{ record.addedSamples }} / {{ record.removedSamples }} / {{ record.changedSamples }} / {{ record.notComparableSamples }}</template></a-table-column><a-table-column title="Metric comparability" data-index="metricComparability" /><a-table-column title="Rule pass rate change" key="rate"><template #default="{ record }">{{ metric(record, 'rulePassRate') }}</template></a-table-column><a-table-column title="Recall@5 change" key="recall"><template #default="{ record }">{{ metric(record, 'chunkRecallAt5') }}</template></a-table-column><a-table-column title="P95 duration change" key="duration"><template #default="{ record }">{{ metric(record, 'p95DurationMs') }}</template></a-table-column><a-table-column title="Total tokens change" key="tokens"><template #default="{ record }">{{ metric(record, 'totalTokens') }}</template></a-table-column></a-table></a-card>
      <a-card title="Case differences" :bordered="false" class="section"><a-form layout="inline" class="filters" @submit.prevent="loadDifferences(0)"><a-form-item label="Case code"><a-input v-model:value="caseCode" allow-clear /></a-form-item><a-form-item label="Status"><a-select v-model:value="status" allow-clear style="width:190px"><a-select-option v-for="value in statuses" :key="value" :value="value">{{ value }}</a-select-option></a-select></a-form-item><a-form-item><a-button type="primary" @click="loadDifferences(0)">Filter</a-button></a-form-item></a-form><a-table row-key="rowKey" :loading="diffLoading" :data-source="differenceRows" :pagination="diffPagination" :scroll="{ x: 1250 }" @change="changePage"><a-table-column title="Case / turn" key="case" fixed="left"><template #default="{ record }">{{ record.caseCode }} · {{ record.turnIndex }}</template></a-table-column><a-table-column title="Control task" key="control"><template #default="{ record }">{{ taskName(record.controlTaskId) }}</template></a-table-column><a-table-column title="Change" key="status"><template #default="{ record }"><a-tag :color="statusColor(record.status)">{{ record.status }}</a-tag></template></a-table-column><a-table-column title="Baseline result" key="base"><template #default="{ record }">{{ record.baseline?.scoringStatus || record.baseline?.executionStatus || 'N/A' }}</template></a-table-column><a-table-column title="Control result" key="control"><template #default="{ record }">{{ record.control?.scoringStatus || record.control?.executionStatus || 'N/A' }}</template></a-table-column><a-table-column title="Question" key="question"><template #default="{ record }"><a-tooltip :title="record.baseline?.question || record.control?.question">{{ record.caseCode }}</a-tooltip></template></a-table-column><a-table-column title="Action" key="action" fixed="right"><template #default="{ record }"><a-button type="link" @click="openDetails(record)">Compare all tasks</a-button></template></a-table-column></a-table></a-card>
      <a-card title="Configuration differences" :bordered="false" class="section"><a-switch v-model:checked="changedOnly" checked-children="Changed only" un-checked-children="All" /><a-table row-key="key" :data-source="configRows" :pagination="false" :scroll="{ x: 800 }"><a-table-column title="Configuration" data-index="key" /><a-table-column title="Baseline" key="base"><template #default="{ record }">{{ record.baseline ?? 'UNKNOWN' }}</template></a-table-column><a-table-column title="Controls" key="controls"><template #default="{ record }">{{ record.controls ?? 'UNKNOWN' }}</template></a-table-column><a-table-column title="Changed" key="changed"><template #default="{ record }">{{ record.changed ? 'Yes' : 'No' }}</template></a-table-column></a-table></a-card>
    </template></a-spin>
    <a-drawer v-model:open="drawerOpen" title="Multi-task case comparison" width="96vw" :destroy-on-close="false">
      <template v-if="selected"><a-space wrap class="drawer-toolbar"><a-tag :color="statusColor(selected.status)">{{ selected.status }}</a-tag><span>Stable result key: {{ selected.stableTurnKey }}</span><a-select v-model:value="controlFilter" style="min-width:260px"><a-select-option value="ALL">Compare all control tasks</a-select-option><a-select-option v-for="column in controlColumns" :key="column.taskId" :value="column.taskId">{{ column.name }} · {{ column.taskId }}</a-select-option></a-select></a-space>
        <div class="comparison-strip"><article v-for="column in visibleColumns" :key="column.taskId" class="result-column"><header><a-tag :color="column.baseline ? 'blue' : 'purple'">{{ column.baseline ? 'BASELINE' : 'CONTROL' }}</a-tag><h3>{{ column.name }}</h3><small>{{ column.taskId }}</small><a-tag v-if="column.diff" :color="statusColor(column.diff.status)">{{ column.diff.status }}</a-tag><a-tag v-else color="default">No matching record</a-tag></header>
          <a-spin :spinning="detailState[column.taskId]?.loading || false"><a-alert v-if="detailState[column.taskId]?.error" type="warning" show-icon :message="detailState[column.taskId]?.error" /><template v-if="column.result">
            <section><h4>Case and reference standard</h4><dl><dt>Case</dt><dd>{{ column.result.caseCode }} · {{ column.result.caseName }}</dd><dt>Difficulty / tags</dt><dd>{{ detailState[column.taskId]?.caseMeta?.difficulty ?? 'N/A' }} · {{ detailState[column.taskId]?.caseMeta?.tags?.join(', ') || 'N/A' }}</dd><dt>Turn</dt><dd>{{ column.result.turnIndex }} · {{ column.result.expectedTurn?.evaluationEnabled ? 'Scored Turn' : 'Context Only' }}</dd><dt>Question</dt><dd class="long-text">{{ column.result.expectedTurn?.question ?? 'N/A' }}</dd><dt>Expected behavior / route</dt><dd>{{ column.result.expectedTurn?.expectedAnswerBehavior ?? 'N/A' }} / {{ column.result.expectedTurn?.expectedRoute ?? 'N/A' }}</dd><dt>Reference answer</dt><dd class="long-text">{{ column.result.expectedTurn?.referenceAnswer ?? 'N/A' }}</dd><dt>Reference facts</dt><dd><pre>{{ pretty(column.result.expectedTurn?.referenceFacts) }}</pre></dd><dt>Expected sources</dt><dd><pre>{{ pretty(column.result.expectedTurn?.expectedSources) }}</pre></dd><dt>Required / forbidden keywords</dt><dd><pre>{{ pretty({ required: column.result.expectedTurn?.requiredKeywords, forbidden: column.result.expectedTurn?.forbiddenKeywords }) }}</pre></dd></dl></section>
            <section><h4>Multi-turn context</h4><a-collapse v-if="detailState[column.taskId]?.caseTurns?.length"><a-collapse-panel v-for="turn in detailState[column.taskId]?.caseTurns" :key="turn.turnResultId" :header="`Turn ${turn.turnIndex} · ${turn.expectedTurn?.evaluationEnabled ? 'Scored Turn' : 'Context Only'} · ${turn.executionStatus}`"><p>{{ turn.expectedTurn?.question ?? 'Question unavailable' }}</p><pre>{{ turn.actualAnswer ?? 'Answer unavailable' }}</pre></a-collapse-panel></a-collapse><a-empty v-else description="Other turns were not returned" /></section>
            <section><h4>Actual result</h4><dl><dt>Execution / scoring</dt><dd>{{ column.result.executionStatus }} / {{ column.result.scoringStatus }}</dd><dt>Final decision / score</dt><dd>{{ aggregationValue(column.result, 'decisionCode') }} / {{ aggregationValue(column.result, 'normalizedScore') }}</dd><dt>Answer</dt><dd class="long-text">{{ column.result.actualAnswer ?? 'N/A' }}</dd><dt>Behavior / route</dt><dd>{{ column.result.actualAnswerBehavior ?? 'N/A' }} / {{ column.result.actualRoute ?? 'N/A' }}</dd><dt>Overall rule score</dt><dd>{{ column.result.ruleScore ?? 'N/A' }}</dd><dt>Technical error</dt><dd>{{ column.result.errorCode ?? 'N/A' }} · {{ column.result.errorMessage ?? '' }}</dd><dt>Duration / first token</dt><dd>{{ column.result.durationMs ?? 'N/A' }} ms / {{ column.result.firstTokenMs ?? 'N/A' }} ms</dd><dt>Model calls / tokens</dt><dd>{{ column.result.observedModelCallCount ?? 'N/A' }} · input {{ column.result.promptTokens ?? 'N/A' }}, output {{ column.result.completionTokens ?? 'N/A' }}, total {{ column.result.totalTokens ?? 'N/A' }}</dd><dt>Result</dt><dd><a-button v-if="column.result.turnResultId" type="link" @click="openTaskResult(column.taskId, column.result.turnResultId)">Open task result</a-button><span v-else>N/A</span></dd></dl></section>
            <section><h4>Scoring dimensions</h4><a-table v-if="dimensionRows(column).length" size="small" row-key="dimensionCode" :data-source="dimensionRows(column)" :pagination="false" :scroll="{ x: 560 }"><a-table-column title="Dimension" data-index="dimensionCode" /><a-table-column title="Evaluator" data-index="evaluatorCode" /><a-table-column title="Raw" key="raw"><template #default="{ record }">{{ record.rawScore ?? 'N/A' }}</template></a-table-column><a-table-column title="Normalized" key="normalized"><template #default="{ record }">{{ record.normalizedScore ?? 'N/A' }}</template></a-table-column><a-table-column title="Required / gate" key="gate"><template #default="{ record }">{{ record.required ?? 'N/A' }} / {{ record.hardGate ?? 'N/A' }}</template></a-table-column><a-table-column title="Status / reason" key="reason"><template #default="{ record }">{{ record.status ?? 'N/A' }} · {{ record.reason ?? 'N/A' }}</template></a-table-column></a-table><a-empty v-else description="Dimension results unavailable" /></section>
            <section v-if="!column.baseline"><h4>Backend dimension comparison</h4><pre>{{ pretty(column.diff?.dimensionChanges) }}</pre></section>
            <section><h4>Evidence sources</h4><div v-for="kind in sourceKinds" :key="kind.key"><strong>{{ kind.label }}</strong><pre>{{ pretty(sourceList(column.result, kind.key)) }}</pre><a-empty v-if="!sourceList(column.result, kind.key)?.length" :description="`${kind.label} not returned`" /></div></section>
            <section><h4>Automatic score and human review</h4><p>Automatic result: {{ column.result.scoringStatus }} · rule score {{ column.result.ruleScore ?? 'N/A' }}</p><p>Review outcome: {{ column.result.review?.outcome ?? 'N/A' }} · reviewer {{ column.result.review?.reviewerId ?? 'N/A' }} · {{ date(column.result.review?.createdAt) }}</p><pre>{{ column.result.review?.notes ?? 'No review note returned' }}</pre><a-collapse v-if="detailState[column.taskId]?.reviews?.length"><a-collapse-panel key="history" header="Review history"><pre>{{ pretty(detailState[column.taskId]?.reviews) }}</pre></a-collapse-panel></a-collapse></section>
            <section><h4>Scoring details and judge diagnostics</h4><pre>{{ pretty(column.result.scoringDetails) }}</pre><a-collapse><a-collapse-panel key="trace" header="Aggregation and judge assessment"><pre>{{ pretty(column.result.traceSummary?.evaluationAggregation) }}</pre></a-collapse-panel></a-collapse></section>
          </template><template v-else-if="snapshotFor(column)"><section><h4>Comparison snapshot</h4><dl><dt>Question</dt><dd class="long-text">{{ snapshotFor(column)?.question ?? 'N/A' }}</dd><dt>Reference answer</dt><dd class="long-text">{{ snapshotFor(column)?.referenceAnswer ?? 'N/A' }}</dd><dt>Expected behavior / route</dt><dd>{{ snapshotFor(column)?.expectedBehavior ?? 'N/A' }} / {{ snapshotFor(column)?.expectedRoute ?? 'N/A' }}</dd><dt>Execution / scoring</dt><dd>{{ snapshotFor(column)?.executionStatus ?? 'N/A' }} / {{ snapshotFor(column)?.scoringStatus ?? 'N/A' }}</dd><dt>Answer</dt><dd class="long-text">{{ snapshotFor(column)?.answer ?? 'N/A' }}</dd><dt>Actual behavior / route</dt><dd>{{ snapshotFor(column)?.actualBehavior ?? 'N/A' }} / {{ snapshotFor(column)?.actualRoute ?? 'N/A' }}</dd><dt>Retrieved sources</dt><dd><pre>{{ pretty(snapshotFor(column)?.retrievedSources) }}</pre></dd><dt>Context sources</dt><dd><pre>{{ pretty(snapshotFor(column)?.contextSources) }}</pre></dd><dt>Cited sources</dt><dd><pre>{{ pretty(snapshotFor(column)?.citedSources) }}</pre></dd><dt>Expected sources</dt><dd><pre>{{ pretty(snapshotFor(column)?.expectedSources) }}</pre></dd><dt>Scoring details</dt><dd><pre>{{ pretty(snapshotFor(column)?.scoringDetails) }}</pre></dd><dt>Review</dt><dd><pre>{{ pretty(snapshotFor(column)?.review) }}</pre></dd><dt>Duration / tokens</dt><dd>{{ snapshotFor(column)?.durationMs ?? 'N/A' }} ms · {{ snapshotFor(column)?.totalTokens ?? 'N/A' }} tokens</dd></dl><a-empty description="Full result details are unavailable; showing only the comparison snapshot" /></section></template><a-empty v-else :description="column.diff ? 'Task result is missing or unavailable' : 'No result for this stable case/turn key'" /></a-spin></article></div>
      </template>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { PageResult } from '@/api/documents';
import { comparisonConfiguration, comparisonDifferences, downloadAnalytics, getComparison } from '@/api/evaluationAnalytics';
import { getResultDimensions, getTaskSnapshot, getTurnResult, listReviews, listTaskResults, type ReviewRecord, type SnapshotCase, type TurnResult } from '@/api/evaluationTasks';
import type { AggregationDetail, DimensionScore } from '@/utils/evaluationScoring';
import { flattenConfigurationDiff } from '@/utils/evaluationAnalyticsView';
import { controlsForStableTurn, isCurrentDetailRequest, resultRequestKey } from '@/utils/evaluationExperiment';
import { getApiErrorMessage } from '@/utils/http';

type Diff = Record<string, any> & { stableTurnKey: string; caseCode?: string; turnIndex?: number; status?: string; baseline?: Record<string, any>; control?: Record<string, any> };
type Pair = Record<string, any> & { controlTaskId: string; caseDifferences?: Diff[] };
type Column = { taskId: string; name: string; baseline: boolean; diff?: Diff; result?: TurnResult };
type Loaded = { loading: boolean; error?: string; result?: TurnResult; dimensions?: AggregationDetail; reviews?: ReviewRecord[]; caseTurns?: TurnResult[]; caseMeta?: SnapshotCase };
const route = useRoute(), router = useRouter(), id = computed(() => String(route.params.comparisonId));
const comparison = ref<Record<string, any>>(), configuration = ref<Record<string, any>>(), error = ref(''), loading = ref(false), diffLoading = ref(false), caseCode = ref(''), status = ref<string>(), selected = ref<Diff>(), changedOnly = ref(true), controlFilter = ref('ALL');
const diffs = reactive<PageResult<Diff>>({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const detailState = reactive<Record<string, Loaded>>({});
const detailCache = new Map<string, Omit<Loaded, 'loading'>>();
const taskSnapshotCache = new Map<string, SnapshotCase[]>();
let detailRequestVersion = 0;
const statuses = ['STABLE_PASS', 'IMPROVED', 'REGRESSED', 'STABLE_FAIL', 'ERROR_RECOVERED', 'NEW_ERROR', 'REVIEW_REQUIRED', 'NOT_COMPARABLE', 'ADDED', 'REMOVED', 'CHANGED', 'STABLE_ERROR'];
const snapshot = computed(() => comparison.value?.snapshot as Record<string, any> || {});
const pairs = computed<Pair[]>(() => Array.isArray(snapshot.value.pairs) ? snapshot.value.pairs : []);
const gate = computed(() => snapshot.value.gate as Record<string, any> || {});
const taskMetadata = computed<Record<string, Record<string, any>>>(() => {
  const result: Record<string, Record<string, any>> = {};
  if (snapshot.value.baseline?.taskId) result[String(snapshot.value.baseline.taskId)] = snapshot.value.baseline;
  for (const item of Array.isArray(snapshot.value.controls) ? snapshot.value.controls : []) if (item?.taskId) result[String(item.taskId)] = item;
  return result;
});
const taskName = (taskId: string) => String(taskMetadata.value[taskId]?.name || 'Task name unavailable');
const differenceRows = computed(() => diffs.items.map((row, index) => ({ ...row, rowKey: `${row.stableTurnKey}:${row.controlTaskId || index}` })));
const configRows = computed(() => flattenConfigurationDiff(configuration.value?.baseline, configuration.value?.controls || []).filter(row => !changedOnly.value || row.changed).map(row => ({ key: row.path, baseline: row.baseline, controls: row.controlValues.join(' · '), changed: row.changed })));
const diffPagination = computed(() => ({ current: diffs.page + 1, pageSize: diffs.size, total: diffs.totalElements, showSizeChanger: true }));
const drawerOpen = computed({ get: () => !!selected.value, set: (value: boolean) => { if (!value) { selected.value = undefined; controlFilter.value = 'ALL'; detailRequestVersion++; } } });
const selectedColumns = computed(() => {
  if (!selected.value) return [];
  const key = selected.value.stableTurnKey;
  const baselineId = String(snapshot.value.baseline?.taskId || pairs.value[0]?.baselineTaskId || '');
  const baselineDiff = selected.value;
  const resultFor = (taskId: string, diff?: Diff) => {
    const expectedId = diff?.[taskId === baselineId ? 'baseline' : 'control']?.turnResultId;
    const loaded = detailState[taskId]?.result;
    return expectedId && loaded?.turnResultId === expectedId ? loaded : undefined;
  };
  const result: Column[] = [{ taskId: baselineId, name: taskName(baselineId), baseline: true, diff: baselineDiff, result: resultFor(baselineId, baselineDiff) }];
  for (const item of controlsForStableTurn(key, pairs.value, Array.isArray(snapshot.value.controls) ? snapshot.value.controls : [])) result.push({ taskId: item.taskId, name: item.name, baseline: false, diff: item.difference, result: resultFor(item.taskId, item.difference) });
  return result;
});
const controlColumns = computed(() => selectedColumns.value.filter(item => !item.baseline));
const visibleColumns = computed(() => controlFilter.value === 'ALL' ? selectedColumns.value : selectedColumns.value.filter(item => item.baseline || item.taskId === controlFilter.value));
const sourceKinds = [{ key: 'retrievedSources', label: 'Retrieved Sources' }, { key: 'contextSources', label: 'Answer Context Sources' }, { key: 'citedSources', label: 'Cited Sources' }, { key: 'expectedSources', label: 'Expected Sources' }];

async function loadDifferences(page = 0) {
  diffLoading.value = true;
  try {
    const response = await comparisonDifferences(id.value, { page, size: diffs.size, caseCode: caseCode.value || undefined, status: status.value });
    Object.assign(diffs, response);
  } catch (cause) { error.value = getApiErrorMessage(cause, 'Case differences could not be loaded.'); }
  finally { diffLoading.value = false; }
}
async function load() {
  loading.value = true; error.value = '';
  try { [comparison.value, configuration.value] = await Promise.all([getComparison(id.value), comparisonConfiguration(id.value)]); await loadDifferences(); }
  catch (cause) { error.value = getApiErrorMessage(cause, 'Experiment could not be loaded.'); }
  finally { loading.value = false; }
}
function openDetails(row: Diff) { selected.value = row; controlFilter.value = 'ALL'; }
async function loadSelectedDetails() {
  if (!selected.value) return;
  const requestVersion = ++detailRequestVersion;
  for (const column of selectedColumns.value) delete detailState[column.taskId];
  for (const column of selectedColumns.value) {
    const summary = column.diff?.[column.baseline ? 'baseline' : 'control'];
    const key = summary?.turnResultId ? resultRequestKey(column.taskId, String(summary.turnResultId)) : undefined;
    if (key && detailCache.has(key)) detailState[column.taskId] = { loading: false, ...detailCache.get(key) };
  }
  const columns = selectedColumns.value.filter(item => item.taskId && item.diff?.[item.baseline ? 'baseline' : 'control']?.turnResultId);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(3, columns.length) }, async () => {
    while (cursor < columns.length) {
      if (!isCurrentDetailRequest(requestVersion, detailRequestVersion)) return;
      const column = columns[cursor++];
      const summary = column.diff?.[column.baseline ? 'baseline' : 'control'];
      if (!summary?.turnResultId) continue;
      const resultId = String(summary.turnResultId);
      const key = resultRequestKey(column.taskId, resultId);
      const cached = detailCache.get(key);
      if (cached) { detailState[column.taskId] = { loading: false, ...cached }; continue; }
      detailState[column.taskId] = { loading: true };
      const caseCode = String(column.diff?.caseCode || selected.value?.caseCode || '');
      const [result, dimensions, reviews, turns, snapshot] = await Promise.allSettled([getTurnResult(column.taskId, resultId), getResultDimensions(column.taskId, resultId), listReviews(column.taskId, resultId), listTaskResults(column.taskId, { page: 0, size: 100, caseCode }), taskSnapshotCache.has(column.taskId) ? Promise.resolve({ cases: taskSnapshotCache.get(column.taskId) }) : getTaskSnapshot(column.taskId)]);
      if (!isCurrentDetailRequest(requestVersion, detailRequestVersion)) return;
      const record: Omit<Loaded, 'loading'> = {};
      if (result.status === 'fulfilled') record.result = result.value;
      if (dimensions.status === 'fulfilled') record.dimensions = dimensions.value;
      if (reviews.status === 'fulfilled') record.reviews = reviews.value;
      if (turns.status === 'fulfilled') record.caseTurns = turns.value.items;
      if (snapshot.status === 'fulfilled') {
        const cases = snapshot.value.cases || [];
        taskSnapshotCache.set(column.taskId, cases);
        record.caseMeta = cases.find(item => item.caseCode === caseCode);
      }
      const failures = [result, dimensions, reviews, turns, snapshot].filter(item => item.status === 'rejected').length;
      if (failures) record.error = result.status === 'rejected' ? getApiErrorMessage(result.reason, 'Task result details could not be loaded.') : `${failures} detail request(s) were unavailable; the comparison snapshot is still shown where available.`;
      detailCache.set(key, record);
      detailState[column.taskId] = { loading: false, ...record };
    }
  });
  await Promise.all(workers);
}
function dimensionRows(column: Column): DimensionScore[] {
  const state = detailState[column.taskId];
  if (state?.dimensions?.dimensions) return state.dimensions.dimensions;
  const aggregation = state?.result?.traceSummary?.evaluationAggregation as AggregationDetail | undefined;
  return aggregation?.dimensions || [];
}
function snapshotFor(column: Column): Record<string, any> | undefined {
  return column.diff?.[column.baseline ? 'baseline' : 'control'];
}
function aggregationValue(result: TurnResult, key: string) {
  const aggregation = result.traceSummary?.evaluationAggregation;
  return aggregation && typeof aggregation === 'object' && key in aggregation ? (aggregation as Record<string, unknown>)[key] ?? 'N/A' : 'N/A';
}
function sourceList(result: TurnResult, key: string): unknown[] | undefined {
  const map: Record<string, unknown> = { retrievedSources: result.actualRetrievedSources, contextSources: result.actualContextSources, citedSources: result.actualCitedSources, expectedSources: result.expectedTurn?.expectedSources };
  return Array.isArray(map[key]) ? map[key] as unknown[] : undefined;
}
function openTaskResult(taskId: string, resultId: string) { void router.push({ name: 'evaluation-result-detail', params: { taskId, resultId } }); }
function pretty(value: unknown) { return value === null || value === undefined ? 'N/A' : typeof value === 'string' ? value : JSON.stringify(value, null, 2); }
function changePage(page: { current?: number; pageSize?: number }) { if (page.pageSize) diffs.size = page.pageSize; void loadDifferences((page.current || 1) - 1); }
function pct(value: unknown) { return typeof value === 'number' ? `${(value * 100).toFixed(1)}%` : 'N/A'; }
function metric(pair: Record<string, any>, key: string) { const value = pair.taskMetrics?.[key]; return !value || ['NOT_COMPARABLE', 'NOT_APPLICABLE'].includes(value.status) ? value?.status || 'N/A' : `${value.absoluteChange ?? 'N/A'} (base ${value.baseline ?? 'N/A'} → control ${value.control ?? 'N/A'})`; }
function date(value: unknown) { return value ? new Date(String(value)).toLocaleString() : 'N/A'; }
function gateColor(value: unknown) { return value === 'PASSED' ? 'green' : value === 'FAILED' ? 'red' : 'orange'; }
function statusColor(value: unknown) { return ['IMPROVED', 'ERROR_RECOVERED', 'STABLE_PASS'].includes(String(value)) ? 'green' : ['REGRESSED', 'NEW_ERROR'].includes(String(value)) ? 'red' : 'default'; }
async function download(format: 'json' | 'xlsx') { try { const response = await downloadAnalytics(`/api/evaluation-analytics/comparisons/${encodeURIComponent(id.value)}/export`, format); const url = URL.createObjectURL(new Blob([response.data])); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `comparison-${id.value}.${format}`; anchor.click(); URL.revokeObjectURL(url); } catch (cause) { error.value = getApiErrorMessage(cause, 'Export failed.'); } }
watch(() => selected.value?.stableTurnKey, () => { if (selected.value) void loadSelectedDetails(); }, { flush: 'sync' });
onMounted(() => void load());
</script>

<style scoped>
.section{margin-bottom:18px}.filters{margin-bottom:16px}.subtext{color:#888;font-size:12px}.drawer-toolbar{margin-bottom:16px}.comparison-strip{display:flex;gap:16px;overflow:auto;padding-bottom:12px;align-items:stretch}.result-column{flex:0 0 min(440px,80vw);border:1px solid #e8e8e8;border-radius:8px;padding:14px;min-width:320px}.result-column header{position:sticky;top:0;background:#fff;z-index:1;padding-bottom:8px;border-bottom:1px solid #eee}.result-column header h3{margin:8px 0 2px}.result-column header small{display:block;overflow-wrap:anywhere;color:#888}.result-column section{border-bottom:1px solid #eee;padding:12px 0}.result-column h4{margin:0 0 10px}.result-column dl{display:grid;grid-template-columns:128px minmax(0,1fr);gap:6px 10px;margin:0}.result-column dt{color:#777}.result-column dd{margin:0;min-width:0;overflow-wrap:anywhere}.long-text{white-space:pre-wrap;max-height:260px;overflow:auto}.result-column pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;margin:0}
</style>
