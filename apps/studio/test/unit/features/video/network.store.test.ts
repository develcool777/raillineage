import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { servedAddressOf } from '@raillineage/parser/served.utils';
import { asCity } from '@raillineage/parser/testing/ids';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test } from 'vitest';
import type { ServedAnswer } from '@test/support/server.utils';
import { serveRoutes } from '@test/support/server.utils';
import { useNetworkStore } from '~/features/video/network.store';

/**
 * Where the studio serves a city's network, from its base URL.
 *
 * @param city - The city, by its id.
 * @returns The route.
 */
const networkRoute = (city: string): string => `/${servedAddressOf(city, 'network')}`;

describe('NetworkStore', () => {
  test('fetches the city asked for from where the studio serves the data, its network as the parser reads it', async () => {
    setActivePinia(createPinia());
    const network = tinyNetwork();
    const asked = serveRoutes({ [networkRoute('kyiv')]: () => ({ body: network }) });
    const store = useNetworkStore();
    await store.LOAD('kyiv');
    expect(asked).toEqual([{ route: networkRoute('kyiv'), request: { method: 'GET' } }]);
    expect(store.city).toBe('kyiv');
    expect(store.network).toEqual(asCity(network));
    expect(store.error).toBeNull();
  });

  test('says why a network could not be fetched, and has none', async () => {
    setActivePinia(createPinia());
    serveRoutes({ [networkRoute('kyiv')]: () => ({ status: 404, body: {} }) });
    const store = useNetworkStore();
    await store.LOAD('kyiv');
    expect(store.network).toBeNull();
    expect(store.error).toBe(`no network at ${networkRoute('kyiv')}: 404`);
  });

  test("lets a city's network go as soon as another is asked for, and drops what comes for one no longer asked for", async () => {
    setActivePinia(createPinia());
    const network = tinyNetwork();
    const answers = new Map<string, (answer: ServedAnswer) => void>();
    const later = (city: string) => () => new Promise<ServedAnswer>(resolve => answers.set(city, resolve));
    const asked = serveRoutes({
      [networkRoute('warsaw')]: later('warsaw'),
      [networkRoute('lisbon')]: later('lisbon'),
      [networkRoute('kyiv')]: () => ({ body: network }),
    });
    const store = useNetworkStore();
    await store.LOAD('kyiv');
    const loads = [store.LOAD('warsaw'), store.LOAD('lisbon')];
    expect(store.network).toBeNull();
    await expect.poll(() => asked).toHaveLength(3);
    await store.LOAD('kyiv');
    answers.get('warsaw')?.({ body: network });
    answers.get('lisbon')?.({ status: 500, body: {} });
    await Promise.all(loads);
    expect(store.city).toBe('kyiv');
    expect(store.network).toEqual(asCity(network));
    expect(store.error).toBeNull();
  });
});
