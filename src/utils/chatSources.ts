import type { SearchHit } from '../api/search';
import type { DiagnosticEvent } from './chatDiagnostics';

export interface SourceCard {
  reference: string;
  citation?: number;
  source?: SearchHit;
  candidate?: Record<string, unknown>;
  context?: Record<string, unknown>;
  recovery?: Record<string, unknown>;
  channels: string[];
  effectiveKeyword: boolean | null;
  effectiveVector: boolean | null;
  evidenceMode?: string;
  retrievalStatus?: string;
  reviewStatus?: string;
  supportedNeedIds?: string[];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function stableReference(value: unknown): string | undefined {
  const item = record(value);
  if (!item) return undefined;
  if (typeof item.reference === 'string' && item.reference) return item.reference;
  if (typeof item.documentId === 'string' && typeof item.ingestionId === 'string' && Number.isInteger(item.chunkIndex)) {
    return `${item.documentId}:${item.ingestionId}:${item.chunkIndex}`;
  }
  return undefined;
}

export function traceEvent(steps: DiagnosticEvent[], name: string): Record<string, unknown> | undefined {
  const step = [...steps].reverse().find(item => item.step === name);
  if (!step) return undefined;
  const { details, ...root } = step;
  return { ...details, ...root };
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record).filter((item): item is Record<string, unknown> => !!item) : [];
}

export function sourceCards(sources: SearchHit[], steps: DiagnosticEvent[]): { cited: SourceCard[]; other: SourceCard[] } {
  const mapping = traceEvent(steps, 'answer_citation_mapping');
  const context = traceEvent(steps, 'answer_context_sources');
  const fusion = traceEvent(steps, 'retrieval_fusion');
  const snapshot = traceEvent(steps, 'evidence_candidate_snapshot');
  const fallback = traceEvent(steps, 'vector_fallback');
  const supplemental = traceEvent(steps, 'review_supplemental');
  const diagnostics = record(fusion?.diagnostics);
  const candidates = objects(diagnostics?.candidateDetails);
  const citedMap = new Map<string, number>();
  const citedDetails = new Map<string, Record<string, unknown>>();
  for (const cited of objects(mapping?.citedSources)) {
    const key = stableReference(cited);
    if (key && Number.isInteger(cited.citation) && Number(cited.citation) > 0) {
      citedMap.set(key, Number(cited.citation));
      citedDetails.set(key, cited);
    }
  }
  const contextMap = new Map(objects(context?.sources).map(item => [stableReference(item), item]));
  const snapshotMap = new Map(objects(snapshot?.candidates).map(item => [stableReference(item), item]));
  const recoveryMap = new Map([...objects(fallback?.candidates), ...objects(supplemental?.candidates)].map(item => [stableReference(item), item]));
  const candidateMap = new Map(candidates.map(item => [stableReference(item), item]));
  const sourceMap = new Map(sources.map(item => [stableReference(item), item]));
  const keys = new Set<string>();
  for (const key of sourceMap.keys()) if (key) keys.add(key);
  if (Array.isArray(mapping?.providedReferences)) for (const key of mapping.providedReferences) if (typeof key === 'string' && key) keys.add(key);
  for (const key of contextMap.keys()) if (key) keys.add(key);
  for (const key of citedMap.keys()) keys.add(key);
  const cards = [...keys].map(reference => {
    const candidate = candidateMap.get(reference);
    const recovery = recoveryMap.get(reference);
    const contextSource = contextMap.get(reference);
    const status = contextSource?.retrievalStatus ?? citedDetails.get(reference)?.retrievalStatus
      ?? snapshotMap.get(reference)?.retrievalStatus ?? recovery?.retrievalStatus
      ?? (recovery?.recovered === true ? 'VECTOR_FALLBACK' : undefined);
    const channelRanks = record(recovery?.channelRanks);
    const channels = candidate ? [
      ['globalKeywordRank', 'Global Keyword'], ['globalVectorRank', 'Global Vector'],
      ['scopedKeywordRank', 'Scoped Keyword'], ['scopedVectorRank', 'Scoped Vector'],
    ].filter(([key]) => candidate[key] != null).map(([, label]) => label)
      : channelRanks ? Object.keys(channelRanks).map(key => key === 'global_vector' ? 'Global Vector' : key === 'scoped_vector' ? 'Scoped Vector' : key) : [];
    return {
      reference, citation: citedMap.get(reference), source: sourceMap.get(reference),
      candidate, recovery: status === 'VECTOR_FALLBACK' || status === 'REVIEW_SUPPLEMENTAL' ? recovery : undefined, context: contextSource, channels,
      effectiveKeyword: candidate ? candidate.effectiveKeywordRank != null : null,
      effectiveVector: candidate ? candidate.effectiveVectorRank != null : null,
      evidenceMode: typeof mapping?.mode === 'string' ? mapping.mode : typeof context?.mode === 'string' ? context.mode : undefined,
      retrievalStatus: typeof status === 'string' ? status : undefined,
      reviewStatus: typeof contextSource?.reviewStatus === 'string' ? contextSource.reviewStatus : undefined,
      supportedNeedIds: Array.isArray(contextSource?.supportedNeedIds) ? contextSource.supportedNeedIds.filter((item): item is string => typeof item === 'string') : undefined,
    } satisfies SourceCard;
  });
  return {
    cited: cards.filter(card => card.citation != null).sort((a, b) => Number(a.citation) - Number(b.citation)),
    other: cards.filter(card => card.citation == null),
  };
}

export function sourceLabel(card: SourceCard): string {
  if (card.retrievalStatus === 'VECTOR_FALLBACK') return 'Vector fallback';
  if (card.retrievalStatus === 'REVIEW_SUPPLEMENTAL') return 'Vector · review supplemental';
  if (card.effectiveKeyword === null || card.effectiveVector === null) return 'Unknown';
  if (card.effectiveKeyword && card.effectiveVector) return 'Keyword + Vector';
  if (card.effectiveKeyword) return 'Keyword';
  if (card.effectiveVector) return 'Vector';
  return 'Unknown';
}

export interface AnswerPart { text: string; citation?: number; reference?: string }

export function sourceDomId(turnId: number, reference: string): string {
  return `source-${turnId}-${encodeURIComponent(reference)}`;
}

export function answerParts(answer: string, cards: SourceCard[]): AnswerPart[] {
  const citationMap = new Map(cards.filter(card => card.citation != null).map(card => [card.citation, card.reference]));
  const parts: AnswerPart[] = [];
  let fenced = false;
  for (const line of answer.match(/[^\n]*\n|[^\n]+$/g) || []) {
    if (/^\s*```/.test(line)) { fenced = !fenced; parts.push({ text: line }); continue; }
    if (fenced || /^ {4}|^\t/.test(line) || /^\s*\[\d+\]:/.test(line)) { parts.push({ text: line }); continue; }
    const pattern = /`[^`\n]*`|!?\[[^\]\n]*\]\([^\n)]*\)|!?\[(?!\d+\])[^\]\n]+\]\[[^\]\n]+\]|\[\d+\]/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line))) {
      if (match.index > last) parts.push({ text: line.slice(last, match.index) });
      const number = /^\[(\d+)\]$/.exec(match[0]);
      const previous = line[match.index - 1] || '';
      const citation = number ? Number(number[1]) : undefined;
      const reference = citation != null && !/[\w$!]/.test(previous) ? citationMap.get(citation) : undefined;
      parts.push(reference ? { text: match[0], citation, reference } : { text: match[0] });
      last = pattern.lastIndex;
    }
    if (last < line.length) parts.push({ text: line.slice(last) });
  }
  return parts;
}

export function scoreText(value: unknown, rrf = false): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return value.toFixed(rrf ? 8 : 6).replace(/0+$/, '').replace(/\.$/, '');
}
