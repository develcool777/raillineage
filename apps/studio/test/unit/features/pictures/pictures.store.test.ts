import { BasemapStill } from '@raillineage/map/basemapStill.service';
import { fakeMap } from '@raillineage/map/testing/fakeMap';
import { readCity, storedCity } from '@raillineage/parser/stored.utils';
import { required } from '@raillineage/utils/required.utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test } from 'vitest';
import { usePictureStore } from '~/features/pictures/pictures.store';
import { pictureOf } from '~/features/pictures/pictures.utils';

/**
 * A still of what the store shows, on the map's stand-in for MapLibre, as core's composable would make it.
 *
 * @param store - The store, opened.
 * @returns The still.
 */
const stillOf = (store: ReturnType<typeof usePictureStore>) =>
  new BasemapStill({ ...required(store.shown ?? undefined, 'what the picture shows'), container: {} as HTMLElement, createMap: () => fakeMap().map });

describe('PictureStore', () => {
  test('opens on what the picture shows, ready once its still is made, and no longer once it is let go', () => {
    setActivePinia(createPinia());
    const store = usePictureStore();
    const kyiv = readCity(storedCity('kyiv'));
    expect([store.opened, store.shown, store.nothingToDraw]).toEqual([false, null, false]);
    store.OPEN(kyiv, 'light');
    expect(store.shown).toEqual(pictureOf(kyiv, 'light'));
    expect([store.nothingToDraw, store.pageState]).toEqual([false, 'loading']);
    const still = stillOf(store);
    store.ATTACH(still);
    expect(store.still).toBe(still);
    expect(store.pageState).toBe('ready');
    store.DETACH();
    expect([store.still, store.pageState]).toEqual([null, 'loading']);
  });

  test('opens afresh, its last still let go, and shows nothing for a network with no track', () => {
    setActivePinia(createPinia());
    const store = usePictureStore();
    const kyiv = readCity(storedCity('kyiv'));
    store.OPEN(kyiv, 'dark');
    store.ATTACH(stillOf(store));
    store.OPEN({ ...kyiv, segments: [], plans: {} }, 'dark');
    expect([store.shown, store.still, store.nothingToDraw, store.pageState]).toEqual([null, null, true, 'loading']);
  });
});
