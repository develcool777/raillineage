import { servedNetwork, servedStory } from '@raillineage/schema/served.utils';
import { createError, defineEventHandler, getRouterParam } from 'h3';
import { useStorage } from 'nitropack/runtime';
import { cityOverviewOf } from '~/features/overview/cityOverview.utils';
import { isCity, networkFileOf, storyFileOf } from '~/utils/city.utils';

/**
 * A city's overview, worked out from its network, with its story where it has one: what its page is prerendered with as the site is
 * built (`useCityOverview`). Nothing serves it once published: the site is static files, each overview
 * page with its own answer beside it (`_payload.json`). Both come from the build's server assets
 * (`nitro.serverAssets` in `nuxt.config.ts`), as the prerenderer serves none of `public/`.
 */
export default defineEventHandler(async event => {
  const city = getRouterParam(event, 'city');
  if (!isCity(city)) throw createError({ statusCode: 404, statusMessage: `No city ${String(city)}` });
  const kept = useStorage('assets:cities');
  const [network, story] = await Promise.all([kept.getItem(networkFileOf(city)), kept.getItem(storyFileOf(city))]);
  return cityOverviewOf(city, servedNetwork(network), story === null ? null : servedStory(story));
});
