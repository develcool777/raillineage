import type { StillShown } from '@raillineage/map/basemapStill.types';
import { cleanup, render } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import { defineComponent, h, shallowRef } from 'vue';
import type { BasemapStillBinding } from '../../../src/map/map.types';
import { useBasemapStill } from '../../../src/map/still.composable';

/** What the still shows: a small box, with no track over it. */
const SHOWN: StillShown = {
  theme: 'dark',
  bounds: [
    [0.4, 51.4],
    [0.6, 51.6],
  ],
  padding: 18,
  maxZoom: 15,
  track: [],
};

/**
 * Renders a page that mounts a still as an app's does, on its element. A browser here (happy-dom) cannot draw one:
 * what a drawn still does is the studio's pictures'.
 *
 * @param binding - What the app gives the still, and its actions.
 * @param withElement - Whether the page lays out an element for it.
 * @returns The render, to take the page down.
 * @throws {Error} What its mounting threw, as Vue Test Utils throws an error on mount.
 */
const renderMounting = (binding: BasemapStillBinding, withElement = true) => {
  cleanup();
  const page = defineComponent({
    setup: () => {
      const container = shallowRef<HTMLElement | null>(null);
      useBasemapStill(container, binding);
      return () => h('div', [withElement ? h('div', { ref: container }) : null]);
    },
  });
  return render(page);
};

/**
 * An app's binding that writes down what it is told, in order.
 *
 * @param told - Where it writes it.
 * @param shown - What the still shows, as the app has it.
 * @returns The binding.
 */
const telling = (told: unknown[], shown: BasemapStillBinding['shown']): BasemapStillBinding => ({
  open: () => {
    told.push('open');
  },
  shown: () => {
    told.push('shown');
    return shown();
  },
  attach: () => {
    told.push('attach');
  },
  detach: () => {
    told.push('detach');
  },
});

describe('StillComposable', () => {
  test('makes the still with what the app opens, once its element is laid out: a browser that cannot draw it stops it there', () => {
    const told: unknown[] = [];
    expect(() => renderMounting(telling(told, () => SHOWN))).toThrow(/WebGL/);
    expect(told).toEqual(['open', 'shown']);
  });

  test('makes no still while the app has nothing to show, and has none to let go', () => {
    const told: unknown[] = [];
    renderMounting(telling(told, () => null)).unmount();
    expect(told).toEqual(['open', 'shown']);
  });

  test('refuses a page that lays out no element for the still, before the app is asked anything', () => {
    const told: unknown[] = [];
    expect(() =>
      renderMounting(
        telling(told, () => SHOWN),
        false,
      ),
    ).toThrow("Missing the still's element");
    expect(told).toEqual([]);
  });
});
