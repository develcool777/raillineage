import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { standInMap } from '@raillineage/map/testing/standInMap';
import type { Network, PlanId } from '@raillineage/parser/network.types';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test, vi } from 'vitest';
import { WIDE } from '@test/support/composition.utils';
import { videoEndingOn, videosOf } from '@test/support/videos.utils';
import { NETWORK_AREA, THUMBNAIL_FACE } from '~/features/video/thumbnail/thumbnail.constants';
import { useThumbnailStore } from '~/features/video/thumbnail/thumbnail.store';
import type { ThumbnailOpening } from '~/features/video/thumbnail/thumbnail.types';
import { roomAround } from '~/features/video/thumbnail/thumbnail.utils';
import { VIDEO_MAP_TEXT } from '~/features/video/video.constants';

/**
 * The page's typefaces, as a thumbnail loads its words' in them: each face asked for loaded, or none.
 *
 * @param has - Whether the page has the face: it does unless told.
 * @returns The typefaces, and the faces asked for.
 */
const fontsWith = (has = true) => {
  const asked: string[] = [];
  const fonts: ThumbnailOpening['fonts'] = {
    load: face => {
      asked.push(face);
      return Promise.resolve(has ? [{} as FontFace] : []);
    },
  };
  return { fonts, asked };
};

/**
 * A thumbnail opened on a network in a wide frame, of a video ending on a plan if one is named.
 *
 * @param network - The city's network.
 * @param plan - The plan its video ends on; `null` for no video, the network at rest.
 * @param words - Whether its words are asked for: they are unless told.
 * @returns The store, and the faces its words waited for.
 */
const opened = (network: Network, plan: PlanId | null, words = true) => {
  setActivePinia(createPinia());
  const store = useThumbnailStore();
  const video = plan === null ? null : videoEndingOn(plan);
  const { fonts, asked } = fontsWith();
  store.OPEN({ network: asCity(network), videos: videosOf(video), asked: { video: video?.id ?? null, words }, size: WIDE, fonts });
  return { store, asked };
};

describe('ThumbnailStore', () => {
  test('opens on the network with the plan its video ends on built, at rest, dark and flat, its stations unnamed, on a bare basemap, framed in its part of the picture', () => {
    const { store } = opened(planOnlyNetwork(), planId('second'));
    const facts = required(store.facts ?? undefined, 'the network opened');
    expect(facts.plan).toBe('second');
    expect(store.mapProps).toEqual({
      facts,
      text: VIDEO_MAP_TEXT,
      time: facts.playheads.end(),
      theme: 'dark',
      viewMode: '2d',
      stationLabels: false,
      basemap: 'bare',
      padding: roomAround(NETWORK_AREA, WIDE),
    });
  });

  test('opens a network today with no video, and one never built on its first plan, as the engine opens it', () => {
    const today = opened(tinyNetwork(), null).store;
    expect(today.facts?.plan).toBeNull();
    expect(today.mapProps?.time).toEqual(today.facts?.playheads.today());
    expect(opened(planOnlyNetwork(), null).store.facts?.plan).toBe('first');
  });

  test("writes its video's words, in the city's own where it gives none, or none for the map alone", () => {
    expect(opened(tinyNetwork(), null).store.words).toEqual({ title: 'METRO', year: '1900', hook: null });
    expect(opened(tinyNetwork(), null, false).store.words).toBeNull();
  });

  test("is ready once its map is, the network framed in it at once, and its words' type loaded", async () => {
    const { store, asked } = opened(planOnlyNetwork(), planId('first'));
    const { map, commands } = standInMap();
    store.ATTACH(map);
    expect(store.pageState).toBe('loading');
    store.MAP_READY();
    store.MAP_READY();
    expect(commands).toEqual([{ name: 'fitNetwork', args: [0] }]);
    await vi.waitFor(() => expect(store.pageState).toBe('ready'));
    expect(asked).toEqual([THUMBNAIL_FACE]);
  });

  test('is ready once its map is, with no type to wait for the map alone', () => {
    const { store, asked } = opened(tinyNetwork(), null, false);
    store.ATTACH(standInMap().map);
    store.MAP_READY();
    expect(store.pageState).toBe('ready');
    expect(asked).toEqual([]);
  });

  test('frames nothing with no map, and is not ready once its map is let go', () => {
    const { store } = opened(tinyNetwork(), null, false);
    store.MAP_READY();
    expect(store.pageState).toBe('loading');
    store.ATTACH(standInMap().map);
    store.MAP_READY();
    store.DETACH();
    expect([store.map, store.pageState]).toEqual([null, 'loading']);
  });

  test("says so of a page that does not have its words' type", async () => {
    setActivePinia(createPinia());
    await expect(useThumbnailStore().LOAD_TYPE(fontsWith(false).fonts)).rejects.toThrow(
      `the page has no ${THUMBNAIL_FACE}: its words would be drawn in another type`,
    );
  });
});
