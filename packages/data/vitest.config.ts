import { storedCities } from '@raillineage/parser/stored.utils';
import { globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { projectsOf } from '../../vitest.shared.ts';

/** Each city's test, one to a city, in its country's folder. */
const CITY_TESTS = fileURLToPath(new URL('test/unit/cities/', import.meta.url));

/**
 * A camelCase name in kebab case: `tyneAndWear` as `tyne-and-wear`.
 *
 * @param name - The name.
 * @returns It, in kebab case.
 */
const kebab = (name: string): string => name.replaceAll(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

/**
 * Refuses to start while a city's test has no city: `test/unit/cities/unitedKingdom/tyneAndWear.test.ts`
 * plays the city the parser keeps in `united-kingdom/tyne-and-wear/`.
 */
const assertTestsMirrorCities = (): void => {
  const kept = new Set(storedCities().map(city => `${city.country}/${city.id}`));
  const orphans = globSync('*/*.test.ts', { cwd: CITY_TESTS }).filter(
    testPath =>
      !kept.has(
        testPath
          .replace(/\.test\.ts$/, '')
          .split('/')
          .map(kebab)
          .join('/'),
      ),
  );
  if (orphans.length > 0) throw new Error(`A city's test plays a city the parser keeps; these have none:\n${orphans.join('\n')}`);
};

assertTestsMirrorCities();

/**
 * The cities' tools and their tests: `test/unit/<feature>/` mirrors `src/<feature>/`, and
 * `test/unit/cities/` plays each city through the renderer.
 */
export default defineConfig({
  test: {
    projects: projectsOf('data', {
      test: {
        // `pnpm test-bench`: the work a visitor waits on, timed on the largest city. Vite's module runner
        // reads each export through a getter, which a hot loop pays for: every run pays it alike, so a run
        // set beside the last is fair, though each time reads a little high. (Node's own `import` cannot
        // run the renderer, whose imports leave off `.ts`.)
        benchmark: { include: ['test/bench/**/*.bench.ts'], suppressExportGetterWarnings: true },
      },
    }),
  },
});
