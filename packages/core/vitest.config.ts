import ui from '@nuxt/ui/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';
import { projectsOf } from '../../vitest.shared.ts';
import { citiesPlugin } from './src/cities/citiesPlugin.utils.ts';
import { ICON_SCAN } from './src/theme/sources.constants.ts';
import { THEME } from './src/theme/theme.constants.ts';

/**
 * Nuxt UI as core's components are rendered on in its tests, as an app renders them: the theme both apps
 * share, nothing of Nuxt (what a component uses, it imports), and the icons they name bundled, found in its
 * code as an app finds core's (`ICON_SCAN`), so none is fetched from Iconify.
 */
const NUXT_UI = ui({
  ui: THEME,
  icon: { clientBundle: { scan: ICON_SCAN } },
  autoImport: false,
  components: false,
  router: false,
  colorMode: false,
});

/**
 * What both apps are built on (`test/unit/` mirrors `src/`): its helpers in node, and its components in
 * happy-dom (`*.spec.ts`), rendered in plain Vue on Nuxt UI's Vite plugin; the list of cities made as an
 * app's build makes it (`citiesPlugin`).
 */
export default defineConfig({ test: { projects: projectsOf('core', { plugins: [vue(), NUXT_UI, citiesPlugin()] }) } });
