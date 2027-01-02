import { LISTED_CITIES } from '@raillineage/core/listed.constants';
import { CITY_PICTURES } from '@raillineage/parser/files.constants';
import { keysOf } from '@raillineage/utils/collection.utils';
import { describe, expect, test } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { videoAskedOf, videoSetupAddressOf } from '~/features/video/video.utils';
import { picturePagePathOf } from '~/node/pictures/pictures.utils';
import { videoPagePathOf } from '~/node/recorder/recording.utils';
import { thumbnailPagePathOf } from '~/node/thumbnail/thumbnailPage.utils';
import { ROUTES } from '~/pages/pages.constants';

/** The studio's router, on no browser's history: it matches an address without opening its page. */
const router = createRouter({ history: createMemoryHistory(), routes: ROUTES });

describe('PagesConstants', () => {
  test("opens a city's video set up, the video as it is recorded, its thumbnail and its pictures, at the addresses the studio and its commands make", () => {
    const setup = videoSetupAddressOf('kyiv', videoAskedOf({ plan: 'kyiv-2070', view: '2d' }));
    expect(router.resolve(setup)).toMatchObject({ name: 'setup', params: { city: 'kyiv' }, href: setup });
    expect(router.resolve(videoPagePathOf('kyiv'))).toMatchObject({ name: 'preview', params: { city: 'kyiv' }, href: '/kyiv/preview' });
    expect(router.resolve(thumbnailPagePathOf('kyiv'))).toMatchObject({ name: 'thumbnail', params: { city: 'kyiv' }, href: '/kyiv/thumbnail' });
    expect(router.resolve(picturePagePathOf('kyiv', 'social'))).toMatchObject({
      name: 'picture',
      params: { city: 'kyiv', picture: 'social' },
      href: '/kyiv/picture/social',
    });
    expect(router.resolve('/')).toMatchObject({ name: 'cities' });
  });

  test("opens every city listed's pages, each by its id", () => {
    expect(LISTED_CITIES.filter(({ id }) => router.resolve(videoPagePathOf(id)).name !== 'preview')).toEqual([]);
    const pictures = LISTED_CITIES.flatMap(({ id }) => keysOf(CITY_PICTURES).map(picture => picturePagePathOf(id, picture)));
    expect(pictures.filter(path => router.resolve(path).name !== 'picture')).toEqual([]);
  });

  test("opens a city's pages only for a city listed: for any other, the missing page, at the address asked", () => {
    expect(router.resolve('/nowhere/preview?view=2d#end')).toMatchObject({ name: 'missing', href: '/nowhere/preview?view=2d#end' });
    expect(router.resolve('/nowhere/')).toMatchObject({ name: 'missing', href: '/nowhere/' });
    expect(router.resolve('/nowhere/thumbnail')).toMatchObject({ name: 'missing', href: '/nowhere/thumbnail' });
    expect(router.resolve('/nowhere/picture/dark')).toMatchObject({ name: 'missing', href: '/nowhere/picture/dark' });
    expect(router.resolve('/kyivs/')).toMatchObject({ name: 'missing', href: '/kyivs/' });
  });

  test('has nothing at any other address', () => {
    expect(router.resolve('/kyiv/preview/more')).toMatchObject({ name: 'missing', href: '/kyiv/preview/more' });
    expect(router.resolve('/kyiv/picture/night')).toMatchObject({ name: 'missing', href: '/kyiv/picture/night' });
  });
});
