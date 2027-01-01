import { NetworkFacts } from '@raillineage/network/facts.service';
import type { CityIndex, CityIndexEntry } from '@raillineage/parser/cityIndex.types';
import type { StoredCity } from '@raillineage/parser/files.types';
import type { Network } from '@raillineage/parser/network.types';
import { DATA_FOLDER, readCityIndex, readNetwork, storedCities, writeCityIndex } from '@raillineage/parser/stored.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import type { Report } from '../city.types.ts';
import { SUMMARY_DAY } from './summary.constants.ts';

/**
 * One city, summed up for the landing page: its name and country, and its network's summary
 * (`NetworkFacts.summary`), as of `SUMMARY_DAY`, whatever the clock says. Its picture is drawn apart,
 * by `pnpm data:previews`.
 *
 * @param network - The city's network.
 * @returns The city's entry.
 */
export const summaryOf = (network: Network): CityIndexEntry => ({
  name: network.meta.city,
  country: network.meta.country,
  ...NetworkFacts.create(network, { today: toTimestamp(SUMMARY_DAY) }).summary(),
});

/**
 * The cities in the order the list had them, which is the site's (hand-ordered, in the list of cities):
 * a city new to it goes after the last of its country, or last of all; one gone leaves it.
 *
 * @param summaries - Each city's summary, by id.
 * @param previous - The list as it was.
 * @returns The summaries, in the list's order.
 */
export const inListOrder = (summaries: CityIndex, previous: CityIndex): CityIndex => {
  const order = Object.keys(previous).filter(id => id in summaries);
  for (const [id, entry] of Object.entries(summaries)) {
    if (order.includes(id)) continue;
    const lastOfCountry = order.findLastIndex(other => summaries[other]?.country === entry.country);
    order.splice(lastOfCountry === -1 ? order.length : lastOfCountry + 1, 0, id);
  }
  return Object.fromEntries(order.map(id => [id, required(summaries[id], `city ${id}`)]));
};

/**
 * Sums up every city and writes the list of cities the site shows, keeping its order.
 *
 * @param report - Says what was written.
 * @param found - The cities: every city kept, unless given.
 * @param root - The data's folder, where the list is kept beside the countries: the repository's, unless given.
 * @throws Zod's error, if the parser refuses a city's network.
 * @throws {Error} If a city is not in its country's folder: then nothing is written.
 */
export const writeSummaries = (report: Report, found: StoredCity[] = storedCities(), root: string = DATA_FOLDER): void => {
  const summaries: CityIndex = Object.fromEntries(found.map(city => [city.id, summaryOf(readNetwork(city))]));
  const written = writeCityIndex(inListOrder(summaries, readCityIndex(root) ?? {}), root);
  report(`${written}: ${Object.keys(summaries).length} cities`);
};
