<template>
  <div class="page-heading"><div><h1>{{ pageTitle }}</h1><p>{{ pageDescription }}</p></div><a-button :loading="loading" @click="load">Refresh</a-button></div>
  <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert" />
  <section v-if="section === 'institutions'">
      <a-card :bordered="false"><a-button type="primary" @click="openDepartment()">Add institution</a-button><a-table row-key="departmentId" :data-source="departments" :loading="loading" :pagination="false" style="margin-top:16px"><a-table-column title="Name" data-index="name"/><a-table-column title="Status" data-index="status"/><a-table-column title="Actions"><template #default="{record}"><a-button type="link" @click="openDepartment(record)">Edit</a-button><a-button type="link" danger :loading="deletingId === record.departmentId" :disabled="!!deletingId && deletingId !== record.departmentId" @click="deleteDepartment(record)">Delete</a-button></template></a-table-column></a-table></a-card>
  </section>
  <section v-if="section === 'users'">
      <a-card :bordered="false"><a-button type="primary" @click="openUser()">Add user</a-button><a-table row-key="userId" :data-source="users" :loading="loading" :scroll="{x:900}" style="margin-top:16px"><a-table-column title="Username" data-index="username"/><a-table-column title="Display name" data-index="displayName"/><a-table-column title="Role" data-index="role"/><a-table-column title="Institution"><template #default="{record}">{{ departmentName(record.departmentId) }}</template></a-table-column><a-table-column title="Status" data-index="status"/><a-table-column title="Actions" :width="300"><template #default="{record}"><a-space><a-button type="link" @click="openUser(record)">Edit</a-button><a-button type="link" @click="openPassword(record)">Reset password</a-button><a-button type="link" danger @click="toggleUser(record)">{{ record.status === 'ACTIVE' ? 'Disable' : 'Enable' }}</a-button></a-space></template></a-table-column></a-table></a-card>
  </section>
  <section v-if="section === 'bases'">
      <a-card :bordered="false"><a-button type="primary" @click="openBase()">Add knowledge base</a-button><a-table row-key="knowledgeBaseId" :data-source="bases" :loading="loading" :scroll="{x:850}" style="margin-top:16px"><a-table-column title="Name" data-index="name"/><a-table-column title="Description" data-index="description"/><a-table-column title="Company readable"><template #default="{record}">{{ record.companyReadable ? 'Yes' : 'No' }}</template></a-table-column><a-table-column title="Status"><template #default="{record}"><a-tag :color="record.legacyReviewRequired ? 'orange' : 'green'">{{ record.legacyReviewRequired ? 'Review required' : 'Active' }}</a-tag></template></a-table-column><a-table-column title="Policy"><template #default="{record}">{{ record.readDepartmentIds.length }} read · {{ record.maintainDepartmentIds.length }} maintain</template></a-table-column><a-table-column title="Actions"><template #default="{record}"><a-button type="link" @click="openBase(record)">Edit</a-button><a-button v-if="record.knowledgeBaseId !== DEFAULT_KNOWLEDGE_BASE_ID" type="link" danger :loading="deletingId === record.knowledgeBaseId" :disabled="!!deletingId && deletingId !== record.knowledgeBaseId" @click="deleteBase(record)">Delete</a-button></template></a-table-column></a-table></a-card>
  </section>
  <a-modal v-model:open="modal" :title="modalTitle" :confirm-loading="saving" :closable="false" :mask-closable="false" :footer="null">
    <a-alert v-if="modalError" type="error" :message="modalError" show-icon style="margin-bottom:16px" />
    <a-form layout="vertical">
      <template v-if="mode==='department'"><a-form-item label="Name" required><a-input v-model:value="form.name" :maxlength="120"/></a-form-item><a-form-item v-if="selectedDepartment" label="Status"><a-select v-model:value="form.status"><a-select-option value="ACTIVE">Active</a-select-option><a-select-option value="DISABLED">Disabled</a-select-option></a-select></a-form-item></template>
      <template v-if="mode==='user'"><a-form-item v-if="!selectedUser" label="Username" required><a-input v-model:value="form.username" :maxlength="64"/></a-form-item><a-form-item label="Display name" required><a-input v-model:value="form.displayName" :maxlength="128"/></a-form-item><a-form-item v-if="!selectedUser" label="Password" required><a-input-password v-model:value="form.password"/></a-form-item><a-form-item label="Role"><a-select v-model:value="form.role"><a-select-option value="USER">User</a-select-option><a-select-option value="ADMIN">Administrator</a-select-option></a-select></a-form-item><a-form-item label="Institution"><a-select v-model:value="form.departmentId" allow-clear placeholder="Unassigned"><a-select-option v-for="d in activeDepartments" :key="d.departmentId" :value="d.departmentId">{{ d.name }}</a-select-option></a-select></a-form-item></template>
      <template v-if="mode==='assignment'"><a-form-item label="Institution"><a-select v-model:value="form.departmentId" allow-clear placeholder="Unassigned"><a-select-option v-for="d in activeDepartments" :key="d.departmentId" :value="d.departmentId">{{ d.name }}</a-select-option></a-select></a-form-item></template>
      <template v-if="mode==='password'"><a-form-item label="New password (at least 6 characters)" required><a-input-password v-model:value="form.password"/></a-form-item></template>
      <template v-if="mode==='base'">
        <a-alert v-if="form.legacyReviewRequired" type="warning" show-icon message="Reading and uploading are blocked while review is required." style="margin-bottom:16px"/>
        <a-form-item label="Name" required><a-input v-model:value="form.name" :maxlength="120"/></a-form-item>
        <a-form-item label="Description"><a-textarea v-model:value="form.description" :maxlength="1000" :rows="3"/></a-form-item>
        <a-form-item label="Status" extra="Review required blocks reading and uploading, even for granted institutions."><a-select v-model:value="form.legacyReviewRequired"><a-select-option :value="false">Active</a-select-option><a-select-option :value="true">Review required</a-select-option></a-select></a-form-item>
        <a-form-item label="Readable by all active users"><a-switch v-model:checked="form.companyReadable"/></a-form-item>
        <a-form-item label="Read institutions"><a-select v-model:value="form.readDepartmentIds" mode="multiple" placeholder="None"><a-select-option v-for="d in activeDepartments" :key="d.departmentId" :value="d.departmentId">{{ d.name }}</a-select-option></a-select></a-form-item>
        <a-form-item label="Maintain institutions" extra="Your active institution is selected by default when creating a knowledge base. Maintain also grants read access."><a-select v-model:value="form.maintainDepartmentIds" mode="multiple" placeholder="None"><a-select-option v-for="d in activeDepartments" :key="d.departmentId" :value="d.departmentId">{{ d.name }}</a-select-option></a-select></a-form-item>
      </template>
    </a-form>
    <a-space><a-button :disabled="saving" @click="requestCloseModal">Cancel</a-button><a-button type="primary" :loading="saving" @click="save">Save</a-button></a-space>
  </a-modal>
</template>
<script setup lang="ts">
import axios from 'axios';
import { computed, onMounted, reactive, ref } from 'vue';
import { Modal, message } from 'ant-design-vue';
import * as api from '@/api/organization';
import type { Department, KnowledgeBase, ManagedUser, Role, Status } from '@/api/organization';
import { getApiErrorMessage } from '@/utils/http';
import { useAuthStore } from '@/stores/auth';
import { useTabDirty } from '@/navigation/useTabDirty';
const { section } = defineProps<{ section: 'institutions' | 'users' | 'bases' }>();
const auth = useAuthStore();
const pageTitle = computed(() => ({ institutions: 'Institutions', users: 'Users', bases: 'Knowledge bases' })[section]);
const pageDescription = computed(() => ({ institutions: 'Manage institution names and status.', users: 'Manage user accounts and select each user’s institution.', bases: 'Manage knowledge bases and access permissions.' })[section]);
const loading=ref(false), saving=ref(false), error=ref(''), modalError=ref(''), modal=ref(false), deletingId=ref('');
const departments=ref<Department[]>([]), users=ref<ManagedUser[]>([]), bases=ref<KnowledgeBase[]>([]);
const DEFAULT_KNOWLEDGE_BASE_ID = "00000000-0000-0000-0000-000000000000";
const activeDepartments=computed(()=>departments.value.filter(d=>d.status==='ACTIVE'));
const mode=ref<'department'|'user'|'assignment'|'password'|'base'>('department');
const selectedDepartment=ref<Department|null>(null), selectedUser=ref<ManagedUser|null>(null), selectedBase=ref<KnowledgeBase|null>(null);
const form=reactive({name:'',status:'ACTIVE' as Status,username:'',displayName:'',password:'',role:'USER' as Role,departmentId:null as string|null,description:'',companyReadable:false,legacyReviewRequired:false,readDepartmentIds:[] as string[],maintainDepartmentIds:[] as string[]});
const modalBaseline=ref('');
useTabDirty(computed(()=>modal.value&&JSON.stringify(form)!==modalBaseline.value));
const modalTitle=computed(()=>({department:selectedDepartment.value?'Edit institution':'Add institution',user:selectedUser.value?'Edit user':'Add user',assignment:`Select institution for ${selectedUser.value?.username}`,password:`Reset password for ${selectedUser.value?.username}`,base:selectedBase.value?'Edit knowledge base':'Add knowledge base'})[mode.value]);
const departmentName=(id:string|null)=>departments.value.find(d=>d.departmentId===id)?.name || (id?'Unknown institution':'Unassigned');
async function load(){loading.value=true;error.value='';try{if(section==='institutions')departments.value=await api.listDepartments();else if(section==='users')[departments.value,users.value]=await Promise.all([api.listDepartments(),api.listUsers()]);else [departments.value,bases.value]=await Promise.all([api.listDepartments(),api.listKnowledgeBases()]);}catch(e){error.value=getApiErrorMessage(e);}finally{loading.value=false;}}
function reset(){Object.assign(form,{name:'',status:'ACTIVE',username:'',displayName:'',password:'',role:'USER',departmentId:null,description:'',companyReadable:false,legacyReviewRequired:false,readDepartmentIds:[],maintainDepartmentIds:[]});modalError.value='';selectedDepartment.value=null;selectedUser.value=null;selectedBase.value=null;}
function openDepartment(d?:Department){reset();mode.value='department';selectedDepartment.value=d||null;if(d)Object.assign(form,{name:d.name,status:d.status});modalBaseline.value=JSON.stringify(form);modal.value=true;}
function openUser(u?:ManagedUser){reset();mode.value='user';selectedUser.value=u||null;if(u)Object.assign(form,{displayName:u.displayName,role:u.role,departmentId:u.departmentId});modalBaseline.value=JSON.stringify(form);modal.value=true;}
function openAssignment(u:ManagedUser){reset();mode.value='assignment';selectedUser.value=u;form.departmentId=u.departmentId;modalBaseline.value=JSON.stringify(form);modal.value=true;}
function openPassword(u:ManagedUser){reset();mode.value='password';selectedUser.value=u;modalBaseline.value=JSON.stringify(form);modal.value=true;}
function openBase(b?:KnowledgeBase){reset();mode.value='base';selectedBase.value=b||null;if(b)Object.assign(form,{name:b.name,description:b.description,companyReadable:b.companyReadable,legacyReviewRequired:b.legacyReviewRequired,readDepartmentIds:[...b.readDepartmentIds],maintainDepartmentIds:[...b.maintainDepartmentIds]});else if(auth.user?.departmentId && activeDepartments.value.some(d=>d.departmentId===auth.user?.departmentId))form.maintainDepartmentIds=[auth.user.departmentId];modalBaseline.value=JSON.stringify(form);modal.value=true;}
function requestCloseModal(){if(JSON.stringify(form)!==modalBaseline.value&&!window.confirm('Discard unsaved changes?'))return;modal.value=false;}
async function save(){const name=form.name.trim(), displayName=form.displayName.trim();if((mode.value==='department'||mode.value==='base')&&!name)return message.warning('Name is required.');if(mode.value==='user'){if(!displayName)return message.warning('Display name is required.');if(!selectedUser.value&&!/^[A-Za-z0-9._-]{3,64}$/.test(form.username))return message.warning('Username must be 3–64 letters, digits, dots, underscores, or hyphens.');}if((mode.value==='password'||mode.value==='user'&&!selectedUser.value)&& (form.password.length<6))return message.warning('Password must be at least 6 characters.');saving.value=true;modalError.value='';try{switch(mode.value){case'department':if(selectedDepartment.value)await api.updateDepartment(selectedDepartment.value.departmentId,name,form.status);else await api.createDepartment(name);break;case'user':if(selectedUser.value){await api.updateUser(selectedUser.value.userId,displayName,form.role);if((form.departmentId||null)!==selectedUser.value.departmentId)await api.assignDepartment(selectedUser.value.userId,form.departmentId||null);}else await api.createUser({username:form.username,displayName,password:form.password,role:form.role,departmentId:form.departmentId||null});break;case'assignment':await api.assignDepartment(selectedUser.value!.userId,form.departmentId||null);break;case'password':await api.resetUserPassword(selectedUser.value!.userId,form.password);break;case'base':{const body:api.KnowledgeBaseInput={name,description:form.description,companyReadable:form.companyReadable,legacyReviewRequired:form.legacyReviewRequired,readDepartmentIds:form.readDepartmentIds,maintainDepartmentIds:form.maintainDepartmentIds};if(selectedBase.value)await api.updateKnowledgeBase(selectedBase.value.knowledgeBaseId,body);else await api.createKnowledgeBase(body);break;}}modal.value=false;message.success('Saved.');await load();}catch(e){modalError.value=getApiErrorMessage(e);}finally{saving.value=false;}}
function deleteDepartment(department: Department) {
  if (deletingId.value) return;
  Modal.confirm({
    title: `Delete ${department.name}?`,
    content: 'Users and knowledge base authorization grants must be unassigned first. This permanently deletes the department.',
    okText: 'Delete', okType: 'danger',
    onOk: async () => {
      deletingId.value = department.departmentId;
      error.value = '';
      try {
        await api.deleteDepartment(department.departmentId);
        await load();
        message.success('Institution deleted.');
      } catch (e) {
        const status = axios.isAxiosError(e) ? e.response?.status : undefined;
        if (status === 404) {
          await load();
          message.info('The institution was already removed. The list has been refreshed.');
        } else if (status === 409) {
          error.value = getApiErrorMessage(e, 'Reassign users and remove knowledge base grants before deleting this institution.');
          Modal.warning({ title: 'Institution still has assignments', content: error.value, okText: 'Got it' });
        } else {
          error.value = getApiErrorMessage(e, 'The institution could not be deleted.');
        }
      } finally {
        deletingId.value = '';
      }
    },
  });
}
function deleteBase(base: KnowledgeBase) {
  if (base.knowledgeBaseId === DEFAULT_KNOWLEDGE_BASE_ID || deletingId.value) return;
  Modal.confirm({
    title: `Delete ${base.name}?`,
    content: 'This permanently deletes the knowledge base and its institution grants. Move or delete its documents first.',
    okText: 'Delete', okType: 'danger',
    onOk: async () => {
      deletingId.value = base.knowledgeBaseId;
      error.value = '';
      try {
        await api.deleteKnowledgeBase(base.knowledgeBaseId);
        await load();
        message.success('Knowledge base deleted.');
      } catch (e) {
        const status = axios.isAxiosError(e) ? e.response?.status : undefined;
        if (status === 404) {
          await load();
          message.info('The knowledge base was already removed. The list has been refreshed.');
        } else if (status === 409) {
          error.value = getApiErrorMessage(e, 'Move or delete the bound documents before deleting this knowledge base.');
          Modal.warning({
            title: 'Knowledge base still has bound documents',
            content: error.value,
            okText: 'Got it',
          });
        } else {
          error.value = getApiErrorMessage(e, 'The knowledge base could not be deleted.');
        }
      } finally {
        deletingId.value = '';
      }
    },
  });
}
function toggleUser(u:ManagedUser){const status=u.status==='ACTIVE'?'DISABLED':'ACTIVE';Modal.confirm({title:`${status==='DISABLED'?'Disable':'Enable'} ${u.username}?`,onOk:async()=>{try{await api.updateUserStatus(u.userId,status);await load();message.success('User status updated.');}catch(e){error.value=getApiErrorMessage(e);}}});}
onMounted(load);
</script>
