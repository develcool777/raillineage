/**
 * The list of cities (`cities.json`): the cities the site lists, by their folders, in the menu's order. The one thing
 * about the cities kept by hand beside their files: which are listed, and in what order. What a list shows of each,
 * its name and its counts, is its network's, worked out from it; a city's folder can be kept before it is listed.
 */

/** Each country's folder, in the menu's order, with its cities' ids (their folders in it), in theirs. */
export type CityList = Record<string, string[]>;
