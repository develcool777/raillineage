import { storedCities } from '@raillineage/parser/stored.utils';
import { globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { benchmarksIn, projectsOf } from '../../vitest.shared.ts';

/** Each city's own tests, a file to a city, in its country's folder: the one place a generic package names a city. */
const CITY_TESTS = fileURLToPath(new URL('test/cities/', import.meta.url));

/**
 * A camelCase name in kebab case: `northTown` as `north-town`.
 *
 * @param name - The name.
 * @returns It, in kebab case.
 */
const kebab = (name: string): string => name.replaceAll(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

/**
 * Refuses to start while a city's own test, or its benchmark, has no city:
 * `test/cities/southTestland/northTown.test.ts` checks the city the parser keeps in `south-testland/north-town/`.
 */
const assertTestsMirrorCities = (): void => {
  const kept = new Set(storedCities().map(city => `${city.country}/${city.id}`));
  const orphans = globSync('*/*.{test,bench}.ts', { cwd: CITY_TESTS }).filter(
    testPath =>
      !kept.has(
        testPath
          .replace(/\.(?:test|bench)\.ts$/, '')
          .split('/')
          .map(kebab)
          .join('/'),
      ),
  );
  if (orphans.length > 0) throw new Error(`A city's test checks a city the parser keeps; these have none:\n${orphans.join('\n')}`);
};

assertTestsMirrorCities();

/**
 * The network through time and every fact about it: `test/unit/` mirrors `src/`; `test/cities/` holds
 * what every city kept must hold (`cities.test.ts`) and each city's own facts, read from inside the
 * engine, with the largest city's benchmark (`pnpm test-bench`).
 */
export default defineConfig({ test: { projects: projectsOf('network', { test: { benchmark: benchmarksIn('test/cities') } }, ['test/unit', 'test/cities']) } });
