# Architecture

How the code is divided, the contract between its parts, and the rules a change keeps. `README.md`
says how to run things; each package's `_README.md` says what is inside it. A feature that needs a
rule here broken changes this file first.

The repo is being rebuilt to the shape in [docs/REDESIGN.md](docs/REDESIGN.md), a step a pull request. Each step
moves what it settles into this file; until a step lands, this file describes the code as it is.

## The packages: one job each

| Package   | Job                                                                                                                                                                                                                                                               | Depends on                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `utils`   | **Helpers about nothing in rail**: dates, geometry, `required`, lists                                                                                                                                                                                             | —                                        |
| `parser`  | **The format and its door**: the files' types, their checks, where each is kept                                                                                                                                                                                   | utils                                    |
| `engine`  | **The facts**: the network through time, and every number and answer about it                                                                                                                                                                                     | utils, parser                            |
| `map`     | **Drawing**: a network on a map at the time it is given, and the schedule its history plays on                                                                                                                                                                    | utils, engine, parser, MapLibre          |
| `core`    | **What both apps are built on**: the Vue they share (its components, the map mounted, the theme), the wording (which name leads, a line's names, the changes, sizes, dates, durations), the clock, and the list of cities as each app is built                    | utils, parser, engine, map, Vue, Nuxt UI |
| `site`    | **The website** (`apps/site`): what is open, the layout, how its pages present the facts                                                                                                                                                                          | all but tooling                          |
| `studio`  | **The video studio** (`apps/studio`): a city's video set up beside its preview and played as it is recorded, and the site's pictures of it; its Node side, which records the one and takes the others, says the video's words and checks it as YouTube streams it | all but tooling                          |
| `tooling` | **The repo's own tools**: lint rules, `pnpm test-mutation`, the data's commands                                                                                                                                                                                   | utils, parser, engine (its commands)     |

Each takes only those its row names, one way, and another only by its exports. ESLint judges an import by the
folder it leads to, whatever it is written as (`import-x/no-restricted-paths`, the rows in
`eslint/imports.config.js`; `house/package-doors`, no path into another package's folder), and knip keeps
each `package.json` to what its package imports, so a dependency outside its row fails either way. The table
names every package of the workspace, by its folder, or the lint does not start.

- **`data/` holds everything stored, and no code.** Every city's files, the list of cities and the videos'
  projects, at the root, beside the packages, not one of them: the parser alone reads or writes them (`house/data-files`), so the
  day they move to a backend, the parser's readers and writers change and nothing above them does.
- **A fact is asked of `engine`, never worked out where it is needed.** A count, a length, a
  station's neighbours, a route, a change in the history, what a plan adds: `site` and the data's commands ask
  `engine`, which gives each in facts and says none (`core` does). What stays in `site` is presentation:
  how it looks, grouping a list A to Z, the search.
- **`parser` holds the format and the door to the files, and nothing else.** It alone knows where each of a
  city's files is kept (`files/`), and it is the only code that reads or writes one: the commands, every
  test, the video's thumbnail and the site's build ask it. A network is read as a `City`, normalised once
  as it comes in, the same whoever reads it (`normalise/`, below): nothing past the parser reads the file's
  own form. Building a plan stays in it: its validation builds every plan to check it fits, so `engine`
  cannot hold it without a cycle.
- **`map` draws the time it is given, and knows nothing it can ask `engine`.** When each change plays is its
  schedule's (`TransitMap.schedule`), which the app's clock plays through; what it draws is where that clock
  stands (`MapProps.time`), however it got there, and it never moves it. The words it draws are the app's
  (`MapProps.text`): it names a station by its names as the facts answer them, and says what a station is, a
  closed stretch's pill, a station's card and a reach's times in the text's sentences, of the facts it has.
- **`core` is what both apps share, what they write and the Vue they show, and takes nothing of Nuxt.**
  Which of a station's, a line's or a plan's names leads (`namesLed`, for the lead each page gives,
  `NameLead`); each change in the history, said of the facts the engine gives (`namedChangeOf`: what happened, to what, how long; its heading and its
  caption's words); a line's names as people say them (`lineNamesSaid`: "Red line", a full name where it has
  one); the words a map draws (`mapTextOf`, given to it as its `text`: names, a station's status
  and card, a closed stretch's pill, a reach's times); a reach's and coverage's bands, of their edges
  (`reachBandSaid`, `coverageBandSaid`); how counts, shares, sizes, decades, dates and durations are written
  (`counted`, `formatShare`, `formatKm`, `formatWalk`, `formatStats`, `formatPlanFacts`, `decadeSaid`,
  `formatDay`, `durationSaid`, `formatMinutes`); and the clock both apps play the map with
  (`clock.utils.ts`, a `PlayClock`): played on, paused, moved to a playhead, a change skipped, the map seen
  another way, played to its end, through the map's schedule, frame by frame at the speed set, a change held
  where its camera arrives while the map's tiles there come (the explorer's: a recorder waits for each frame
  to draw), and where it stands said (`TimeState`: the playhead, the moment, the network's size). And the
  Vue both apps share: its components, a number and a date on rolling reels (`ReelNumber`, `CountingNumber`,
  `CountingDate`), a name with its other languages (`NameLabel`), a change's caption (`ChangeCaption`), the
  charts (`GrowthChart`, `DecadeChart`, `CoverageChart`, on `YearChart`) and the city picker (`CitySelect`,
  given the cities); the helpers they run on (the reels' counting and its motion, a line's colour as CSS,
  `lineColor`); and the theme, Tailwind and Nuxt UI with the brand's palette, type and corners (`theme.css`),
  and Nuxt UI's colours, tabs and dropdowns (`THEME`), which each app takes and adds its own pages' looks to.
  And the map in Vue, one composable both apps mount it with (`map/map.composable.ts`, `useTransitMap`): on
  mount the app opens what it shows at the map's size, the map is made with the app's props, its words among
  them, and listeners, its MapLibre worker the map's own (`WORKER_URL`), and handed to the app; a browser that
  cannot draw it is said to an app with something to show in its place (`unavailable`); each frame the page's
  clock goes to the app, which moves its clock and with it the map's time; on unmount the map is let go and
  taken down. It holds nothing: every value is the app's stores' (`TransitMapBinding`). The map's still of the
  basemap, a city's picture, is mounted the same way (`map/still.composable.ts`, `useBasemapStill`): made on mount
  in its element with what the app shows, its worker the map's, handed to the app, and taken down; it holds nothing
  either (`BasemapStillBinding`). The credits it leaves
  off the map, the app shows (`MapCredits`, the app's own link after them). Each of its modules imports what it
  uses, a component Nuxt UI's by their path, so it runs under Nuxt and plain Vite alike: ESLint keeps out
  Nuxt (`#imports`, `#components`, its modules; Nuxt UI is both apps') and MapLibre, and a tag no import
  names (`vue/no-undef-components`). The site takes its components by tag as its own
  (`apps/site/modules/core.ts`: their folders, as Nuxt's components); the studio imports them, as core's own
  components do, on Nuxt UI's Vite plugin. The icons they name are found in core's code as each app's are in its
  own, scripts too (`ICON_SCAN`, both apps' scan), and only those the app can bundle kept (`coreIconsOf`, which both
  apps' builds ask), so a visitor's browser never asks Iconify for one; and each app's build resolves Nuxt UI from its own folder alone (`RESOLVED_ONCE`), so
  core's components run on the copy the app's own do, where pnpm may install core another.
- **The studio's Node side records, and knows nothing of what it records.** It takes a page of the studio's by its
  address, in the studio's one Chrome (`src/node/chrome/`, `StudioChrome`), on a clock it moves a frame at a time, from
  where `pnpm studio` serves it (`STUDIO_ORIGIN`, or `--origin`, read in one place, `originOf`); what a video shows is
  its pages'. They meet on the page's `window`, in one contract, the Chrome's (`src/node/chrome/page.types.ts`, which
  the pages read too): its clock, and the page's handle (`PageHandle`) saying where it is, starting it, saying when a
  frame is drawn, and what it asks to be heard. Each page the Chrome draws offers one, the video, its thumbnail and a
  city's pictures, through the studio's one effect for it (`useRecordedPage`, `src/utils/`). The video page's Record button records
  through it too: the studio's dev server (`recorderPlugin`, in its `vite.config.ts`) carries its requests to
  `RecordingJobs`, which runs each recording as the command, a process of its own, its page where the request was sent.
  The Node side owns recording whole, its arguments, defaults, checks and status; the pages send a city and the page's
  query. It is the studio's `src/node/`, run in Node as it is: what of it the pages run as well (the defaults, a
  request's checks, a sentence's names marked) takes nothing of Node's, and the pages take nothing else of it
  (`house/browser-imports`). Beside the app, served, it takes Chrome and ffmpeg, and keeps what it keeps in the studio's
  `.cache/`, the videos in its `videos/`.
- **A video's thumbnail is a page of the studio's, taken in the same Chrome.** `pnpm video:thumbnail` opens the
  studio's thumbnail page (`/<city>/thumbnail`) in the Chrome a recording plays in, its clock and its handle the
  same, and takes its one frame once the page says it is drawn: a still, with nothing to start. The page draws the
  network at rest as the engine opens it (`NetworkFacts.planToOpen`, the plan its video's project names built),
  fitted whole to one side of the picture by the map's own rule (the room its padding keeps, `fitNetwork`, by the
  facts' extent), its basemap bare (`MapProps.basemap`) and tinted, its words on the other side, the project's or
  the facts' where it gives none. The command asks a city only for its videos, to refuse one it has not.
- **A city's pictures are pages of the studio's, taken in the same Chrome.** `pnpm data:pictures` opens each city's
  picture pages (`/<city>/picture/<picture>`: its landing card's, dark and light, and its social card) in a window of
  each picture's size, drawn at the scale they are kept at (the parser's `CITY_PICTURES`, `PICTURE_SCALE`), takes
  each once the page says it is drawn, in its file's format, and writes it through the parser (`writePicture`). The
  page draws the map's still (`BasemapStill`, mounted by core's `useBasemapStill`): the basemap in the picture's
  theme, standing still, framed on the facts' extent, today's track over it, a network never built its first plan
  dashed (`NetworkFacts.sketch`). The command asks a city of nothing: what a picture shows is its page's.
- **A helper used in two packages lives once, in `utils`, the bottom of the stack.** Never a copy: a
  date, a distance, a bounding box, `clamp`, `pushTo`, `required`, and the coordinate and date types.
  Within one package, one helper too; and what both apps write or show is written once, in `core`: counts,
  shares, sizes, dates and durations are its `wording/` (`counted`, `formatShare`, `formatKm`, `formatDay`,
  `durationSaid`), a rolling number, a caption and a chart its components, never again in `site`.

## `engine`: the facts

`NetworkFacts.create(network, { plan, hidden, today })` is a city's network as a moment shows it (a plan
built on it or none, its lines hidden, its day), its history, its plans and every fact about them,
asked of the city's one engine (`CityEngine`), which makes each way of showing the city once and shares
it, whoever asks: a plan is built once, and a plan plays on the network's own history, change for
change, so a cursor means the same with it or without. Pure: no map, no clock, so the app, the data's
commands and the tests use it alike, before any map exists.

```ts
NetworkFacts.planToOpen(network, asked); // the plan a city opens on, before its facts are made with it
const facts = NetworkFacts.create(network, { plan, hidden, today }); // the city as shown: a plan built on it, if asked for; lines hidden left out; today the asker's
facts.range; // { start, end, today }
facts.plan; // the plan built, or null (none where it builds on a line hidden)
facts.hidden; // the lines hidden
facts.planOnly; // never built: only plans
facts.plans(); // every plan, with what it would add to the network it is laid on (playheads.laid(): every dated change done, what has no return dated back)
facts.summary(); // the city summed up, for a list of cities: its name and country, the year it opened (opening()'s), and what today().stats() counts (a network never built: its first plan whole)
facts.opening(); // its first opening, a change in facts: when the network opened, and with what; null for one never built
facts.span(); // the days its history spans, the day it opened to its last dated change's; null for one never built
facts.sketch(); // each line's track open today (a network never built: its first plan's), and the box round it, for a city's pictures
facts.extent; // the network's extent: the box round its track as shown, a plan built on it included, by the one rule that frames track; null for none
facts.coordinateOf(station); // where a station is, by its id
facts.trackOf(segment); // where a segment's track runs, by the id the answers name it by (the scene's, a change on the map's, a route's, a reach's): measured both ways
facts.findStation(id); // a string from outside as a station's id, or null
facts.findLine(id); // a string from outside (an address) as an id: { id, name }, or null
facts.stationOfCity(id); // the same among what the city has, whatever is hidden now: what a link is kept by
facts.lines();
facts.line(id); // one of them, as the list tells of it: its names, its network, its colours, the day it opened
facts.colorOf(line); // its colours alone, as the map draws it every frame
facts.compareLines(first, second); // the network's order of lines: the order they lie side by side in, a station's colour its first's
facts.changes(); // every change in facts, planned ones last, each at its place in the history (`ChangeInfo.index`): what the map plays
facts.changeOnMap(index); // the same change as the map plays it: a stretch's segments as its front runs them, the way a camera follows, its stations and where it stops, the lines it brings or takes as drawn, whether its track is a plan's, the transfers it links; a station's lines once it opens, or whether another keeps it served as it closes; lines taking their own colour, their track on the map; and the card at each station it is about
facts.namesAt(station, playhead); // a station's names then (a playhead, or its changes done and clock alone): what a caption's stations and the map's labels are named by
facts.growth(); // the network year by year, and how many stations opened in each decade, each by the day it opened (`StationInfo.opened`); null for one never built
facts.scene({ cursor, stepping }); // the network as the map draws it at a moment, the change at the cursor having its say if asked: who each line is; each line's track and what it is, side by side; the stations, what each is, and whether an interchange; those gone; the transfers linked; each stretch closed for a spell and each line away from a station, where their marks go (the last few kept)
facts.today(); // the questions below, for today
facts.built(); // the same, for the network as it stands: today, or one never built, its first plan whole
const then = facts.asOf(time); // a FactsAt; time: a Playhead { cursor, time, progress }, as the app's clock stands at one (`TimeState`)
then.stations(); // the stations on the map, by id, with how many lines call at each and their colours
then.names(station); // a station's names then: every answer gives a station by its id, and this names it
then.station(id); // its lines, when each first called there (from the day the station opened on it, if later; a plan's, with the plan) and stopped; when it opened, the one day of a station's opening, the records' and the decades' too; its former names, its transfers
then.heart(); // the station with the most lines to be had, there or a transfer away, the first the scene lists of those that tie: where a video opens
then.line(id); // what it is then (open, closed for a spell, not open yet, gone), its stops by branch with the other lines to be had at each, its km, its changes
then.directions(id);
then.records(5); // the stations open longest, by the day each opened; those most lines call at; the longest lines
then.stats(); // how many stations, km and lines: a change partway counted as far as it is drawn, what the clock's `TimeState` says too
then.routes(from, to);
then.reach(from);
then.linesOpened(); // the lines opened as themselves by then; in a plan, every line
then.closures(); // what is closed for a while then, to come back: stretches as far as each returns on one day, stations passed without a call
then.trains(); // the trains it runs then: a TrainService
facts.coverage(boundary).info(cursor, metres);
facts.coverage(boundary).history(metres);
facts.coverage(boundary).gain(since, cursor, metres); // the first cursor's cells, and what only the second reaches
facts.coverage(boundary).stationsHeld(); // the share of its stations the outline holds
```

An id is its kind's: a `StationId`, a `LineId`, a `NetworkId`, a `PlanId` (`parser`'s format), each a
string no other string is, so a line's id given where a station's goes does not compile. A string
becomes one only where it is checked: the parser reading a city's file, `findStation`/`findLine`
and `planToOpen` taking an address's (`isStationIn`, `isLineIn`, `isPlanIn` beneath them). Every answer
gives ids already typed, and every question takes them; a test names its own (`stationId('a')`,
`@raillineage/parser/testing/ids`). A city's files have one door, the parser, which alone knows where
each is kept. In Node it reads each checked whole, a key its shape does not know refused (each shape strict, and
tied to its type by a type test), `readCity`, `readBoundary` and `readStory` (`@raillineage/parser/stored.utils`,
a city found by `storedCity`, the cities the site lists by `listedCities`), and a city's videos, each project
checked against its network, with the pronunciations they share (`readVideos`, `CityVideos`), and writes an
outline checked (`writeBoundary`), so CI refuses what the parser does and a command never writes what it would
refuse, and a picture where it is kept (`writePicture`): the commands, every test (the city tests too), the video's thumbnail, the studio's dev server and the
site's build read through it. The list of cities is written by hand alone, and so are the videos' projects. The
browser takes what we serve at the door's other side, `servedAddressOf` (each city's folder from the list it is
built with), `fetchCity` and `fetchBoundary` (`@raillineage/parser/served.utils`): checked in CI, trusted there, as
parsing the largest city again would take a visitor 110 to 160 ms and Zod's 97 KB (gzipped); and, in the studio, a
city's videos as its dev server answers them, read through the parser as they are asked for (`fetchVideos`). No
other code names a city's file, its videos' or the folders they are kept in (`house/data-files`), no assertion
types one (`house/served-files`), and a page takes no Node reader (`house/browser-imports`).

A city's network comes through either door as a `City` (`@raillineage/parser/city.types`), its file
(`Network`) normalised once, by one function, `cityOf`, in Node after its check and in the browser as it is
served, so the site, the build and the commands read the same city. Its parts are the file's, under the file's
names, with four differences: a date is a timestamp, the day's UTC midnight; a part the file may leave out is
there, with its default (none of a list, a line's `darkColor` its `color`), or `null` where it has none (a line's
`fullName` and `way`, a plan's `description`, a spell's return, a run's close); hiding is resolved: each network
lists the lines a person may show or hide, and `hiddenAtFirst` the lines hidden when the city opens; and each
segment has its id (`CitySegment.id`), its two stations' or, where two stations are joined twice, the file's
own, which every answer names track by (`facts.trackOf(id)`), never its place in the list, which a plan's split
moves on. A plan's built track is named by its stations too, so a segment a plan leaves alone keeps its id. The
parser's checks between parts run on it too, each rule written once, on the form everything reads. Past the
parser no source takes the file's form (`Network` and its parts: `no-restricted-imports`), nor asserts a
`City` (`house/served-files`); a test writes a network as its file is and makes it a city by `asCity`.

Every answer at a moment says what the map draws then: a line drawn as another (`LineAlias`) is that
line, in a station's lines, a route's legs (riding from one to the other is no change), a line's stops
and the records. A route's ride is timed as the line's trains run it (`TRAIN_PROFILES`, the motion
rules), the way they go: a line's `way` is part of its track, which routes, directions and trains share.

Every question takes the moment it is about as an argument. A Vue computed over
`facts.asOf(store.time)` changes when it does, and at no other time: nothing is read only so that
something re-runs. No answer depends on the theme: a line's colour comes in both (`LineColor`,
`{ light, dark }`), and what shows it picks one (the map by its `theme` prop, the app by CSS
`light-dark()`, `lineColor`).

The package has one door, its answers: `NetworkFacts` (`facts.service`, `facts.types`), for everyone, the
map as much as the app. What it answers from, `NetworkEngine` (the raw network through time: its index,
its timeline, the trains), is not among the package's exports, so no other package can import it. The
map plays the facts' changes (`facts.changes()`), each as it plays on the map (`facts.changeOnMap`), the
range and the playheads theirs too; it draws the network at a moment as the facts' scene has it, who each
line is among the rest (`Scene.identities`), the lines in the facts' order (`facts.compareLines`), named as
they name them (`facts.line`), and the trains they run at a moment (`facts.asOf(moment).trains()`); where a
station is, where a segment's track runs and what frames the network are the facts' answers, by id
(`coordinateOf`, `trackOf`, `extent`). What no fact says (where a line's track holds together past a
junction its trains pass) is checked inside the engine: its city tests
(`test/cities/`, the one place a package beneath the data names a city) read `NetworkEngine` from within, of
the city's engine (`CityEngine.for(city).engine(hidden, plan)`: no answer gives it, the facts keeping theirs to
themselves), each city's own facts, and over every city that each plan builds. What the map draws comes as answers, as the app's do: the network at a moment (`facts.scene`,
which its snapshot only makes features of: what is open, planned, away for a spell or gone, each station's lines, status
and ring, the closed stretches and where their marks go), each change as it plays (`facts.changeOnMap`: the
stretch its front runs, where it stops, the lines it brings and the transfers it links, which the step animation only
times and draws), a route's segments, a reach's `track` in its `bands`, coverage's `cells(cursor)` (or its `gain` on the network a plan is laid on, `playheads.laid()`); it works no fact out itself.

## `map`: the contract

Everything an app does with the map goes through exactly one of three channels; questions go to the
engine's `NetworkFacts`, and when each change plays to the map's `schedule`. A feature picks its channel by
what it is.

| Channel      | What goes through it                                                                  | Who owns it | Shape               |
| ------------ | ------------------------------------------------------------------------------------- | ----------- | ------------------- |
| **Props**    | How the map is set: anything the app decides and the map shows, the time it draws too | the app     | `map.update(props)` |
| **Commands** | One-off camera moves                                                                  | —           | methods             |
| **Events**   | What happened: a click, a change's stations appearing, a result worked out            | the map     | listeners           |

### Props: `update(props: Partial<MapProps>)`

`facts`, `text` (the words it draws, the app's, `MapText`: each station's names as its labels show them, and
its sentences: a station's status and card, a closed stretch's pill, a reach's times),
`time` (where its play stands, the app's clock's), `padding`, `cover`, `theme`,
`viewMode`, `stationLabels`, `streetLabels`, `basemap` (all of the city, or its land and water alone, `bare`: a
thumbnail's), `boldPlans`, `trains`, `focusedLines`, `speed`, `camera`,
`drift` (in 3D, the camera turning slowly while nothing else moves it), `boundary`,
`selectedStation`, `overlay` (a route, a reach, coverage; coverage with `gain`, the network's as its plan is laid on it
and what the plan gains on it by the date shown, spreading over it as it comes in, on the frames' clock or a film's
time), `film` (a video's frame: its film at a time, `FilmTime`).

- **The app owns them; the map never changes one.** It acts on them and reports facts as events;
  whether a fact changes a prop is the app's to decide.
- **Idempotent and order-free.** The same props again do nothing; any subset, at any time, before the
  style loads too. The map compares each with what it last applied and acts on what differs, in the
  props' own order: the room the camera keeps first, what it frames last, so nothing cancels a move.
- A prop names _what_, never _how_ or _when_: `selectedStation`, not `flyToStation`.
- **The map draws the time it is given.** `time` is a `PlayTime`: a playhead (`facts.playheads`), a jump,
  the camera left where it is until the next change takes it; or seconds into the schedule
  (`TransitMap.schedule`), a clock playing on, the camera's plan kept. What it draws is the schedule's at
  that time, however the clock got there, so seeking is exact. Its schedule plans each change's camera as
  a clock plays to its start (`Schedule.reach`), from wherever the camera is then, so a person who moved the
  map is never fought. Seconds are the schedule's as the props see it: seen another way, the app gives the
  same place on that one (`schedule.seen(view).timeAt(schedule.pointAt(seconds))`, `core`'s `clockSeen`)
  with the view.
- **A film is drawn at its time.** A video gives its film and the seconds into it (`film`) with the props
  the film has there (`Film.propsAt`: its shot's network, where its play stands, how it is seen, what is over
  it). The film is planned whole as it is made (`planning/film.service.ts`): its shots, each a network held at
  a moment, its camera's own move first (`ShotMove`: drawn back to the whole network, or down to a station at
  street level), or played from a moment at a speed (`ShotPlay`, each change's camera planned ahead from where
  the shot before left it). So the camera is where the film has it (`poseAt`), the buildings stand as far as
  its turns have them (`standingAt`), coverage has come in as far as its time has it, and its plays stand on
  its schedules (`scheduleAt`): the frame at any time is the film's, however it was reached, and what it cues
  is known before a frame is drawn (`steps`: each change's times and when each station it brings on comes;
  `years`).
- **What belongs together is said together.** A network and the time to draw it at are two props in one
  update: a playhead is the `facts`' given with it, so no cursor of one network is read against another's.
  `focusedLines` are read as each frame draws them: a line drawn as another then is that line, by whichever
  id it is named, so what is in focus is what is drawn.
- **A command acts on the props the map has.** One that follows a prop its store just changed goes
  after `update`, which the store calls itself; the effect gives the same props again, which does
  nothing. Never `nextTick`, which waits on a watcher in another file. In a film a command moves
  nothing: the camera is the film's.
  Before the map is ready `facts`' effect waits, but the schedule does not: it takes up the network, the
  view and the time the props name there and then.

### Commands

```ts
zoomIn();
zoomOut();
fitNetwork(ms?); // the whole network, keeping the view's tilt
jumpTo(view);
destroy();
```

Time is the app's: its clock (`core`'s `clock.utils.ts`) stands somewhere on the map's schedule and moves
on each frame while it plays; the map draws where it stands, and no command moves it.

### Events

`status` (`ready`), `stationClick`, `selectionGone`, `overlay` (what the overlay came to), `view`. When a
change's stations appear is the schedule's to say (`arrivalsOf`), never an event's.

- **Delivered at the end of a frame, never inside a call.** A listener may call any method.
- **Given at construction, and only then** (`on`), so nothing the map says while starting is missed:
  the map has no `on()` to subscribe later.
- **An event is a fact, not a request.** `selectionGone`: the station left the map at this moment;
  its ring is hidden while it is away; the prop stays the app's.

### Lifecycle

```ts
const map = new TransitMap({ container, props: { facts, text, time, … }, on: { status, stationClick, … }, view, minimapContainer });
```

The network is a prop (`facts`), compared by instance: another (a plan shown, or none) is drawn on the
same map, at the `time` given with it, the camera where it was, the basemap kept. Loading, then ready (the style loaded, the layers drawn as the props say), then destroyed (`destroy`:
the frame loop, the map, the minimap and every listener gone; any later call does nothing). Props and
commands are taken at once in any state. There is nothing else to call; to ask, `status`, `credits`,
`schedule` (when each change of the props' network plays, as they see it: what the app's clock plays
through), `tilesLoaded` (every tile in view loaded, for a clock that holds a change where its camera
arrives), `drawn`: what the camera looks at now is drawn (the style and all that was last sent to it loaded
and painted, no change waiting for MapLibre's next paint, and the tiles in view loaded, the minimap's too),
moving or not, which is what a recorder holding its clock can wait for, the time it moved to painted;
and `settled`: drawn, and nothing moves on the frames' clock (the camera, by a hand or a move of its own,
the buildings rising or lying down, coverage coming in), which needs the frames to run. A history playing
can be settled: what it draws is its time's, and moves only as its time does.

A browser that cannot draw a map (no WebGL2: its graphics acceleration off, or given up after its
graphics crashed) makes the constructor throw `MapUnavailableError`, the map's own, so the app
never reads MapLibre's errors: core's composable says it to an app with something to show in its place
(`unavailable`). The explorer's map store holds it, and the page says so where the map would be, with what
fixes it, its panel kept and the map's own controls gone; a video, which has nothing to show without its
map, leaves the error standing.

### Inside

```text
TransitMap            facade: owns MapLibre, the frame loop and the event queue; hands each call to its part
├─ PropsReconciler    the props, and one effect per prop, run in the props' order
├─ Playback           the history on the map: each frame at the time the props give, another network or view,
│  │                  or a film's frame at its time
│  ├─ NetworkParts       what one network is drawn with, made again for another (`facts`):
│  │  ├─ PlayPosition       where the play stands on its `Schedule`, or a film's play's, at the props' `time`: the
│  │  │                     changes done, the clock, the step there and its phases; no clock of its own
│  │  ├─ CameraPlan         where the camera is at each time of the play: each change's move planned as a
│  │  │                     clock plays to its start, from where the camera is then; every take kept
│  │  └─ FrameRenderer      each frame on the layers; nothing sent when nothing changed
│  └─ OverlayController  a route, a reach or coverage at the moment shown: drawn, framed when new, reported;
│                         coverage brought in on the frames' clock or as far as a film's time has it, a plan's
│                         gain spreading over what it is laid on
├─ CameraDirector     the camera, set each frame at once: where a film has it, where the network's plan has it, a
│                     command's or a turn's move of its own on the frames' clock, or the hand's; reads its
│                     settings from the props
└─ MapLayers, Minimap the layer groups in their order, and the inset: draw what they are given
```

One owner per value, inside as out; data flows one way: props and commands in, events out. What
describes the map outlasts a network, so it lives with what lasts as long as the map: what the camera
last framed in `OverlayController`, what moves on the map in `MotionLayer`, whether a change is on
the inset in `Minimap`. Nothing outside `NetworkParts` is made again for another network. A layer is
written to only once installed (`PropsReconciler` holds every effect until then), so it keeps nothing
to draw later.
`TransitMap` takes its MapLibre map and frame scheduler from factories, so its contract is tested
whole on the stand-in map (`test/unit/transitMap.service.spec.ts`).

## Where a change goes

- **A fact is `engine`'s.** A count, a length, a station's neighbours, a route, a change: a method
  on `NetworkFacts` (or the `FactsAt` its `asOf` gives, `facts/moment.service.ts`), tested in `packages/engine`; `site` and the data's
  commands ask it, never work it out, and so does the map: what the facts answer from (`NetworkEngine`) is not
  among the engine's exports, and the engine's own tests read it from within, its city tests among them.
  Every answer at a moment says what the map draws then: a line drawn as another (`LineAlias`) is that line, in a
  station, a route (with no change between them), a line and the records (`Timeline.drawnAs`). No
  answer takes a theme: a line's colour is a `LineColor` in both, and what shows it picks one. No answer
  names a station either: it gives the station's id, and its names at a moment are an answer of their
  own (`FactsAt.names`, `NetworkFacts.namesAt`), which `site` names it by in one place (`stationNamerOf`,
  `utils/stationNames.utils.ts`), so how a name is shown, and the order a list goes in by name, are
  decided there. Which name leads, a station's, a line's or a plan's, `core` says (`namesLed`), for the
  lead the page gives: English on the explorer and the overview (`PAGE_NAME_LEAD`), the city's own in a video
  (`VIDEO_NAME_LEAD`), its captions, panels, plan cards and map alike. The map words the names it asks of the
  facts as the page's text says (`MapProps.text`, made by `core`'s `mapTextOf`: `EXPLORER_MAP_TEXT`,
  `VIDEO_MAP_TEXT`). No answer says a change either: it gives what the change did, to what, and what else is
  so of it (`ChangeInfo`: an extension or not, the whole line or not, until and since when, its other lines),
  and `core` says it (`namedChangeOf`), the same in a list, a panel and a caption. Nor does one say a line's
  name: it gives a line's names as the network has them (`LineNames`: its own, short, "Red"; its full name where
  "Red line" is not how people say it, an acronym, a brand, or a line standing for those drawn as it, said by its
  name alone; its others), and `core` says it (`lineNamesSaid`); nor a band of a reach or of coverage, given by
  its edges and its colour, `core` saying each (`reachBandSaid`, `coverageBandSaid`). `site` keeps presentation:
  how it looks, grouping, the search.
- **The map has no UI and no facts.** Controls, captions and panels are Nuxt UI components in
  `site`, those both apps show in `core`; the map takes props, commands and listeners (`transitMap.types.ts`,
  `ARCHITECTURE.md`) and never imports Vue, nor does any package below `core`. A setting it shows is a
  prop, never a `setX` method, and the names and sentences it draws are the app's text (`MapProps.text`).
- **Pure first.** All of `packages/engine`, the map's play position, `planning/`, `steps/`, `core`'s clock and every `*.utils.ts`
  take no map: keep new logic there and test it (docs/TESTING.md). `planning/`, the play's schedule,
  its camera's plan and a video's film (MapLibre's fits and flights in its own maths), worked out before anything draws,
  takes nothing of MapLibre nor, at run time, of the drawing
  (`house/planning-imports`), so it runs and is tested anywhere. A layer
  group is tested on the stand-in map (`test/support/factories/fakeMap.utils.ts`), which refuses what
  MapLibre would: a layer the style spec does not allow, data that is not GeoJSON features, and a
  layer reading (`['get', name]`) a property no feature of its source has.
- **A new kind of step** is its row in `CHANGE_PLAYS` (`planning/schedule.constants.ts`: ridden or not, its times), a case in
  what it frames (`framingOf`, `planning/camera.utils.ts`), and a case in `StepAnimation`'s
  `baseAt` (from which phase it has its say over the scene, and how far its lines have blended) and `draw`
  (`steps/animation.service.ts`): one class for every kind, its pure parts in `animation.utils.ts`. What it
  does to the scene under it as it has its say is the engine's (`sceneChangeOf`, `facts/scene.utils.ts`), and so
  is what it does on the map as it plays (`changeOnMapOf`, `facts/changeOnMap.utils.ts`): the schedule times it
  (`stepTimingOf`) and the animation draws it: where the track runs is the facts' too (`trackOf`).
- **A new group of map layers** is a `MapLayer` subclass installed by `MapLayers` (`layers/stack.service.ts`).
- **Something that moves every frame** (the trains, and whatever comes to move) is a kind of mover: a
  `MoverKind` with its `MoverStyle`, its movers given each frame to `MotionLayer.show`
  (`motion/motion.service.ts`), which the map draws itself, in its own WebGL, as it draws a frame. Never
  a GeoJSON source sent each frame: MapLibre cuts a source's tiles again in a worker for every send, so
  what moves would lag and stutter.
- **Trains on the map are an illustration, run by what real lines do.** The network keeps no timetable, so
  `engine`'s `trains/` works one out as an operator does, the same way for any city, and never a number
  tuned for one. `TRAIN_PROFILES` says how each `Mode` runs, in real units: a figure from a published source where one
  exists, cited, and the rest fitted, each saying so (`trains.constants.ts`); a city's test (the engine's
  `test/cities/`) holds them to its real times (Kyiv's average speed, Glasgow's lap, the Victoria line end to end). A route's ride is timed from them too,
  by the same motion rules (`RouteFinder`), so a route and the trains agree.
  Every way along a line from end to end (`routes.utils.ts`): a branch goes on past its fork towards the core,
  the side more lines meet, never doubling back. A train pulls away, runs and brakes (`motion.utils.ts`).
  The timetable repeats each hour (`CYCLE_SECONDS`), and is the tracks' (`TrackTimetable`, `tracks.service.ts`): a
  track is a segment's, any line's on it unless its `tracks` part them, and has room for as many trains an hour as its
  most cautious kind's signals let come (`closestSeconds`), but for a margin (`TRACK_USE`). A route runs at its kind's
  headway where its tracks have room; where one has not, its routes share it evenly, the leftover a train at a time to
  the line running fewest. The busiest routes are placed first, each train out as near its even time as is clear of
  every train already on each track it takes, whichever line's, and back as soon as it has turned; a train with no
  clear time is squeezed in least close. A line's platforms at an end are its own. `TrainService` turns the trains: at
  each end of a line every train coming in takes the next one out, whichever route, first in first out, standing at
  its platform until then, never out of sight; so how many trains run comes out of the timetable, never aimed at. A
  loop has no terminus: trains go on round, each way its own, or the one way a line's `way` says, where a circle's two
  directions are two lines. `TrainService` (`facts.asOf(moment).trains()`) says where each train is, from the clock
  alone, so a recorder can step them. The clock is real time: how
  much faster to show it is the map's (`TRAIN_TIME_LAPSE`). The map only draws them: each a stretch of its
  line's track, not a point, so it sits where its line is drawn on shared track, a mover of `MotionLayer`'s. The map's `trains` prop turns
  them on, the app takes them off while history plays, and where lines are brought forward only theirs run.

## `site`: stores, and effects

- **The site is static files**: every page is prerendered (`nuxt generate`), and Cloudflare serves
  nothing but files. A page that is read rather than used, a city's overview, is there whole before any
  script runs: its facts, and the city's story where it has one, are asked as the site is built, of the build's own server
  (`apps/site/server/api/overviews/`, the cities' files its server assets), and written into the page with it,
  so a visitor's browser never loads the network to read it. That server is the build's alone: nothing
  it answers is published but in the pages. What it asks is in `cityOverview.utils.ts`, apart from the
  page's helpers, as a server knows no browser. The list of cities every page has (the menu, the landing's
  cards) is worked out as the site is built too, each city listed summed up by `engine` on the build's day
  (`core`'s `LISTED_CITIES`, which its `citiesPlugin` makes in the site's build), and bundled with them: what is prerendered says the
  build's day; the explorer, which works out its own facts in the browser, the visitor's.
- **Stores are the one source of truth.** Every value lives in exactly one store, with all that is
  worked out from it (its getters), and changes only by that store's actions; their rules are pure
  functions in `*.utils.ts`, tested, and each store is tested (`test/unit/…/<name>.store.test.ts`, on a
  stand-in map that plays the map's own schedule, `@raillineage/map/testing/standInMap`). Stores read one another one way only,
  never in a circle. The explorer's: `network.store.ts` (the network shown, its facts, the plan and
  the lines hidden), `map/map.store.ts` (the map, its credits, where it looks, its camera's commands)
  and `layout.store.ts` (how the page fits the screen: a phone's or not, the panel's width, the sheet)
  read none; `time/time.store.ts` (the clock, `core`'s: the time control, playback, each frame and every
  command through time, on the map's schedule) reads the network and the map; `tools.store.ts` (a route, a reach, coverage and the city's outline) the network;
  `explorer.store.ts` (what is open, how the map is seen, `mapProps`, `address`, and the actions that
  span the others: a page opening, a plan or lines shown, a station clicked, a network swapped: the
  facts, where to stand on them and `time`, in one action) reads them all; `panel/panel.store.ts` (getters only: what the panel shows) reads the rest, and nothing
  reads it. Buttons and keys call their
  actions; the map store's send the map its camera's commands, and none sends one through time: the clock
  is the time store's, and the map is given where it stands in `mapProps`.
- **The address names a moment, never a cursor**: `at` is a day, and how far through its changes
  (`Playheads.moment`, `atMoment`), so it holds whatever lines are hidden, which it does not say, and
  however a city's file is edited.
  What is looked at and how it is set goes in the address; dark or light, the one preference, in the
  browser (`features/explorer/_README.md`).
- **A composable is an effect, and nothing else**: it ties something outside Vue to the stores (the map, the browser,
  the keys, the address bar), reading stores and calling their actions; it holds no state and works nothing out (ESLint
  refuses a `ref`, `computed` or `reactive` in one, core's as the app's). The map is core's (`useTransitMap`), given by
  the explorer's view `mapProps`, where the map store says it looks, listeners that call the stores' actions, and the
  time store's `FRAME` for each frame; `layout.composable.ts` gives the stores the screen and the theme, and drags the
  panel; `shortcuts.composable.ts` the keys; `address/address.composable.ts` writes the explorer's `address` to the
  address bar, its only writer. A component lays out what stores hold and calls their actions.

## `studio`: pages, stores, and effects

- **The studio is Vue on Vite, under `pnpm studio` alone**: never built nor published. Its pages are vue-router's, by
  their addresses (`pages/pages.constants.ts`): every city listed, to pick one; a city's video set up beside it, played
  on its timeline (`/<city>/`), as it is recorded (`/<city>/preview`, `videoPagePathOf`), and its thumbnail
  (`/<city>/thumbnail`, `thumbnailPagePathOf`), and its pictures (`/<city>/picture/<picture>`, `picturePagePathOf`),
  each only for a city listed (its route matches their ids), the missing
  page at any other address; each page loaded as it opens. Its dev server serves the data where the site serves it
  (`/data/`), the list of cities as the site's build makes it (`citiesPlugin`), the recorder, the voice and a city's
  videos (`recorderPlugin`, its Node side's, `src/node/`, which records its pages and reads each city's projects through
  the parser as they are asked for, `projectsAnswerOf`), the page opened again as a project changes; Nuxt UI is its Vite
  plugin, its fonts fetched as the site's are (fontless, which the site's Nuxt Fonts is built on, with core's
  `THEME_FONTS`), so a video's words are drawn as the site draws them.
- **Stores and effects as the site's.** The video's state, `features/video/video.store.ts`; the city shown, every
  city page's (`utils/city.store.ts`, fetched as its address names it, `useShownCity`), its network and its videos,
  which the setup page lists its videos of and the preview plays, as the one its address names (`video=<id>`); the
  recorder, `record/record.store.ts`; a city's picture, `features/pictures/pictures.store.ts`, what it shows
  (`pictureOf`, of the facts' sketch) and its still once made, mounted by core's (`useBasemapStill`). The map is core's (`useTransitMap`),
  given the video store's props and frames; the video's handle for a recorder is an effect of its own
  (`useRecordedVideo`), offered through the studio's (`useRecordedPage`), as the thumbnail's and a picture's are
  (`useRecordedThumbnail`, `useRecordedPicture`), by the page recorded alone (`PreviewPage`), as the setup page shows the video too. Its sound
  where it is watched is an effect too (`useVideoSound`), the setup page's alone: it gives the video store's score,
  words and playback to its player (`SoundPlayer`), which plays the soundtrack on the browser's audio clock, and moves
  nothing of the store's. Each id from the studio's own `STORE_IDS`, every store's (`house/store-ids`).
- **A video is a function of its time.** It is made of its project's clips, worked out as it opens, its project
  the city's video its address names (`data/videos/`: the plan it plays, its words), seen and paced as the address
  asks (`features/video/composition/`: `videoProjectOf`, `videoClipsOf`), each owning all it is: its shots on the map's
  track, each framed (`FRAMINGS`), the pieces it lays over the map, carried from clip to clip or its own for a
  while, its sounds, its music's level and its words; each is a part of the video (`VideoPart`), which a chapter
  may start at and the timeline names, and nothing branches on it. Composed
  (`compositionOf`), its clips are placed end to end on a film of the map's (`videoFilmOf`, on `Film`), each piece
  run over the clips that show it (`runsOf`), and all it shows is the composition's at the time it stands at
  (`VideoPlayback`: the time it was set at, kept whole, and, playing, the page's clock since, read to the
  microsecond, so the same however that clock got there, `videoSecondsOf`), played, paused, stood at any time, or a
  frame of its recording at a time, frame n at n / fps (`frameAt`), which its timeline sets: the map's props
  (`Film.propsAt`), the clip, the change captioned, the date card's figures (`core`'s `clockOn`), each piece as its
  runs have it (`videoLayersOf`), the panels, and its whole score, each cue at its time (`scoreOf`), which a recorder mixes and the setup page plays, the same mix
  a stretch at a time (`soundtrackOf`, the studio's Node side's, shared with its pages: any stretch of it as the
  whole has it), so what is heard at a time is the recording's there, however the page got to it. The page's clock moves it, a frame at a
  time; nothing the map says does. Its numbers roll to their figures on `core`'s reels, from the figures before, on
  the page's clock. Its page on YouTube is its composition's too (`features/video/youtube/`, `youtubePageOf`): each
  chapter its project lists timed where the video comes to its point, a part's start or the step of a change
  (`FilmStep.change`, the change the map's film plays there, which its caption and its score read too), at the
  speed and view it is set up at, once its words are said.
- **A video's frame is laid out in its own size**, in container units (`cqw`, `cqmin`), never the window's
  (`house/frame-units`): on its own page the window is its size, and on the setup page it is laid out at the size it
  records at, scaled to fit, the same frame.

## Ownership

| Fact                                                                                  | Owner                                                                                                                | Others                                                                       |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| The network, its plans, its history, every answer                                     | `NetworkFacts` (`engine`)                                                                                            | —                                                                            |
| Which of a name leads; a change, a station and the map said; counts, dates, durations | `core` (`namesLed`, `namedChangeOf`, `mapTextOf`)                                                                    | each page: its lead                                                          |
| The clock, the cursor, playing, the step playing                                      | the app's clock (`core`), on the map's `Schedule`                                                                    | the map: the time last given                                                 |
| The look both apps share: the theme, the components both show                         | `core` (`theme.css`, `THEME`, its `components/`)                                                                     | each app: its own pages' looks                                               |
| The cities listed, each summed up as the app is built; where the site is published    | `core` (`LISTED_CITIES`, made by `citiesPlugin`; `SITE_URL`)                                                         | each app's build: the plugin                                                 |
| A page the studio's Chrome draws: the page's handle, the Chrome's clock               | the studio (`page.types`, `useRecordedPage`)                                                                         | each page: its handle; the recorder, the thumbnail, the pictures             |
| A city's pictures: what each shows; its size, scale and format                        | its picture page (the studio's `pictureOf`, of `NetworkFacts.sketch`); the parser (`CITY_PICTURES`, `PICTURE_SCALE`) | the site: their sizes, as it lays them out and says its social card's        |
| How the map is set (`MapProps`)                                                       | the explorer's store (`site`)                                                                                        | `TransitMap`: the props last applied                                         |
| Where the camera is                                                                   | `CameraPlan` (`map`), until a hand or a command; a video's film                                                      | the map store: a copy, `view`                                                |
| What a video shows at a time: its frame, its caption, its panels, its sounds          | its composition (`compositionOf`): its project's clips on a film of the map's (`Film`)                               | the studio's store: the seconds                                              |
| A video's sound: its mix, any stretch of it                                           | the studio's Node side (`soundtrackOf`, `soundtrack.*`)                                                              | the recorder: the whole; the setup page: a stretch at a time (`SoundPlayer`) |
| What is open: tabs, panels, dialogs, the time card                                    | the explorer's and time's                                                                                            | the address                                                                  |

## Adding a feature

| You want                                    | Do                                                                                                                                                                                                                                                                                                                                                                                         | Never                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| A number, a list, an answer about a network | a method on `NetworkFacts` (or `asOf`), tested in `engine`                                                                                                                                                                                                                                                                                                                                 | working it out in `site` or a command                    |
| A setting the user sees on the map          | a field in `MapProps`, its effect in `TransitMap`, a test; in the explorer store's `mapPropsOf`                                                                                                                                                                                                                                                                                            | a `setX` method; a watcher in the app                    |
| A new way to move through time              | a rule in `core`'s clock (`clock.utils.ts`), tested on the map's schedule, and the time store's action                                                                                                                                                                                                                                                                                     | a command on the map; a clock of the map's own           |
| Something drawn over the network            | a kind of `OverlayRequest`/`OverlayResult`, in `OverlayController`                                                                                                                                                                                                                                                                                                                         | a layer the app shows and hides by hand                  |
| A new kind of change in the history         | `engine`: its step in the timeline, its facts (`changeOf`), what it does to the scene as it plays (`sceneChangeOf`) and on the map (`changeOnMapOf`); `core`: how it is said (`namedChangeOf`, and `stationChangeSaid` for a station's own); `map`: its row in `CHANGE_PLAYS` and a case in `StepAnimation` (what it frames, when it has its say over the network under it, what it draws) | a branch in the play position, the frame or the snapshot |
| Something a button opens or sets            | state and an action in the store; the button calls the action                                                                                                                                                                                                                                                                                                                              | a ref in a component that another part reads             |
| A component both apps show                  | in `core`, its subject's `components/`, importing what it uses (Nuxt UI's components by their path), its spec rendered in plain Vue (`renderInApp`); the site takes it by tag, the studio by its import                                                                                                                                                                                    | a copy in each app; a tag Nuxt finds for it in `core`    |
| A new kind of stretch in a video            | the studio's `composition/`: a clip in `videoClipsOf`, framed as one of `FRAMINGS` or a framing of its own, with the pieces it lays over the map, its sounds, its music and its words                                                                                                                                                                                                      | a branch on a clip's name; a piece shown by hand         |
