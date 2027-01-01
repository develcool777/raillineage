import { LISTED_CITIES } from '@raillineage/core/listed.constants';
import { videoPagePathOf } from '@raillineage/video/recording.utils';
import { describe, expect, test } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { videoAskedOf, videoSetupAddressOf } from '~/features/video/video.utils';
import { ROUTES } from '~/pages/pages.constants';

/** The studio's router, on no browser's history: it matches an address without opening its page. */
const router = createRouter({ history: createMemoryHistory(), routes: ROUTES });

describe('PagesConstants', () => {
  test("opens a city's video set up and the video as it is recorded, at the addresses the studio and the recorder make", () => {
    const setup = videoSetupAddressOf('kyiv', videoAskedOf({ plan: 'kyiv-2070', view: '2d' }));
    expect(router.resolve(setup)).toMatchObject({ name: 'setup', params: { city: 'kyiv' }, href: setup });
    expect(router.resolve(videoPagePathOf('kyiv'))).toMatchObject({ name: 'preview', params: { city: 'kyiv' }, href: '/kyiv/preview' });
    expect(router.resolve('/')).toMatchObject({ name: 'cities' });
  });

  test("opens every city listed's pages, each by its id", () => {
    expect(LISTED_CITIES.filter(({ id }) => router.resolve(videoPagePathOf(id)).name !== 'preview')).toEqual([]);
  });

  test("opens a city's pages only for a city listed: for any other, the missing page, at the address asked", () => {
    expect(router.resolve('/nowhere/preview?view=2d#end')).toMatchObject({ name: 'missing', href: '/nowhere/preview?view=2d#end' });
    expect(router.resolve('/nowhere/')).toMatchObject({ name: 'missing', href: '/nowhere/' });
    expect(router.resolve('/kyivs/')).toMatchObject({ name: 'missing', href: '/kyivs/' });
  });

  test('has nothing at any other address', () => {
    expect(router.resolve('/kyiv/preview/more')).toMatchObject({ name: 'missing', href: '/kyiv/preview/more' });
  });
});
