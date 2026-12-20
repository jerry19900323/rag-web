export interface ComparisonDifference extends Record<string, unknown> {
  stableTurnKey: string;
  caseCode?: string;
  turnIndex?: number;
  status?: string;
  baseline?: Record<string, unknown>;
  control?: Record<string, unknown>;
}

export interface ComparisonPair extends Record<string, unknown> {
  baselineTaskId?: string;
  controlTaskId: string;
  caseDifferences?: ComparisonDifference[];
}

export interface ComparisonTaskMeta { taskId: string; name?: string }

export function controlsForStableTurn(
  stableTurnKey: string,
  pairs: ComparisonPair[],
  controls: ComparisonTaskMeta[],
): Array<{ taskId: string; name: string; difference?: ComparisonDifference }> {
  const names = new Map(controls.map(task => [task.taskId, task.name || 'Task name unavailable']));
  return pairs.map(pair => ({
    taskId: pair.controlTaskId,
    name: names.get(pair.controlTaskId) || 'Task name unavailable',
    difference: pair.caseDifferences?.find(item => item.stableTurnKey === stableTurnKey),
  }));
}

export function resultRequestKey(taskId: string, turnResultId: string): string {
  return `${taskId}:${turnResultId}`;
}

export function isCurrentDetailRequest(requestVersion: number, currentVersion: number): boolean {
  return requestVersion === currentVersion;
}
