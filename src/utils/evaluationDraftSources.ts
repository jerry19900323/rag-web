import type { DraftSourceStatus, RevisionedPublishItem } from '@/api/evaluationDrafts';

export interface PublishDraftRevision { draftId: string; revision: number; targetDatasetId: string }
export const draftSourceStatusLabels: Record<DraftSourceStatus, string> = {
  VALID: 'Valid', NO_ACCESS: 'Access Denied', DOCUMENT_DELETED: 'Document Unavailable',
  SCOPE_CONFLICT: 'Outside Dataset Scope', VERSION_INVALID: 'Invalid Version',
  CHUNK_NOT_FOUND: 'Chunk Not Found', CHUNK_REQUIRED: 'Chunk Required', UNVERIFIABLE: 'Unable to Verify',
};

export function previewSourceLocator(zeroBasedTurnIndex: number, zeroBasedSourceIndex: number) {
  if (!Number.isInteger(zeroBasedTurnIndex) || zeroBasedTurnIndex < 0 || !Number.isInteger(zeroBasedSourceIndex) || zeroBasedSourceIndex < 0) throw new Error('Source locator indexes must be non-negative integers.');
  return { turnIndex: zeroBasedTurnIndex + 1, sourceIndex: zeroBasedSourceIndex };
}

export function canPreviewSavedSource(currentSignature: string, savedSignature: string): boolean {
  return currentSignature === savedSignature;
}

export function buildRevisionedPublishRequest(rows: PublishDraftRevision[], revisions: Record<string, number>) {
  if (!rows.length || new Set(rows.map(row => row.draftId)).size !== rows.length) throw new Error('Publish items must be non-empty and have unique draft IDs.');
  const targets = new Set(rows.map(row => row.targetDatasetId));
  if (Object.keys(revisions).length !== targets.size || Object.keys(revisions).some(id => !targets.has(id)) || [...targets].some(id => !Number.isInteger(revisions[id]) || revisions[id]! < 1)) throw new Error('Dataset revisions must exactly cover the selected target datasets.');
  return {
    items: rows.map((row): RevisionedPublishItem => ({ draftId: row.draftId, expectedDraftRevision: row.revision })),
    expectedDatasetRevisions: Object.fromEntries([...targets].map(id => [id, revisions[id]!])),
  };
}
