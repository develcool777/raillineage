import ui from '@nuxt/ui/vite';
import { citiesPlugin } from '@raillineage/core/citiesPlugin.utils';
import { ICON_SCAN, RESOLVED_ONCE } from '@raillineage/core/sources.constants';
import { coreIconsOf } from '@raillineage/core/sources.utils';
import { THEME, THEME_FONTS } from '@raillineage/core/theme.constants';
import { SERVED_FOLDER } from '@raillineage/parser/files.constants';
import { DATA_FOLDER, PROJECTS_FOLDER } from '@raillineage/parser/stored.utils';
import vue from '@vitejs/plugin-vue';
import { fontless } from 'fontless';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import { PROJECTS_ROUTE } from './src/features/video/city.constants.ts';
import { RECORD_ROUTE } from './src/features/video/record/record.constants.ts';
import { THUMBNAIL_TYPE } from './src/features/video/thumbnail/thumbnail.constants.ts';
import { VOICE_ROUTE } from './src/features/video/voice/voice.constants.ts';
import { RecordingJobs } from './src/node/jobs/jobs.service.ts';
import { CACHE_FOLDER, VIDEOS_FOLDER } from './src/node/recorder/recorder.constants.ts';
import { PAGE_ORIGINS } from './src/node/recorder/recording.constants.ts';
import { recorderPlugin } from './src/node/requests/recorderPlugin.utils.ts';
import { Voice } from './src/node/voice/voice.service.ts';

/** The studio's folder, where its collection of icons is installed. */
const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Where the studio's code is, which its imports name `~/`. */
const SOURCE = fileURLToPath(new URL('src', import.meta.url));

/**
 * What the studio's Node side writes as it runs, which no page imports: Chrome's profile, which changes all through a
 * recording, the voice's model and sentences, a recording's status, and the videos.
 */
const WRITTEN = [CACHE_FOLDER, VIDEOS_FOLDER];

/** The data, served where the site serves it (`/data/`), for the parser's door in the browser (`fetchCity`, `servedAddressOf`). */
const dataServed = (): Plugin => ({
  name: 'raillineage-data',
  apply: 'serve',
  configureServer: server => {
    server.middlewares.use(`/${SERVED_FOLDER}`, sirv(DATA_FOLDER, { dev: true }));
  },
});

/**
 * The videos' projects watched, as the data is (`citiesPlugin`): one edited, or its city's pronunciations, the page
 * loads again, and asks for its city's videos as they now are (`projectsAnswerOf`).
 */
const projectsWatched = (): Plugin => ({
  name: 'raillineage-projects',
  apply: 'serve',
  configureServer: server => {
    server.watcher.add(PROJECTS_FOLDER);
    server.watcher.on('all', (_event, file) => {
      if (file.startsWith(PROJECTS_FOLDER)) server.environments.client.hot.send({ type: 'full-reload' });
    });
  },
});

/**
 * The studio, on plain Vite: Vue, and Nuxt UI on its Vite plugin, as core's specs render on it, with the theme
 * both apps share and every icon bundled, the studio's and core's components' (`coreIconsOf`), its code read for
 * them as core's is (`ICON_SCAN`), none fetched from Iconify; the theme's type, as the site fetches it (`THEME_FONTS`,
 * through fontless, which the site's Nuxt Fonts is built on), so a video's words are drawn as the site's are, and a
 * thumbnail's at its one weight (`THUMBNAIL_TYPE`); the list of
 * cities, as each app's build makes it (`citiesPlugin`); the data, and the videos' projects, watched; the recordings,
 * the voice and a city's videos, where the video's pages ask for them (`recorderPlugin`, the studio's Node side's,
 * with its recordings and its voice); and Nuxt UI
 * resolved from the studio's folder alone (`RESOLVED_ONCE`). Served where the recorder looks for the video page
 * (`PAGE_ORIGINS`), on that port or none, watching what the pages are made of, never what the Node side writes
 * (`WRITTEN`).
 */
export default defineConfig(async () => ({
  plugins: [
    vue(),
    ui({ ui: THEME, icon: { clientBundle: { scan: ICON_SCAN, icons: await coreIconsOf(ROOT) } }, autoImport: false, components: false, colorMode: false }),
    fontless({ ...THEME_FONTS, families: [{ name: THUMBNAIL_TYPE.name, weights: [THUMBNAIL_TYPE.weight] }] }),
    citiesPlugin(),
    dataServed(),
    projectsWatched(),
    recorderPlugin({ record: RECORD_ROUTE, voice: VOICE_ROUTE, projects: PROJECTS_ROUTE }, { jobs: new RecordingJobs(), voice: new Voice() }),
  ],
  resolve: { alias: { '~': SOURCE }, dedupe: [...RESOLVED_ONCE] },
  server: {
    port: Number(new URL(PAGE_ORIGINS.video).port),
    strictPort: true,
    watch: { ignored: (file: string) => WRITTEN.some(folder => file === folder || file.startsWith(`${folder}/`)) },
  },
}));
