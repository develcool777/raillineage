import { cleanup, render } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import { defineComponent, h } from 'vue';
import { useRecordedPage } from '../../../src/recorded/recorded.composable';
import type { RecordedWindow, VideoPageHandle } from '../../../src/recorded/videoPage.types';

/** A page's handle, as an app gives it: ready to start, its frame not yet drawn. */
const HANDLE: VideoPageHandle = { state: () => 'ready', start: () => {}, drawn: () => false };

/**
 * The page's window, as the recorder reads it.
 *
 * @returns The window, with what a recorder finds on it.
 */
const recordedWindow = (): Window & RecordedWindow => window;

describe('RecordedComposable', () => {
  test("offers the page's handle where a recorder looks for it from when the page is mounted, and takes it away as the page is taken down", () => {
    cleanup();
    const beforeMount: unknown[] = [];
    const page = defineComponent({
      setup: () => {
        useRecordedPage(HANDLE);
        beforeMount.push(recordedWindow().raillineageVideo);
        return () => h('div');
      },
    });

    const rendered = render(page);

    expect(beforeMount).toEqual([undefined]);
    expect(recordedWindow().raillineageVideo).toBe(HANDLE);

    rendered.unmount();

    expect(Object.hasOwn(window, 'raillineageVideo')).toBe(false);
  });
});
