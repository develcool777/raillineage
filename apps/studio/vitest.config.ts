import { citiesPlugin } from '@raillineage/core/citiesPlugin.utils';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { projectsOf } from '../../vitest.shared.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** How a test reaches the studio, from `~/` as its code does, and its factories, from `@test/`. */
const resolve = { alias: { '~': `${ROOT}src`, '@test': `${ROOT}test` } };

/**
 * The studio's helpers and stores (`test/unit/` mirrors `src/`), in node, and any of its components in
 * happy-dom (`*.spec.ts`), with the list of cities made as its build makes it (core's `citiesPlugin`).
 */
export default defineConfig({ test: { projects: projectsOf('studio', { resolve, plugins: [citiesPlugin()] }) } });
