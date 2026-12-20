import type { EvaluationDraft } from '@/api/evaluationDrafts';

export type DraftBatchAction = 'submit' | 'approve' | 'reject' | 'publish';

export function canRunDraftBatch(items: EvaluationDraft[], action: DraftBatchAction, userId?: number): boolean {
  if (items.length === 0) return false;
  return items.every((item) => {
    if (action === 'submit') return ['DRAFT', 'REJECTED'].includes(item.reviewStatus) && Number(item.createdBy) === userId;
    if (action === 'approve' || action === 'reject') return item.reviewStatus === 'PENDING_REVIEW';
    return item.reviewStatus === 'APPROVED';
  });
}

export function resolveShareOriginUpdate(input: {
  relevant: boolean;
  known: boolean;
  persisted?: boolean;
  desired: boolean;
  unknownChoice: 'UNCHANGED' | boolean;
}): boolean | undefined {
  if (!input.relevant) return undefined;
  if (!input.known) return input.unknownChoice === 'UNCHANGED' ? undefined : input.unknownChoice;
  return input.desired === input.persisted ? undefined : input.desired;
}
