import type { ListedCity } from '@raillineage/core/cities.types';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import { DATA_FOLDER, listedCities, readCity } from '@raillineage/parser/stored.utils';
import { addTypeTemplate, addVitePlugin, defineNuxtModule } from 'nuxt/kit';
import type { Plugin } from 'vite';

/** What the site's pages import their list of cities from. */
const LIST_MODULE = 'virtual:cities';

/** The list's id inside the build: marked as no file's, as a virtual module's is. */
const LIST_ID = `\0${LIST_MODULE}`;

/**
 * Every city the site lists, in the menu's order, each its network summed up today, by the network.
 *
 * @param root - The data's folder.
 * @returns The cities.
 */
const listedNow = (root: string): ListedCity[] => listedCities(root).map(city => ({ id: city.id, ...NetworkFacts.create(readCity(city)).summary() }));

/**
 * The site's list of cities, worked out as it is built, never stored: the parser's list (`cities.json`), each city's
 * network summed up on the build's day (`NetworkFacts.summary`), what its pages import as `virtual:cities`. Under
 * `pnpm dev`, worked out again as the data changes, and the page reloaded with it.
 *
 * @param root - The data's folder: the repository's, unless given.
 * @returns The plugin.
 */
export const citiesPlugin = (root: string = DATA_FOLDER): Plugin => ({
  name: 'raillineage:cities',
  resolveId: id => (id === LIST_MODULE ? LIST_ID : undefined),
  load: id => (id === LIST_ID ? `export const LISTED_CITIES = ${JSON.stringify(listedNow(root))};` : undefined),
  configureServer: server => {
    server.watcher.add(root);
    server.watcher.on('all', (_event, file) => {
      if (!file.startsWith(root)) return;
      for (const environment of Object.values(server.environments)) {
        const listed = environment.moduleGraph.getModuleById(LIST_ID);
        if (listed) environment.moduleGraph.invalidateModule(listed);
      }
      server.environments.client.hot.send({ type: 'full-reload' });
    });
  },
});

/**
 * The list of cities, worked out for the site's pages as they are built (`citiesPlugin`), and its type for
 * TypeScript. The pages' tests take the plugin too (`vitest.config.ts`).
 */
export default defineNuxtModule({
  meta: { name: 'cities' },
  setup: () => {
    addVitePlugin(citiesPlugin());
    addTypeTemplate({
      filename: 'types/cities.d.ts',
      getContents: () =>
        [
          `declare module '${LIST_MODULE}' {`,
          "  import type { ListedCity } from '@raillineage/core/cities.types';",
          "  /** Every city the site lists, in the menu's order, its network summed up as the site was built. */",
          '  export const LISTED_CITIES: ListedCity[];',
          '}',
          '',
        ].join('\n'),
    });
  },
});
