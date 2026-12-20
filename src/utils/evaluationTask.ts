import type { CreateTaskInput, TaskProgress, TaskStatus } from '@/api/evaluationTasks';
import type { PolicyValidation } from '@/api/evaluationPolicies';

export const terminalTaskStatuses: ReadonlySet<TaskStatus> = new Set(['CANCELLED', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED']);
export const activeTaskStatuses: ReadonlySet<TaskStatus> = new Set(['QUEUED', 'RUNNING', 'CANCELLING']);
export function nextProgressDelay(failures: number) { return Math.min(30000, 3000 * 2 ** Math.min(failures, 4)); }
export function percentComplete(done: number, total: number) { return total > 0 ? Math.min(100, Math.max(0, Math.round(done / total * 100))) : 0; }
export function validateTaskDraft(input: { taskName: string; datasetId?: string; caseSelection: 'all' | 'selected'; caseIds: string[]; concurrency: number; maxConcurrency: number; policyId?: string; compatibility?: PolicyValidation; compatibilityError?: string }) {
  if (!input.taskName.trim() || !input.datasetId) return 'Enter a task name and select an active dataset.';
  if (input.caseSelection === 'selected' && !input.caseIds.length) return 'Choose at least one enabled case.';
  if (!Number.isInteger(input.concurrency) || input.concurrency < 1 || input.concurrency > input.maxConcurrency) return `Concurrency must be between 1 and ${input.maxConcurrency}.`;
  if (input.policyId && (!input.compatibility?.valid || input.compatibilityError)) return 'Choose a compatible policy or use legacy rule scoring.';
  return '';
}
export function buildCreateTaskInput(form: CreateTaskInput, caseSelection: 'all' | 'selected'): CreateTaskInput {
  return {
    taskName: form.taskName.trim(), description: form.description.trim(), datasetId: form.datasetId,
    ...(caseSelection === 'selected' ? { caseIds: [...(form.caseIds || [])] } : {}),
    questionMode: form.questionMode,
    ...(form.evidenceProcessingMode ? { evidenceProcessingMode: form.evidenceProcessingMode } : {}),
    concurrency: form.concurrency, scoringMode: form.scoringMode,
    ...(form.evaluationPolicyId ? { evaluationPolicyId: form.evaluationPolicyId } : {}),
  };
}

export function createProgressPoller(
  fetchProgress: (taskId: string) => Promise<TaskProgress>,
  onProgress: (value: TaskProgress) => void,
  onError: (cause: unknown) => boolean | void,
  schedule: (callback: () => void, delay: number) => ReturnType<typeof setTimeout> = setTimeout,
  cancelSchedule: (handle: ReturnType<typeof setTimeout>) => void = clearTimeout,
) {
  let taskId = '';
  let generation = 0;
  let inFlightGeneration = -1;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => { if (timer !== undefined) cancelSchedule(timer); timer = undefined; };
  const stop = () => { generation += 1; taskId = ''; clear(); };
  const poll = async (token = generation) => {
    if (!taskId || token !== generation || inFlightGeneration === token) return;
    inFlightGeneration = token;
    try {
      const value = await fetchProgress(taskId);
      if (token !== generation) return;
      failures = 0;
      onProgress(value);
      if (token !== generation) return;
      if (activeTaskStatuses.has(value.status)) { clear(); timer = schedule(() => { void poll(token); }, nextProgressDelay(0)); }
    } catch (cause) {
      if (token !== generation) return;
      const retry = onError(cause);
      if (retry === false || token !== generation) return;
      failures += 1;
      clear(); timer = schedule(() => { void poll(token); }, nextProgressDelay(failures));
    } finally { if (inFlightGeneration === token) inFlightGeneration = -1; }
  };
  const start = (id: string) => { stop(); taskId = id; failures = 0; void poll(generation); };
  return { start, stop, refresh: () => poll(generation) };
}
