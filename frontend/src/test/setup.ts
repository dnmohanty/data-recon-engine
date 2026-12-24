import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

class MockResizeObserver implements ResizeObserver {
  private callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: {
            x: 0,
            y: 0,
            width: 1024,
            height: 540,
            top: 0,
            right: 1024,
            bottom: 540,
            left: 0,
            toJSON: () => ({}),
          },
          borderBoxSize: [{ inlineSize: 1024, blockSize: 540 }],
          contentBoxSize: [{ inlineSize: 1024, blockSize: 540 }],
          devicePixelContentBoxSize: [{ inlineSize: 1024, blockSize: 540 }],
        },
      ],
      this
    );
  }

  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = MockResizeObserver;

for (const prop of ['offsetHeight', 'clientHeight'] as const) {
  Object.defineProperty(HTMLElement.prototype, prop, {
    configurable: true,
    value: 540,
  });
}

for (const prop of ['offsetWidth', 'clientWidth'] as const) {
  Object.defineProperty(HTMLElement.prototype, prop, {
    configurable: true,
    value: 1024,
  });
}

const originalGetBoundingClientRect =
  HTMLElement.prototype.getBoundingClientRect;

HTMLElement.prototype.getBoundingClientRect = function () {
  const rect = originalGetBoundingClientRect.call(this);
  if (rect.width === 0 && rect.height === 0) {
    return {
      x: 0,
      y: 0,
      width: 1024,
      height: 540,
      top: 0,
      right: 1024,
      bottom: 540,
      left: 0,
      toJSON: () => ({}),
    };
  }
  return rect;
};

afterEach(() => {
  cleanup();
});
