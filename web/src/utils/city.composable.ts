import type { Network } from '@raillineage/parser/network.types';
import { fetchNetwork, servedAddressOf } from '@raillineage/parser/served.utils';
import type { Ref } from 'vue';
import { useAsyncData, useRuntimeConfig } from '#imports';

/**
 * A city's network, fetched in the browser, where the map that draws it runs: the explorer's and a
 * video's. The base URL is joined here, as for the pictures: the browser would resolve a relative path
 * against the page's own address (/london/data/…).
 *
 * @param city - The city, by its id: the page's, which is mounted afresh for each.
 * @returns The network once fetched, and what went wrong, if anything.
 */
export const useCityNetwork = (city: string): { network: Ref<Network | undefined>; error: Ref<Error | undefined> } => {
  const baseURL = useRuntimeConfig().app.baseURL;
  const { data, error } = useAsyncData(`network:${city}`, () => fetchNetwork(`${baseURL}${servedAddressOf(city, 'network')}`), { server: false });
  return { network: data, error };
};
