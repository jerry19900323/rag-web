<template>
  <div class="page-heading"><div><h1>Change password</h1><p>Update the password for your signed-in account.</p></div></div>
  <a-card :bordered="false" style="max-width: 520px">
    <a-alert v-if="error" :message="error" type="error" show-icon class="page-alert" />
    <a-form layout="vertical" :model="form" @finish="submit">
      <a-form-item label="Current password" name="currentPassword" :rules="[{ required: true, whitespace: true, message: 'Enter your current password.' }]">
        <a-input-password v-model:value="form.currentPassword" autocomplete="current-password" />
      </a-form-item>
      <a-form-item label="New password" name="newPassword" extra="At least 6 characters." :rules="[{ required: true, min: 6, message: 'Use at least 6 characters.' }]">
        <a-input-password v-model:value="form.newPassword" autocomplete="new-password" />
      </a-form-item>
      <a-form-item label="Confirm new password" name="confirmPassword" :rules="[{ required: true, validator: validateConfirmation }]">
        <a-input-password v-model:value="form.confirmPassword" autocomplete="new-password" />
      </a-form-item>
      <a-space><a-button type="primary" html-type="submit" :loading="saving">Change password</a-button><a-button @click="router.back()">Cancel</a-button></a-space>
    </a-form>
  </a-card>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { message } from 'ant-design-vue';
import { changePassword } from '@/api/auth';
import { useAuthStore } from '@/stores/auth';
import { getApiErrorMessage } from '@/utils/http';
const router = useRouter();
const auth = useAuthStore();
const form = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' });
const saving = ref(false);
const error = ref('');
function validateConfirmation(_: unknown, value: string) {
  return value === form.newPassword ? Promise.resolve() : Promise.reject(new Error('Passwords do not match.'));
}
async function submit() {
  if (saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    await changePassword(form.currentPassword, form.newPassword);
    auth.clearSession();
    message.success('Password changed. Sign in again.');
    await router.replace({ name: 'login' });
  } catch (cause) {
    error.value = getApiErrorMessage(cause, 'Password could not be changed.');
  } finally {
    saving.value = false;
  }
}
</script>
