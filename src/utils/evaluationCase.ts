export interface CaseDraftSource {
  documentId?: string;
  versionPolicy: string;
  ingestionId?: string;
  chunkIndex?: number;
  available?: boolean;
}
export interface CaseDraftTurn {
  question: string;
  evaluationEnabled: boolean;
  referenceAnswer: string;
  expectedAnswerBehavior?: string;
  requiredText: string;
  forbiddenText: string;
  referenceFacts: { fact: string; expectedValue: string; expectedSupport: string }[];
  expectedSources: CaseDraftSource[];
}
export interface CaseDraft {
  caseCode: string;
  name: string;
  difficulty: string;
  tagsText: string;
  turns: CaseDraftTurn[];
}

export const splitLines = (value: string) => value.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
export const splitTags = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean);

export function validateCaseDraft(form: CaseDraft, scopeMode: string) {
  if (!form.caseCode.trim() || !form.name.trim() || !form.difficulty) return 'Enter a case code, name, and difficulty.';
  if (splitTags(form.tagsText).length > 20 || splitTags(form.tagsText).some(tag => tag.length > 80)) return 'Use at most 20 tags of 80 characters each.';
  if (!form.turns.length || !form.turns.some(turn => turn.evaluationEnabled)) return 'Add at least one scored turn.';
  for (const turn of form.turns) {
    if (!turn.question.trim()) return 'Every turn needs a question.';
    const required = splitLines(turn.requiredText);
    const forbidden = splitLines(turn.forbiddenText);
    if (required.length > 50 || forbidden.length > 50 || [...required, ...forbidden].some(item => item.length > 300)) return 'Each keyword list allows 50 entries of 300 characters each.';
    const requiredSet = new Set(required.map(item => item.toLowerCase()));
    if (forbidden.some(item => requiredSet.has(item.toLowerCase()))) return 'Required and forbidden keywords cannot overlap.';
    if (turn.referenceFacts.length > 100 || turn.expectedSources.length > 100) return 'A turn can have at most 100 facts and 100 sources.';
    if (turn.referenceFacts.some(fact => !fact.fact.trim())) return 'Every reference fact needs a fact description.';
    if (turn.expectedSources.some(source => source.available === false || !source.documentId)) return 'Remove unavailable sources before saving.';
    if (scopeMode === 'NOT_REQUIRED' && turn.expectedSources.length) return 'This dataset scope cannot contain expected sources.';
    const seen = new Set<string>();
    for (const source of turn.expectedSources) {
      if (source.versionPolicy === 'FIXED' && !source.ingestionId) return 'Fixed sources need a completed ingestion.';
      if (source.versionPolicy === 'CURRENT' && (source.ingestionId || source.chunkIndex != null)) return 'Current sources cannot select an ingestion or chunk.';
      if (source.chunkIndex != null && (!Number.isInteger(source.chunkIndex) || source.chunkIndex < 0)) return 'Chunk index must be a nonnegative integer.';
      const key = `${source.documentId}|${source.versionPolicy}|${source.ingestionId || ''}|${source.chunkIndex ?? ''}`;
      if (seen.has(key)) return 'Remove duplicate expected sources from a turn.';
      seen.add(key);
    }
    if (turn.evaluationEnabled && !turn.referenceAnswer.trim() && !turn.expectedAnswerBehavior && !required.length && !forbidden.length && !turn.referenceFacts.length && !turn.expectedSources.length) return 'Every scored turn needs at least one evaluation criterion.';
  }
  return '';
}
