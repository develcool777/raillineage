import { defineConfig } from 'vitest/config';
import { projectsOf } from '../../vitest.shared.ts';

/** The repo's own tools (`test/unit/` mirrors `src/`): the house's lint rules, what `pnpm test-mutation` runs and how it keeps score, and the commands that keep the data. */
export default defineConfig({ test: { projects: projectsOf('tooling') } });
