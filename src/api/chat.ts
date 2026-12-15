import { http } from '@/utils/http';
import type { SearchHit } from '@/api/search';
import type { PageResult } from '@/api/documents';

export interface AskResponse {
  answer: string;
  sources: SearchHit[];
}
export type ChatMode = 'CHAT' | 'GENERAL' | 'DOCUMENT' | 'HYBRID' | 'UNCERTAIN';
export interface ChatQuestionRequest {
  question: string;
  conversationId: string;
  mode?: ChatMode;
  documentId?: string;
  knowledgeBaseId?: string;
  topK?: number;
}
export interface Conversation { conversationId: string; updatedAt: string; title: string | null; lastQuestion: string | null }
export interface ConversationMessage { question: string; answer: string }
export interface ChatTraceStep { step: string; message: string; requestId?: string; elapsedMs?: number; eventIntervalMs?: number; durationMs?: number; route?: string; reason?: string; query?: string; searchQuery?: string; decisions?: unknown; candidates?: unknown; details?: Record<string, unknown>; [key: string]: unknown }
export interface ChatTrace { requestId: string; question: string; status: 'COMPLETED' | 'FAILED'; startedAt: string; finishedAt: string; steps: ChatTraceStep[]; error: string | null }
export async function listConversations() { const { data } = await http.get<Conversation[]>('/api/chat/conversations'); return data; }
export async function listConversationPage(page = 0, size = 20) { const { data } = await http.get<PageResult<Conversation>>('/api/chat/conversations/page', { params: { page, size } }); return data; }
export async function createConversation() { const { data } = await http.post<Conversation>('/api/chat/conversations'); return data; }
export async function listConversationMessages(id: string) { const { data } = await http.get<ConversationMessage[]>(`/api/chat/conversations/${encodeURIComponent(id)}/messages`); return data; }
export async function listConversationMessagePage(id: string, page = 0, size = 20, order: 'oldest' | 'newest' = 'oldest') { const { data } = await http.get<PageResult<ConversationMessage>>(`/api/chat/conversations/${encodeURIComponent(id)}/messages/page`, { params: { page, size, order } }); return data; }
export async function listConversationTraces(id: string, page = 0, size = 20) { const { data } = await http.get<PageResult<ChatTrace>>(`/api/chat/conversations/${encodeURIComponent(id)}/traces`, { params: { page, size } }); return data; }
export async function deleteConversation(id: string) { await http.delete(`/api/chat/conversations/${encodeURIComponent(id)}`); }

export class ChatHttpError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export type ChatStreamEvent =
  | { type: 'status'; step: string; message: string; sourceCount?: number; requestId?: string; elapsedMs?: number; eventIntervalMs?: number; durationMs?: number; details: Record<string, unknown> }
  | { type: 'sources'; sources: SearchHit[] }
  | { type: 'token'; text: string }
  | { type: 'done' };

export async function streamQuestion(input: ChatQuestionRequest, signal: AbortSignal, onEvent: (event: ChatStreamEvent) => void) {
  const base = import.meta.env.VITE_API_BASE_URL || window.location.origin;
  const timeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutController.abort(new DOMException('Request timed out after 150 seconds.', 'TimeoutError')), 150_000);
  const abortFromCaller = () => timeoutController.abort(signal.reason);
  if (signal.aborted) abortFromCaller();
  else signal.addEventListener('abort', abortFromCaller, { once: true });
  const cleanupTimeout = () => { window.clearTimeout(timeoutId); signal.removeEventListener('abort', abortFromCaller); };
  let response: Response;
  try {
    response = await fetch(new URL('/api/chat/ask/stream', base), {
      method: 'POST',
      headers: { Authorization: `Bearer ${localStorage.getItem('rag_access_token') || ''}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ ...input, question: input.question.trim(), ...(input.documentId?.trim() ? { documentId: input.documentId.trim() } : { documentId: undefined }) }),
      signal: timeoutController.signal,
    });
  } catch (error) { cleanupTimeout(); throw error; }
  if (response.status === 401) {
    localStorage.removeItem('rag_access_token');
    window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    cleanupTimeout();
    throw new ChatHttpError(body.error || `Question failed (${response.status}).`, response.status);
  }
  if (!response.body) { cleanupTimeout(); throw new Error('The server did not provide a response stream.'); }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let finished = false;
  function dispatch(frame: string) {
    const lines = frame.split('\n');
    const name = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
    const raw = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
    if (!name || !raw) return;
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (name === 'status') onEvent({ type: 'status', step: String(data.step || ''), message: String(data.message || data.step || ''), sourceCount: typeof data.sourceCount === 'number' ? data.sourceCount : undefined, requestId: typeof data.requestId === 'string' ? data.requestId : undefined, elapsedMs: typeof data.elapsedMs === 'number' ? data.elapsedMs : undefined, eventIntervalMs: typeof data.eventIntervalMs === 'number' ? data.eventIntervalMs : undefined, durationMs: typeof data.durationMs === 'number' ? data.durationMs : undefined, details: data });
    if (name === 'sources') onEvent({ type: 'sources', sources: data as unknown as SearchHit[] });
    if (name === 'token') onEvent({ type: 'token', text: String(data.text || '') });
    if (name === 'error') throw new Error(String(data.message || 'Question could not be answered.'));
    if (name === 'done') { finished = true; onEvent({ type: 'done' }); }
  }
  try {
    while (!finished) {
      const chunk = await reader.read();
      if (chunk.done) break;
      pending = (pending + decoder.decode(chunk.value, { stream: true })).replace(/\r\n/g, '\n');
      let boundary = pending.indexOf('\n\n');
      while (boundary >= 0) {
        dispatch(pending.slice(0, boundary));
        pending = pending.slice(boundary + 2);
        if (finished) break;
        boundary = pending.indexOf('\n\n');
      }
    }
    if (!finished) {
      pending += decoder.decode().replace(/\r\n/g, '\n');
      if (pending.trim()) dispatch(pending);
      if (!finished) throw new Error('The answer stream ended unexpectedly. Please retry.');
    }
  } finally { await reader.cancel().catch(() => undefined); cleanupTimeout(); }
}

export async function askQuestion(input: ChatQuestionRequest) {
  const { data } = await http.post<AskResponse>('/api/chat/ask', { ...input, question: input.question.trim() }, { timeout: 150_000 });
  return data;
}
