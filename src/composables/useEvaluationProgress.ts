import { onBeforeUnmount, ref } from 'vue';
import { getTaskProgress, type TaskProgress } from '@/api/evaluationTasks';
import { activeTaskStatuses, createProgressPoller } from '@/utils/evaluationTask';
import { getApiErrorMessage } from '@/utils/http';
import axios from 'axios';

export function useEvaluationProgress(onUpdate?: (value: TaskProgress) => void) {
  const progress = ref<TaskProgress>();
  const error = ref('');
  const polling = ref(false);
  const poller = createProgressPoller(getTaskProgress, value => { progress.value = value; error.value = ''; polling.value = activeTaskStatuses.has(value.status); onUpdate?.(value); }, cause => { error.value = getApiErrorMessage(cause, 'Task progress could not be refreshed.'); if (axios.isAxiosError(cause) && [401, 403, 404].includes(cause.response?.status ?? 0)) { polling.value = false; return false; } });
  const stop = () => { poller.stop(); polling.value = false; };
  const start = (id: string) => { error.value = ''; progress.value = undefined; polling.value = true; poller.start(id); };
  onBeforeUnmount(stop);
  return { progress, error, polling, start, stop, refresh: poller.refresh };
}
