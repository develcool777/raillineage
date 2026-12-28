import { listedCities, readNetwork, readStory } from '@raillineage/parser/stored.utils';
import { createError, defineEventHandler, getRouterParam } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import { cityOverviewOf } from '~/features/overview/cityOverview.utils';

/**
 * A city's overview, worked out from its network, with its story where it has one: what its page is
 * prerendered with as the site is built (`useCityOverview`). Nothing serves it once published: the site
 * is static files, each overview page with its own answer beside it (`_payload.json`). The city is one
 * the site lists, and its files are read by the parser, checked, from the data's folder, which the build
 * names (`runtimeConfig.dataFolder`).
 */
export default defineEventHandler(event => {
  const city = getRouterParam(event, 'city');
  const kept = listedCities(useRuntimeConfig(event).dataFolder).find(listed => listed.id === city);
  if (!kept) throw createError({ statusCode: 404, statusMessage: `No city ${String(city)}` });
  return cityOverviewOf(kept.id, readNetwork(kept), readStory(kept));
});
