import { defineConfig } from 'vitest/config';
import { projectsOf } from '../../vitest.shared.ts';

/** The cities' tools and their tests: `test/unit/<feature>/` mirrors `src/<feature>/`. */
export default defineConfig({ test: { projects: projectsOf('data') } });
