import { defineConfig } from 'vitest/config';
import { projectsOf } from '../../vitest.shared.ts';

/** What both apps are built on, tested in node: its wording (`test/unit/` mirrors `src/`). */
export default defineConfig({ test: { projects: projectsOf('core') } });
