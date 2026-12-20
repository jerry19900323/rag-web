import type { ChatDraftPreview, ChatDraftPreviewTurn, ChatDraftSourceOption, HistoryEligibilityTurn } from '@/api/evaluationDrafts';
import { createCaseForm, newTurnForm, toEvaluationCaseInput, type CaseForm, type SourceDraft } from '@/utils/evaluationCaseForm';

export function contiguousEligibilityRange(turns: HistoryEligibilityTurn[], startRequestId: string, endRequestId: string): HistoryEligibilityTurn[] {
  const ordered = [...turns].sort((left, right) => left.turnIndex - right.turnIndex);
  const start = ordered.findIndex(turn => turn.requestId === startRequestId);
  const end = ordered.findIndex(turn => turn.requestId === endRequestId);
  if (start < 0 || end < start) throw new Error('Choose a valid start and end turn in this conversation.');
  const selected = ordered.slice(start, end + 1);
  if (selected.some(turn => turn.status !== 'AVAILABLE' || !turn.requestId || !turn.turnId)) throw new Error('The selected range contains a turn that is not available for conversion.');
  if (selected.some((turn, index) => index > 0 && turn.turnIndex !== selected[index - 1]!.turnIndex + 1)) throw new Error('The selected turns are not consecutive. Select a range without unavailable history turns.');
  return selected;
}

export function recentEligibilityRange(turns: HistoryEligibilityTurn[], endRequestId: string, count: number): HistoryEligibilityTurn[] {
  const ordered = [...turns].sort((left, right) => left.turnIndex - right.turnIndex);
  const end = ordered.findIndex(turn => turn.requestId === endRequestId);
  if (end < 0 || !Number.isInteger(count) || count < 1 || count > end + 1) throw new Error('The requested recent-turn range is unavailable.');
  return contiguousEligibilityRange(ordered, ordered[end - count + 1]!.requestId, endRequestId);
}

export function createChatCaseForm(turns: ChatDraftPreviewTurn[], defaultDifficulty: string): CaseForm {
  if (!turns.length) throw new Error('Preview must include at least one conversation turn.');
  const form = createCaseForm(defaultDifficulty);
  form.caseCode = `CHAT-${turns.at(-1)!.requestId.replace(/[^a-zA-Z0-9]/g, '').slice(-12).toUpperCase()}`;
  form.name = turns.at(-1)!.originalQuestion.slice(0, 200) || 'Chat regression candidate';
  form.description = 'Created from selected conversation history. Original answers are unverified.';
  form.tagsText = 'chat-history';
  form.turns = turns.map((source, index) => {
    const turn = index === 0 ? form.turns[0]! : newTurnForm();
    turn.originRequestId = source.requestId;
    turn.question = source.originalQuestion;
    turn.evaluationEnabled = index === turns.length - 1;
    turn.referenceAnswer = '';
    turn.expectedAnswerBehavior = undefined;
    turn.expectedRoute = undefined;
    turn.requiredText = '';
    turn.forbiddenText = '';
    turn.referenceFacts = [];
    turn.expectedSources = [];
    turn.notes = index === turns.length - 1 ? '' : 'Context only. This turn is not scored by default.';
    return turn;
  });
  return form;
}

export function sourceOptionToDraft(source: ChatDraftSourceOption): SourceDraft {
  if (!source.available || !source.documentId || !source.ingestionId) throw new Error(source.unavailableReason || 'This historical source is not available.');
  return { documentId: source.documentId, fileName: source.fileNameSnapshot || undefined, fileNameSnapshot: source.fileNameSnapshot, versionPolicy: source.defaultVersionPolicy, ingestionId: source.ingestionId, ...(source.chunkIndex != null ? { chunkIndex: source.chunkIndex } : {}), available: true };
}

export function buildChatDraftCreateRequest(preview: ChatDraftPreview, form: CaseForm, includeOriginalContent: boolean) {
  const requestIds = preview.turns.map(turn => turn.requestId);
  const scoredRequestIds = form.turns.filter(turn => turn.evaluationEnabled && turn.originRequestId).map(turn => turn.originRequestId!);
  if (form.turns.length !== requestIds.length || form.turns.some(turn => !turn.originRequestId) || form.turns.some((turn, index) => turn.originRequestId !== requestIds[index])) throw new Error('The edited turns no longer match the selected historical turn identities.');
  return {
    history: { datasetId: preview.dataset.datasetId, conversationId: preview.conversationId, requestIds, scoredRequestIds, includeOriginalContent },
    caseInput: toEvaluationCaseInput(form, preview.dataset.revision),
    useOriginalAnswersAsReference: false,
  };
}
