# @raillineage/parser

The format of a city's files and its videos', and the door every file comes in and goes out by. What a network,
an outline, a story, the list of cities, a video's project and the pronunciations a city's videos share are
(`format/`), the checks that hold a file to them (`validation/`), a network made the city everything past the
parser reads, and a project the video (`normalise/`), where each is kept and its readers and writers (`files/`),
and a plan built on a city (`plan/`). No map, no city named (`../../docs/CONVENTIONS.md`).

```text
src/
  format/       the types: network.types.ts (Network: the file as written, its stations, lines, segments
                and plans, the ids' brands), city.types.ts (City: the network as everything past the
                parser reads it), boundary.types.ts (CityBoundary), cities.types.ts (CityList:
                cities.json), story.types.ts (CityStory), project.types.ts (Project, ProjectChapter,
                ProjectBlock: a video's project as written), video.types.ts (CityVideo, CityVideos,
                Pronunciations, ThumbnailWords, YoutubeWords, VideoChapter, VideoPoint, VideoPart: a
                city's videos as everything past the parser reads them, and a video's parts and the
                points its chapters start at)
  validation/   the Zod shape (shape.schema.ts) and the checks between its parts, each a problem in words
                (checks.utils.ts: track ends on its stations, no turn sharper than its trains can, an
                id where two stations are joined twice; plans.utils.ts: a plan's sections in order, its
                track unbroken, two stations joined once); each file's check
                (network, boundary, story, cities, project .schema.ts: a project's plan its city's,
                words said only over a plan, and its chapters each at a point the video comes to: a
                plan's parts and lines only in one that plays a plan, a line its plan builds on), which
                only files/ calls
  normalise/    cityOf (city.utils.ts): a network made a City, once, the same in Node and the browser;
                segmentIdOf (segmentIds.utils.ts): a segment's id, made of its stations'; videoOf
                (video.utils.ts): a project made a CityVideo, its defaults given, its page's paragraphs
                as they read, a chapter's day a timestamp
  files/        where each file is kept (files.utils.ts: fileOf, a city's file at <country>/<city>/;
                projectFileOf and pronunciationsFileOf, a city's videos' at <city>/ among the videos';
                an outline's layout, a ring to a line; the folders a list names), what each of a city's
                pictures is kept as (files.constants.ts: CITY_PICTURES, its size, the room the site lays
                it out in, and its format, drawn at PICTURE_SCALE), and the door below:
                stored.utils.ts in Node, served.utils.ts in the browser
  plan/         PlanBuilder, buildPlan: a plan's sections laid on a city, built track split where
                a plan's station sits on it, new track curved through its stations (track.utils.ts),
                each piece of it named by its stations
```

## The door

Only the parser knows where a city's files are kept, and only it reads or writes one: no other code names
a file or the folder (`house/data-files`), and a file becomes a typed value here, never by `as` elsewhere
(`house/served-files`, `house/checked-ids`):

```ts
import { readCity, readBoundary, readStory, readVideos, storedCity, storedCities, listedCities } from '@raillineage/parser/stored.utils';
import { writeBoundary, writePicture } from '@raillineage/parser/stored.utils';
import { servedAddressOf, fetchCity, fetchBoundary, fetchVideos } from '@raillineage/parser/served.utils';
import { isStationIn, isLineIn, isPlanIn } from '@raillineage/parser/ids.utils';

readCity(storedCity(id)); // Node: read and checked whole, throws Zod's error with every problem listed; a City
listedCities(); // Node: the cities the site lists, in the menu's order, each found where the list says
readVideos(storedCity(id)); // Node: a city's videos, each project checked against its network, in their ids' order, and their pronunciations
writeBoundary(stored, outline); // Node: checked, then written in its layout; false if it held this already
writePicture(stored, 'social', bytes); // Node: one of its pictures, as drawn (the studio's pnpm data:pictures), where it is kept
fetchCity(`${baseURL}${servedAddressOf(id, 'network')}`); // the browser: trusted, as CI checked it; a City
fetchVideos(`${route}/${id}`); // the studio's pages: a city's videos as its dev server read them, trusted
isStationIn(city, 'north-square'); // a string from an address becomes a StationId only here
```

In Node a city is a handle, `StoredCity`: its folder and the data's (`DATA_FOLDER`, or a test's own, made
by `@raillineage/parser/testing/folders`), so a test reads and writes a folder apart. The browser knows a city
by its id, its folder found in the list of cities the site is built with. The list is written by hand alone: no
writer; so are the videos' projects, in a folder of their own (`PROJECTS_FOLDER`, the repository's `data/videos/`, a
folder a city, by its id), which the site serves none of: the studio's dev server reads them in Node as its pages
ask (`readVideos`), so a project edited is read as it now is. The site's build server cannot find the folder itself (Nitro rewrites `import.meta`): the Nuxt config
passes `DATA_FOLDER` to it.

## The city

A network is read as a `City` (`format/city.types.ts`), never as its file is written: `cityOf` makes one of
each file as it comes in, in Node after its check (`readCity`), in the browser as it is served (`fetchCity`),
so whoever reads a city reads the same. Its parts are the file's, under the file's names, but a date is a
timestamp, the day's UTC midnight (`toTimestamp`); a part the file may leave out is there, with its default
(none of a list, a line's `darkColor` its `color`, `pseudo` and `hidden` false), or `null` where it has none
(a line's `fullName` and `way`, a network's own `start`, a plan's `description`, a spell's `until`, a run's
`close`); and hiding is resolved: each network lists the lines a person may show or hide (`lines`: the
city's own, those only drawn as left out), and `hiddenAtFirst` the lines of the networks hidden when the city
opens. The checks between parts and the plan builder work on it too, each rule written once, on the form
everything reads; past the parser no source takes the file's form (`Network` and its parts), which ESLint
refuses (`no-restricted-imports`).

Each segment has its id (`CitySegment.id`, a `SegmentId`), which everything past the parser names it by,
never its place in the list, which a plan's split moves on: its two stations' (`segmentIdOf`: in code-unit
order, the same either way round, joined by a `~`), or the file's own where two stations are joined by more
than one stretch (`Segment.id`: lower-case words joined by hyphens, so never one its stations make). The
file's ids are checked (`checkSegmentIds`): each stretch of two stations joined twice has one, no other has
one, none is given twice. A plan's track, laid or split, is named by its stations as it is built, and a plan
that would join two stations twice is refused, as its track has no id to tell them apart.

Tests name their ids and write networks with `@raillineage/parser/testing/ids` (`stationId('a')`,
`segmentId('a', 'b')` for the segment between two stations, `asNetwork({…})` for a network as its file is
written, `asCity(…)` for it made a city, as the parser makes it), which trust what they are given: source
never imports them (`house/test-helpers`).

## Where a rule goes

- A shape a single value must have (a date's format, a colour): the Zod shape, `shape.schema.ts`.
- A field the format gains: its type in `format/`, and the shape, strict at every depth (`z.strictObject`,
  which ESLint holds the parser to), in the same change; each shape's test ties it to its type
  (`expectTypeOf(...).toEqualTypeOf<...>()`), so `pnpm type-check` fails while either lacks it.
- A rule between parts (a segment's ends on its stations, a station's `infill` after its line opens):
  `checks.utils.ts` or `plans.utils.ts`, with its numbers in `checks.constants.ts`
  (`STATION_GAP_METRES`, `MIN_CURVE_RADIUS_METRES`).
- Each refused file is a test in `test/unit/validation/`, named for what it refuses.
- Where a file is kept, or how it is laid out: `files/`, and nowhere else.
