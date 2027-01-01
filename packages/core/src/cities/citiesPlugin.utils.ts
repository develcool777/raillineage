import { NetworkFacts } from '@raillineage/engine/facts.service';
import { DATA_FOLDER, listedCities, readCity } from '@raillineage/parser/stored.utils';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { ListedCity } from './cities.types';

/** The list's module, as an app's build knows it: the file whose code the plugin makes. */
const LISTED_FILE = fileURLToPath(new URL('listed.constants.ts', import.meta.url));

/**
 * Every city the apps list, in the menu's order, each its network summed up today, by the network.
 *
 * @param root - The data's folder.
 * @returns The cities.
 */
const listedNow = (root: string): ListedCity[] => listedCities(root).map(city => ({ id: city.id, ...NetworkFacts.create(readCity(city)).summary() }));

/**
 * The list of cities an app shows (`LISTED_CITIES`), made as it is built, never stored: the parser's list
 * (`cities.json`), each city's network summed up on the build's day (`NetworkFacts.summary`), written as the
 * code of `listed.constants.ts`. Under the app's dev server, made again as the data changes, and the page
 * reloaded with it. For an app's build, in Node.
 *
 * @param root - The data's folder: the repository's, unless given.
 * @returns The plugin.
 */
export const citiesPlugin = (root: string = DATA_FOLDER): Plugin => ({
  name: 'raillineage:cities',
  load: id => (id === LISTED_FILE ? `export const LISTED_CITIES = ${JSON.stringify(listedNow(root))};` : undefined),
  configureServer: server => {
    server.watcher.add(root);
    server.watcher.on('all', (_event, file) => {
      if (!file.startsWith(root)) return;
      for (const environment of Object.values(server.environments)) {
        for (const listed of environment.moduleGraph.getModulesByFile(LISTED_FILE) ?? []) environment.moduleGraph.invalidateModule(listed);
      }
      server.environments.client.hot.send({ type: 'full-reload' });
    });
  },
});
