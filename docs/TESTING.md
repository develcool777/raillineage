# Tests

How every package tests, and the rules ESLint and Vitest hold tests to. Read it before writing or moving
a test. [CONVENTIONS.md](CONVENTIONS.md) holds the conventions every file follows.

Each package and app keeps its tests beside its code, as dataroom-ui does inside its one app:

```text
packages/engine/
  vitest.config.ts          the package's project (`pnpm --filter @raillineage/engine test-unit`)
  test/unit/                mirrors src/, a test a file, named for it: test/unit/engine/timeline.service.test.ts
                            tests src/engine/timeline.service.ts, timeline.utils.test.ts its utils
  test/cities/              the cities kept, read from inside the engine: cities.test.ts over every city (each
                            line in one piece but where its history parts it, every plan built, its trains as a
                            real line runs them, its sums), and a test per city of its own facts:
                            unitedKingdom/london.test.ts checks cities/united-kingdom/london/london.json;
                            unitedKingdom/london.bench.ts times the work a visitor waits on (`pnpm test-bench`)
  test/support/             what tests share: factories/ (tinyNetwork, planOnlyNetwork, boundaries,
                            hiddenNetwork, routeNetwork: exported as `@raillineage/engine/testing/*` for the other
                            packages' tests), facts.utils.ts (a city's facts on the tests' day, how many of its
                            changes are dated: `testing/facts` too), cities.utils.ts (a kept city's network, where
                            its lines come apart, what is closed on a day)
packages/parser/
  test/unit/                mirrors src/, as engine's; files/stored.utils.test.ts reads every city's files, checked
packages/map/
  test/unit/                mirrors src/, as engine's; transitMap.service.spec.ts tests the contract whole;
                            playback/position.service.test.ts plays every city's history and plans to their end
  test/support/             fakeMap, playback.utils.ts (the play wired as the map wires it, a clock playing it
                            through its schedule as an app's does, and what the map draws), schedule.utils.ts (a
                            network's schedule, `scheduleOf`: core's and the site's tests' too, `@raillineage/map/testing/schedule`),
                            factories/standInMap.utils.ts (the map as an app's stores drive it, `standInMap`: the
                            apps' store tests', `@raillineage/map/testing/standInMap`)
  test/bench/               a frame of the largest city kept, timed (`pnpm test-bench`)
packages/core/
  test/unit/                mirrors src/, as engine's: theme/sources.utils.test.ts finds the icons its components
                            name; wording/changes.utils.test.ts says each kind of change of
                            the tiny network's facts; clock/clock.utils.test.ts plays the clock on the map's own
                            schedule; <subject>/components/<Component>.spec.ts renders a component in plain Vue
                            (`vitest.config.ts`: Vue's plugin and Nuxt UI's, its icons bundled);
                            map/map.composable.spec.ts mounts the map where it cannot be drawn, and
                            map/still.composable.spec.ts the still
  test/support/             factories/change.utils.ts, a change said (`changeAt`), the site's tests' too
                            (`@raillineage/core/testing/change`); component.utils.ts, a component rendered
                            in `<UApp>` on Nuxt UI's Vue plugin (`renderInApp`)
packages/tooling/
  test/unit/lint/           mirrors src/lint/: each house rule's own cases (RuleTester)
  test/unit/data/<feature>/ mirrors src/data/<feature>/: boundary/ (a command each), and checks every
                            city's outline
apps/site/
  test/unit/                mirrors src/ for its helpers (*.utils.ts), stores and components; they import as
                            the app does, from ~/, and test/support/ from @test/: a component's spec is named
                            for it, features/lines/components/LinesSection.spec.ts
  test/e2e/                 the built site in Chromium (Playwright, `*.e2e.ts`, a file per surface: landing, explorer, overview)
apps/studio/
  test/unit/                mirrors src/ for its helpers, stores, services and pages' routes, in node, and the
                            effect its pages offer the Chrome their handles with in happy-dom
                            (utils/recorded.composable.spec.ts, mounted in plain Vue); they
                            import as the app does, from ~/, and test/support/ from @test/: server.utils.ts,
                            its dev server stood in for on the browser's `fetch` (`serveRoutes`: the recorder,
                            the voice, the data), each route answered as told, in JSON or in bytes;
                            audio.utils.ts, the browser's audio (`standInAudio`), its clock moved by the test
                            and what was put on it heard back, sample by sample; and composition.utils.ts, a
                            video composed on the tiny network as its project makes it (`projectOf`,
                            `composedOf`: the whole video, with its plan or without, or a Short, in its frame)
  test/unit/node/           mirrors src/node/, its Node side, each service on stand-ins for what it drives: a
                            page's handle and the recorder's clock on a scope of their own, Chrome as
                            Playwright's context or browser given (`launch`), ffmpeg and ffprobe as scripts
                            the test writes, the voice's model as a speaker of the test's own; the recorder
                            plugin on a Vite dev server of its own (requests/recorderPlugin.utils.test.ts)
```

- `utils`, `parser`, `engine`, `map` and `core` know no city: their tests use made-up networks (`tinyNetwork`),
  and none names one, in its code, comments or tests: ESLint fails any kept city's id or name, its network's
  (`house/unnamed-cities`). A check every city keeps runs over each, naming none (the parser's, that each reads;
  the engine's, that each plan builds; the map's, that each history and plan plays). The one place a city is
  named is the engine's `test/cities/`: a check of a city's own history (the Victoria line's three stages,
  London's size today) goes in `packages/engine/test/cities/<country>/<city>.test.ts`, which reads `NetworkEngine` from
  inside the package, as no other package can.

- `pnpm test-unit` at the root runs every project (`vitest.config.ts`); options shared by all are in
  `vitest.shared.ts`: mocks reset between tests, random order, node.
- **A test file's name picks its environment**, as in dataroom-ui: `*.test.ts` runs in node, `*.spec.ts`
  in happy-dom, for code that needs a page's elements (the minimap's box, the element `BasemapStill` is drawn
  in); each is a project of its own (`projectsOf` in `vitest.shared.ts`), in every package and
  app (ESLint refuses `defineProject` there). Never a `@vitest-environment` comment.
- **A component's spec** (`apps/site/test/unit/**/components/<Component>.spec.ts`) renders it in the app itself:
  the site's specs run in Nuxt, booted in happy-dom (`@nuxt/test-utils`, `apps/site/vitest.config.ts`), so it finds
  what it uses by tag, Nuxt UI's and the app's own, as on the page. `renderInApp`
  (`apps/site/test/support/component.utils.ts`) puts it in `<UApp>`, whose providers Nuxt UI's tooltips and
  overlays need, and gives it its props and its listeners (`onShow` for `show`), each a `vi.fn()` to check.
  Core's (`packages/core/test/unit/**/components/<Component>.spec.ts`) render in plain Vue, as the studio
  will show them: each imports what it uses, and core's `renderInApp` installs Nuxt UI's Vue plugin, so
  its icons come from the bundle, never fetched. happy-dom drops a `light-dark()` colour, so a spec checks
  what a component says and the colour it names (`stroke="var(--ts-chart-1)"`), never one worked out. It
  lays nothing out, so an element is 0 by 0, but an SVG's `getScreenCTM()` is the identity: a pointer at
  a client x and y reaches a chart at that x and y of its `viewBox`, as a spec of its readout points it.
  Nor does it draw a map, as a browser with no WebGL2 cannot: the map composable's spec says what an app is
  told then (opened at its element's size, then the browser that cannot draw it said, or the error left
  standing), and what a drawn map does is the site's browser tests' (`apps/site/test/e2e/`: the explorer on its
  map, and one with no WebGL, `mapUnavailable.e2e.ts`).
  Its props are what the explorer gives it, read from the stores opened on a test network
  (`openExplorer`) or from the network's facts, never written by hand. It is found and driven as a
  visitor would, by role and name (`@testing-library/vue`, `user-event`): what it shows, and what it
  asks for when clicked or typed in. What a store does is the store's test; what only a browser shows
  (the map, a reload, the layout) the site's.
- **Tests run the real code.** No `vi.mock` (ESLint): build the input with a factory in `test/support/`.
- **A test and its file are named for each other**, suffix and all, as in dataroom-ui: `trains.service.ts` is
  tested in `trains.service.test.ts`, `trains.utils.ts` in `trains.utils.test.ts`. A test names a source file that
  is there, and every service, utils and store has its test (`house/mirrored-tests`); a city's test names its
  city (`packages/engine/vitest.config.ts`, from the parser's `storedCities`). `*.test.ts` and `*.spec.ts` only
  in `test/unit/`, the engine's city tests in `test/cities/`, helpers only in `test/support/` (ESLint).
- **The engine's answers are tested on its answers.** A test of `NetworkFacts`, the `FactsAt` its `asOf`
  gives or its playheads asks them alone, what each should say written out or another answer's
  (`facts.changes()`), never worked out by the code the answer runs (`playheads.today()` checked against
  the timeline's own count would check that code against itself). What is inside is tested built: a network's
  index and timeline by their constructors (`new NetworkIndex(city)`, `new Timeline(index)`), the raw network of
  a city shown some way, its lines hidden or a plan built, by the city's engine
  (`CityEngine.for(city).engine(hidden, plan)`), never through a set of facts, which keep theirs to themselves.
- `describe('<Module>')` (`Timeline`, `GrowthUtils`), a nested `describe` per function for a utils
  module, then `test('does what, when')`; never `it`, nor a test left `.only`, `.skip` or `.todo`, nor
  one only some runs make (`@vitest/eslint-plugin`, `vitest/no-conditional-tests`). A throw is
  checked for what it says, `toThrow('Missing step 9')`: `toThrow()` passes for any error
  (`vitest/require-to-throw-message`). Each check says what it checks, so a failure says what went wrong:
  `toHaveLength(n)`, `toBeNull()`, `toContain`, `toBeGreaterThan` (`vitest/prefer-to-*`). No `expect`
  inside an `if` (`vitest/no-conditional-expect`): gather what a loop finds, then check it once
  (`expect(far).toEqual(far.map(() => Infinity))`).
- A `console.warn` or `console.error` during a test fails it (`vitest.setup.ts`).
- **A type test** says what the types must be, not what the code does: `expectTypeOf<A>().toEqualTypeOf<B>()`
  (Vitest's), checked by `pnpm type-check`, which reads each package's tests with its code; at run time it
  does nothing. Each stored file's shape is tied to its type so, in its test (`parser`'s
  `test/unit/validation/*.schema.test.ts`).
- **The site in a browser** (`pnpm --filter @raillineage/site test-e2e`; CI runs it): `nuxt generate`'s build,
  served as Cloudflare serves it (`apps/site/test/e2e/serve.json`: a page's folder at its address with a slash),
  in Playwright's Chromium (`apps/site/playwright.config.ts`). Only what a browser alone shows: a city opening on
  its map, the address read back after a reload, playback, the layout on a phone, a page that is not
  there. What a component or store does is a unit test. Each test takes `test` and `expect` from
  `apps/site/test/support/browser.utils.ts`, which answers the basemap with a stand-in style (no test waits on
  the tile server) and fails a test on an error the page throws or logs, or a request outside the build.
  Elements are found as a visitor finds them: by role and name, never a class or a test id.
- Coverage: `pnpm test-unit-coverage`, into `test-reports/coverage/`.
- Mutation testing, by hand, as in dataroom-ui: `pnpm test-mutation packages/engine/src/route` has
  Stryker break the folder's code one small change at a time and run its own tests against each; a
  change no test notices is code run but not checked. The report is in `test-reports/mutation/`;
  each run's score goes in `test-reports/mutation-scores.json`, which is committed. With no folder,
  it lists the folders with their last scores. Coverage says a line ran; this says a test would fail
  if it were wrong. A rerun reuses what it can: after adding tests for code that runs as its module
  loads (a Zod schema, a constant built from others), run with `--fresh`, or those mutants keep their
  old result. A survivor that changes nothing (`i >= 0` where `i > 0` and `list[-1]` is `undefined`)
  or only how the map looks (a halo width) is left; one that changes behaviour gets a test.
- Benchmarks, by hand: `pnpm test-bench` times the work a visitor waits on, on the largest network: opening
  London, a route, a reach, coverage's history, its trains and its scene today worked out (the engine's, with its city tests,
  `test/cities/unitedKingdom/london.bench.ts`), and a frame's trains and its snapshot's features of the largest city kept (the
  map's, `test/bench/`, which names none: the scene and its features together are what a frame rebuilds). Each is set beside its last run on this machine
  (`@raillineage/utils/testing/bench`, kept in the package's `test-reports/bench/`, never committed): run it on
  main, then on a branch, to see what the branch changed; a few per cent either way is noise. Each first
  checks its work does its job, so a slip cannot pass for speed. Work a visitor waits on gets one. Lint
  cannot see how much data a loop runs over; this does.
