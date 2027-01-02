# The redesign

The repo is being rebuilt to the shape below, a pull request at a time. This file is the target and the order. Each
pull request makes one step, and moves what it settles into [ARCHITECTURE.md](../ARCHITECTURE.md),
[CLAUDE.md](../CLAUDE.md), the conventions and the packages' READMEs; when the last step lands, this file goes. Until
a step lands, those files describe the code as it is.

No videos are made during the redesign. The site's video pages keep passing their tests until the studio replaces them
(step 24).

## Why

The packages have the right names but not one owner per concern. Five causes explain almost everything an audit of the
whole repo found (December 2026).

### Nobody owns reading the data

- Where a city's files live is written out in about nine places: `data`'s commands, its tests, `web`'s
  `utils/city.utils.ts`, the Nuxt config, vitest's config, the previews.
- The files are trusted three ways: checked with Zod in `data`'s commands; read with a bare `JSON.parse` in the city
  tests (`test/support/history.utils.ts`), which every city test uses; cast in `web`.
- The shape drops a misspelt key without a word: every object in the network's and the outline's shape is `z.object`,
  which strips unknown keys, so a station's `formerNamez` passes CI and vanishes. No city has such a key yet.
- `cities.json` has no shape (`as CityIndex`). It mixes the menu's order, kept by hand, with counts made on a day moved
  by hand (`SUMMARY_DAY`): a third idea of "today", beside the build's day (the overview's) and the visitor's.
- The city tests are kept by hand and drift: Kraków's `premetro-2021` plan is never played. Eleven of the 23 are copies
  that differ only in names.
- The licence names only the networks and `cities.json`: not the outlines (OpenStreetMap's), nor the stories.

### The engine is not the only brain

- The renderer works out facts itself, through the engine's side door: 21 of its files import
  `@raillineage/engine/engine.*`. `buildNetworkSnapshot` decides what is open, paused, planned or gone, which stations
  are served, each station's status (which exists nowhere else), and the closed stretches; it calls `spellStretches`
  as the engine's `closures.utils` does, and its rule for an interchange differs from the engine's.
- `web` works out facts: "since when" three ways, "other lines at this stop" twice, a line's status from the shape of
  the data (`opened === null`, `stations > 0`), a station's line count from its colours.
- The video works out facts: the opening station, the years a history spans, what a plan adds, the insights. The year
  a network opened is worked out three ways, which disagree: London is 1863 on the site, 1862 on a thumbnail made
  without a plan (`meta.start`, 1862-10-01).
- Names have two doors (the engine's timeline and `FactsAt`). The lint rule that keeps the engine for the renderer
  matches import names, not the folder: `names.utils` and `caption.utils` live in `engine/`, and four `web` files and
  five renderer files import them.
- Segment ids are positions in a list, and building a plan shifts them. An engine instance exists per network, plan,
  hidden lines and day, so a cursor means nothing in another instance, and `facts.plans()` rebuilds every plan on each
  call.

### Time is found out while it plays, never planned

- A step's lead-in is decided at its start from where the camera is; waits for map tiles add up to 1.5 s of real time;
  the clock drops what is left of a frame at each phase's end; station pop-ins and pulses run on real time; MapLibre's
  own flights move the camera; the buildings fade by a paint transition.
- So nothing is a function of time: nothing can seek, a video's length is known only once it is recorded, and its sound
  exists only in the MP4 (the browser has no `AudioContext`, and the soundtrack's constants import `node:url`).
- `playbackSeconds` is a second copy of playback: it runs the player without a map and re-makes the camera's decisions
  (`moveToChangeOf`, #362). It is a model beside the real thing, and the two drift apart.
- Narration is fitted by recording, then measuring when each line draws.

### The video is a page inside the website

- It exists only under `pnpm dev`, is tied to Nuxt (auto-imported components, `#imports`, `useFetch`, `NuxtLink`), and
  sets up and tears down the map in a second copy of the explorer's code, without its handling of a browser that cannot
  draw.
- The recorder knows the website: its routes, its port. Thumbnails photograph the explorer's own page
  (`/<city>/?map=…&mapOnly=1`), and the website carries their recording hook.
- A beat is a name, not an object: about 25 places branch on a scene's name (its overlays, music, sounds, commands,
  framing), and there are no tracks or clips, so a new kind of segment touches all of them.
- There is nowhere for an edit to go: during playback the renderer owns the camera, the app hears of a step only after
  it starts, and a page has one map.
- The video's own words live in the network's file: each plan's `narration` and `closing`, the city's
  `pronunciations`.

### The words are everywhere

- The engine writes English (`caption.utils.ts`, 478 lines, its biggest file), with decisions mixed in: it picks
  "Extended" or "Opens". `web` writes the titles and headings, `core` the month names; `counted` is written twice,
  minutes two ways ("1 h 52 min" and "112 min").

### Smaller things

- The renderer: `jumpTo` has no caller, the `./animation.constants` export no consumer; planned track is dashed three
  ways (`PLANNED_DASHES`, `[2, 1.5]` on the minimap, `[2, 1.6]` on the stills); "a point along a segment, either way" is
  written in four places; its folders import each other in cycles.
- The website: the explorer and the overview build line diagrams, change lists and plan cards separately, and have
  drifted ("N stations" against `counted`); MapLibre leaks into `web` (its worker, its config, its own dependency).
- CI builds the site twice on every pull request: in Checks, and again for the end-to-end tests.
- Nothing checks each package's dependencies against ARCHITECTURE.md's table; the rule that the generic packages name no
  city is a test that greps four packages; the engine's fence has the hole above.

### What is sound, and stays

The page contract between a video page and the recorder, the stepped clock and the rehearsal, atomic writes, the
A-weighted loudness, ducking and music levels, the voice cache keyed by its words, the pronunciation marks, the
YouTube check; in `web`, the raw network handed only to the engine, no geometry, nothing looked up by name, addresses
that carry ids; `core`'s helpers, apart from their English month names. None of the patches in `patches/` works around
the architecture.

## The target

```text
data/        everything stored: the cities, their pictures, the list of cities, the videos' projects
packages/
  utils      helpers about nothing in rail (today's core)
  parser     the one way in and out: every stored file's shape, its checks, its normalising, where it lives
  engine     every answer about a network, by id, for any plan and moment (today's network)
  map        plans the map's animation and draws it: the schedule, the camera, the frame at a time t (today's renderer)
  core       what both apps are built on: the Vue they share, the map in Vue, all the wording, the clock, the theme
  tooling    the repo's tools: the lint rules, mutation testing, the outline command
apps/
  site       the website (Nuxt): landing, explorer, overview, SEO; no video
  studio     the video editor (Vue + Vite): tracks and clips, scrubbed frame by frame, with sound; its Node side
```

Each depends only on those above it: `utils ← parser ← engine ← map ← core ← apps`. `tooling` sits beside them.

`core` holds the shared UI only because the helpers leave it for `utils`: every package uses them, and the shared UI
mounts the map, so a package holding both would sit below the map and above it at once.

### data/: everything stored

Everything the apps keep, and nothing that can be worked out: what is written by hand (the networks, the stories, the
list of cities, the videos' projects), what is fetched (the outlines), and what is too costly to make on each visit
(the pictures). No code. One door: only the parser reads or writes it, so the day it moves to a backend, the parser's
readers and writers change and nothing above them does.

```text
data/
  LICENSE.md                  the licence of each kind of file below
  README.md                   what each file is and how it is kept (docs/DATA.md has the rules)
  cities/                     served by the site at /data/…, as now
    cities.json               the cities listed, each country's with its cities' ids, in the menu's order
    <country>/<city>/         the country's English name, lower case, hyphenated; the city's id (portugal/lisbon)
      <city>.json             the network: its lines, stations, track, history and plans (by hand)
      <city>.boundary.json    its outline (fetched from OpenStreetMap)
      <city>.story.json       its story, as the overview tells it (by hand)
      <city>.dark.webp        the landing's pictures, dark and light (drawn by the studio)
      <city>.light.webp
      <city>.social.jpg       its social card (drawn by the studio)
  videos/                     the studio's; not served
    <city>/
      pronunciations.json     how the voice says the city's names, shared by its videos
      <video>.json            a video's project (lisbon-2070.json, a Short's)
```

**The network (`<city>.json`)**, written by hand from research ([DATA.md](DATA.md), the `city-research` skill):

- `meta`: the city's name, its country, the day its timeline starts, the day the data is researched to, the credit to
  OpenStreetMap.
- `networks`, by id: each family of lines run as one brand (a metro, a suburban railway), its English name and its
  own; one can be hidden until shown (suburban trains beside a metro), and start before the city's own.
- `lines`, by id: its short English name, its full name where people say it otherwise, its name in the city's language,
  its network, its kind (metro, light metro, tram, suburban rail, rail, cable), its colour and its colour on dark
  ground; what it was drawn as before it became its own line (`aliases`), a line that exists only as such (`pseudo`),
  which way round a one-way loop its trains go (`way`).
- `stations`, by id: the English name and its own, the coordinate; every former name, with the day it changed; the
  lines it opened on after they already ran through (`infill`), that stopped calling while running on (`closed`), that
  ran through it closed for a spell (`suspended`), that pass it without calling (`passes`), whose trains turn back
  there (`reverses`).
- `segments`: each stretch of track between two neighbouring stations: its two stations, its course from the first to
  the second, each line on it with the day it opened, closed, and each spell without trains; which of its lines have
  tracks of their own beside each other (`tracks`). New: an `id`, only where two stretches join the same two stations
  (4 of 1,233: London's Heathrow, where the Piccadilly and the Elizabeth line have tunnels of their own); every other
  stretch is known by its two stations.
- `transfers`: each change between two stations with names of their own.
- `plans`, by id: its name and its own, how far it got (being built, adopted, proposed, a concept, abandoned), what it
  is and who drew it up; the lines and stations it adds; the sections it builds, in order, each a line through its
  stations; where its new track runs; its transfers.
- It loses `narration`, `closing` (each plan's) and `pronunciations`, which are a video's.

**The outline (`<city>.boundary.json`)**, fetched once from OpenStreetMap by `tooling`'s command, the one file not
written by hand: its name, its source (the relation, credited), its polygons. The reach is measured within it, and the
map draws it.

**The story (`<city>.story.json`)**, written by hand from research: its chapters (an id, a label, a title, its
paragraphs, a note), the questions it answers with their answers, its sources (a title and an https link each, one at
least). The overview tells it.

**The list (`cities.json`)**: the cities the site lists, in the menu's order, the one thing in today's file kept by hand:
each country's folder with its cities' ids (step 7), so the browser finds a city's files from the list alone. A city's
folder can exist before it is listed, while it is researched. Its names, countries, networks, opening years and counts
are not stored: the engine works them out when the site is built, so they cannot go stale, as a backend would work them
out too.

**The pictures**: each city's landing pictures and social card, drawn from its network on the map's tiles, in Chrome:
too costly for each visit, so stored, and checked: a test fails when the track or the colours change without them.

**The videos' projects (`videos/<city>/`)**: a file a video, naming its city, plans, lines and stations by id: which
plans it shows, its narration and closing, its edits, its thumbnail's words, its YouTube title, description and
chapters (the chapters straight from the schedule); and the city's pronunciations, which its videos share. The studio
reads and saves them through the parser, so every change to a video is a reviewed diff.

**What holds it:**

- Only the parser reads or writes it (lint). The site serves `data/cities/` as it is, at the same addresses as now
  (`/data/<country>/<city>/<city>.json`), the open data still open; `data/videos/` is the studio's alone.
- Strict: a misspelt key fails CI, in every kind of file; every id named resolves; each pair of stations is joined by
  one stretch, unless each stretch has an `id`.
- Ids are the references: a city is its folder; a line, station, network or plan its key; a stretch its two stations.
  Nothing refers to anything here by its name.
- Prettier keeps a line a station and a stretch, as now.
- The licence names each kind: the networks and the outlines hold OpenStreetMap's data (ODbL), and the pictures draw
  it; the stories and the videos' projects are our own writing, all rights reserved, as our part of the pictures is
  (chosen in step 6: one licence for all our own work in `data/`).
- A backend later: the files become its database and its file store, the parser's readers and writers call it, and
  nothing above the parser changes. What would change is how an edit is reviewed: today each is a diff in a pull
  request, and a backend would need a history and a review of its own.

### utils: helpers about nothing in rail

Today's `core`, renamed: dates (without English), geometry (with "a point along a segment, either way", written once),
lists, numbers, colours, `required`, brands. A helper two packages need moves here, never copied.

### parser: the one way in and out

- **Every stored file's shape:** the network, the outline, the story, the list of cities, a video's project, the
  pronunciations; the types and one strict shape each (`z.strictObject` throughout), tied both ways by a type test so
  they cannot drift; the checks between parts (each reference resolves); the date rules written once.
- **Normalising, once:** dates to timestamps, defaults (`darkColor`), each line's network and the hidden lines
  resolved, segment ids from their stations. What comes out is a `City`: the same everywhere, whoever reads it.
- **Where each file lives**, and its address on the site: one module.
- **Readers and writers:** in Node, read and checked (the tools, the tests, the site's build), and written (the
  outlines, the pictures, the videos' projects); in the browser, read and normalised without Zod (the site serves only
  files its build has checked: no 97 KB of Zod, no 110–160 ms on the biggest city), its one cast inside the parser.
- **Lint:** no code outside the parser reads or writes anything in `data/` (by `node:fs`, by `fetch`, or by importing
  its JSON).

### engine: every answer about a network

The map, the apps and the tools ask it; none of them works anything out from the data.

- **One instance per city** (`CityEngine.for(city)`, which `NetworkFacts.create` asks, kept while the city is),
  answering for any plan and any moment: what a moment shows (its plan, the hidden networks, its day) picks the facts
  for it, each way of showing the city made once and shared, and a plan plays on the network's own history, change for
  change. So a video can cut between today and a plan on one timeline, and a cursor means the same thing with a plan or
  without (a line hidden or shown moves it: a moment, by its day, carries over).
- **Its answers**, today's `NetworkFacts` made whole:
  - the history: the steps in order, each with what it opens, closes or changes (segment and station ids), its main
    path and its stops, what stays served, the transfers it makes;
  - the scene at a moment: each segment's state, each station's state and status, the closed stretches and where their
    marks go, one rule for an interchange (`NetworkFacts.scene`);
  - the lines, the stations, their names (the one door), the counts, the routes, the reach, the coverage, the trains;
  - geometry by id, and the network's extent (one rule, not three);
  - figures: the year it opened (one rule), what a plan adds, the summary, the insights: one answer the studio, the
    explorer and the overview all show;
  - building a plan, and its checks (the curves and stops on its built track), which CI runs over every city.
- **Facts, not words:** a change says what it is (`kind: 'extension'`, its line, its stations, its dates); `core` says
  it in English.
- **Its fence:** its exports are its answers; its internals (index, timeline, growths) are private, its own tests
  included (the city tests that read them through `testing/playback` today become its own).

### map: plans the map's animation, and draws it

- **The schedule of a play**, closed-form: each step's lead-in, draw and hold, the growth along its track, when its front
  reaches each station, the year ticks, the sections (the history, each plan's lines); speed as a warp of time, not a
  factor read each frame. Its length is known before anything draws.
- **The camera plan:** keyframes for each fit, flight, ride along a line and drift, from a pure Mercator fit. MapLibre's
  own fit ignores pitch (it fits the box, turned by the bearing, in the padded view), so this is its maths without a
  map. A plan is per output size, as 16:9 and 9:16 frame differently. A video plans every move ahead from its opening
  shot; the explorer plans each move from wherever the camera is then, so a person who moved the map is never fought.
  One planner, two callers.
- **The frame at t:** which step, how far through it, the camera, each station's pop-in and pulse, the coverage's
  spread, the drift; the same at t however it was reached, so seeking is exact. Its events (each step's start, each
  station reached, each year) are the cues for sound and narration.
- The planning is in a folder of its own that imports no MapLibre (lint), so it runs and is tested anywhere.
- **Drawing:** it takes the city's engine instance, the moment and the time t the app's clock is at; asks the engine
  for the scene; makes it map features; sets the camera from the plan (`jumpTo`, no MapLibre animation); draws the
  motion, the cards, the minimap. The few sentences it draws (a station's status, the reach's minutes) come from the
  app, so it holds no English.
- **Its contract:** props (the engine instance, the moment, t, how it is seen, the overlays, its text, a video's edits)
  and events (its schedule, drawn, a station clicked, the camera moved by hand, the map unavailable). No command moves
  time: the clock is the app's.
- It replaces the renderer's `Player`, the copies of its clock (`playbackSeconds`, the city tests' tick loop), and
  `arrivalTimeOf`, which `web` calls today to predict the map. It owns MapLibre whole: its worker, its CSS, its
  dependency.

### core: what both apps are built on

- **All the wording:** captions, statuses ("closed until …"), durations, counts and plurals, dates and months, the
  reach's bands, which name leads (the city's own first, then the English). English only for now; another language
  later is a parameter here.
- **The clock** both apps play the map with: play, pause, seek, speed, and holding while the map waits for its tiles
  (the explorer's). The recorder steps t frame by frame instead.
- **The Vue they share:** the components (rolling numbers and dates, names, captions, the charts, the city picker),
  each importing what it uses, so it works under Nuxt and plain Vite alike; one map composable (mount, teardown, a
  browser that cannot draw, the map's text passed in); the formatting and motion helpers; the theme. Nuxt UI has a Vite
  plugin, so both apps use it.
- **Lint:** nothing from Nuxt (`#imports`, `useFetch`, `NuxtLink`).

### tooling: the repo's tools

The house's typed lint rules, mutation testing, and the command that fetches a city's outline.

### apps/site: the website

- Pages, the explorer and its stores, the landing, the overview, SEO, the sitemap, AdSense, the header and footer.
- It reads the list of cities and the pictures from `data/` through the parser, and serves `data/cities/` at the same
  addresses as now.
- The explorer's clock is `core`'s; the map draws the time it is given.
- The overview and the explorer draw the same diagrams, change lists, plan cards and summaries, from the same answers
  and components.
- Its counts come from the engine when it is built: everything prerendered says the build's day; the explorer, the
  visitor's.

### apps/studio: the video editor

- **A video is a composition:** tracks of clips over time, built from its project.
  - map clips: a section of the map's schedule (the history, a plan's lines), with its camera edits;
  - overlay clips: the title, the date, the totals, cards, charts, text that moves;
  - the voice, each sentence at its time; the tones, from the map's events; the music, its levels.
  - Each clip owns its length, its overlays and its sounds: a new kind of segment is one new clip.
- **The studio:** the map and its overlays at t, a timeline of its tracks to scrub frame by frame, and the sound played
  in the browser from the same cues the MP4 mixes, from its first version. The length is shown before recording, and so
  is each line's window, for fitting its words (by their wording, never by code).
- **Its projects** are in `data/videos/<city>/`, read and saved through the parser.
- **Its Node side:** the recorder (frames 0…N at t = n/fps), the voice (Kokoro), the mix, the YouTube check, the jobs (a
  Vite plugin), and every picture of the map: the thumbnails, the landing pictures and the social cards, each a frame
  drawn with one Chrome harness.
- **Edits it can make:** holds, a cut instead of a flight, a punch-in on a station, speed ramps, text that moves, charts
  that draw themselves, two maps at once (then and now, a plan beside today).
- **New figures, from the data there is:** the pace (km a decade), the reach year by year, the spacing of stations, the
  longest line, the busiest year, the renames, the years closed. People within reach needs a population grid the data
  does not have: a research project of its own, later.

### What holds it (lint, so a copy fails CI, not review)

- each package's `package.json` dependencies, against the table above;
- only the parser reads or writes `data/`; only each package's exports are imported (the folder, not the name);
- no MapLibre outside the map, and none in its planning folder; no Vue below `core`; no Nuxt in `core`;
- the rule that the generic packages name no city, as lint over every package;
- the folders inside the map and the engine in one direction (no cycles between folders, as between files).

## Decisions

| Question                    | Decision                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The names                   | `utils`, `parser`, `engine`, `map`, `core`, `tooling`; the apps `site` and `studio`                         |
| What `data/` holds          | Everything stored, in one place, so it can move to a backend; nothing that can be worked out                |
| A package for the words?    | No: all the wording is `core`'s; the engine answers in facts; the map takes its text from the app           |
| A package for playback?     | No: the schedule and the camera's plan are the map's, in a folder with no MapLibre                          |
| Is building a plan parsing? | No: an engine operation; its checks run in CI over every city                                               |
| The browser's reading       | Read and normalised by the parser without Zod; the build checks every file                                  |
| Engines                     | One per city; a moment carries its plan, its hidden lines and its day                                       |
| Segment ids                 | From their two stations; an `id` in the data where a pair repeats                                           |
| `cities.json`               | Only the list, in the menu's order; its numbers are worked out at build                                     |
| The pictures                | Stored beside their city, at the same addresses, drawn by the studio, checked against the track and colours |
| The `/data/…` addresses     | Unchanged                                                                                                   |
| Editor or generator?        | Both: a project per video, made into a composition; the studio edits it and saves the file                  |
| Scrubbing frame by frame    | Yes: it gives the length, the sound and the edits; it is the main cost                                      |
| The explorer                | On the same schedule; its camera planned move by move from wherever it is                                   |
| Waiting for tiles           | The explorer's clock only; the recorder already waits for each frame to draw                                |
| Music on a beat grid        | Later, as an edit; level cues as now                                                                        |

## The order

Each step is a pull request that leaves everything working, passes every check, and is the final form of what it
touches: no shim for a later step to remove. Each adds the lint rule that holds its boundary, and changes
ARCHITECTURE.md, CLAUDE.md, the skills and the READMEs where the contract changes. The renames are mechanical.

### One way in and out for the data

1. `core` renamed `utils`, so the name is free for what both apps share. **Done.**
2. `schema` renamed `parser`. **Done.**
3. The parser knows where every file lives, and reads and writes it: in Node (checked), in the browser, in the
   build; the nine places, the city tests and the commands' writes go through it; lint: nobody else names a city's
   file. **Done.**
4. The strict shape for the network and the outline (a misspelt key fails), tied to the types by a type test. **Done.**
5. The city tests go to their owners, and the generic ones become one test over every city: the parser's, that each
   parses; the engine's, that every plan builds (Kraków's third included), with each city's own facts (where its lines
   come apart, its closures, its trains), read from inside it, so `testing/playback`'s hole closes; the renderer's,
   that every history and plan plays and draws. **Done.**
6. The data at the root: `packages/data/cities/` to `data/cities/`, one path in the parser, the addresses unchanged;
   the commands to `tooling`; the licence naming each kind; `packages/data` goes. **Done.**
7. The landing's counts worked out at build: `cities.json` keeps only the list; `SUMMARY_DAY` and `pnpm data:summaries`
   go. **Done.**

### One brain

8. `network` renamed `engine`. **Done.**
9. `core` made, starting with the wording: names through the engine's one door, which name leads said by `core`; the
   renderer takes its names' text from the app; the engine's `names.utils` export goes. **Done.**
10. Captions: the engine describes each change in facts, and a station's own change and status; `core` says them,
    with what saying them needs moved there, never copied (counts, dates and months, durations, the reach's minutes);
    the site, the renderer (through its text: statuses, pills, cards, a reach's times) and the video take their
    sentences from `core`; `caption.utils` leaves the engine. **Done.**
11. The scene at a moment is the engine's (`NetworkFacts.scene`, `facts/scene.utils`): each line's track and what it
    is, side by side; the stations on the map, out of service and gone, what each is, and one rule for an interchange,
    which the facts' `interchanges()` and the map's rings both read; the statuses; the transfers linked; the closed
    stretches and the lines away from a station, with where their marks go (`marks.utils`, from the renderer); what a
    change does to the map under it as it has its say (`sceneChangeOf`), the renderer's `BaseNetwork` keeping only
    whether it has yet and how far its lines have blended; a line's track away for a spell, or gone, as a change takes
    it, one rule with the closures' (`awayForSpell`, `goneForGood`); `LineIdentity` with the facts' types; the
    engine's `engine.spells` and `engine.stations` exports go. The renderer's snapshot only makes features of the
    scene, each line's colour once a frame, and a station a step reaches is ringed as the scene after the step has
    it. Measured on the London benchmark: the scene 0.58 ms and its features 0.09 ms, where the snapshot took 0.61 ms.
    **Done.**
12. What each change does on the map as it plays is the engine's (`NetworkFacts.changeOnMap`, `facts/changeOnMap.utils`):
    a stretch's segments as its front runs them (its growth, `growth.types`, kept inside the engine), the way a camera
    follows (`mainPathOf`, from the renderer), its stations and where it stops, the lines it brings or takes as drawn,
    whether its track is a plan's, the transfers it links; a station's lines once it opens, or whether another line keeps
    it served as it closes; the track on the map of lines taking their own colour; the card at each station it is
    about. The renderer's step animation only times and draws it, and takes of `NetworkEngine` only where the track
    runs (lint); the player keeps the step it plays; the engine's `engine.changes` export goes. Every history and plan
    of every city, replayed frame by frame in both views, draws as it did. **Done.**
13. Geometry by id and one extent; the thumbnail asks for them instead of building plans. Where a station is, where a
    segment's track runs and what frames the network are the facts' answers, by id (`NetworkFacts.coordinateOf`,
    `trackOf`, `extent`, `facts/geometry.types`): the renderer reads none of them off the engine's index (lint:
    `house/facts-geometry`), and its step animation takes nothing of `NetworkEngine` (lint). One rule frames track
    (`NetworkIndex.extentOf`): the network's extent is the box round its track as shown, a plan's built on it included,
    where it was the stations' (the explorer opens, fits and draws its minimap round it: up to about 250 m wider in five
    cities today, 300 m with a plan), and its centre, which a growth on an empty map starts nearest, the middle of it;
    the landing pictures frame today's track by it (the sketch's `extent`: every picture as it was); the thumbnail asks
    the facts for the extent, so it frames no line the explorer opens without (London's). A point along a polyline, one
    way or either, is written once, in `utils` (`pointAt`, `pointFrom`, `sliceFrom`), the parser's copy and the
    renderer's and engine's four gone. Every history and plan of every city, replayed frame by frame in both views,
    draws as it did, but where a growth on an empty map, or a line's return whole, starts from the end nearer the new
    centre: Dnipro's first line and its whole-line spells, Tyne and Wear's returns of 30 January 2022, and a new line of
    a plan in Bratislava, Kraków and Glasgow. **Done.**
14. The facts the site and the video work out move in, in two pull requests. The site's: when a station opened, one day
    whoever asks (`StationInfo.opened`: its first line's first call there, the station opening on it later included, a
    plan's with the plan, which the records' oldest and the decades the network grew in count by too, where they took
    the first year's end it was on the map; Glasgow's stations opened in 1896, not 1897, and a plan's station on track
    already open is planned, where its panel gave the track's year); when the network did (`NetworkFacts.opening`,
    which the summary's year, the overview's opening and the Changes list's "since" all read); the other lines to be had at each of a line's stops (`LineDetails.interchanges`,
    which the explorer's line view and the overview's lines both read, the overview's now in the explorer's order: those
    at the stop, then those a walk away); what a line is at a moment (`LineDetails.status`: open, closed for a spell,
    not open yet, gone for good, said by `core`'s `lineStatusSaid`, where its view said "Not open yet" of a line closed
    whole for a spell or gone, as London's Northern City and East London lines are); and how many lines call at a
    station (`StationSummary.lines`, where the search counted their colours, two lines of one colour as one). Every
    city's overview, Changes list, line views, search, records and decades, compared before and after, say the same but
    for that order, those statuses and those dates, and the records' oldest in the order they opened (Manchester's Bury
    line before its Altrincham line, both of 1992). **Done.** The video's: where it opens, the network's heart
    (`FactsAt.heart`: the station with the most lines to be had, by the interchanges' rule, the first the scene lists
    of those that tie), the facts' `interchanges()` going with the video's count over it, every video opening where it
    did; the years a history spans (`NetworkFacts.span`: the day it opened to its last dated change, every city's the
    same) and the year a thumbnail says, the summary's (London's 1863, as the site says, where it read 1862 off the
    data's start), the shooter asking one set of facts for its frame and its words (`thumbnailNetworkOf`); what a plan
    adds, counted from the plan laid on the network (`Playheads.laid`, the timeline's `laidCount`: every dated change
    done, what is closed with no return dated back), which the plan's card, the video's end card and the map's
    coverage gain all count from: the end card says what the card does, where in 16 plans in Prague, Dnipro and Kyiv
    it counted a station or track coming back that the plan does not build, and every plan of every city is checked
    against its card; the insights' growth, `null` for a network never built (`hasHistory()` goes). **Done.**
15. The parser normalises, and gives segments their ids, in two pull requests. The city: a network is read as a
    `City` (`@raillineage/parser/city.types`), its file normalised once, by one function (`cityOf`), in Node after its
    check (`readCity`) and in the browser as it is served (`fetchCity`), the same whoever reads it: its dates
    timestamps, the parts a file leaves out there with their defaults (none of a list, a line's `darkColor` its
    `color`) or `null` where they have none, and hiding resolved, each network's lines listed, where three functions
    worked them out from the lines, and the lines hidden at first named (`hiddenAtFirst`). The parser's checks and the
    plan builder work on it; the engine reads it without turning a date round or filling in a default, its answers'
    dates timestamps too, which the site turned back (`StationInfo.opened`, a former name's `until`, a closure's days),
    and the map's credit is a fact (`NetworkFacts.attribution`), where the renderer read it off the engine's network.
    Past the parser no source takes the file's form (`Network` and its parts, `no-restricted-imports`) nor asserts a
    city (`house/served-files`); a test writes a network as its file is and makes it a city by `asCity`. What every
    city's overview, facts, changes, scenes and plans say, compared before and after, is the same. **Done.** The
    segments' ids: each is named by its two stations (`segmentIdOf`, a `SegmentId`), or, where two stations are joined
    twice, by its own in the data (the four Heathrow stretches), given there and only there; a plan's built track by its
    stations too, a plan that would join two stations twice refused; everything past the parser names a segment by its
    id (`SegmentTrack.id`, `facts.trackOf`, the scene's, a change on the map's, a route's and a reach's track, a built
    plan's sections), where it named one by its place in the list, which a plan's split moved on. Every city's answers,
    compared before and after, name the same segments. **Done.**
16. One instance per city; the engine's fence closes (its internals private, its exports its answers); lint: the
    dependencies against the table, imports by export only; in four pull requests: the city's one engine, the fence,
    the engine's tests on its answers, and the lint. The city's one engine (`CityEngine`, `facts/city.service`): a
    city's facts are asked of it as a moment shows the city
    (`NetworkFacts.create(city, { plan, hidden, today })`, which made a new engine each time), and
    it makes each way of showing the city once and shares it, whoever asks: the city as its lines hidden show it, each
    plan built on that, and the raw network of each, so `plans()` builds no plan of its own, and the network as built
    of one never built is the same one, where each made another. The day is the asker's: the range and the playheads
    are the facts', and `NetworkEngine` holds no today. A plan plays on the network's own history, change for change,
    checked for every plan of every city, so a cursor means the same with a plan or without: the network's centre,
    which its history plays out from (a line's stretches of one day nearest it first, one that meets nothing on the map
    growing from its end nearest it), is the middle of its own track, where it was the middle of the extent, which
    takes in a plan's track. So in 35 plans of 11 cities the history plays as it does without the
    plan, and in 11 a plan's own stretches of one section play in the other order, or a new line grows from its other
    end. **Done.** The fence: the engine's exports are its answers, `NetworkEngine` none of them (`engine.service`,
    `engine.types` and `engine.utils` leave them, `engineOf` the engine's own tests' until the next part), and the
    renderer asks the facts what it read off it: the player plays the facts' changes (`NetworkFacts.changes`); who each
    line is at a moment is the scene's (`Scene.identities`, every line the network names, one only drawn as among them);
    the lines' order and names are the facts' (`compareLines`, `line`), and the trains a moment's (`asOf(moment).trains()`);
    an overview camera frames a change with the stations the scene has before it has its say, where it took those the
    timeline counted on the map, which left out a station closed for a spell and took in one opening later between two
    on it: up to 13.6 km short of the track drawn (263 changes more than a kilometre short, 155 of them London's), and
    none at all as a whole network came back from a closure (24 times in six cities, Kyiv's after 2014, 2020 and 2022
    among them). The lint that kept `engine.*` from the app, the tools and the video, and the
    index from the renderer, goes with what it guarded. Every city's history, played on the stand-in map change by
    change (each animation's timings, camera points and bases, nine frames' drawings and snapshots, every line as
    drawn, the trains), is the same before and after. **Done.** The engine's tests on its answers: the facts keep
    their engine to themselves (`engineOf` and its symbol go, which only tests asked); an answer is tested on the
    answers alone, what it should say written out or another answer's, where the playheads' were worked out by the
    timeline they run on; what is inside is tested built, a network's index and timeline by their constructors, the
    raw network of a city shown some way by the city's engine (`CityEngine.for(city).engine(hidden, plan)`), the city
    tests among them; and London's opening is timed whole again, the city read afresh each time, where since the
    city's one engine the benchmark timed only a new set of facts (0.002 ms, where opening takes 21.7). **Done.**
    The lint: each package takes only those its row of ARCHITECTURE.md's table of packages names, judged by the
    folder an import leads to, whatever it is written as, its types too (`import-x/no-restricted-paths`, its zones
    made from the table's rows, which name every package of the workspace, by its folder, or the lint does not
    start); another is imported only by its exports, never by a path into its folder
    (`house/package-doors`, which knows each package by its folder, so `data/` and the root's shared settings are
    none's), where a pattern of seven packages' names caught a path into their `src/` or `test/` and let one into
    `web`, or into a package named later, through; and a package lists in its `package.json` what it imports and
    nothing else (knip), so its dependencies keep to the table too. **Done.**

### Time as a function

17. `renderer` renamed `map`. **Done.**
18. The schedule of a play (each step's draw and hold, the growth, the stations reached, the years), closed-form, in the
    map's planning folder (`planning/`, `Schedule`: each change's step on its date, as long as its kind plays,
    `stepTimingOf`, the growth and its stops moved there, `growth.utils`; the clock's run between dates the exact
    solution of its speed, `clockSeconds`, where the player stepped it frame by frame; nothing of MapLibre in it, nor
    at run time of the drawing, `house/planning-imports`); its player takes its times from it: a time along the
    schedule, all it says the schedule's at that time, however it got there (any frame rate, one tick, a seek), none
    lost where a phase ends mid-frame; a step starts as the clock leaves its date, so `skip` goes on to the next
    change as it starts to draw (`Schedule.skipFrom`), told as it starts, which the map frames and names, then past
    it; the lead-ins stay the camera's until 19, each its move from when it sets off. **Done.**
19. The camera plan, from a pure Mercator fit (`CameraPlan`, in `planning/`: each change's move a function of the play's
    time, MapLibre's fit, `fitOf`, its flight and its ease, `flightOf`, `easeOf`, worked out without a map, the 3D ride
    along a stretch, `ride.utils`, on the very front the step draws, one answer, `frontKmAt`, the timing saying which
    way it runs, `StepTiming.retracts`, and the drift, from t); each frame's camera set from it at once (`jumpTo`), a
    command's move and a turn of the view on the frames' clock, a hand, a command or a jump in time letting the plan
    go; the explorer plans move by move, each change as the player gets to its start, from wherever the camera is then
    (the player's `StepPlanner`, `CameraDirector.plannerOf`), the plan among the network's parts; the schedule's
    length includes every move (`playSecondsOf`: a video's every move planned ahead, from where the beat before left
    the camera), and `playbackSeconds` and `moveToChangeOf` go. **Done.**
20. Everything else from t: station pop-ins and pulses, the coverage's spread, the buildings, the captions' life. A
    station a step brings pops in, and one it marks rings, as long after the step got to it as the play's time says
    (`StepDrawing.since`: on a stretch, from when its front gets there, `frontSecondsAt`, `frontKmAt` turned around,
    which the timing's own arrivals at its stops were too, `StepTiming.arrivals` and `arrivalSeconds` going; for a
    station's own change, from its drawing's start), its look a pure function of that, in seconds at 1×
    (`popInAt`, `ringAt`), each over before its step ends, where the stations' layer timed them from the first frame
    that saw each (`instant`, `stepPlaying`, `resetPulses`, which go); the change named is the one whose step plays
    (`Player.active`), where handlers of each step's start and end named it (`Schedule.crossed`, `PlayerEvent`, which
    go); what answers the view rather than the play runs on the frames' clock from the first frame that draws it, by
    the rule the camera's own moves keep (`FrameSpan`): the buildings' fade drawn each frame (`BUILDINGS_FADE_MS`,
    eased as the tilt is), where a paint transition ran on MapLibre's clock, and coverage coming in from when it
    opened, where it added frame times up; MapLibre eases nothing of its own (`basemapOptions`: no `transition`, no
    label `fadeDuration`), and `settled` waits for what still moves, the stations no longer among it; the video's
    caption fades stay on its page's clock until 30. **Done.**
21. The map draws the time it is given: the clock moves to `core`; seeking is exact; ARCHITECTURE.md's "time is the
    map's" becomes "the app's"; the explorer's time bar takes where it stands as the playheads name a moment
    (`Playheads.moment`, `atMoment`: a day, or how far through a plan's changes), where it works out a plan's place
    itself, from the cursor and its own count of the dated changes (`web`'s `timeline.utils`). The map takes its time
    as a prop (`MapProps.time`, a `PlayTime`: a playhead, a jump that lets the camera's plan go, or seconds into its
    schedule, a clock playing on) and answers the schedule it plays on (`TransitMap.schedule`: `reach`, which plans
    each change's camera as a clock plays to its start, `skipFrom`, `timeOf`, `pointAt`, `playheadAt`, `seen`) and
    whether its tiles are in (`tilesLoaded`); where its play stands is the schedule's at that time (`PlayPosition`,
    where the `Player` kept a clock of its own), the same however the clock got there. The clock is `core`'s
    (`clock.utils`: `clockAt`, `clockMoved`, `clockPlayed`, `clockSkipped`, `clockSeen`, a `PlayClock` and its
    `TimeState`), the explorer's and the video's alike, each frame's real time capped, and in the explorer alone a
    change held where its camera arrives while the tiles there come; a play played out stands at its end, and the
    explorer frames the whole network as it does (`END_OVERVIEW_MS`), where the map did so for every app; a video's
    caption and sounds come from its clock's step and time (`playedSoundsOf`), each scene starting it where it says
    (`sceneClockOf`). The map is drawn once all it was given is painted (`drawn` reads MapLibre's `loaded`, which waits
    for its next paint), so a recorder takes the time its clock moved to, where it took the frame before. The map's
    commands through time (`seek`, `play`, `pause`, `stop`, `skip`, `previousChange`, `stepYear`), its `time`, `step`
    and `end` events, `arrival` and `arrivalTimeOf` go. **Done.**

### What both apps share, and the studio

22. `core` takes the Vue: the shared components, one map composable, the helpers, the theme; the site uses it. The
    wording still elsewhere comes with it: `web`'s (shares, walks, a plan's facts, decades, a route's minutes) and the
    engine's English (a line's "<name> line", the reach's and the coverage's bands). In three pull requests: the
    wording, the components with the helpers and the theme, and the map composable. The wording: the engine gives a
    line's names as the network has them (`LineNames`: its own, short, its full name where "<name> line" is not how
    people say it, a line standing for those drawn as it said by its own, `lineNamesOf`), the same in every answer
    that names a line, where some gave "Red line" and some "Red" under one type, and its bands by their edges and
    colours; `core` says them (`lineNamesSaid`, `reachBandSaid`, `coverageBandSaid`), and what `web` wrote of its own
    (`formatShare`, `shareNumberOf`, `formatWalk`, `formatArea`, `formatPlanFacts`, `formatStats`, `formatMetric` as
    `formatStat`, `decadeHeading`), a decade (`decadeSaid`), a length of track (`formatKm`), a count of cities, and a
    route's minutes, said as `formatMinutes` says them ("1 h 52 min"). **Done.** The components with the helpers and
    the theme: the reels (`ReelNumber`, `ReelDate`, `CountingNumber`, `CountingDate` and their parts), `NameLabel`,
    `ChangeCaption` and its glyph, the charts on `YearChart` and `CitySelect` move to `core`, a folder by subject, each
    importing what it uses, Nuxt UI's components by their path, and given what it shows (the picker its cities, as
    listed, as the rest of the site now reads them: `CITIES`, a copy with their fields renamed, goes);
    the helpers they run on with them (the reels' counting, the motion, a measure's growth, a chart's ticks, a line's
    colour as CSS), and a plan's status said (`planStatusSaid`), the last of the wording; the theme is `core`'s
    (`theme.css`: Tailwind, Nuxt UI, the brand's palette, type and corners; `THEME`: Nuxt UI's colours, tabs and
    dropdowns), the site's stylesheet and app config on it with their own pages' looks; the site takes core's
    components by tag (`web/modules/core.ts`: their folders, their icons in its bundle, one Nuxt UI under both by
    `resolve.dedupe`); core's specs render them in plain Vue on Nuxt UI's Vite plugin and Vue plugin, their icons
    bundled; lint: no Vue below `core`, nothing of Nuxt in `core` but Nuxt UI, no tag a component does not import.
    **Done.** The map composable: one for both apps (`useTransitMap`, `core`'s `map/`), where the explorer and the
    video each made the map their own way: on mount the app opens at the map's size, the map is made with its props,
    their words among them, and its listeners, and handed to it; a browser that cannot draw it is said to an app with
    something in its place (the explorer), the error left standing for one with nothing (the video); each frame the
    page's clock goes to the app; on unmount the map is let go and taken down; it holds nothing (`TransitMapBinding`,
    each a store's value or action). MapLibre is the map's alone: its worker the map's (`WORKER_URL`), which the
    composable passes, and `web`'s own dependency and its pre-bundling gone (Vite's scan finds it through the map's
    source); `MapCredits` is `core`'s, the site's link to its About page in its slot; the video's handle for a recorder
    an effect of its own (`useRecordedVideo`), as the explorer's is; lint: no MapLibre in `web`, no state in `core`'s
    composables. **Done.**
23. `web/` moves to `apps/site/` (CI, the deploy, the tests). The site is the workspace's first app,
    `@raillineage/site` (where it was `@raillineage/web`), in `apps/`, which the workspace takes whole (`apps/*`), as
    it takes `packages/*`. What holds a package's code holds an app's by the same globs (`apps/*/src`, `apps/*/test`,
    each app's `vitest.config.ts`): the lint's conventions, Vitest's projects and its coverage, the mutation tool's
    folders (an app's plain helpers only, as the site's were); the lint's table of packages finds each in `packages/`
    and `apps/`, where it added the app by hand; and what is the site's alone names it: its Nuxt types for the import
    resolver, its Tailwind entry, its knip entries, jscpd's folders, and the CI's and the deploy's filters and folders
    (the build, the browser tests and their report, Playwright's version for the browser's cache, Wrangler's folder).
    Its code moves unchanged: it reaches the data and core's code through the parser's and core's own folders
    (`DATA_FOLDER`, `SOURCE_FOLDER`), so only its Vitest config climbs a folder more to the root's shared options, as
    each package's does. The lockfile's importer moves with it, resolved again: older duplicate patch versions go
    (Babel's, `@nuxt/kit` 4.6.4, chokidar 6.0.0, exsolve 1.2.0), their users on the copies already locked, nothing
    added. **Done.**
24. The video moves out: `features/video`, its pages, the recorder module and `packages/video` leave for `apps/studio`
    (Vue + Vite, on `core` and the map), so there is never a second copy of it; the recorder records the studio, and a
    video recorded before and after is compared frame by frame (the YouTube check's scoring). In three pull requests:
    what both apps take from below them, the studio with the video's pages, and the video package as the studio's Node
    side. What both apps take from below them: the list of cities is `core`'s (`LISTED_CITIES`, declared there, its
    code written by `citiesPlugin` as each app is built, where it was the site's `virtual:cities`, its Nuxt module's),
    and so are a city by its id (`isCity`, `cityNameOf`, `citySummaryOf`), a city's outline fetched for whoever still
    asks (`fetchAskedBoundary`, the explorer's and the video's) and where the site is published (`SITE_URL`, which the
    video read through the site's runtime config); the stand-in map an app's stores drive is the map's
    (`@raillineage/map/testing/standInMap`); lint: no code that runs in the browser takes core's modules for an app's
    build, nor the parser's door to the disk. **Done.** The studio with the video's pages: `apps/studio`
    (`@raillineage/studio`, `pnpm studio`, on its port or none), Vue on Vite, takes the video's feature, its stores,
    components and tests, and its two pages, a city's video set up (`/<city>/`) and as it is recorded
    (`/<city>/preview`), routed by vue-router for the cities listed alone (the missing page at any other address),
    where the site served them under `pnpm dev` and left them out of its build; what was Nuxt's is the studio's own:
    each component imported by its path, Nuxt UI on its Vite plugin with the theme both apps share, its fonts fetched
    as the site's are (fontless, the weights core's, `THEME_FONTS`), its requests by `ofetch`, the city's network a store; the recorder's and the voice's
    routes are the video package's Vite plugin's (`recorderPlugin`, where the site's Nuxt module carried them), the
    data the studio's dev server's, where the site serves it; the recorder records each page where its app serves it
    (`PAGE_ORIGINS`: the video the studio's, the explorer the site's), one asked for from a page where that page was
    sent from; the logo is core's (`LogoMark`, `LogoWordmark`), the icons core's components name are found for each
    app's bundle by core, only those it can bundle (`coreIconsOf`), as each app's code is read for its own
    (`ICON_SCAN`, where each app wrote its own), and each app resolves Nuxt UI from its own folder alone, so core's
    components run on its copy (`RESOLVED_ONCE`, where the site named it); the recorder plugin carries requests to the
    recordings and the voice the studio makes; lint: a store's id from its app's `STORE_IDS`, each id one store's
    (`house/store-ids`, where the site's test checked its own), nothing of Nuxt in the studio but Nuxt UI, and no tag
    a component of the studio's does not import. **Done.** The video package as the studio's Node side:
    `packages/video` leaves for `apps/studio/src/node/` (the recorder, the recording jobs and their Vite plugin, the
    voice, the YouTube check and the thumbnail), its tests for `apps/studio/test/unit/node/`, its commands the
    studio's (`pnpm video:record`, `video:say`, `video:thumbnail`, `video:youtube-check`), what it keeps between runs
    (Chrome's profile, the voice's model and sentences, a recording's status and log) in the studio's `.cache/` and its
    videos in `videos/`, both out of git and unwatched by the studio's dev server; a page takes of it at run time only
    what takes nothing of Node's (`recording.*`, `jobs.utils`, `marks.utils`), and it takes no Vue; the contract
    between a page recorded and the recorder (`videoPage.types`: `RecordedWindow`, `VideoPageHandle`, the sound
    cues), which the explorer and the video both keep a side of, is `core`'s until 28, as an app takes nothing of
    another, and so is the one effect both offer their handle with (`useRecordedPage`), where each app put it on the
    window itself; an app's services, the Node side's, are mutated and covered as its plain helpers are. **Done.**
25. The studio's timeline, scrubbed frame by frame, and its sound in the browser, from the same cues as the MP4's mix.
    In three pull requests: a video at any time t, its timeline on the setup page, and its sound in the browser. A
    video at any time t: the map draws a film (`MapProps.film`, a `FilmTime`: a film and seconds into it), planned
    whole as it is made (`Film`, the map's planning: its shots, each a network held at a moment for some seconds, its
    camera's own move first, drawn back to the whole network or down to a station at street level, or played from a
    moment to its end at a speed, `ShotPlay`, each change's camera planned ahead from where the shot before left it,
    each seen its way with what is over it), so the frame at any time of it is known at once, however the time was
    reached: the camera where the film has it (`Film.poseAt`, each move holding at its end), the buildings standing as
    far as its turns have them (`Film.standingAt`), the coverage come in as far as its time has it since the shot that
    first showed it, the play on the film's schedule (`Film.scheduleAt`), the minimap sent every frame, and a frame
    drawn again at its time asking MapLibre for no paint (the coverage shown or hidden only as that changes); and the cues
    are known before any frame is drawn (`Film.steps`: each change's times and when each station it brings on comes,
    `arrivalsOf`; `Film.years`); the camera plan keeps every take, where it kept its last. The studio's video is a
    function of its time, the seconds since it started, to the microsecond, so read the same however its clock got
    there (`videoSecondsOf`): its film made of its script beat by beat (`videoShotsOf`,
    `videoFilmOf`), a Short's history as fast as fits it in `SHORT_HISTORY_SECONDS`, and a narrated plan slowed until
    it lasts as long as its words, measured again at the pace each measure asks (`NARRATION_FIT`), where the play was
    measured once (`playSecondsOf`, which goes); at its time, the beat, how long it has shown, the change captioned
    and the date card's figures (`clockOn`, `core`'s, which the explorer's move through a schedule takes too), its
    numbers rolling to them on `core`'s reels on the page's clock, as text that moves is of t only in 30; its whole score
    from the film, each cue at its exact time (`scoreOf`), where each frame's sounds were heard as the clock passed
    them and each station as the map said it appeared. The map's `closeUp` command, its `stepProgress` event and
    `PlaySeen` go, and so do the video's beats moved on by events (`ADVANCE`, `sceneEnded`, `sceneClockOf`,
    `playedSoundsOf`). **Done.** Its timeline on the setup page: the video plays on the setup page itself, laid out
    at the size it records at and scaled to fit, where an iframe framed its preview page and only reloaded it ("Play
    again"), one store under the video and its timeline; its frame is laid out in its own size, in container units
    (`cqw`, `cqmin`, the frame a size container), where the window's (`vw`, `vmin`) made it the window's size alone,
    and it is given what it shows by its page (`VideoAsked`: the preview's address, the setup's settings), where it
    read the address itself; the video stands where its playback was last set (`VideoPlayback`: the time, kept
    whole, and whether it plays on, since when on the page's clock), where it was the seconds since it started, the
    clock's part alone read to the microsecond (`videoSecondsOf`), so a beat's start, asked for, stands in that beat,
    and its end over; it is played, paused, stood at any time (`SEEK`), stepped a frame of its recording at a time,
    frame n at n / fps (`STEP`, `frameAt`), and played again from its start once over (`PLAY`); under it its
    timeline (`VideoTimeline`): to the start, a frame back, play or pause, a frame on, its time and frame, its beats
    along the bar where each plays (`timelineSpansOf`), one picked standing it at its start, a short one's name
    whole in its tip, and the bar, set anywhere; watched, never handled, as its camera is its film's. The page a
    recorder records alone offers it its handle (`useRecordedVideo`, the preview's, where the frame offered it), and
    the recorder takes frame n of the page at n / fps, the first as it starts, where it took the first a frame in,
    so the soundtrack is timed as the page is, where it was shifted a frame earlier; lint: no window units in the
    video's frame nor in `core` (`house/frame-units`). **Done.** Its sound in the browser: the setup page plays the
    video's soundtrack as the video plays there, the recorder's own mix, where only the recorder made it, of the whole
    video once recorded, and the page knew of its words only how long each took. The mix makes any stretch of the
    soundtrack alone, sample for sample as the whole has it (`soundtrackOf`, given a `SoundtrackStretch`: from a
    sample to another, at a rate): each tone's phase worked out where the stretch finds it, a glide's too, where it
    was summed sample by sample from the tone's start; each sentence measured only where the stretch says it, the
    words' ducking over them all (`duckOf`, given the stretch); the music's levels made apart, the recorder's alone
    (`musicOf`), the `Soundtrack` they were made in together gone; its constants in a module of their own, which takes
    nothing of Node's (`soundtrack.constants.ts`: its rate, its levels and its share in each channel, `STEREO_SHARE`),
    the page's as `recording.*` is (`house/browser-imports`), where they were the recorder's, beside `node:url`. The
    voice answers a sentence said (`POST /_video/voice`, its samples as kept, at the soundtrack's rate,
    `application/octet-stream`), where it answered how long each of the sentences asked took to say (`Voice.secondsOf`
    and `SENTENCES_ASKED` go); the store asks for them all at once and keeps their samples (`clips`), how long each
    takes worked out of them (`spoken`); the voice says one at a time, whoever asks (`Voice.clipOf`, a queue of its
    own), one its model failed to say leaving the next to be said. The setup page's sound is a player (`SoundPlayer`,
    `sound/player.service.ts`): the video's time put on the browser's audio clock as its playback is set, then half a
    second of the soundtrack at a time, a second ahead (`SOUND_PLAYED`), each stretch laid in both channels at the
    share the MP4 lays it in, all taken off as the video is paused, sought or stepped and played again from where it
    then stands; an effect gives it the store's score, words, length and playback, and takes nothing back
    (`useVideoSound`, the setup page's alone: a recorder mixes the page it records itself), the audio started by the
    page's first click or key, as a browser lets a page sound only then; the timeline mutes it and lets it be heard
    again (`MUTE`, `UNMUTE`), kept as the next video opens. The MP4 lays its soundtrack in both channels at that share
    by name (`STEREO_SHARE`, -3 dB, ffmpeg's `pan`), in floats, as its encoder takes them (`fltp`), so the
    soundtrack's 16 bits are rounded no further, as ffmpeg's own up-mix did, the same file to the bit; the music, a
    file only a recording is given, is the MP4's alone. **Done.**
26. The composition: tracks and clips from a video's project; the scene names' branches go.
    A video is made of its project (`VideoProject`, `videoProjectOf`: its cut, the plan its address names, played
    after its history but in a Short, how it is seen and how fast, and what it says over the plan and its end card,
    each name the city gives the sounds of marked), where its store kept them apart and a script of beats named
    what came when (`VideoBeat`: a scene, a plan, a framing, a pace; `videoScriptOf`), some thirty places branching
    on a scene's or a framing's name for what it showed, sounded, said and framed. The project gives its clips, in
    order (`videoClipsOf`: the title, the history, the whole network, its numbers, the end card and the outro; with
    a plan, the plan, its finale and its end card in the end card's place; a Short its title, its history and its
    end card), each owning all it is (`VideoClip`): whether it shows the network as built or with the plan laid on
    it; its shots on the map's track, each framed by an object (`VideoFraming`, of `FRAMINGS`: seen as asked or
    flat, the camera going to each change or still, the room kept clear at the frame's edges as shares of it, what
    the map draws over the network, and how the camera comes to it as a shot that holds the network starts, a shot
    framed as the one before going on as it was), each a hold of the network, for some time or until a while after
    its clip's words (`ClipHold`), or a play of it at its pace, fitted in some seconds or to its clip's words,
    captioned or not (`ClipPlay`); the pieces it lays over the map, carried from clip to clip (the minimap, the date
    card and its totals, the panels, the end cards, the map dimmed: each coming in with the first clip of a row
    that shows it and going as the next that does not comes, or with its last, `PIECE_MOTIONS`, one carried to the
    last clip staying when the video is over) or its own for a while (the title, the plan's name); its sounds, from
    its start or after its words; the music's level from its start; and its sentences, said from its start. The
    composition (`compositionOf`) places the clips end to end on the film (`videoFilmOf`: each clip's shots in
    turn, each fitted as it asks, `fittedOf`: a Short's history as fast as fits it, a play its clip's words are
    said over slowed until it lasts as long as they take from where it starts in its clip, `FIT`, where the
    plan's narration was fitted by name, and a hold its words wait for held until a while after them, the end
    card's, where `sceneMsOf` held the end by name), runs each piece over the clips that show it (`runsOf`, a
    `PieceRun` each: from when to when, and its fades; `shownIn`, `countedIn`), lists the changes of the plays
    that caption theirs (`captioned`), and scores it (`scoreOf`, given the clips where the film places them: each
    clip's sounds, music and words from its start, and each play's changes from the film). The store shows the
    composition at its time: the clip it is in (`clipIndexAt`), each piece as its runs have it (`videoLayersOf`),
    the panels while theirs runs, the plan's card while its own does (`layers.planEnd`, where it showed by the
    network's card's `end`), each count from its piece's start; the timeline lays the clips out by their labels
    (`VideoClip.label`, where `SCENE_LABELS` named the scenes), the one the video stands in lit, the title's from
    the start and the outro's once it is over. `VideoScene`, `VideoBeat`, `videoScriptOf`, `sceneMsOf`, each
    piece's rules by scene, `sceneMusicOf`, `sceneSoundsOf`, `narratedPaceOf` and the `ready` and `done` beats go:
    a video opens on its title's first shot and ends on its outro's last frame. Warsaw's three videos, its 2070
    concept's, its history's and its Short, are the same before and after: their films, changes and scores, what the
    view shows at every tenth of a second, and their frames pixel for pixel, as near as two runs of the same code
    come. **Done.**
27. The videos' projects: narration, closing and pronunciations leave the networks for `data/videos/<city>/`, with the
    thumbnail's words and the YouTube title, description and chapters. In two pull requests: the projects, and the
    YouTube page. The projects: a file a video, `data/videos/<city>/<video>.json`, its name its id, lower-case words
    joined by hyphens, naming the plan it plays after its history by its id, what it says over the plan and over its end
    card, and the words over its thumbnail, each part left out its default (`Project`; `projectShape`, strict, tied to
    its type by a type test, checked against its city: its plan the city's, words said only over a plan; `videoOf`, the
    video everything past the parser reads, `CityVideo`), and the city's pronunciations, shared by its videos
    (`pronunciations.json`, `Pronunciations`); the network loses `narration`, `closing` (each plan's) and
    `pronunciations`, and the engine `PlanInfo.narration`, `PlanInfo.closing` and `NetworkFacts.pronunciations`; the
    parser reads a city's videos in Node, each project checked against its network, in their ids' order (`readVideos`,
    `CityVideos`, `PROJECTS_FOLDER`), and the studio's pages take them as its dev server answers them (`fetchVideos`, at
    `PROJECTS_ROUTE`: `projectsAnswerOf`, read as they are asked for, so a project edited is read as it now is, the page
    opened again as one changes), the site serving none of them; the studio opens a video by its project, the address's
    `video=<id>` in place of `plan=<id>` (`VideoAsked.video`; `videoNamedOf`, an id the city has no video by its history
    alone), the city's network and its videos one store (`useCityStore`, where the network's was `useNetworkStore`), the
    setup page listing the city's videos, or none, its history alone, where it listed the city's plans; the thumbnail
    takes its plan and its words from its video's project (`--video`, `thumbnailVideoOf`, where `--plan`, `--title`,
    `--year` and `--hook` go); lint: the videos' files named by the parser alone (`house/data-files`: `data/videos`,
    `pronunciations.json`) and typed at its doors (`house/served-files`: `CityVideos` and the rest, and `ofetch` told a
    type); the projects: Warsaw's, one a plan, with the words its plans said, its 2070's thumbnail hook; Lisbon's 2070,
    with the words written for it; and Kyiv's, Budapest's and Prague's 2070, each its plan and its thumbnail's hook, as
    their videos were published. Every video plays as it did: Warsaw 2070's film, its cues and its words, asked for by
    its project where its plan was named, and each thumbnail, as their projects make them, the same. **Done.** The
    YouTube page: a project's page on YouTube, as the video is published (`youtube`: its titles, up to three tested
    against each other; its description, paragraph by paragraph, a paragraph its text or its lines, its chapters listed
    once where they stand; its tags; `YoutubeWords`), each chapter its title and the one point it starts at
    (`VideoPoint`): a part of the video (`VideoPart`, each clip's, `VideoClip.part`, which the timeline names,
    `CLIP_LABELS`, where each clip carried its label), a day of its history or a line of its plan, checked against its
    city (a plan's parts and lines only in a video that plays one, a line its plan builds on); the studio times each
    where the video, as it is set up, comes to its point, a part's start or the step of a change, the map's film giving
    each step the change it plays (`FilmStep.change`, which the caption and the score read, where each looked it up by
    its place), and writes the description with them, in whole seconds as YouTube reads them, saying what YouTube would
    refuse or drop (`youtubePageOf`, `YOUTUBE_LIMITS`); the setup page shows it under the timeline, each field copied at
    a click (`VideoYoutube`), none for a Short; Warsaw 2070's page as it was published, its chapters timed by the
    studio, the intro, six seconds long, under YouTube's ten, joined to the first. **Done.**
28. Every picture of the map from the studio: the thumbnails, the landing pictures and the social cards, each a frame
    drawn with one Chrome harness; the explorer's recording hook, `--page explorer` and the pictures' own command go,
    and the recorder no longer knows the site: the contract between a page recorded and the recorder returns from `core`
    to the studio, the one app recorded, with its effect (`videoPage.types`, `useRecordedPage`). In three pull requests:
    the harness and the thumbnail, the recorder without the site, and the landing pictures and the social cards. The
    harness and the thumbnail: the Chrome the recorder drove becomes the studio's one (`src/node/chrome/`,
    `StudioChrome`: started on its profile or a fresh one, its page on the clock only it moves, loaded until its handle
    says it is ready, each frame held until drawn, and taken), which the recorder plays a video on and the thumbnail
    takes its one frame with, a still's handle asking for no start (`VideoPageHandle.start`, optional); the thumbnail is
    a page of the studio's (`/<city>/thumbnail?video=<id>`, `words=0` for the map alone: `thumbnailPagePathOf`,
    `thumbnailQueryOf` and `thumbnailAskedOf`, the page's too), the network at rest as the engine opens it
    (`NetworkFacts.planToOpen`), fitted whole to the picture's right side by the map's own rule (the room its padding
    keeps, `roomAround`, and `fitNetwork`), on a bare basemap by the map's own prop (`MapProps.basemap`: its land and
    water alone), tinted navy, its words a component over it (`ThumbnailWords`) in the studio's own cached type
    (`THUMBNAIL_TYPE`, through fontless), RailLineage's mark core's (`LogoMark`, `LogoWordmark`), saying through its
    handle when it is drawn (`useRecordedThumbnail`); core's map composable mounts a map with no minimap and no clock of
    its own, as a still's; the command opens that page where it opened the explorer, where it framed the network itself,
    swapped the basemap's style through Playwright, tinted it with CSS laid over the page and wrote its words over it as
    HTML, its type fetched from Google; a network never built shows its first plan, where it was refused. Every
    recording the same, frame for frame, and every thumbnail but for its framing, exact where the explorer's address
    rounded its zoom, and the name in its corner drawn as the logo draws it. **Done.** The recorder without the site: it
    records the studio's video page alone (`Recording`: the city, where the studio is served and the page's query),
    where it recorded the explorer too, on the site's dev server (`--page explorer`, `RecordedPageKind`,
    `PAGE_ORIGINS`); where the studio is served is one constant (`STUDIO_ORIGIN`, the port `pnpm studio` serves on), or
    the origin a command is given (`--origin`, read by the Chrome's `originOf` for the recorder and the thumbnail
    alike); the explorer's hook goes, and what it told a recorder (`useRecordedExplorer`, `recordedStateOf`, the time
    store's `playedOut`); the contract between a page the Chrome draws and the Chrome is the studio's
    (`src/node/chrome/page.types.ts`: `PageHandle`, `PageState`, `RecordedWindow`, the page's handle on its window
    `raillineagePage`, where `core` held it as `videoPage.types`, `VideoPageHandle` and `raillineageVideo`), with the
    effect every page the Chrome draws offers its handle with (`useRecordedPage`, the studio's `src/utils/`), tested in
    a DOM, the studio's first (happy-dom, in plain Vue); `core` keeps nothing of recording. Every recording the same,
    frame for frame and in its sound, and the thumbnail byte for byte. **Done.** The landing pictures and the social
    cards: each a page of the studio's (`/<city>/picture/<picture>`, `PictureView`: what it shows `pictureOf`, of the
    facts' sketch, in the picture's theme), the map's still drawn in it (`BasemapStill`, made in the element it is given
    and framed at once on the network's extent, drawn once its style and its tiles are in, by the rule the map and the
    minimap are drawn by too, `isDrawn`), mounted by core's `useBasemapStill` as the map is by `useTransitMap`, its
    worker the map's; taken by the studio's Chrome in a window of the picture's size at the scale the pictures are kept
    at, in its file's format, by Chrome's own capture (`frame(format, quality)`, `Page.captureScreenshot`, a WebP too,
    which Playwright takes none in), and written through the parser by a command of the studio's (`pnpm data:pictures`,
    `PictureTaker`: every city listed, or the one named); what each picture is kept as is the parser's (`CITY_PICTURES`,
    its size and format, drawn at `PICTURE_SCALE`), where the site read the map's pixel ratio (`STILL_PIXEL_RATIO`);
    where `pnpm data:previews` drew them in tooling's own Chrome, on a page it bundled with esbuild and served itself,
    the still queued in a hidden element and read back from its canvas (`preview/`, `PreviewRenderer`, the map's
    `StillRequest` and `STILL_TIMEOUT_MS`), which go, with tooling's esbuild, Playwright and map, its fake browser and
    its cities helper; the studio's city store is its pages' at its top (`utils/city.store.ts`, `useShownCity`,
    `CityLoading`), as a second feature's page shows a city. Every picture drawn again: a city's whose track or first
    plan changed since it was drawn shows the change (Kyiv's South Bridge stretch, closed since 27 October; the first
    plans of the nine networks never built, checked on 18 December), the rest the same but for the live basemap; a frame
    of a video, a Short, a thumbnail or a card the same, byte for byte, as Playwright took it. **Done.**

### Edits and figures

29. Holds, cuts, punch-ins, speed ramps, as edits in a project.
30. Text that moves, charts that draw themselves, both from t.
31. Two maps at once: then and now, a plan beside today.
32. The new figures, from the data there is.

### Whenever there is a gap

- CI builds the site once (the end-to-end tests reuse the Checks build).
- The pictures' check against the track and the colours.
- The overview and the explorer share their diagrams, change lists and plan cards (after 14).
- The map's leftovers: one dash for planned track, `jumpTo` and `./animation.constants` gone.

## The hard parts

- **The map (18–21).** Its camera, stations, overlays and MapLibre's flights all hold state between frames today; the
  explorer has to keep working, live, on the same code, and the videos look at least as good. Each step is checked on
  screen in both, and the video by the YouTube check's frame scores.
- **The engine's scene (11)** is the hot path: cached per moment, measured on the London benchmark before and after.
- **The engine's tests (15–16):** 23 of its 34 test files build its internals directly; they move to its answers,
  which is what they should have tested.
- **The camera looks a little different** once its moves are ours rather than MapLibre's flights; it is tuned against
  the recorded videos.
