<template>
  <div class="page-heading"><div><h1>Evaluation policies</h1><p>Configure how task results are evaluated.</p></div><a-space><a-button @click="showTemplates">Templates</a-button><a-button type="primary" @click="router.push({ name: 'evaluation-policy-new' })">New policy</a-button></a-space></div>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <a-card :bordered="false" class="query-card"><a-form layout="inline" class="evaluation-filters" @submit.prevent="load(0)"><a-form-item label="Policy"><a-input v-model:value="query" allow-clear placeholder="Search by name" style="width:230px" /></a-form-item><a-form-item label="Status"><a-select v-model:value="status" allow-clear placeholder="All statuses" style="width:170px"><a-select-option value="DRAFT">DRAFT</a-select-option><a-select-option value="ACTIVE">ACTIVE</a-select-option><a-select-option value="ARCHIVED">ARCHIVED</a-select-option></a-select></a-form-item><a-form-item><a-space><a-button type="primary" html-type="submit">Search</a-button><a-button @click="reset">Reset</a-button></a-space></a-form-item></a-form></a-card>
  <a-card :bordered="false"><template #title>Policies <span class="model-subtext">({{ page.totalElements }})</span></template><template #extra><a-button :loading="loading" @click="load(page.page)">Refresh</a-button></template>
    <a-table row-key="id" :loading="loading" :data-source="page.items" :pagination="pagination" :scroll="{ x: 1050 }" @change="changePage">
      <a-table-column title="Policy" key="name"><template #default="{ record }"><a-button type="link" class="table-link" @click="open(record.id)">{{ record.name }}</a-button><div class="model-subtext">{{ record.code }}</div></template></a-table-column>
      <a-table-column title="Status" data-index="status" width="110" /><a-table-column title="Revision" data-index="revision" width="85" /><a-table-column title="Aggregation" data-index="aggregationMode" width="180" />
      <a-table-column title="Dimensions" key="dimensions" width="105"><template #default="{ record }">{{ record.dimensions.length }}</template></a-table-column>
      <a-table-column title="Pass threshold" key="threshold" width="125"><template #default="{ record }">{{ record.overallPassThreshold == null ? 'N/A' : record.overallPassThreshold }}</template></a-table-column>
      <a-table-column title="Updated" key="updated" width="175"><template #default="{ record }">{{ new Date(record.updatedAt).toLocaleString() }}</template></a-table-column>
      <a-table-column title="Actions" key="actions" width="230"><template #default="{ record }"><a-space><a-button v-if="record.status === 'DRAFT'" type="link" size="small" @click="router.push({ name: 'evaluation-policy-edit', params: { policyId: record.id } })">Edit</a-button><a-button type="link" size="small" @click="copy(record)">Copy</a-button><a-button v-if="record.status !== 'ACTIVE' && record.status !== 'ARCHIVED'" type="link" size="small" @click="changeStatus(record, 'ACTIVE')">Activate</a-button><a-button v-if="record.status !== 'ARCHIVED'" type="link" size="small" @click="changeStatus(record, 'ARCHIVED')">Archive</a-button><a-button v-if="record.status === 'ARCHIVED'" type="link" size="small" @click="changeStatus(record, 'DRAFT')">Restore</a-button><a-button type="link" size="small" danger @click="remove(record)">Delete</a-button></a-space></template></a-table-column>
      <template #emptyText><a-empty description="No policies match the current filters." /></template>
    </a-table>
  </a-card>
  <a-modal v-model:open="templatesOpen" title="Policy templates" width="850px" :footer="null"><a-alert v-if="templateError" type="error" show-icon :message="templateError" class="page-alert" /><a-spin :spinning="templatesLoading"><a-row :gutter="16"><a-col v-for="template in templates" :key="template.code" :xs="24" :md="12"><a-card :title="template.name" class="template-card"><p>{{ template.description }}</p><p class="model-subtext">{{ template.code }} · {{ template.aggregationMode }}</p><p>{{ template.dimensions.map(item => item.dimensionCode).join(', ') }}</p><a-tag :color="templateExecutable(template) ? 'green' : 'orange'">{{ templateExecutable(template) ? 'Required evaluators available' : 'Draft only: evaluator unavailable' }}</a-tag><div class="template-action"><a-button type="primary" :loading="creatingTemplate === template.code" @click="createFromTemplate(template)">Create draft</a-button></div></a-card></a-col></a-row></a-spin></a-modal>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Modal, message, type TablePaginationConfig } from 'ant-design-vue';
import type { PageResult } from '@/api/documents';
import { copyPolicy, createPolicyFromTemplate, deletePolicy, listDimensionCapabilities, listEvaluatorCapabilities, listPolicies, listPolicyTemplates, setPolicyStatus, type DimensionCapability, type EvaluationPolicy, type EvaluatorCapability, type PolicyTemplate } from '@/api/evaluationPolicies';
import { getApiErrorMessage } from '@/utils/http';
import { isRevisionConflict, templateCapabilitiesAvailable } from '@/utils/evaluationPolicy';

const router = useRouter();
const page = reactive<PageResult<EvaluationPolicy>>({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const query = ref(''); const status = ref<string>(); const loading = ref(false); const error = ref('');
const pagination = computed<TablePaginationConfig>(() => ({ current: page.page + 1, pageSize: page.size, total: page.totalElements, showSizeChanger: true }));
const templatesOpen = ref(false); const templatesLoading = ref(false); const templateError = ref(''); const templates = ref<PolicyTemplate[]>([]); const evaluators = ref<EvaluatorCapability[]>([]); const dimensions = ref<DimensionCapability[]>([]); const creatingTemplate = ref('');
const open = (id: string) => void router.push({ name: 'evaluation-policy-detail', params: { policyId: id } });
function changePage(value: TablePaginationConfig) { void load((value.current || 1) - 1, value.pageSize || page.size); }
function reset() { query.value = ''; status.value = undefined; void load(0); }
async function load(index = 0, size = page.size) { loading.value = true; error.value = ''; try { Object.assign(page, await listPolicies({ page: index, size, query: query.value.trim() || undefined, status: status.value })); } catch (cause) { error.value = getApiErrorMessage(cause, 'Policies could not be loaded.'); } finally { loading.value = false; } }
function copy(item: EvaluationPolicy) { Modal.confirm({ title: `Copy ${item.name}?`, onOk: async () => { try { const created = await copyPolicy(item.id, `${item.name} copy`); message.success('Policy copied.'); open(created.id); } catch (cause) { error.value = getApiErrorMessage(cause, 'Policy could not be copied.'); } } }); }
function changeStatus(item: EvaluationPolicy, next: string) { Modal.confirm({ title: `${next} ${item.name}?`, onOk: async () => { try { await setPolicyStatus(item.id, next, item.revision); message.success('Policy status updated.'); await load(page.page); } catch (cause) { error.value = isRevisionConflict(cause) ? 'This policy changed. Refresh the list before trying again.' : getApiErrorMessage(cause, 'Status could not be updated.'); } } }); }
function remove(item: EvaluationPolicy) { Modal.confirm({ title: `Delete ${item.name}?`, okType: 'danger', onOk: async () => { try { await deletePolicy(item.id); message.success('Policy deleted.'); await load(page.page); } catch (cause) { error.value = getApiErrorMessage(cause, 'Policy could not be deleted. It may have associated tasks.'); } } }); }
async function showTemplates() { templatesOpen.value = true; templatesLoading.value = true; templateError.value = ''; try { [templates.value, evaluators.value, dimensions.value] = await Promise.all([listPolicyTemplates(), listEvaluatorCapabilities(), listDimensionCapabilities()]); } catch (cause) { templateError.value = getApiErrorMessage(cause, 'Templates could not be loaded.'); } finally { templatesLoading.value = false; } }
function templateExecutable(template: PolicyTemplate) { return templateCapabilitiesAvailable(template, dimensions.value, evaluators.value); }
async function createFromTemplate(template: PolicyTemplate) { creatingTemplate.value = template.code; templateError.value = ''; try { const created = await createPolicyFromTemplate(template.code, template.name); templatesOpen.value = false; open(created.id); } catch (cause) { templateError.value = getApiErrorMessage(cause, 'Policy could not be created from the template.'); } finally { creatingTemplate.value = ''; } }
onMounted(() => { void load(); });
</script>

<style scoped>.template-card { margin-bottom: 16px; }.template-action { margin-top: 14px; }</style>
