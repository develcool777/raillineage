import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { servedAddressOf } from '@raillineage/parser/served.utils';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import type { CityVideos } from '@raillineage/parser/video.types';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test } from 'vitest';
import type { ServedAnswer } from '@test/support/server.utils';
import { serveRoutes } from '@test/support/server.utils';
import { PROJECTS_ROUTE } from '~/features/video/city.constants';
import { useCityStore } from '~/features/video/city.store';

/**
 * Where the studio serves a city's network, from its base URL.
 *
 * @param city - The city, by its id.
 * @returns The route.
 */
const networkRoute = (city: string): string => `/${servedAddressOf(city, 'network')}`;

/**
 * Where the studio's dev server answers a city's videos.
 *
 * @param city - The city, by its id.
 * @returns The route.
 */
const videosRoute = (city: string): string => `${PROJECTS_ROUTE}/${city}`;

/** A city's videos as the dev server answers them: one that ends on its plan, saying something over it. */
const VIDEOS: CityVideos = {
  videos: [
    { id: 'test-2070', plan: planId('extension'), narration: ['It runs on.'], closing: [], thumbnail: { title: null, year: null, hook: null }, youtube: null },
  ],
  pronunciations: { Test: 'tˈɛst' },
};

describe('CityStore', () => {
  test('fetches the city asked for, its network from where the studio serves the data, as the parser reads it, and its videos from its dev server', async () => {
    setActivePinia(createPinia());
    const network = tinyNetwork();
    const asked = serveRoutes({ [networkRoute('kyiv')]: () => ({ body: network }), [videosRoute('kyiv')]: () => ({ body: VIDEOS }) });
    const store = useCityStore();
    await store.LOAD('kyiv');
    expect(asked).toEqual([
      { route: networkRoute('kyiv'), request: { method: 'GET' } },
      { route: videosRoute('kyiv'), request: { method: 'GET' } },
    ]);
    expect(store.city).toBe('kyiv');
    expect(store.network).toEqual(asCity(network));
    expect(store.videos).toEqual(VIDEOS);
    expect(store.error).toBeNull();
  });

  test('says why its network or its videos could not be fetched, and has neither', async () => {
    setActivePinia(createPinia());
    const store = useCityStore();
    serveRoutes({ [networkRoute('kyiv')]: () => ({ status: 404, body: {} }), [videosRoute('kyiv')]: () => ({ body: VIDEOS }) });
    await store.LOAD('kyiv');
    expect(store.error).toBe(`no network at ${networkRoute('kyiv')}: 404`);
    const refused = new TextEncoder().encode('kyiv/kyiv-2070.json: plan elsewhere: the city has no such plan');
    serveRoutes({ [networkRoute('kyiv')]: () => ({ body: tinyNetwork() }), [videosRoute('kyiv')]: () => ({ status: 500, bytes: refused }) });
    await store.LOAD('kyiv');
    expect(store.error).toBe(`no videos at ${videosRoute('kyiv')}: 500 kyiv/kyiv-2070.json: plan elsewhere: the city has no such plan`);
    expect([store.network, store.videos]).toEqual([null, null]);
  });

  test("lets a city's network and videos go as soon as another is asked for, and drops what comes for one no longer asked for", async () => {
    setActivePinia(createPinia());
    const network = tinyNetwork();
    const answers = new Map<string, (answer: ServedAnswer) => void>();
    const later = (city: string) => () => new Promise<ServedAnswer>(resolve => answers.set(city, resolve));
    const asked = serveRoutes({
      [networkRoute('warsaw')]: later('warsaw'),
      [networkRoute('lisbon')]: later('lisbon'),
      [networkRoute('kyiv')]: () => ({ body: network }),
      [videosRoute('warsaw')]: () => ({ body: VIDEOS }),
      [videosRoute('lisbon')]: () => ({ body: VIDEOS }),
      [videosRoute('kyiv')]: () => ({ body: { videos: [], pronunciations: {} } }),
    });
    const store = useCityStore();
    await store.LOAD('kyiv');
    const loads = [store.LOAD('warsaw'), store.LOAD('lisbon')];
    expect([store.network, store.videos]).toEqual([null, null]);
    await expect.poll(() => asked).toHaveLength(6);
    await store.LOAD('kyiv');
    answers.get('warsaw')?.({ body: network });
    answers.get('lisbon')?.({ status: 500, body: {} });
    await Promise.all(loads);
    expect(store.city).toBe('kyiv');
    expect(store.network).toEqual(asCity(network));
    expect(store.videos).toEqual({ videos: [], pronunciations: {} });
    expect(store.error).toBeNull();
  });
});
