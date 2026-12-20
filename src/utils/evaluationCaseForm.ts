import type { EvaluationCase, EvaluationCaseInput, EvaluationMetadata, EvaluationTurn, EvaluationTurnInput, ExpectedSourceInput, ReferenceFact } from '@/api/evaluation';
import { splitLines, splitTags, validateCaseDraft } from '@/utils/evaluationCase';

export interface SourceDraft extends ExpectedSourceInput { fileNameSnapshot?: string | null; available?: boolean; unavailableReason?: string | null; validationStatus?: string }
export interface TurnForm { localId: string; originRequestId?: string; question: string; evaluationEnabled: boolean; referenceAnswer: string; expectedAnswerBehavior?: string; expectedRoute?: string; requiredText: string; forbiddenText: string; referenceFacts: ReferenceFact[]; notes: string; expectedSources: SourceDraft[] }
export interface CaseForm { caseCode: string; name: string; description: string; difficulty: string; tagsText: string; enabled: boolean; sortOrder: number; turns: TurnForm[] }
let nextId = 0;
export const newTurnForm = (): TurnForm => ({ localId: `turn-${++nextId}`, question: '', evaluationEnabled: true, referenceAnswer: '', requiredText: '', forbiddenText: '', referenceFacts: [], notes: '', expectedSources: [] });
export const createCaseForm = (difficulty = ''): CaseForm => ({ caseCode: '', name: '', description: '', difficulty, tagsText: '', enabled: true, sortOrder: 0, turns: [newTurnForm()] });
export function moveCaseTurn(form: CaseForm, index: number, direction: -1 | 1): void {
  const target = index + direction;
  if (index < 0 || target < 0 || index >= form.turns.length || target >= form.turns.length) return;
  [form.turns[index], form.turns[target]] = [form.turns[target]!, form.turns[index]!];
}
export function hydrateCaseForm(item?: EvaluationCase | Record<string, unknown>, defaultDifficulty = ''): CaseForm {
  if (!item) return createCaseForm(defaultDifficulty);
  const c = item as Record<string, unknown>;
  const turns = Array.isArray(c.turns) ? c.turns as (EvaluationTurn | EvaluationTurnInput | Record<string, unknown>)[] : [];
  return { caseCode: String(c.caseCode || ''), name: String(c.name || ''), description: String(c.description || ''), difficulty: String(c.difficulty || defaultDifficulty), tagsText: Array.isArray(c.tags) ? (c.tags as string[]).join(', ') : '', enabled: c.enabled !== false, sortOrder: Number(c.sortOrder || 0), turns: turns.map(turn => ({ localId: `turn-${++nextId}`, question: String(turn.question || ''), evaluationEnabled: turn.evaluationEnabled !== false, referenceAnswer: String(turn.referenceAnswer || ''), expectedAnswerBehavior: typeof turn.expectedAnswerBehavior === 'string' ? turn.expectedAnswerBehavior : undefined, expectedRoute: typeof turn.expectedRoute === 'string' ? turn.expectedRoute : undefined, requiredText: Array.isArray(turn.requiredKeywords) ? turn.requiredKeywords.join('\n') : '', forbiddenText: Array.isArray(turn.forbiddenKeywords) ? turn.forbiddenKeywords.join('\n') : '', referenceFacts: Array.isArray(turn.referenceFacts) ? (turn.referenceFacts as ReferenceFact[]).map(fact => ({ fact: String(fact.fact || ''), expectedValue: String(fact.expectedValue || ''), expectedSupport: String(fact.expectedSupport || 'SUPPORTED') })) : [], notes: String(turn.notes || ''), expectedSources: Array.isArray(turn.expectedSources) ? turn.expectedSources.map(source => ({ ...source })) : [] })) };
}
export function validateCaseForm(form: CaseForm, scopeMode: string, metadata?: EvaluationMetadata): string {
  if (!form.turns.length) return 'Add at least one turn.';
  if (!form.turns.some(turn => turn.evaluationEnabled)) return 'Add at least one scored turn.';
  if (metadata && form.turns.some(turn => turn.expectedAnswerBehavior && !metadata.expectedAnswerBehaviors.includes(turn.expectedAnswerBehavior))) return 'Select a supported expected behavior.';
  if (metadata && form.turns.some(turn => turn.expectedRoute && !metadata.expectedRoutes.includes(turn.expectedRoute))) return 'Select a supported expected route.';
  return validateCaseDraft(form, scopeMode);
}
export function toEvaluationCaseInput(form: CaseForm, expectedRevision: number): EvaluationCaseInput {
  return { caseCode: form.caseCode.trim(), name: form.name.trim(), description: form.description.trim(), difficulty: form.difficulty, tags: splitTags(form.tagsText), enabled: form.enabled, sortOrder: form.sortOrder, expectedRevision,
    turns: form.turns.map((turn, index): EvaluationTurnInput => ({ turnIndex: index + 1, question: turn.question.trim(), evaluationEnabled: turn.evaluationEnabled, ...(turn.referenceAnswer.trim() ? { referenceAnswer: turn.referenceAnswer.trim() } : {}), ...(turn.expectedAnswerBehavior ? { expectedAnswerBehavior: turn.expectedAnswerBehavior } : {}), ...(turn.expectedRoute ? { expectedRoute: turn.expectedRoute } : {}), requiredKeywords: splitLines(turn.requiredText), forbiddenKeywords: splitLines(turn.forbiddenText), referenceFacts: turn.referenceFacts.map(fact => ({ fact: fact.fact.trim(), expectedValue: fact.expectedValue.trim(), expectedSupport: fact.expectedSupport })), notes: turn.notes.trim(), expectedSources: turn.expectedSources.map(source => ({ documentId: source.documentId, ...(source.fileName ? { fileName: source.fileName } : {}), versionPolicy: source.versionPolicy, ...(source.versionPolicy === 'FIXED' ? { ingestionId: source.ingestionId, ...(source.chunkIndex != null ? { chunkIndex: source.chunkIndex } : {}) } : {}) })) })) };
}
