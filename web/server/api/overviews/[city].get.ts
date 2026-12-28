import { readNetwork, readStory, storedCity } from '@raillineage/parser/stored.utils';
import { createError, defineEventHandler, getRouterParam } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import { cityOverviewOf } from '~/features/overview/cityOverview.utils';
import { isCity } from '~/utils/city.utils';

/**
 * A city's overview, worked out from its network, with its story where it has one: what its page is
 * prerendered with as the site is built (`useCityOverview`). Nothing serves it once published: the site
 * is static files, each overview page with its own answer beside it (`_payload.json`). Both are read by
 * the parser, checked, from the data's folder, which the build names (`runtimeConfig.dataFolder`).
 */
export default defineEventHandler(event => {
  const city = getRouterParam(event, 'city');
  if (!isCity(city)) throw createError({ statusCode: 404, statusMessage: `No city ${String(city)}` });
  const kept = storedCity(city, useRuntimeConfig(event).dataFolder);
  return cityOverviewOf(city, readNetwork(kept), readStory(kept));
});
