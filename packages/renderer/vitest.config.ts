import { defineConfig } from 'vitest/config';
import { benchmarksIn, projectsOf } from '../../vitest.shared.ts';

/**
 * The renderer's tests (`test/unit/` mirrors `src/`): its pure logic and its layers on the stand-in map
 * in node, every city's history and plans played through its player among them; the minimap,
 * `BasemapStill` and `TransitMap` with its minimap, which add elements of their own, in happy-dom
 * (`*.spec.ts`); and a frame of the largest city timed (`test/bench/`, `pnpm test-bench`).
 */
export default defineConfig({ test: { projects: projectsOf('renderer', { test: { benchmark: benchmarksIn('test/bench') } }) } });
