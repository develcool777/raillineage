# CLAUDE.md

Guidance for Claude Code in this repository: what it is, the checks, where the conventions are, the
traps. ESLint enforces the conventions (`pnpm eslint-check` must pass), each named with its rule in
[docs/CONVENTIONS.md](docs/CONVENTIONS.md), so a report points back there.

## What this is

A pnpm monorepo, a job to each part (`ARCHITECTURE.md`): `data/` (everything stored, and no code: every
city's files in `cities/<country>/<city>/`, its network `<city>.json`, outline, story and pictures; the list
of them the site shows, `cities/cities.json`, by hand; its videos' projects in `videos/<city>/`, the studio's alone, a
file a video, `<video>.json` (its plan, its words, its thumbnail's), and the names' sounds they share,
`pronunciations.json`, by hand; their licence, kind by kind; only the parser reads or writes them),
`packages/utils` (helpers about nothing in
rail, used by more than one package: dates, geometry, `required`; a helper is never copied, it moves
here), `packages/parser` (the format and its door: `format/` its
types, `validation/` the Zod shape and the checks between parts, `normalise/` a network made the `City` everything
past the parser reads, once, the same in Node and the browser (dates as timestamps, defaults given, hiding
resolved, each segment its id), `files/` where each of a city's files is kept and the only code that reads or
writes one, a city's videos among them, checked in Node, trusted in the browser, `plan/` building a plan on a city),
`packages/engine` (the facts: `NetworkFacts` for everyone, asked of the city's one engine as a moment shows
it, `NetworkFacts.create(city, { plan, hidden, today })`, each way it is shown made once, every answer about the network, its history
and its plans, the scene the map draws at a moment among them, `facts.scene`, each change as it plays,
`facts.changeOnMap`, and where everything is, by id, `facts.coordinateOf`, `trackOf` and the network's extent,
`facts.extent`, the map's answers as much as the app's: the raw network they come from, `NetworkEngine`, is none of its exports),
`packages/map` (drawing: the MapLibre engine, `TransitMap`, the facts' scene made features at the time it is given,
`MapProps.time`, its schedule, `TransitMap.schedule`, its words the app's, `MapProps.text`; and a video's film,
`Film`, planned whole, its frame and its cues at any time, which the map draws at the time given, `MapProps.film`),
`packages/core` (what both apps are built on, nothing of Nuxt in it: the wording: which name leads,
`namesLed`; a line's names said, `lineNamesSaid` ("Red line"); each change said, of the engine's facts, `namedChangeOf`;
the map's text, `mapTextOf`; the reach's and coverage's bands, of their edges; a plan's status; counts, shares, sizes,
decades, dates and durations; the clock both apps play the map with, `clock.utils`; the list of cities, each summed up
from its network as an app is built (`LISTED_CITIES`, made by `citiesPlugin` in the app's build), and where the site is
published, `SITE_URL`; and the Vue they share, each
component importing what it uses, Nuxt UI's by their path: rolling numbers and dates, names, captions, the charts and
the city picker; the map, made and taken down by the one composable both apps mount it with, `useTransitMap`, its
MapLibre worker the map's own, `WORKER_URL`, so no app takes MapLibre, and its credits, `MapCredits`; and the theme,
`theme.css` and `THEME`, which the site takes by tag and with its own looks added, `apps/site/modules/core.ts`, and the
studio by its import; the icons its components name, for each app's bundle, `coreIconsOf`), `packages/tooling` (the repo's own tools:
`pnpm test-mutation`, the house's typed lint rules, and the command that keeps the cities' outlines,
`src/data/boundary/`), `apps/site` (the site: the Nuxt 4 + Nuxt UI
explorer; its list of cities, core's, made as the site is built (`citiesPlugin`, in its Nuxt config); each city's overview, `/<city>/overview/`, its network on one page to read, prerendered
from its facts by the build's own server, `apps/site/server/api/overviews/`, as the site is static files)
and `apps/studio` (the studio, Vue and Vite, never built nor published: `pnpm studio`, port 5181; a city's video,
a function of its time, its project's clips composed on a film of the map's, `compositionOf`; `/<city>/preview`, what is recorded, in 3D or flat with `?view=2d`, at another speed with `?speed=`, its Short in a
tall frame (`--size 1080x1920`), one of the city's videos with `?video=<id>`, its project the plan it plays after the
history and what it says; `pnpm video:record <city> --query "video=<id>"` records it; or open `/<city>/`, its setup
page, its city picked in the header, which shows the video itself, laid out at
the size it records at and scaled to fit, played, paused, stood at any time or a frame at a time on its timeline,
and heard as it plays, the recording's own mix, sets the video, view, speed, size and the rest beside it, shows its
page on YouTube under it, its chapters timed as it is set up, ready to paste, and records,
through its Node side's `RecordingJobs`, `recorderPlugin` in its `vite.config.ts` carrying its requests; and its Node side, `src/node/`, run by Node as it is,
the pages taking of it only what takes nothing of Node's: `pnpm video:record <city>` records the studio's video page
frame by frame, in the studio's one Chrome (`src/node/chrome/`), on a clock only it moves, into an MP4 with ffmpeg, after a rehearsal that fetches every map tile the
camera will look at into Chrome's own cache; it knows a page by its handle alone (`PageHandle`, the contract of the
Chrome with the pages it draws, `src/node/chrome/page.types.ts`, each page offering its own through the studio's
`useRecordedPage`), which starts it, says when it is over, and says a frame is drawn, the map answering: the tiles in view, never motion, which
stands still with the clock; `pnpm video:thumbnail <city> [--video <id>]`
takes a video's thumbnail in the same Chrome, the studio's thumbnail page (`/<city>/thumbnail`) at 4K: the network
at rest as the engine opens it (`NetworkFacts.planToOpen`, with the plan its project names built), framed whole by
the map to the picture's right side (the room its padding keeps, `fitNetwork`), on a bare basemap (`MapProps.basemap`),
its words over it the project's, or the facts' where it gives none (the network's name, the year it opened:
`NetworkFacts.summary`); `pnpm data:pictures [city]` takes the site's pictures of a city in the same Chrome, its
landing card's, dark and light, and its social card, each the studio's picture page (`/<city>/picture/<picture>`):
the map's still of the basemap (`BasemapStill`, mounted by core's `useBasemapStill`), framed on the network, today's
track over it (`NetworkFacts.sketch`), written through the parser (`writePicture`) at the size, scale and format it
keeps each at (`CITY_PICTURES`); `pnpm video:youtube-check <video>`
makes a recording's copy as YouTube streams it at 1080p and scores each frame against it, so a change to how a video
looks is measured; `pnpm video:say "<sentence>"` says a sentence in the videos' voice, Kokoro run locally, as a
recording says a page's sentences, each kept by its words in the studio's `.cache/voice/`; the videos go in its
`videos/`).
`README.md` has the commands; `ARCHITECTURE.md` the contract between the parts;
`packages/engine/_README.md` steps and cursors; `packages/map/_README.md` the frame model.

The repo is being rebuilt, a step a pull request, to the shape in [docs/REDESIGN.md](docs/REDESIGN.md): read it
before any change. A change is one of its steps, in its order and in its final form, never a patch for a later step
to undo. Until a step lands, this file describes the code as it is.

## Checks

`pnpm type-check` (each package's own, by `pnpm -r`: a new package gives itself one), `pnpm test-unit-ci`,
`pnpm eslint-check`, `pnpm format-check`, `pnpm code-quality:dead-code` (knip),
`pnpm code-quality:duplication` (jscpd: a helper copied rather than moved to `utils` fails it),
`pnpm audit` and `pnpm --filter @raillineage/site test-e2e` (the built site in Chromium, `apps/site/test/e2e/`) must
all pass; CI runs them on every pull request. An advisory with no fix to take is listed under
`auditConfig` in `pnpm-workspace.yaml` with its reason, never left failing. Node 24.15 or later
(`.nvmrc` the line CI installs, `engines` its floor) and pnpm 11.9 (`packageManager`), required, not
warned of (`engineStrict`): on an older Node, pnpm runs nothing.
ESLint reads every file with its package's types (the site's from `.nuxt/`, which `pnpm install` writes),
so the rules that need them hold too; `pnpm eslint-fix` sorts imports and fixes what a rule can. It holds them
all in one process, a TypeScript program for each tsconfig (each package's, the studio's, the site's from
`.nuxt/`), each with every package it imports: about 4.3 GB of heap, past Node's default on a 16 GB machine as
CI's runners are, so both its scripts give it 6 GB (`--max-old-space-size`).
Nothing is a warning: a rule is an error, or off with its reason, and `pnpm eslint-check` fails on a
warning too (`--max-warnings 0`), so a plugin's rule left on `warn` cannot slip by. Nor is a rule turned
off by a comment in the code (`noInlineConfig`): an exemption is a block in `eslint/`, with its reason.
After adding a city, list it in `data/cities/cities.json`, under its country (what the landing page and the
menu show of it is worked out from its network as the site is built); after changing its track or lines'
colours, run `pnpm data:pictures <city>` with `pnpm studio` running (the studio draws the site's pictures of it).

## Conventions

Before any code change, however small (a one-line fix, a review comment, a CI failure, a feature or a refactor), invoke
the `proper-architecture` skill ([.claude/skills/proper-architecture/](.claude/skills/proper-architecture/SKILL.md)) and
follow it: the owner and every occurrence come before the first edit.

Read the one a change touches before writing it:

- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): how the code is written, each convention with the ESLint
  rule that checks it; files and folders, the site's layout, Vue and Tailwind.
- [ARCHITECTURE.md](ARCHITECTURE.md): the packages' jobs, the contract between them, where a change goes
  (a fact is `engine`'s, the map has no UI, pure first, steps, layers, movers, trains), the stores
  and effects, and who owns what.
- [docs/TESTING.md](docs/TESTING.md) and [docs/DATA.md](docs/DATA.md), below; each package's `_README.md`
  says what is inside it.

## Tests

[docs/TESTING.md](docs/TESTING.md): where each package's tests live, a file's name picking its
environment, the rules a test keeps (no `vi.mock`, `describe('<Module>')`, `test`, a matcher that says
what it checks), the browser tests, coverage, mutation testing and benchmarks. Read it before writing a
test.

## Data

[docs/DATA.md](docs/DATA.md): a city's network as its source of truth (edited directly, never
regenerated), what the parser holds its track, stations and plans to, hidden lines and networks, the
dates a line comes apart that the engine's city tests list, and its outline. Read it before editing anything in `data/cities/`.

Before adding a city, auditing one, adding a plan, or acting on a report that a city's history is missing or wrong,
invoke the `city-research` skill ([.claude/skills/city-research/](.claude/skills/city-research/SKILL.md)) and follow it:
every kind of fact the format holds is researched, each with its source, before the first edit. Before drawing or
reworking a concept plan (a city's network in 2070), invoke the `network-concept` skill
([.claude/skills/network-concept/](.claude/skills/network-concept/SKILL.md)) too: each line with its reason, its
physical checks (rivers, depth, gradient, depots) and the city's pace of building.

## Traps

- `typescript` resolves to 6 through the override in `pnpm-workspace.yaml`: vue-tsc and `nuxt typecheck`
  do not load on 7 yet. `overrides`, `patchedDependencies` and `auditConfig` are read from that file only.
- `minimatch` is 11 throughout (a security override): a plugin that asks for an older one must still load
  on 11 (`pnpm eslint-check` fails to start if not), or it needs a patch in `patches/`.
- The required check on `main` is named `CI`: the gate job in `.github/workflows/test.yml` keeps that
  name. Requiring a job by its own name pins it: renamed, its check never reports again.
- Run Prettier from the root: inside a folder (`data/`, a package) it misses the root's `.prettierignore` and
  rewrites what it ignores, the cities' files among them, which keep a line per station and segment.
- A city's page is published at its address with a slash (`/kyiv/`): a link or a navigation the app
  makes says it so, as the site redirects to it.

## Pull requests

One small PR per change, branched from `main`. Never force-push: fix with a follow-up commit. No
`Co-Authored-By` trailers or tool footers.
