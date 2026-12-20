export interface SseFrame { name: string; data: unknown }

export class ChatSseError extends Error {
  readonly code?: string;
  readonly timeoutType?: string;
  constructor(message: string, code?: string, timeoutType?: string) {
    super(message);
    this.code = code;
    this.timeoutType = timeoutType;
  }
}

export class ChatSseParser {
  private pending = '';
  private finished = false;
  private readonly onFrame: (frame: SseFrame) => void;

  constructor(onFrame: (frame: SseFrame) => void) { this.onFrame = onFrame; }

  push(chunk: string) {
    if (this.finished) return;
    this.pending += chunk;
    let boundary = this.pending.search(/\r?\n\r?\n/);
    while (boundary >= 0) {
      const separator = this.pending.slice(boundary).match(/^\r?\n\r?\n/)![0];
      this.dispatch(this.pending.slice(0, boundary));
      this.pending = this.pending.slice(boundary + separator.length);
      if (this.finished) return;
      boundary = this.pending.search(/\r?\n\r?\n/);
    }
  }

  end(chunk = '') {
    if (this.finished) return;
    this.push(chunk);
    if (this.finished) return;
    if (this.pending.trim()) this.dispatch(this.pending);
    if (!this.finished) throw new Error('The answer stream ended unexpectedly. Please retry.');
  }

  private dispatch(frame: string) {
    const lines = frame.split(/\r?\n/);
    const name = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
    const raw = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
    if (!name || !raw) return;
    const data = JSON.parse(raw) as unknown;
    if (name === 'error') {
      this.finished = true;
      const details = data && typeof data === 'object' ? data as Record<string, unknown> : {};
      throw new ChatSseError(
        String(details.message || details.error || 'Question could not be answered.'),
        typeof details.code === 'string' ? details.code : undefined,
        typeof details.timeoutType === 'string' ? details.timeoutType : undefined,
      );
    }
    if (name === 'done') this.finished = true;
    this.onFrame({ name, data });
  }
}
