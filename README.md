# RailLineage

An interactive map of a city's rail network: explore it as it is today or on any day since it
opened, play its history from the first line to today, one change at a time, or open a plan for what
it could become.

Live at **https://raillineage.com/**: `main` is built with `nuxt generate` and published on Cloudflare when
the Deploy workflow is run by hand (Actions → Deploy → Run workflow; `.github/workflows/deploy.yml`,
`apps/site/wrangler.jsonc`): merging to `main` does not deploy.

## Getting started

```bash
pnpm install
pnpm dev                 # the site: http://localhost:5180
pnpm studio              # the studio, where a city's video is set up and recorded: http://localhost:5181
```

## Commands

````bash
pnpm dev                 # the site (apps/site)
pnpm studio              # the studio (apps/studio): a city's video, at /<city>/, set up and recorded
pnpm build               # production build of the Nuxt app
pnpm type-check          # every package (each its own `type-check`, run by pnpm -r)
pnpm test-unit           # Vitest, every package, watch mode (pnpm test-unit-ci: once; pnpm test-unit-coverage)
pnpm eslint-check        # pnpm eslint-fix to fix
pnpm format              # Prettier (pnpm format-check to check)
pnpm code-quality:dead-code   # knip
pnpm code-quality:duplication # jscpd: a copy within or between packages
pnpm audit               # known advisories in the dependencies (exemptions in pnpm-workspace.yaml)
pnpm --filter @raillineage/site test-e2e  # the built site in Chromium (Playwright; test-e2e-ui to watch)
pnpm test-mutation packages/parser   # Stryker: which deliberate bugs the folder's tests miss (no folder: the list, with scores)
pnpm test-bench          # how long opening London, a route, coverage, its scene and a frame take, beside the last run

pnpm data:previews london  # draw its card's pictures (needs Chrome)
pnpm data:boundary london  # fetch its outline from OpenStreetMap again; add a relation id for a new city

pnpm video:record kyiv     # record its video (/kyiv/preview, from pnpm studio, in 3D; --query "view=2d" for flat,
                           # --query "video=kyiv-2070" for one of its videos, data/videos/kyiv/kyiv-2070.json);
                           # or under pnpm studio open /kyiv/, set it up beside its preview, and Record
                           # into apps/studio/videos/kyiv.mp4, after a rehearsal that caches every map tile
                           # the camera will look at (--no-rehearse skips it; the cache stays, in apps/studio/.cache)
                           # (needs Chrome and ffmpeg: brew install ffmpeg; --page explorer records the site's explorer,
                           # from pnpm dev, played from where it opens until the camera rests on the whole network, as the
                           # page itself says; --fps, --size 1080x1920, --scale 1 for a pixel to a pixel rather than
                           # 4K's twice, --seconds, --out)
pnpm video:thumbnail kyiv --video kyiv-2070  # a video's thumbnail, ready to upload: the whole network, the plan
                           # its project names built, bare and navy, on the right; KYIV METRO, 2070 (the plan's
                           # year) and its project's hook, WHAT IF?, on the left, each word its project's where
                           # it gives one; the studio's /kyiv/thumbnail, taken at 4K from pnpm studio, into
                           # apps/studio/videos/kyiv-kyiv-2070.thumbnail.jpg (no --video: today's network, its
                           # opening year; --no-words: the map alone)
pnpm video:youtube-check kyiv.mp4 --from 120 --seconds 20  # a recording as YouTube streams it at 1080p:
                           # its copy made as YouTube makes it (VP9 at its bitrate), each frame scored against
                           # the recording, the share smeared and the worst moments pictured side by side, into
                           # apps/studio/videos/kyiv.check/ (no --from, --seconds: the whole video, slowly)
pnpm video:say "Line D runs south."  # a sentence in the videos' voice (Kokoro, af_heart), as a recording says
                           # it, into apps/studio/videos/say.wav (--out): to hear one before a video says it;
                           # the first fetches the voice's model (some 300 MB) into apps/studio/.cache

## How it's built

A pnpm workspace of TypeScript packages and the apps built on them, each keeping its tests beside its code,
and the data they read, stored at the root in `data/`.

```text
raillineage/
├── data/            everything stored, no code: every city's files, by country (cities/<country>/<city>/:
│                    its network, outline, story and pictures), the list of cities the site shows
│                    (cities/cities.json, by hand), the videos' projects, the studio's (videos/<city>/:
│                    a file a video, and the names' sounds they share, by hand), and their licence; only
│                    the parser reads or writes them
├── packages/
│   ├── utils/       helpers about nothing in rail, each written once: dates, geometry, lists, required
│   ├── parser/      the Network format every city's network is in, and a video's project: format/ (their
│   │                types), validation/ (the Zod shapes and the checks between parts), files/ (the one door
│   │                to the data), plan/ (building a plan on a network)
│   ├── engine/      the facts: NetworkFacts, every answer about a network, its history and its plans;
│   │                its city tests (test/cities/), each city's own facts and what every city holds
│   ├── map/         TransitMap: draws a network on MapLibre and plays its history; no UI,
│   │                and its words the app's
│   ├── core/        what both apps are built on: the wording (which name leads, each change said, the
│   │                map's sentences, counts, dates and durations), the Vue they share, the map mounted
│   │                (useTransitMap), the theme, the list of cities as each app is built, and the contract
│   │                between a page recorded and the recorder, a side of which each app keeps
│   └── tooling/     the repo's own tools: the house's lint rules, pnpm test-mutation, and the data's
│                    commands (pnpm data:boundary, data:previews)
├── apps/
│   ├── site/        the website: Nuxt 4 and Nuxt UI around the map; src/ by surface (features/explorer,
│   │                features/landing, features/seo), shared code at its top
│   └── studio/      the video studio: Vue and Vite, Nuxt UI on its Vite plugin, on core and the map; a city's
│                    video set up beside its preview and recorded (features/video), under pnpm studio; and
│                    its Node side (src/node/): pnpm video:record, a page recorded frame by frame into an
│                    MP4; pnpm video:thumbnail, a video's thumbnail, its page taken in the same Chrome;
│                    pnpm video:youtube-check, a recording as YouTube streams it at 1080p;
│                    pnpm video:say, a sentence in the videos' voice
└── .github/         CI (checks on every pull request) and the Cloudflare deploy
````

A city's network flows one way: `data/` → `parser` reads and checks it → `engine` answers about it →
`map` draws it → `core` words it → `site` puts controls around it, and gives the map its words from `core`;
`studio` plays it as a video, which its Node side records.
The landing page reads only the list of cities, summed up as the site is built; a city's page loads its own network.

| What         | Used                                                                         |
| ------------ | ---------------------------------------------------------------------------- |
| App          | Nuxt 4 (Vue 3), Nuxt UI 4, Tailwind CSS 4; built static with `nuxt generate` |
| Studio       | Vue 3 and Vite, Nuxt UI 4 on its Vite plugin, vue-router, Pinia              |
| Map          | MapLibre GL, OpenFreeMap vector tiles, OpenStreetMap data                    |
| Data         | JSON networks, validated with Zod                                            |
| Code quality | TypeScript (strict), Vitest, Playwright, ESLint, Prettier, knip, jscpd       |

More: [ARCHITECTURE.md](ARCHITECTURE.md) (the parts and the contract between them),
[docs/CONVENTIONS.md](docs/CONVENTIONS.md) (how the code is written), [docs/TESTING.md](docs/TESTING.md)
and [docs/DATA.md](docs/DATA.md); and each package's README: [utils](packages/utils/_README.md) (the helpers), [parser](packages/parser/_README.md) (the format and its doors),
[engine](packages/engine/_README.md) (the facts, steps and cursors),
[map](packages/map/_README.md) (frames), [core](packages/core/_README.md) (the wording, the Vue and the theme both apps share), [tooling](packages/tooling/_README.md) (the house's lint
rules, mutation testing, the data's commands); the studio's Node side's, [apps/studio/src/node/_README.md](apps/studio/src/node/_README.md)
(recording); and the data's, [data/README.md](data/README.md) (each city's files).

## Licence

The code is under the [MIT licence](LICENSE). The data in `data/` is under the terms
[data/LICENSE.md](data/LICENSE.md) gives each kind: the networks, the list of cities and the outlines are
derived from OpenStreetMap and are under the Open Database Licence, © OpenStreetMap contributors; the
stories and the pictures are our own, all rights reserved, the pictures crediting OpenFreeMap, OpenMapTiles
and OpenStreetMap, whose map and data they draw.
