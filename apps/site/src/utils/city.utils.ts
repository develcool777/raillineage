/**
 * A city's overview, as the site publishes it: with a slash, as every page.
 *
 * @param city - A city id.
 * @returns Its path: `/<city>/overview/`.
 */
export const overviewPathOf = (city: string): string => `/${city}/overview/`;
