import type { ListedCity } from './cities.types';

/**
 * Every city the apps list, in the menu's order, each its network summed up as the app was built
 * (`NetworkFacts.summary`): declared here, its code written by the app's build from the data
 * (`citiesPlugin`), never stored, so what is prerendered says the build's day. Without that build, there is
 * no list to import.
 */
export declare const LISTED_CITIES: readonly ListedCity[];
