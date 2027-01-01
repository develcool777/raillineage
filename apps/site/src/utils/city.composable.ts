import type { City } from '@raillineage/parser/city.types';
import { fetchCity, servedAddressOf } from '@raillineage/parser/served.utils';
import type { Ref } from 'vue';
import { useAsyncData, useRuntimeConfig } from '#imports';

/**
 * A city's network, fetched in the browser, where the map that draws it runs, the explorer's and a
 * video's, as the parser reads it (`fetchCity`). The base URL is joined here, as for the pictures: the browser would resolve a relative path
 * against the page's own address (/london/data/…).
 *
 * @param city - The city, by its id: the page's, which is mounted afresh for each.
 * @returns The network once fetched, and what went wrong, if anything.
 */
export const useCityNetwork = (city: string): { network: Ref<City | undefined>; error: Ref<Error | undefined> } => {
  const baseURL = useRuntimeConfig().app.baseURL;
  const { data, error } = useAsyncData(`network:${city}`, () => fetchCity(`${baseURL}${servedAddressOf(city, 'network')}`), { server: false });
  return { network: data, error };
};
