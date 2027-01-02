# Conventions

How the code is written. The conventions follow `dataroom-ui`'s, and ESLint enforces them:
`pnpm eslint-check` must pass. Each convention below names the rule that checks it, so a report points
back here. The rules are in `eslint/`, a file a subject (`imports.config.js`, `tests.config.js`,
`vue.config.js`…), each saying, beside every rule it turns off, why; `eslint.config.js` puts them in
order, the later winning where two set one rule. Where a change goes, and the contract between the
parts, is [ARCHITECTURE.md](../ARCHITECTURE.md); how a test is written, [TESTING.md](TESTING.md).

## Enforced

- **Arrow functions only.** `const name = (…): Type => …`; no `function`, declaration or expression
  (`func-style`, `no-restricted-syntax`).
- **A store is a setup store, laid out as `dataroom-ui`'s**: `defineStore(STORE_IDS.NAME, () => …)`, its
  id in its app's `STORE_IDS` (`src/constants/store.constants.ts`), each entry there written `NAME: 'id'` and one
  store's, no two alike, and never one written in place (`house/store-ids`); inside,
  in this order, each under its heading comment: `// ---- State`, its refs; `// ---- Getters`, its
  computed; `// ---- Actions`, named in capitals (`OPEN`, `SET_PLAYER`, `RESET` where it needs one), so a
  call reads as one wherever it is made; then what it returns, in the same order, all its state among
  it (`house/store-returns-state`): Pinia keeps only what a setup store returns, and a ref left out is
  invisible to its devtools and plugins, and lost in server rendering. The headings' order, each part
  under its own, what it returns in that order and an action's capitals are `house/store-shape`'s. Its
  state changes only by its actions: a component or composable reads it and calls them, which no rule
  can see, as Pinia hands out its refs. An action is a block,
  `(next) => { time.value = next; }`: it returns nothing (`jsdoc/require-returns` asks a `@returns` of
  one that does).
- **Loops say what they loop over.** No `for (;;)` or `while (true)`;
  `for (const [place, stop] of run.entries())`, never `forEach` (`unicorn/no-for-each`), nor
  `reduce` (`unicorn/no-array-reduce`): a sum or a fold is a loop and a `let`. A queue is read from its
  head, never `shift`ed, and a list built from its end is pushed then `toReversed()`, never
  `unshift`ed: each copies the whole array, so the loop is O(n²) (`unicorn/no-array-front-mutation`).
  Promises that need not wait for one another run together, `Promise.all` (`no-await-in-loop`; off for
  the data's commands and the studio's Node side, which drive one page or a service asking for a pause between
  requests).
- **Imports in one block, in order** (`import-x/order`; `pnpm eslint-fix` sorts them): packages, `node:`
  among them, then the app's own (`#imports`, `~/`, `@test/`), then relative, each group alphabetical,
  no blank lines. No module imports itself round a circle (`import-x/no-cycle`), and a module's exports
  are constants (`import-x/no-mutable-exports`).
- **Modern JavaScript** (`unicorn`): an array is never sorted or reversed in place, as a statement of its
  own either: `toSorted`, `toReversed` (`unicorn/no-array-sort`, `no-array-reverse`, `allowExpressionStatement`
  off), with a comparator always
  (`require-array-sort-compare`, strings' sorts too: `byCodeUnits` from
  `@raillineage/utils/text.utils` for ids and ISO dates, `localeCompare` for a name a reader sees);
  `list.at(-1)`, `replaceAll`, `Number.isSafeInteger`, `Set` methods (`difference`); a callback that does
  nothing is `() => {}`. Each thing said one way: `===` (`eqeqeq`), `Boolean(x)` or a comparison for
  `!!x` (`no-implicit-coercion`), a template literal for `'a' + b` (`prefer-template`), `{ bounds }`
  (`object-shorthand`), `x += 1`, `Object.hasOwn`, `{ ...a }`. Nothing goes to the console but from a
  command (`no-console`). A parameter is never written over (`no-param-reassign`), nor a name hidden by
  an inner one (`no-shadow`); a member nothing writes after the constructor is `readonly`
  (`prefer-readonly`). The slips the language lets through are each refused: a `map` callback that
  returns nothing, `x === x`, a loop whose condition nothing in it changes, a `${}` in a plain string,
  `eval`. The rules that argue with the house style are off, each with its reason.
- **What the types say holds** (`typescript-eslint`'s strict, type-checked rules): no condition the types
  already answer (`no-unnecessary-condition`), `??` over `||` for a value that may be missing
  (`prefer-nullish-coalescing`), no promise left floating (`no-floating-promises`: awaited, or `void`
  where it is meant to run on its own), no `any` from `JSON.parse` or an untyped `new Map()` (say what
  it holds: `as Record<string, number>`, `new Map<string, string>()`), no assertion the types make needless. A
  `switch` over a union names each member or says `default` and why
  (`switch-exhaustiveness-check`): a new kind of step or overlay cannot slip past one. The compiler
  refuses what is never read or never returned (`tsconfig.base.json`: `noUnusedLocals`,
  `noUnusedParameters`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`; the
  site's too). A global type a library leans on is loaded where it is used (`map`'s `geojson`): left
  out, `skipLibCheck` turns it to `any` and says nothing.
- **A condition is a boolean** (`strict-boolean-expressions`), or a value whose truth cannot mislead:
  an object, a string, or one that may be missing (an id, a date, a name, a flag; never `''`). A
  number is compared, never taken for true: `0` is a count, an option, and the timestamp of
  1 January 1970 (`closes !== null`, `option > 0`). A sort's tie-breaks are `firstDifference(a - b,
nameCompare)` (`@raillineage/utils/collection.utils`), not `a - b || nameCompare`.
- **An id is its kind's** (`StationId`, `LineId`, `NetworkId`, `PlanId`, `SegmentId`: `Brand<string, …>`, in
  `parser`'s format): a line's id where a station's goes does not compile, and a map or set of them
  says which (`Map<StationId, number>`). A string becomes an id only where it is checked: the parser's
  `readCity` for a city's file (a segment's id made there of its stations', `segmentIdOf`),
  `isStationIn`/`isLineIn`/`isPlanIn` (`facts.findStation`, `findLine`, `planToOpen`) for an address; never by
  `as` elsewhere, a template's expressions included (`house/checked-ids`). A
  city's file becomes a `City` (its network, normalised), a `CityBoundary`, a `CityStory` or the `CityList` at
  the parser's door, which alone knows where each is kept: in Node `readCity`/`readBoundary`/`readStory`/`listedCities`
  (`@raillineage/parser/stored.utils`), which check it, and in the browser `fetchCity`/`fetchBoundary`
  (`@raillineage/parser/served.utils`), which trust what CI checked; never by `as` or a fetch's type argument
  elsewhere (`house/served-files`), and past the parser nothing takes the file's own form, `Network` and its
  parts (`no-restricted-imports`). Nor does any other code name a city's file or the folder they are kept
  in, a path or an ending (`kyiv.boundary.json`, `.dark.webp`, `cities/`): it asks the parser, `servedAddressOf`
  for an address, `storedCity` for a city's files on disk, the parser's writers to write one (`house/data-files`).
  Each stored file's shape is strict, `z.strictObject` at every depth (`no-restricted-properties` refuses
  `z.object`, `z.looseObject` and the methods that loosen one in the parser): a key it does not know is
  refused, so a misspelt one fails rather than vanishing. And each is tied to its type by a type test,
  `expectTypeOf<z.output<typeof boundarySchema>>().toEqualTypeOf<CityBoundary>()`, so neither has a key the
  other lacks: a field is added to the format in both, or `pnpm type-check` fails. A record keyed by ids is walked with
  `keysOf`/`entriesOf` and made with `fromEntriesOf` (`@raillineage/utils/collection.utils`), which keep the
  key's kind, where `Object.keys` makes it `string` (`house/branded-record-keys`). An id key beside a
  spread, `{ ...plans, [id]: plan }`, is one TypeScript checks nothing under: copy, then set it by key
  (`house/branded-spread-key`). A test names its ids with `stationId('a')`, `lineId('red')`, a segment's by its
  stations, `segmentId('a', 'b')`, writes a network as its file is, `asNetwork({…})`, and makes it a city as the
  parser reads it, `asCity(…)`
  (`@raillineage/parser/testing/ids`), helpers that trust what they are given, which source never imports
  (`house/test-helpers`). The house's rules read types, and
  live, tested, in `packages/tooling/src/lint/`.
- **A key left out is not a key given `undefined`** (`exactOptionalPropertyTypes`, in the packages):
  `{ plan?: string }` takes no `plan: undefined`; pass it on as `...(plan && { plan })`, and leave a
  key out with `const { plans: _plans, ...rest } = network`. Where `undefined` does mean "not given",
  the type says so (`MapPropsUpdate`, the props `TransitMap.update` takes), and the code drops it,
  never spreads it over a default. Zod's `.exactOptional()` reads the files so. The site leaves this off: a
  template passes `undefined` to an optional prop to mean it is not given, as Vue and Nuxt UI read it.
  Core keeps it on, its components' templates too: a prop a parent may give `undefined` says so
  (`width?: string | undefined`), and one passed on to a helper is spread in only when given.
- **Guard clauses**: an early `return` ends the case, with no `else` after it (`no-else-return`), each
  guard on its own line, never folded into one condition or a ternary.
- **A function a reader takes in at once** (`sonarjs/cognitive-complexity`, 15, as `dataroom-ui`'s): past
  that, it splits into named steps.
- **Classes live in `*.service.ts`**, helpers in `*.utils.ts`; a file may hold several classes of
  one subject (a base and its kinds). Types and constants keep files of their own, beside the code
  they belong to (`camera.types.ts` next to `camera.service.ts`): when code merges, its types and
  constants merge into the merged file's. No `types/` folders, no barrels (`check-file`). No source file
  passes 500 lines, comments counted (`max-lines`; a test may): a subject that big splits by job, never by role.
  Where an app's pages start, in the browser, is a `*.entry.ts` (the studio's `studio.entry.ts`), typed as any other. A `*.utils.ts` is pure: it takes no store,
  composable, Vue or map at run time (`house/pure-utils`), only their types. The map's planning
  (`packages/map/src/planning/`, a play's schedule, worked out before anything draws) takes nothing of
  MapLibre, its types neither, and at run time only its own modules and the packages beneath the map,
  never the drawing (`house/planning-imports`), so it runs and is tested anywhere.
  A page takes of the studio's Node side (`~/node/`) at run time only the modules it shares with the recorder
  (`recording.*`, `soundtrack.*`, `jobs.utils`, `marks.utils`, `thumbnailPage.utils`), and of the parser's door only
  its browser side (`served.utils`, never `stored.utils`), which take nothing of Node's, nor any module that does: the
  browser has none of it (`house/browser-imports`). Its types it takes of any, erased: the Chrome's contract with
  the pages it draws among them (`node/chrome/page.types.ts`).
- **Every class member has an access modifier** (`public`, `protected`, `private`), and every class,
  member, function, constant and type at a module's top has a JSDoc comment (`jsdoc/require-jsdoc`).
  A JSDoc mirrors its signature, a component's functions' too: a `@param name - what` for each
  parameter, a `@returns what` for a value (none for `void`, nor beside a getter, whose doc says what it
  is), no `{type}`, `[optional]` or default, which TypeScript says (`jsdoc/require-param`,
  `require-returns`, `no-types`); and it parses, naming no type it cannot find (`jsdoc/valid-types`,
  `no-undefined-types`): a `@throws` says what in words, `@throws Zod's error, if …`.
- **Names say what they hold**: three letters at least, but for `id`, `x`, `y`, `km`, `on`, `to` (`id-length`).
- **Strict indexing** (`noUncheckedIndexedAccess`): a lookup by an id the network supplied goes
  through `required()` (or `NetworkIndex.stationOf`/`lineOf`), which fails loudly; in source, `!` only on a
  numeric index a loop's head bounds, with a `// Within bounds:` comment saying why (`house/bounded-assertion`);
  anything else is restructured so the types see it. A test may: a `!` that is wrong fails it.
- **A command is a feature's `cli.ts`** (`packages/tooling/src/data/boundary/cli.ts`, `pnpm data:boundary`): it
  reads its arguments, calls the feature in a `try`, and on an error says it, with its usage, and sets
  `process.exitCode = 1`. The feature knows nothing of the command: it takes typed arguments, says how it
  goes through the `report` it is given, throws what went wrong, and closes what it opened; only a
  `cli.ts` touches the console (`no-console`). A function in the feature's utils, or a service where it
  holds state (`VideoRecorder`: its encoder, running, and what it said); beside it one types and one constants file.
- **Erasable TypeScript only** (`erasableSyntaxOnly`): scripts run directly under Node's type
  stripping, so no enums or constructor parameter properties; and in the code they run (the `src/` of
  `utils`, `parser`, `engine` and `tooling`, and the studio's Node side) a runtime import names its file, `.ts`
  included (ESLint).
- **A package through its door, one way**: a package takes only those its row of ARCHITECTURE.md's table of
  packages names, judged by the folder an import leads to, whatever it is written as, its types too
  (`import-x/no-restricted-paths`, the rows in `eslint/imports.config.js`, which name every package or the
  lint does not start), and lists in its `package.json`
  what it imports and nothing else (knip's unlisted and unused dependencies), so a dependency outside its row
  fails either way. Another package is imported by its `exports` (`@raillineage/<package>/…`), never by a path
  into its folder (`house/package-doors`; a name past its exports the type-check refuses); what its tests
  share, from `@raillineage/<package>/testing/…`.
  The engine's exports are its answers (`NetworkFacts`, the types of what it says, the services it hands out:
  `FactsAt`, `CoverageMeasure`, `TrainService`); what they answer from, `NetworkEngine` and its index and timeline,
  is none of them, so no other package can import it (the type-check and the bundler refuse it). What no fact says
  (a segment's direction, a line's track holding together past a junction its trains pass) is checked inside the
  engine, whose city tests read `NetworkEngine` from within. `map`, its tests included, plays what the facts
  say: each change as it plays on the map (`NetworkFacts.changeOnMap`), which its step animation times and draws,
  and where things are, by the ids every answer names them by (`NetworkGeometry`: `facts.coordinateOf(station)`,
  `facts.trackOf(segment)`, `facts.extent`).
  No package below `core` takes Vue (its stores, Nuxt), and `utils`, `parser` and `engine` take no MapLibre
  either: `map` is the one that draws (ESLint). `core`, what both apps are built on, takes no MapLibre and
  nothing of Nuxt (`#imports`, its modules): each of its modules imports what it uses, so it runs under Nuxt and
  plain Vite alike (ESLint). Nor does an app take MapLibre: it mounts the map with `core`'s composable
  (`useTransitMap`), which gives the map its worker, the map's own (`WORKER_URL`), and MapLibre is the map's
  dependency alone (ESLint).
- **The packages beneath the data know no city**: `utils`, `parser`, `engine`, `map` and `core` draw,
  play, word and answer for any network, and name none, by its id or its name, in their code, comments or tests
  (`house/unnamed-cities`, every city kept, by its id and its network's name): a rule for one city is the network's, read from the data.
  The one place a city is named is the engine's `test/cities/`, each city's own facts
  ([TESTING.md](TESTING.md)).
- **What the apps write is `core`'s wording**: a count (`counted`, an irregular plural given: "3 cities"), a share
  (`formatShare`), a length of track, an area, a walk, a network's size, what a plan adds (`sizes.utils`: `formatKm`,
  `formatArea`, `formatWalk`, `formatStats`, `formatPlanFacts`), a time in minutes (`formatMinutes`), a decade
  (`decadeSaid`), a line's names (`lineNamesSaid`) and the reach's and coverage's bands (`reachBandSaid`,
  `coverageBandSaid`), each written once, the same on every page. An app never writes a value with its unit after it
  (`house/measures-by-core`: `${km} km`, `{{ minutes }} min`); a number that rolls is a component, its unit after it.

## Folders and files

- **A folder per subject, of two files or more** (a single file joins the nearest subject's folder);
  files named for what they are, not the folder again (`overlay/route.service.ts`, `RouteLayer`),
  but for the folder's main class and its one shared types, constants or utils file, which take
  its name (`engine/engine.service.ts`, `overlay/overlay.utils.ts`). Classes keep their full names.
- **The site** follows the investors site's layout, in `apps/site/src/`:

  ```text
  pages/  css/            routes, styles
  components/ui/          components more than one surface of the site uses, and only the site
                          (SiteHeader, SiteFooter, the logo; a line's diagram: LineDiagram,
                          its branches forking off, each stop's row its surface's); those
                          the studio shows too are core's (`packages/core/src/<subject>/components/`):
                          a number on rolling reels (ReelNumber draws a count, CountingValues counts
                          numbers to each value on one clock, the page's, which a recorder moves, and
                          CountingNumber is the two), a date on reels (CountingDate counts its day,
                          month and year together, ReelDate draws them, day and month words on a
                          ReelWindow), the charts (GrowthChart, DecadeChart, CoverageChart, on
                          YearChart's round years), the header's city picker (CitySelect, given the
                          cities), a station's, a line's or a plan's names (NameLabel: the English, its
                          other languages' under it or beside it, smaller, in italic and softer, as the
                          map writes them), a change's caption (ChangeCaption, sized by where it is
                          shown, `CAPTION_PX`, its status sample a ChangeGlyph), and what the map owes
                          (MapCredits, the site's link to its About page after them)
  constants/  utils/      what more than one surface needs: a city's overview's address (city.utils;
                          the list of cities is core's, `LISTED_CITIES`, and a city by its id),
                          plans' statuses' badge colours, the changes by decade,
                          a line's diagram, the page's station names; how anything is written is core's
  features/<name>/        one product surface each: explorer (a city's map), landing (the city list),
                          overview (a city's network on one page to read, set as a long read, `/<city>/overview/`: its
                          story where one is written, its lines, every change and its plans, worked out as the site is built by the
                          build's own server, `apps/site/server/api/overviews/`, which nothing serves once
                          published), seo;
                          its components in components/, the rest flat beside them
  features/<name>/<part>/ a big feature in parts, as dataroom-ui's modules/fileRenderer: each part
                          (explorer's map/, time/, panel/, lines/…) its own components/ and files;
                          the feature's top holds the frame and what the parts share, and a
                          _README.md maps it
  ```

  Components are used by tag, never imported (`nuxt.config.ts` scans every `components/` under
  `features/`, and `apps/site/modules/core.ts` core's); anything else in a feature is imported by its path
  (`~/features/explorer/time/timeline.utils`), so what one feature or part takes from another can be
  searched for. Something one surface uses goes in its feature; it moves to the top when a second needs it,
  and to `core` when the studio shows it too. Core's components are written for Nuxt and plain Vite alike:
  each imports what it uses, Nuxt UI's by their path (`@nuxt/ui/components/SelectMenu.vue`), and a tag
  nothing imports fails (`vue/no-undef-components`).

- **The studio** is laid out as the site, on plain Vue and Vite, in `apps/studio/src/`:

  ```text
  pages/                  its pages, a component each (CitiesPage, SetupPage, PreviewPage, ThumbnailPage,
                          PicturePage, MissingPage), and their addresses, `pages.constants.ts`, vue-router's
                          routes
  components/  css/       what more than one page uses (StudioHeader: the mark and the city picker;
                          CityLoading, in a page's place while its city comes); styles
  constants/              its store ids, and where a city's pages ask the dev server for its videos
  utils/                  what more than one page uses besides: the city a page shows, a store
                          (`city.store.ts`: its network, and its videos as the dev server reads them
                          through the parser), fetched as its address names it (an effect, `useShownCity`);
                          and the effect every page the studio's Chrome draws offers it its handle with
                          (`useRecordedPage`)
  features/video/         a city's history as a video, to record, made of its project's clips, worked out
                          up front (composition/: `videoProjectOf`, `videoClipsOf`): its title, the history
                          to today, the whole network flat, its numbers on `insights/` panels round it, its
                          coverage drawn, and the end card over them; as one of the city's videos,
                          `?video=<id>`, on past them to the plan its project names (data/videos/), the
                          plan played from today, the network with it built flat, its coverage as the plan
                          is laid on it shaded and what the plan gains spreading over it, and its end card
                          beside it, what it changes rolling on from the figures it is laid on, the same
                          measures', one after another as its closing is said; each clip its shots, framed
                          (`FRAMINGS`), the pieces it lays over the map, its sounds, music and words, composed
                          on a film of the map's (`compositionOf`), all it shows the composition's at its
                          time; its state a store, `video.store.ts`, its rules in `video.utils.ts`, its map
                          core's, as the explorer's, its handle for a recorder an
                          effect, `recorded.composable.ts`, offered through the studio's (`useRecordedPage`);
                          its setup page's part, `record/` (`/<city>/`), sets it up beside it, framed, and
                          records it, and plays its sound as it plays there (an effect, `useVideoSound`);
                          its page on YouTube, `youtube/`, its chapters timed from the composition;
                          its thumbnail, `thumbnail/`, a still of its own (`/<city>/thumbnail`);
                          what it moves itself is worked out from the page's clock each frame, never a CSS
                          transition, which no recorder can step;
                          its components in components/, the rest flat beside them
  features/pictures/      the site's pictures of a city (`/<city>/picture/<picture>`): the basemap in the
                          picture's theme, standing still, framed on the network, today's track over it
                          (`pictureOf`, of its sketch), the map's still mounted by core's
                          (`useBasemapStill`); its state a store, its handle an effect
  node/                   its Node side, run by Node as it is, never in a page: the Chrome its pages are
                          drawn in, on a clock only it moves, and its contract with them, a page's handle
                          (chrome/: `page.types`, the pages' too), the recorder (recorder/: its
                          command, and what the page shares of it, its
                          rules, `recording.*`, and its soundtrack, `soundtrack.*`, which the setup page
                          plays too), the recordings the dev server starts (jobs/), the dev server's routes
                          for them, for the voice and for a city's videos (requests/: `recorderPlugin`), the voice (voice/:
                          Kokoro, and the names marked by their sounds, `marks.*`, the page's too), a
                          video's thumbnail (thumbnail/: its command, and its page's address,
                          `thumbnailPage.utils`, the page's too), the site's pictures of a city (pictures/:
                          its command, which writes them through the parser) and the check as YouTube
                          streams it (youtube/); a feature's command its `cli.ts`, as tooling's are
  ```

  Every component is imported by its path, as core's are (`~/features/video/components/VideoView.vue`, Nuxt UI's
  `@nuxt/ui/components/Button.vue`), and a tag nothing imports fails (`vue/no-undef-components`); nothing of Nuxt
  but Nuxt UI, on its Vite plugin, and its own requests by `ofetch`, its routes by vue-router.

## Vue

- Vue: `<script setup lang="ts">`, block order template → script → style, a blank line between
  them, `defineProps` before `defineEmits`, `props`/`emit`/`slots`/`attrs` names, camelCase attributes
  and events (`eslint-plugin-vue`). A template says a thing one way: `disabled`, not `:disabled="true"`,
  a static `class` apart from `:class`. An element's ref is `useTemplateRef<HTMLElement>('name')`; a
  child's, the type of what it exposes (`PanelListHandle`, beside its `defineExpose`). Nothing declared
  and unused: a prop, an event, a ref. A component's parts are declared and typed, as a function's:
  each prop with a JSDoc (`vue/require-prop-comment`), read as `props.name`, never destructured; its
  slots by `defineSlots` (`vue/require-explicit-slots`); a model its parent always binds is
  `required`, never given a default. A prop or ref read once at setup keeps the value it had
  (`vue/no-setup-props-reactivity-loss`): what follows it is a `computed`, a `watch` or read where it is
  used; a page mounted afresh for each city (its `key`) holds its city as a constant. An event never
  takes a browser's name (`select`, `change`, `play`): it says what it carries (`station`, `pick`,
  `togglePlay`) (`vue/no-shadow-native-events`). The same component in a `v-if` and its `v-else` is
  keyed apart, so one never takes the other's state (`vue/v-if-else-key`). A template's expressions
  are held to a script's (`vue/eqeqeq`, `vue/no-implicit-coercion`…), but for its guard clauses: the
  empty state first, `v-if="!from"`, what it shows in `v-else`.
- **A Tailwind class is its token** (`better-tailwindcss/enforce-canonical-classes`,
  `enforce-shorthand-classes`, `eslint/tailwind.config.js`): `w-5.5`, not `w-[22px]`; `size-full`, not
  `w-full h-full`; read against the theme, core's in `packages/core/src/theme/theme.css` and each app's on it
  (`apps/site/src/css/main.css`, `apps/studio/src/css/main.css`), Nuxt UI's included. `pnpm eslint-fix`
  rewrites them.
- **A video's frame is laid out in its own size** (`house/frame-units`): the studio's video and `core`'s components
  measure what they lay out in container units, hundredths of the frame's width or shorter side (`cqw`, `cqmin`,
  the frame a `@container-size`), never the window's (`vw`, `vh`, `vmin`, `dvh`…, `h-screen`, `w-dvw`…), so a
  frame is the same on its own page and in a box on the setup page, laid out at the size it records at; a page,
  and the setup page's own controls (`record/`, `timeline/`), are sized by the window.
