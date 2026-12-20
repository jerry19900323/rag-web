import type { ModelProvider, ModelUsageType } from '@/api/modelSettings';

export function usageOptionsFromServer(types: ModelUsageType[]) {
  return types.map(item => ({ value: item.usageType, label: `${item.displayName} (${item.usageType})` }));
}

export function providerSupportsPurpose(provider: ModelProvider | undefined, purpose: string | undefined) {
  return !purpose || !!provider?.supportedPurposes.includes(purpose);
}
