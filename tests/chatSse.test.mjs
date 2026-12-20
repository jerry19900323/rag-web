import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatSseParser } from '../src/utils/chatSse.ts';
import { chatTimeoutMs } from '../src/utils/chatTimeout.ts';
import { formatAllDetails } from '../src/utils/chatDiagnostics.ts';

test('chat timeout exceeds the backend container deadline and accepts longer configuration', () => {
  assert.equal(chatTimeoutMs(undefined), 360_000);
  assert.equal(chatTimeoutMs('120000'), 360_000);
  assert.equal(chatTimeoutMs('420000'), 420_000);
});

test('comment heartbeats never become chat events across fragmented CRLF frames', () => {
  const events = [];
  const parser = new ChatSseParser(frame => events.push(frame));
  parser.push(': keepalive\r');
  parser.push('\n\r\n: another heartbeat\n\n');
  parser.push('event: status\r\ndata: {"step":"routing","message":"Working"}\r');
  parser.push('\n\r\nevent: token\ndata: {"text":"Hello"}\n\n');
  parser.push('event: done\ndata: {}\n\n');
  parser.end();
  assert.deepEqual(events.map(frame => frame.name), ['status', 'token', 'done']);
  assert.equal(events[0].data.message, 'Working');
  assert.equal(events[1].data.text, 'Hello');
});

test('backend error reason terminates the stream without an unexpected-end error', () => {
  const events = [];
  const parser = new ChatSseParser(frame => events.push(frame));
  parser.push('event: status\ndata: {"step":"started"}\n\n');
  assert.throws(() => parser.push('event: error\ndata: {"message":"Model call exceeded its deadline","code":"MODEL_CALL_TIMEOUT","timeoutType":"MODEL_CALL_TIMEOUT"}\n\n'), error => {
    assert.equal(error.message, 'Model call exceeded its deadline');
    assert.equal(error.code, 'MODEL_CALL_TIMEOUT');
    assert.equal(error.timeoutType, 'MODEL_CALL_TIMEOUT');
    return true;
  });
  parser.end();
  assert.deepEqual(events.map(frame => frame.name), ['status']);
});

test('model stream diagnostics retain zero and false in live and historical details', () => {
  const step = { step: 'model_stream_diagnostics', sseEventCount: 0, thinkingExplicit: false, firstByteMs: null, terminationReason: 'MODEL_CALL_TIMEOUT' };
  const live = { question: 'Status?', status: 'FAILED', steps: [{ step: step.step, message: 'Model stream', details: step }] };
  const history = { question: 'Status?', status: 'FAILED', steps: [{ ...step, message: 'Model stream' }] };
  for (const turn of [live, history]) {
    const event = JSON.parse(formatAllDetails(turn)).events[0];
    assert.equal(event.sseEventCount, 0);
    assert.equal(event.thinkingExplicit, false);
    assert.equal(event.firstByteMs, null);
    assert.equal(event.terminationReason, 'MODEL_CALL_TIMEOUT');
  }
});

test('done is dispatched once and an unfinished stream reports an error', () => {
  const events = [];
  const parser = new ChatSseParser(frame => events.push(frame));
  parser.push('event: done\ndata: {}\n\nevent: done\ndata: {}\n\n');
  parser.end();
  assert.deepEqual(events.map(frame => frame.name), ['done']);
  assert.throws(() => new ChatSseParser(() => undefined).end(': keepalive\n\n'), /ended unexpectedly/);
});
