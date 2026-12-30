import { NetworkFacts } from '@raillineage/engine/facts.service';
import { fileOf } from '@raillineage/parser/files.utils';
import { DATA_FOLDER, listedCities, readCity } from '@raillineage/parser/stored.utils';
import { required } from '@raillineage/utils/required.utils';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, isRunnableDevEnvironment } from 'vite';
import { describe, expect, test, vi } from 'vitest';
import { citiesPlugin } from '../../../src/cities/citiesPlugin.utils';
import { LISTED_CITIES } from '../../../src/cities/listed.constants';
import type { citySummaryOf } from '../../../src/cities/listed.utils';

/** The list's module, whose code the plugin makes. */
const LISTED_FILE = fileURLToPath(new URL('../../../src/cities/listed.constants.ts', import.meta.url));

/** A module that reads the list: its code its own. */
const READER_FILE = fileURLToPath(new URL('../../../src/cities/listed.utils.ts', import.meta.url));

/**
 * Every city the parser lists, in its order, its network summed up today.
 *
 * @returns The cities, as the list should have them.
 */
const listedToday = () => listedCities().map(city => ({ id: city.id, ...NetworkFacts.create(readCity(city)).summary() }));

describe('CitiesPluginUtils', () => {
  describe('citiesPlugin', () => {
    test("makes the list as an app's build reads it: each city the parser lists, in its order, its network summed up today", () => {
      expect(LISTED_CITIES).toEqual(listedToday());
    });

    test('under a dev server, makes the list and nothing else, and watches the data: a change to it, before the list is made too, makes the list again and reloads the page, a change elsewhere neither', async () => {
      const server = await createServer({
        configFile: false,
        root: fileURLToPath(new URL('../../../', import.meta.url)),
        logLevel: 'silent',
        appType: 'custom',
        server: { middlewareMode: true, ws: false },
        optimizeDeps: { noDiscovery: true },
        plugins: [citiesPlugin()],
      });
      try {
        const { client, ssr } = server.environments;
        if (!isRunnableDevEnvironment(ssr)) throw new Error('a dev server runs its modules on the server');
        /** The list's module in each environment: whether it is made, or must be made again. */
        const made = () =>
          [client, ssr].map(environment => [...(environment.moduleGraph.getModulesByFile(LISTED_FILE) ?? [])].map(module => module.transformResult !== null));
        const sent = vi.spyOn(client.hot, 'send');
        await vi.waitFor(() => expect(server.watcher.getWatched()).toHaveProperty([DATA_FOLDER.slice(0, -1)]));
        const [city] = listedCities();
        const network = join(DATA_FOLDER, fileOf(required(city, 'a listed city'), 'network'));

        server.watcher.emit('all', 'change', network);
        expect([made(), sent.mock.calls]).toEqual([[[], []], [[{ type: 'full-reload' }]]]);

        await client.transformRequest(`/@fs${LISTED_FILE}`);
        await expect(ssr.runner.import(LISTED_FILE)).resolves.toHaveProperty(['LISTED_CITIES'], listedToday());
        const reader = await ssr.runner.import<{ citySummaryOf: typeof citySummaryOf }>(READER_FILE);
        expect(listedToday().map(listed => reader.citySummaryOf(listed.id))).toEqual(listedToday());

        server.watcher.emit('all', 'change', fileURLToPath(new URL('../../../package.json', import.meta.url)));
        expect([made(), sent.mock.calls]).toEqual([[[true], [true]], [[{ type: 'full-reload' }]]]);

        server.watcher.emit('all', 'change', network);
        expect([made(), sent.mock.calls]).toEqual([
          [[false], [false]],
          [[{ type: 'full-reload' }], [{ type: 'full-reload' }]],
        ]);
      } finally {
        await server.close();
      }
    });
  });
});
