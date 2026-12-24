export class MockEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;
  static instances: MockEventSource[] = [];

  readonly url: string;
  readyState = MockEventSource.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  emitOpen() {
    this.readyState = MockEventSource.OPEN;
    this.onopen?.(new Event('open'));
  }

  emitMessage(data: string, lastEventId = '') {
    this.onmessage?.(
      new MessageEvent<string>('message', { data, lastEventId })
    );
  }

  emitError(closed = false) {
    this.readyState = closed
      ? MockEventSource.CLOSED
      : MockEventSource.CONNECTING;
    this.onerror?.(new Event('error'));
  }

  close() {
    this.readyState = MockEventSource.CLOSED;
  }

  static reset() {
    MockEventSource.instances = [];
  }
}

export function installMockEventSource() {
  const previous = globalThis.EventSource;
  MockEventSource.reset();
  globalThis.EventSource = MockEventSource as unknown as typeof EventSource;

  return () => {
    MockEventSource.reset();
    globalThis.EventSource = previous;
  };
}
