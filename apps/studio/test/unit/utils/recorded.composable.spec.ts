import { describe, expect, test } from 'vitest';
import { createApp, defineComponent, h } from 'vue';
import type { PageHandle, RecordedWindow } from '~/node/chrome/page.types';
import { useRecordedPage } from '~/utils/recorded.composable';

/** A page's handle, as a page gives it: ready to start, its frame not yet drawn. */
const HANDLE: PageHandle = { state: () => 'ready', start: () => {}, drawn: () => false };

/**
 * The page's window, as the studio's Chrome reads it.
 *
 * @returns The window, with what the Chrome finds on it.
 */
const recordedWindow = (): Window & RecordedWindow => window;

describe('RecordedComposable', () => {
  test("offers the page's handle where the Chrome looks for it from when the page is mounted, and takes it away as the page is taken down", () => {
    const beforeMount: unknown[] = [];
    const page = createApp(
      defineComponent({
        setup: () => {
          useRecordedPage(HANDLE);
          beforeMount.push(recordedWindow().raillineagePage);
          return () => h('div');
        },
      }),
    );

    page.mount(document.createElement('div'));

    expect(beforeMount).toEqual([undefined]);
    expect(recordedWindow().raillineagePage).toBe(HANDLE);

    page.unmount();

    expect(Object.hasOwn(window, 'raillineagePage')).toBe(false);
  });
});
