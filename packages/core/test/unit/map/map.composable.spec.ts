import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { MapUnavailableError } from '@raillineage/map/transitMap.service';
import type { TransitMapOptions } from '@raillineage/map/transitMap.types';
import { asCity } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { cleanup, render } from '@testing-library/vue';
import { describe, expect, test, vi } from 'vitest';
import { defineComponent, h, shallowRef } from 'vue';
import { useTransitMap } from '../../../src/map/map.composable';
import type { TransitMapBinding } from '../../../src/map/map.types';
import { mapTextOf } from '../../../src/wording/mapText.utils';

const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
/** What the map shows: the tiny network at its end, its words the app's. */
const PROPS: TransitMapOptions['props'] = { facts, text: mapTextOf('english'), time: facts.playheads.end() };

/**
 * Renders a page that mounts the map as an app's does, on its element and the minimap's. A browser
 * here (happy-dom) cannot draw one, as one with no WebGL2 cannot: what a drawn map does is the site's
 * browser tests'.
 *
 * @param binding - What the app gives the map, and its actions.
 * @param page - What the page lays out: an element for the map, and one for its minimap, unless told.
 * @param page.withMap - Whether it lays out the map's.
 * @param page.withMinimap - Whether it gives the map a minimap's.
 * @returns The render, to take the page down.
 * @throws {Error} What its mounting threw, as Vue Test Utils throws an error on mount.
 */
const renderMounting = (binding: TransitMapBinding, { withMap = true, withMinimap = true } = {}) => {
  cleanup();
  const page = defineComponent({
    setup: () => {
      const container = shallowRef<HTMLElement | null>(null);
      const minimapContainer = shallowRef<HTMLElement | null>(null);
      useTransitMap(withMinimap ? { container, minimapContainer } : { container }, binding);
      return () => h('div', [withMap ? h('div', { ref: container }) : null, h('div', { ref: minimapContainer })]);
    },
  });
  return render(page);
};

/**
 * An app's binding that writes down what it is told, in order.
 *
 * @param told - Where it writes it.
 * @param props - What the map shows, as the app has it.
 * @returns The binding.
 */
const telling = (told: unknown[], props: TransitMapBinding['props']): TransitMapBinding => {
  const tell = (what: unknown) => {
    told.push(what);
  };
  return {
    props,
    open: size => tell(['open', size]),
    attach: () => tell('attach'),
    detach: () => tell('detach'),
    frame: () => tell('frame'),
    unavailable: () => tell('unavailable'),
  };
};

describe('MapComposable', () => {
  test("opens the app at its element's size, then makes the map with what it shows: a browser that cannot draw it said, and nothing more", () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(720);
    const told: unknown[] = [];
    // What it shows, the app has once opened, as a video's store has it.
    renderMounting(telling(told, () => (told.length > 0 ? PROPS : null))).unmount();

    expect(told).toEqual([['open', { width: 1280, height: 720 }], 'unavailable']);
  });

  test('makes the map for an app that frames nothing by its size, opening nothing first', () => {
    const told: unknown[] = [];
    const { open: _, ...withoutOpening } = telling(told, () => PROPS);

    renderMounting(withoutOpening).unmount();

    expect(told).toEqual(['unavailable']);
  });

  test('makes the map for an app with no minimap and no clock of its own, as a still is', () => {
    const told: unknown[] = [];
    const { frame: _, ...still } = telling(told, () => PROPS);

    renderMounting(still, { withMinimap: false }).unmount();

    expect(told).toEqual([['open', { width: 0, height: 0 }], 'unavailable']);
  });

  test('makes no map while the app has nothing to show, and has none to let go', () => {
    const told: unknown[] = [];

    renderMounting(telling(told, () => null)).unmount();

    expect(told).toEqual([['open', { width: 0, height: 0 }]]);
  });

  test('leaves the error standing for an app with nothing to show in its place', () => {
    const told: unknown[] = [];
    const { unavailable: _, ...withoutFallback } = telling(told, () => PROPS);

    expect(() => renderMounting(withoutFallback)).toThrow(new MapUnavailableError(null).message);
    expect(told).toEqual([['open', { width: 0, height: 0 }]]);
  });

  test('refuses a page that lays out no element for the map, before the app is told anything', () => {
    const told: unknown[] = [];

    expect(() =>
      renderMounting(
        telling(told, () => PROPS),
        { withMap: false },
      ),
    ).toThrow("Missing the map's element");
    expect(told).toEqual([]);
  });
});
