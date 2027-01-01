import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { house, ROOT, STUDIO_NODE } from './shared.js';

/**
 * The packages, each by its folder, and those it takes of the others: ARCHITECTURE.md's table of packages,
 * its last column. One way, `utils ← parser ← engine ← map ← core ← site, studio`, the repo's tools beside
 * them; none takes the tools, which the lint itself loads.
 */
const PACKAGES = {
  'packages/utils': [],
  'packages/parser': ['packages/utils'],
  'packages/engine': ['packages/utils', 'packages/parser'],
  'packages/map': ['packages/utils', 'packages/parser', 'packages/engine'],
  'packages/core': ['packages/utils', 'packages/parser', 'packages/engine', 'packages/map'],
  'packages/tooling': ['packages/utils', 'packages/parser', 'packages/engine', 'packages/map'],
  'apps/site': ['packages/utils', 'packages/parser', 'packages/engine', 'packages/map', 'packages/core'],
  'apps/studio': ['packages/utils', 'packages/parser', 'packages/engine', 'packages/map', 'packages/core'],
};

/** The workspace's packages, by folder, as pnpm-workspace.yaml has them: each of `packages/` and `apps/` with its package.json. */
const WORKSPACE = ['packages', 'apps'].flatMap(parent =>
  readdirSync(join(ROOT, parent))
    .map(name => `${parent}/${name}`)
    .filter(folder => existsSync(join(ROOT, folder, 'package.json'))),
);

/** Where the table and the workspace part: a package with no row, which nothing would hold, or a row with no package. */
const UNMATCHED = [
  ...WORKSPACE.filter(folder => !Object.hasOwn(PACKAGES, folder)).map(folder => `${folder} has no row`),
  ...Object.keys(PACKAGES)
    .filter(folder => !WORKSPACE.includes(folder))
    .map(folder => `${folder} is no package`),
];
if (UNMATCHED.length > 0) {
  throw new Error(
    `The table of packages (ARCHITECTURE.md, \`PACKAGES\` in eslint/imports.config.js) holds every package, by its folder: ${UNMATCHED.join('; ')}.`,
  );
}

/**
 * What each package may not import: every other package its row does not name, by folder, so an import is
 * judged by where it leads, whatever it is written as, its types too.
 */
const ONE_WAY = Object.entries(PACKAGES).map(([folder, takes]) => {
  const taken = takes.length > 0 ? `only ${takes.map(each => basename(each)).join(', ')}` : 'none of the others';
  return {
    target: `./${folder}`,
    from: Object.keys(PACKAGES)
      .filter(other => other !== folder && !takes.includes(other))
      .map(other => `./${other}`),
    message: `${basename(folder)} takes ${taken}: the packages depend one way, each on those its row of ARCHITECTURE.md's table names.`,
  };
});

/**
 * What source past the parser takes of the format: its ids and the parts the city keeps as written, never
 * the file's own form (`Network` and its parts, its dates strings, its optional parts left out). A city's
 * network is read as a `City`, normalised once, the same whoever reads it (`readCity`, `fetchCity`); a
 * test writes one as its file is (`tinyNetwork()`) and makes it a city by `asCity`.
 */
const WRITTEN_FORMAT = {
  group: ['@raillineage/parser/network.types'],
  importNames: ['Network', 'NetworkInfo', 'Line', 'LineAlias', 'Station', 'FormerName', 'Suspension', 'Segment', 'SegmentLine', 'Plan'],
  message:
    "Past the parser a city's network is a `City` (`@raillineage/parser/city.types`), read by `readCity` or `fetchCity`: the file's own form is the parser's.",
};

/** The commands and the repo's tools run under Node's type stripping, which finds a file only by its whole name: a module's `.ts`, a JSON file's `.json`. */
const NAMED_FILE = {
  regex: String.raw`^\.{1,2}/.*(?<!\.ts)(?<!\.json)$`,
  allowTypeImports: true,
  message: 'A runtime import names its file, `.ts` included: Node runs this code as it is, its types stripped.',
};

/** The packages below core draw and answer for any page: Vue, its stores, Nuxt and Nuxt UI are the apps', and the Vue they share core's. */
const NO_VUE = {
  regex: String.raw`^(vue|pinia|nuxt)($|/)|^(#|@vueuse/|@nuxt/|@nuxtjs/)|\.vue$`,
  message: "The packages below core know no Vue: the map takes props, commands and listeners, and the Vue both apps share is core's.",
};

/** The studio's Node side runs in Node, as it is: Vue, its stores, Nuxt UI and the components are its pages'. */
const VUE_IN_NODE = {
  regex: NO_VUE.regex,
  message: "The studio's Node side runs in Node: Vue, its stores, Nuxt UI and the components are its pages', never what records them.",
};

/** Only the map takes MapLibre, its worker too: what it is built from runs anywhere, and what is built on it draws through it. */
const NO_MAPLIBRE = {
  group: ['maplibre-gl', 'maplibre-gl/*'],
  message:
    'Only the map package takes MapLibre, its worker too: utils, parser and engine run and are tested anywhere, and an app mounts the map with core (`useTransitMap`), never MapLibre itself.',
};

/**
 * What both apps are built on takes nothing of Nuxt: each module imports what it uses, so it runs under Nuxt
 * and plain Vite alike. Nuxt UI is both apps', on its Vite plugin in plain Vite.
 */
const NO_NUXT = {
  regex: '^(#|nuxt($|/)|@nuxt/(?!ui($|/))|@nuxtjs/)',
  message:
    "core is both apps': nothing of Nuxt (`#imports`, `#app`, `#components`, its modules), so it runs under Nuxt and plain Vite alike. Import what it uses, Nuxt UI's components by their path.",
};

/**
 * Core's modules for an app's build, and their tests, may take Nuxt Icon's own tools (`@nuxt/icon/utils`), which Nuxt
 * UI's Vite plugin bundles an app's icons with under plain Vite as Nuxt does: core's icons are found and kept as an app's own.
 */
const NO_NUXT_BUT_ICONS = { ...NO_NUXT, regex: '^(#|nuxt($|/)|@nuxt/(?!ui($|/)|icon/utils$)|@nuxtjs/)' };

/** The studio is plain Vue on Vite: nothing of Nuxt but Nuxt UI, on its Vite plugin, so what it uses it imports, as core's components do. */
const NUXT_IN_STUDIO = {
  regex: NO_NUXT.regex,
  message:
    "The studio is plain Vue on Vite: nothing of Nuxt (`#imports`, `#app`, `#components`, its modules). Import what it uses, Nuxt UI's components by their path, as core's components do.",
};

/** What a `*.utils.ts` may not take at run time: a store, a composable, Vue, the map. Its types are erased, so they may. */
const IMPURE = {
  regex: String.raw`^(vue|pinia|#imports|maplibre-gl|@vueuse/.*)$|\.(store|composable)(\.ts)?$`,
  allowTypeImports: true,
  message: 'A utils file is pure: no store, composable, Vue or map. Take what it needs as arguments, or move this into a store or composable.',
};

/**
 * What the map's planning takes, which runs and is tested anywhere: nothing of MapLibre, its types
 * neither; and at run time only its own modules and the packages beneath the map, never the drawing.
 * The map's types are erased, so it may take those.
 */
const PLANNING_ALONE = [
  { group: ['maplibre-gl', 'maplibre-gl/*'], message: "The map's planning runs anywhere: nothing of MapLibre, its types neither." },
  {
    regex: String.raw`^\.\./`,
    allowTypeImports: true,
    message:
      "The map's planning runs anywhere: at run time it takes only its own modules and the packages beneath the map, never the map's drawing; its types it may.",
  },
];

/**
 * The modules of the studio's Node side its pages run as well as its commands, by name: they take nothing of
 * Node's, which the browser has none of (Vite leaves a stub there that throws the moment the page starts).
 * The soundtrack's mix among them, which the setup page plays as the recorder writes it, and the thumbnail
 * page's address, which its command writes and the page reads.
 */
const PAGE_SHARED_NAMES = ['recording', 'jobs', 'marks', 'soundtrack', 'thumbnailPage'];

/** Those modules' constants and helpers, as a path names them. */
const PAGE_SHARED = String.raw`(${PAGE_SHARED_NAMES.join('|')})\.(constants|utils)`;

/**
 * What the studio's pages take of its Node side at run time (`~/node/`, or a path there): only what it shares with
 * them. Its types are erased, so any.
 */
const NODE_IN_PAGE = {
  regex: String.raw`^(~|\.{1,2})/(\.\./)*node/(?![a-z]+/${PAGE_SHARED}(\.ts)?$)`,
  allowTypeImports: true,
  message:
    "A page runs in the browser: take of the studio's Node side (`~/node/`) at run time only what takes nothing of Node's (`recording.*`, `jobs.utils`, `marks.utils`, `soundtrack.*`, `thumbnailPage.utils`).",
};

/** What runs in the browser takes of the parser at run time, a page or core's own: its browser door, never the one that reads the disk. Its types are erased, so any. */
const STORED_IN_PAGE = {
  regex: String.raw`^@raillineage/parser/stored\.utils$`,
  allowTypeImports: true,
  message:
    "This runs in the browser: it reads a city's files through `@raillineage/parser/served.utils` (`servedAddressOf`, `fetchCity`), as `stored.utils` reads the disk, in Node.",
};

/**
 * Core's modules for an app's build, in Node: where its code is (`SOURCE_FOLDER`), the icons its components name
 * (`coreIconsOf`), and the list of cities it makes (`citiesPlugin`).
 */
const CORE_FOR_BUILD = [
  'packages/core/src/theme/sources.constants.ts',
  'packages/core/src/theme/sources.utils.ts',
  'packages/core/src/cities/citiesPlugin.utils.ts',
];

/** What runs in the browser, a page or core's own, never takes core's modules for an app's build. */
const BUILD_IN_BROWSER = {
  regex: String.raw`(^@raillineage/core/|/)(sources\.(constants|utils)|citiesPlugin\.utils)(\.ts)?$`,
  message:
    "This runs in the browser: where core's code is (`SOURCE_FOLDER`), the icons its components name (`coreIconsOf`) and the list of cities it makes (`citiesPlugin`) are for an app's build, in Node (its Nuxt or Vite config).",
};

/** What the modules shared with the page take at run time: one another only. */
const SHARED_WITH_PAGE = {
  regex: String.raw`^(?!\.{1,2}/([a-z]+/)?${PAGE_SHARED}\.ts$)`,
  allowTypeImports: true,
  message: "The page runs this module too: at run time it takes only the others shared with it, never Node's or a module that does.",
};

/** How imports are written, in one sorted block with no circles, and what each package may import. */
export const importsConfig = [
  {
    files: ['**/*.{js,ts,vue}'],
    settings: {
      // Nuxt's generated `#imports` re-exports every composable: read through, every file importing it
      // would look like a circle. kokoro-js's types (the studio's voice) hold a `readonly` getter
      // TypeScript takes but ESLint's parser refuses, so read through they only fill the log with its
      // error; a package of the store's can make no circle with this repo's files.
      'import-x/ignore': [String.raw`[/\\]\.nuxt[/\\]`, String.raw`[/\\]kokoro-js[/\\]`],
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: ['packages/*/tsconfig.json', 'apps/site/.nuxt/tsconfig.app.json', 'apps/site/.nuxt/tsconfig.node.json', 'apps/studio/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        }),
      ],
    },
    rules: {
      // Imports: packages (`node:` among them), then the app's own (`~/`, `@test/`), then relative,
      // one run with no blank lines (as in dataroom-ui), each group in order; `eslint --fix` sorts them.
      'import-x/order': [
        'error',
        {
          groups: [['builtin', 'external'], 'internal', ['parent', 'sibling', 'index']],
          pathGroups: [{ pattern: '{~,@test}/**', group: 'internal' }],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'never',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      'import-x/first': 'error',
      'import-x/newline-after-import': 'error',
      'import-x/no-duplicates': 'error',
      // Stores, packages and modules read one another one way: never in a circle.
      'import-x/no-cycle': 'error',
      'import-x/no-self-import': 'error',
      // A module's exports are constants: one reassigned would change under whoever imported it.
      'import-x/no-mutable-exports': 'error',
      'import-x/no-absolute-path': 'error',
      'import-x/no-empty-named-blocks': 'error',
      // TypeScript checks every import already, what it finds and what it takes (`#imports` and `~/` too).
      'import-x/no-unresolved': 'off',
      'import-x/named': 'off',
      'import-x/default': 'off',
      'import-x/namespace': 'off',
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off',
    },
  },

  // Each package takes only those its row of the table names, judged by the folder an import leads to,
  // whatever it is written as, its types too; and another package only by its exports (the engine's are
  // its answers: the raw network they come from is none of them), never by a path into its folder
  // (`house/package-doors`), a name past its exports the type-check refusing.
  {
    files: ['packages/**/*.{ts,vue}', 'apps/**/*.{ts,vue}'],
    plugins: { house },
    rules: {
      'import-x/no-restricted-paths': ['error', { basePath: ROOT, zones: ONE_WAY }],
      'house/package-doors': ['error', { root: ROOT, packages: Object.keys(PACKAGES) }],
    },
  },
  // Vue only in core and the apps, MapLibre only in the map (an app mounts it with core) and the commands
  // that drive it; nothing of Nuxt in core or the studio but Nuxt UI (core's build, Nuxt Icon's tools too);
  // past the parser, a city's network as the parser reads it, never as its file is written; and in the code
  // Node runs as it is (the repo's tools, the studio's Node side), each file by its whole name.
  {
    files: ['packages/{utils,parser}/src/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NAMED_FILE, NO_VUE, NO_MAPLIBRE] }] },
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NAMED_FILE, NO_VUE, NO_MAPLIBRE, WRITTEN_FORMAT] }] },
  },
  {
    files: ['packages/map/src/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_VUE, WRITTEN_FORMAT] }] },
  },
  {
    files: ['packages/core/**/*.{ts,vue}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_MAPLIBRE, NO_NUXT] }] },
  },
  {
    files: ['packages/core/src/**/*.{ts,vue}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_MAPLIBRE, NO_NUXT, WRITTEN_FORMAT] }] },
  },
  {
    files: [...CORE_FOR_BUILD, ...CORE_FOR_BUILD.map(file => file.replace('/src/', '/test/unit/').replace(/\.ts$/, '.test.ts'))],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_MAPLIBRE, NO_NUXT_BUT_ICONS, WRITTEN_FORMAT] }] },
  },
  // A component core shares is drawn under plain Vite as under Nuxt, and the studio's under plain Vite: what
  // it uses it imports, never finds by its tag, Nuxt UI's components too (`@nuxt/ui/components/SelectMenu.vue`).
  {
    files: ['packages/core/**/*.vue', 'apps/studio/**/*.vue'],
    rules: { 'vue/no-undef-components': 'error' },
  },
  {
    files: ['apps/*/{src,server,modules}/**/*.{ts,vue}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_MAPLIBRE, WRITTEN_FORMAT] }] },
  },
  {
    files: ['apps/studio/**/*.{ts,vue}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_MAPLIBRE, NUXT_IN_STUDIO] }] },
  },
  {
    files: ['apps/studio/src/**/*.{ts,vue}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_MAPLIBRE, NUXT_IN_STUDIO, WRITTEN_FORMAT] }] },
  },
  {
    files: ['packages/tooling/src/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NAMED_FILE, NO_VUE, WRITTEN_FORMAT] }] },
  },
  {
    files: [STUDIO_NODE],
    rules: { 'no-restricted-imports': ['error', { patterns: [NAMED_FILE, VUE_IN_NODE, NO_MAPLIBRE, WRITTEN_FORMAT] }] },
  },
  // Pure first: a `*.utils.ts` takes what it needs as arguments, so it runs and is tested anywhere.
  {
    files: ['packages/*/src/**/*.utils.ts', 'apps/*/src/**/*.utils.ts'],
    plugins: { house },
    rules: { 'house/pure-utils': ['error', { patterns: [IMPURE] }] },
  },
  // The map's planning, its schedule and its growth, works out a play before anything draws it, so it runs and is tested anywhere.
  {
    files: ['packages/map/src/planning/**/*.ts'],
    plugins: { house },
    rules: { 'house/planning-imports': ['error', { patterns: PLANNING_ALONE }] },
  },
  // The pages run in the browser: what they take of the studio's Node side, the parser and core at run time, and
  // what that takes, takes nothing of Node's; and so does core's own code, but its modules for an app's build.
  {
    files: ['apps/*/src/**/*.{ts,vue}'],
    ignores: [STUDIO_NODE],
    plugins: { house },
    rules: { 'house/browser-imports': ['error', { patterns: [NODE_IN_PAGE, STORED_IN_PAGE, BUILD_IN_BROWSER] }] },
  },
  {
    files: ['packages/core/src/**/*.{ts,vue}'],
    ignores: CORE_FOR_BUILD,
    plugins: { house },
    rules: { 'house/browser-imports': ['error', { patterns: [STORED_IN_PAGE, BUILD_IN_BROWSER] }] },
  },
  {
    files: [`apps/studio/src/node/{recorder,jobs,voice,thumbnail}/{${PAGE_SHARED_NAMES.join(',')}}.{constants,utils}.ts`],
    plugins: { house },
    rules: { 'house/browser-imports': ['error', { patterns: [SHARED_WITH_PAGE] }] },
  },
];
