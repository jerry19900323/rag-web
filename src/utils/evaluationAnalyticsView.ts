export interface ConfigDifferenceRow { path: string; baseline: string; controlValues: string[]; changed: boolean }
const sensitiveKey = /(api.?key|access.?token|refresh.?token|password|secret|credential|authorization)/i;
const stableArrayKeys = ['id', 'code', 'purpose', 'dimensionCode', 'usageType', 'name'];

export function displayAnalyticsValue(value: unknown): string {
  if (value === null || value === undefined) return 'N/A';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') return value || 'N/A';
  return JSON.stringify(value);
}

export function recordRows(value: unknown, label = 'name') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).map(([key, item]) => ({ key, label: key || label, value: item }));
}

function flatten(value: unknown, prefix: string, result: Map<string, string>) {
  if (prefix.split('.').some(part => sensitiveKey.test(part))) return;
  if (Array.isArray(value)) {
    if (value.every(item => item && typeof item === 'object' && !Array.isArray(item) && stableArrayKeys.some(key => key in (item as object)))) {
      const keyed = value.map(item => {
        const object = item as Record<string, unknown>;
        const key = stableArrayKeys.find(candidate => candidate in object)!;
        return [`${key}=${String(object[key])}`, object] as const;
      });
      for (const [identity, item] of keyed) flatten(item, `${prefix}[${identity}]`, result);
    } else result.set(prefix, JSON.stringify(value));
    return;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (!entries.length) result.set(prefix, '{}');
    for (const [key, item] of entries) flatten(item, prefix ? `${prefix}.${key}` : key, result);
    return;
  }
  result.set(prefix, value === undefined ? '<MISSING>' : value === null ? 'null' : String(value));
}

export function flattenConfigurationDiff(baseline: unknown, controls: unknown[]): ConfigDifferenceRow[] {
  const left = new Map<string, string>(); flatten(baseline, '', left);
  const right = controls.map(control => { const values = new Map<string, string>(); flatten(control, '', values); return values; });
  const paths = [...new Set([...left.keys(), ...right.flatMap(item => [...item.keys()])])].sort();
  return paths.map(path => {
    const base = left.get(path) ?? '<MISSING>';
    const controlValues = right.map(item => item.get(path) ?? '<MISSING>');
    return { path, baseline: base, controlValues, changed: controlValues.some(value => value !== base) };
  });
}
