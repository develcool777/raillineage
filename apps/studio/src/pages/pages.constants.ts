import { LISTED_CITIES } from '@raillineage/core/listed.constants';
import type { RouteRecordRaw } from 'vue-router';

/**
 * A city listed, as an address names it: one of their ids, each a slug, so none needs escaping in a route's
 * pattern. An address naming any other matches no city's page, so it shows the missing one, where it was asked.
 */
const CITY = `:city(${LISTED_CITIES.map(({ id }) => id).join('|')})`;

/**
 * The studio's pages, by their addresses: every city listed, to pick one; a city's video set up beside its
 * preview (`/<city>/`, `videoSetupAddressOf`) and the video as it is recorded (`/<city>/preview`,
 * `videoPagePathOf`), each of a city listed; and that nothing is at any other address. Each page is loaded
 * as it opens: the recorder's loads the video alone.
 */
export const ROUTES: RouteRecordRaw[] = [
  { path: '/', name: 'cities', component: () => import('~/pages/CitiesPage.vue') },
  { path: `/${CITY}/`, name: 'setup', component: () => import('~/pages/SetupPage.vue'), props: true },
  { path: `/${CITY}/preview`, name: 'preview', component: () => import('~/pages/PreviewPage.vue'), props: true },
  { path: '/:missing(.*)*', name: 'missing', component: () => import('~/pages/MissingPage.vue') },
];
