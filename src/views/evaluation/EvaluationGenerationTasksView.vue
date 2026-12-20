<template>
  <div class="page-heading"><div><h1>AI Generation</h1><p>AI-generated evaluation cases are drafts and require human review before publication.</p></div><a-button type="primary" @click="router.push({ name: 'evaluation-generation-create' })">New Generation Task</a-button></div>
  <a-card :bordered="false"><a-space class="generation-filters"><a-select v-model:value="status" allow-clear placeholder="All statuses" style="width:190px" :options="generationStatuses.map(value=>({value,label:value}))" /><a-button type="primary" @click="load(0)">Apply</a-button><a-button @click="load(page.page)">Refresh</a-button></a-space>
    <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
    <a-table row-key="task_id" :loading="loading" :data-source="page.items" :pagination="pagination" :scroll="{x:1400}" @change="changePage">
      <a-table-column title="Task" key="task" fixed="left" width="220"><template #default="{record}"><a-button type="link" @click="open(record)">{{ taskNameOf(record) }}</a-button><div class="model-subtext">{{ stringField(record,'taskId') }}</div></template></a-table-column>
      <a-table-column title="Target dataset" key="dataset" width="190"><template #default="{record}">{{ datasetLabel(record) }}</template></a-table-column>
      <a-table-column title="Source scope" key="scope" width="170"><template #default="{record}">{{ sourceScope(record) }}</template></a-table-column>
      <a-table-column title="Generation model" key="model" width="190"><template #default="{record}">{{ modelName(record) }}</template></a-table-column>
      <a-table-column title="Status" key="status" width="125"><template #default="{record}"><a-tag :color="statusColor(String(record.status))">{{ record.status }}</a-tag></template></a-table-column>
      <a-table-column title="Target / generated" key="counts" width="145"><template #default="{record}">{{ numberField(config(record),'targetCases') ?? 'N/A' }} / {{ numberField(record,'generatedCount') ?? 'N/A' }}</template></a-table-column>
      <a-table-column title="Duplicates / invalid / failed" key="quality" width="190"><template #default="{record}">{{ numberField(record,'duplicateCount') ?? 'N/A' }} / {{ numberField(record,'invalidCount') ?? 'N/A' }} / {{ numberField(record,'failedCount') ?? 'N/A' }}</template></a-table-column>
      <a-table-column title="Created" key="created" width="170"><template #default="{record}">{{ date(field(record,'createdAt')) }}</template></a-table-column>
      <a-table-column title="Elapsed" key="duration" width="120"><template #default="{record}">{{ duration(record) }}</template></a-table-column>
      <a-table-column title="Actions" key="actions" fixed="right" width="260"><template #default="{record}"><a-space wrap><a-button size="small" @click="open(record)">Details</a-button><a-button v-if="generationRunnableStatuses.has(record.status)" size="small" type="primary" @click="start(record)">Start</a-button><a-button v-if="generationCancellableStatuses.has(record.status)" size="small" danger @click="cancel(record)">Cancel</a-button><a-button v-if="record.status==='FAILED'||record.status==='PARTIAL'" size="small" @click="retry(record)">Retry Failed</a-button><a-button size="small" @click="copy(record)">Copy</a-button><a-button size="small" @click="viewDrafts(record)">Drafts</a-button></a-space></template></a-table-column>
    </a-table>
  </a-card>
</template>
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type { TablePaginationConfig } from 'ant-design-vue';
import { Modal, message } from 'ant-design-vue';
import { useRouter } from 'vue-router';
import { cancelGenerationTask, copyGenerationTask, listGenerationTasks, retryGenerationFailures, startGenerationTask, type GenerationTask } from '@/api/evaluationGeneration';
import type { PageResult } from '@/api/documents';
import { listEvaluationDatasets, type EvaluationDataset } from '@/api/evaluation';
import { getApiErrorMessage } from '@/utils/http';
import { field, generationCancellableStatuses, generationRunnableStatuses, generationStatuses, numberField, objectValue, stringField, taskIdOf, taskNameOf } from '@/utils/evaluationGeneration';
const router=useRouter(), loading=ref(false), error=ref(''), status=ref<string>();const datasetNames=ref(new Map<string,string>());
const page=reactive<PageResult<GenerationTask>>({items:[],page:0,size:20,totalElements:0,totalPages:0});
const pagination=computed<TablePaginationConfig>(()=>({current:page.page+1,pageSize:page.size,total:page.totalElements,showSizeChanger:true}));
function date(value:unknown){return typeof value==='string'?new Date(value).toLocaleString():'N/A'}
function duration(task:GenerationTask){const start=field(task,'startedAt'),end=field(task,'finishedAt');return typeof start==='string'&&typeof end==='string'?`${Math.max(0,Math.round((Date.parse(end)-Date.parse(start))/1000))} s`:'N/A'}
function config(task:GenerationTask){return objectValue(field(task,'configJson'))}
function sourceScope(task:GenerationTask){const value=config(task);if(value){const bases=value.knowledgeBaseIds,docs=value.documentIds,ranges=value.chunkRanges;return `${Array.isArray(bases)?bases.length:0} KB · ${Array.isArray(docs)?docs.length:0} docs · ${Array.isArray(ranges)?ranges.length:0} ranges`;}return 'Snapshot available in details'}
function modelName(task:GenerationTask){const model=objectValue(field(task,'modelSnapshotJson'));return model?`${String(model.provider||'N/A')} / ${String(model.modelId||'N/A')}`:'N/A'}
function datasetLabel(task:GenerationTask){const id=stringField(task,'targetDatasetId');return datasetNames.value.get(id)||id}
function statusColor(value:string){return value==='COMPLETED'?'green':value==='FAILED'?'red':value==='PARTIAL'?'orange':value==='CANCELLED'?'default':'blue'}
async function load(index=0,size=page.size){loading.value=true;error.value='';try{Object.assign(page,await listGenerationTasks({page:index,size,...(status.value?{status:status.value}:{})}));}catch(cause){error.value=getApiErrorMessage(cause,'Generation tasks could not be loaded.');}finally{loading.value=false}}
function changePage(value:TablePaginationConfig){void load((value.current||1)-1,value.pageSize||page.size)}
function open(task:GenerationTask){void router.push({name:'evaluation-generation-detail',params:{taskId:taskIdOf(task)}})}
async function act(task:GenerationTask,action:'start'|'cancel'|'retry'){const id=taskIdOf(task);if(!id)return;try{if(action==='start')await startGenerationTask(id);else if(action==='cancel')await cancelGenerationTask(id);else await retryGenerationFailures(id);message.success(action==='start'?'Generation task started.':action==='cancel'?'Cancellation requested.':'Failed batches queued for retry.');await load(page.page);}catch(cause){error.value=getApiErrorMessage(cause,'Generation task operation failed.');}}
function start(task:GenerationTask){Modal.confirm({title:`Start ${taskNameOf(task)}?`,content:'The task will call the configured EVALUATION_GENERATION model using the saved authorized source snapshot.',onOk:()=>act(task,'start')})}
function cancel(task:GenerationTask){Modal.confirm({title:`Cancel ${taskNameOf(task)}?`,content:'Cancellation is cooperative. Drafts already created remain available in the shared Drafts workflow.',onOk:()=>act(task,'cancel')})}
function retry(task:GenerationTask){Modal.confirm({title:'Retry failed batches?',content:'Only failed generation batches are retried. Completed batches and existing drafts are retained.',onOk:()=>act(task,'retry')})}
function copy(task:GenerationTask){const id=taskIdOf(task);if(!id)return;Modal.confirm({title:'Copy generation task configuration?',content:'The backend copies the saved configuration and source scope. Previous generated drafts and results are not copied.',onOk:async()=>{try{const created=await copyGenerationTask(id,{name:`${taskNameOf(task)} copy`,idempotencyKey:crypto.randomUUID()});message.success('Configuration copied. Previous outputs were not copied.');open(created)}catch(cause){error.value=getApiErrorMessage(cause,'Task could not be copied.')}}})}
function viewDrafts(task:GenerationTask){void router.push({name:'evaluation-generation-detail',params:{taskId:taskIdOf(task)},query:{tab:'drafts'}})}
onMounted(async()=>{try{const first=await listEvaluationDatasets({page:0,size:100});const all:EvaluationDataset[]=[...first.items];for(let i=1;i<first.totalPages;i++)all.push(...(await listEvaluationDatasets({page:i,size:100})).items);datasetNames.value=new Map(all.map(item=>[item.id,item.name]));}catch{/* Task access remains available when dataset names cannot be loaded. */}await load()});
</script>
<style scoped>.generation-filters{margin-bottom:16px}.model-subtext{font-size:12px;color:#888}</style>
