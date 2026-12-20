export interface DiagnosticEvent {
  step: string;
  message?: string;
  requestId?: string;
  elapsedMs?: number;
  eventIntervalMs?: number;
  durationMs?: number;
  details?: Record<string, unknown>;
}

export interface DiagnosticTurn {
  question: string;
  requestId?: string;
  status: string;
  steps: DiagnosticEvent[];
  error?: string | null;
  sources?: unknown[];
}

const retrievalSteps = new Set([
  'route_decided', 'route_selected', 'document_filter', 'metadata_filters', 'retrieval_plan',
  'document_profiles', 'document_profiles_expanded', 'document_selection_started', 'document_selection', 'document_selection_expanded',
  'retrieval_expansion', 'global_retrieval_started', 'scoped_retrieval',
  'searching', 'global_keyword', 'global_vector', 'query_embedding',
  'scoped_keyword', 'scoped_vector', 'retrieval_fusion', 'retrieval_summary',
  'vector_fallback', 'review_supplemental', 'retrieved', 'evidence_candidate_input',
  'evidence_model_selected', 'evidence_assessment_call', 'evidence_validation',
  'evidence_candidate_snapshot', 'answer_context_sources', 'answer_citation_mapping',
]);

const sensitiveKey = /(?:authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|credential|cookie|private[_-]?key|^token$|^auth$)/i;
const bodyKey = /^(?:content|contentPreview|text|fullText|body|documentContent|chunkContent|pageContent|summary|summaryText|summaryContent|metadata|metadataDescription|metadataContent|embedding|embeddingVector|vector|vectorValues|prompt|history|conversationHistory)$/i;

export function sanitizeDiagnostic(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeDiagnostic);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    if (sensitiveKey.test(key) || bodyKey.test(key)) return [];
    return [[key, sanitizeDiagnostic(item)]];
  }));
}

export function eventPayload(event: DiagnosticEvent): Record<string, unknown> {
  const { details, ...root } = event;
  return { ...details, ...root };
}

function numberedEvents(steps: DiagnosticEvent[]) {
  return steps.map((step, index) => ({ ...sanitizeDiagnostic(eventPayload(step)) as object, sequence: index + 1 }));
}

export function formatAllDetails(turn: DiagnosticTurn): string {
  return JSON.stringify({
    question: turn.question,
    requestId: turn.requestId ?? turn.steps.find(step => step.requestId)?.requestId ?? null,
    status: turn.status,
    error: turn.error ?? null,
    events: numberedEvents(turn.steps),
    sources: sanitizeDiagnostic(turn.sources ?? []),
  }, null, 2);
}

export function formatRetrievalDetails(turn: DiagnosticTurn): string {
  const selected = turn.steps.filter(step => retrievalSteps.has(step.step));
  const payloads = selected.map(eventPayload);
  const retrievalQuestion = payloads.find(item => typeof item.searchQuery === 'string')?.searchQuery
    ?? payloads.find(item => item.step === 'searching' && typeof item.query === 'string')?.query ?? null;
  const summary = payloads.find(item => item.step === 'retrieval_summary');
  const evidence = payloads.find(item => ['evidence_candidate_snapshot', 'answer_context_sources', 'answer_citation_mapping'].includes(String(item.step)) && (item.evidenceMode != null || item.mode != null));
  const selectedDocuments = payloads.find(item => item.step === 'document_selection');
  const decisions = selectedDocuments?.decisions;
  const fusion = payloads.find(item => item.step === 'retrieval_fusion');
  const diagnostics = fusion?.diagnostics && typeof fusion.diagnostics === 'object' ? fusion.diagnostics as Record<string, unknown> : undefined;
  const candidates = [
    ...(Array.isArray(diagnostics?.candidateDetails) ? diagnostics.candidateDetails : []),
    ...payloads.filter(item => item.step === 'vector_fallback' || item.step === 'review_supplemental')
      .flatMap(item => Array.isArray(item.candidates) ? item.candidates : []),
  ];
  const citationEvent = [...payloads].reverse().find(item => item.step === 'answer_citation_mapping');
  const cited = Array.isArray(citationEvent?.citedSources) ? citationEvent.citedSources : [];
  const stableKey = (item: unknown) => {
    if (!item || typeof item !== 'object') return undefined;
    const entry = item as Record<string, unknown>;
    return typeof entry.documentId === 'string' && typeof entry.ingestionId === 'string' && Number.isInteger(entry.chunkIndex)
      ? `${entry.documentId}:${entry.ingestionId}:${entry.chunkIndex}` : undefined;
  };
  const citedSourceFiles = cited.map(item => {
    const key = stableKey(item);
    const match = [...(turn.sources ?? []), ...candidates].find(source => key && stableKey(source) === key) as Record<string, unknown> | undefined;
    return sanitizeDiagnostic({ ...item as object, fileName: typeof match?.fileName === 'string' ? match.fileName : undefined });
  });
  return JSON.stringify({
    question: turn.question,
    retrievalQuestion,
    requestId: turn.requestId ?? turn.steps.find(step => step.requestId)?.requestId ?? null,
    retrievalMode: summary?.retrievalMode ?? null,
    evidenceMode: evidence?.evidenceMode ?? evidence?.mode ?? null,
    selectedDocuments: sanitizeDiagnostic(Array.isArray(decisions) ? decisions.filter(item => item && typeof item === 'object' && item.accepted === true) : null),
    citedSourceFiles,
    events: numberedEvents(selected),
  }, null, 2);
}

export async function copyDiagnosticText(value: string, clipboard: Pick<Clipboard, 'writeText'> | undefined,
    fallback: (text: string) => boolean): Promise<void> {
  if (clipboard) {
    try { await clipboard.writeText(value); return; } catch { /* Try the browser fallback. */ }
  }
  if (!fallback(value)) throw new Error('Clipboard access failed. Select and copy the text manually.');
}

export function legacyClipboardCopy(value: string): boolean {
  const input = document.createElement('textarea');
  input.value = value;
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  try { return document.execCommand('copy'); } catch { return false; }
  finally { input.remove(); }
}
