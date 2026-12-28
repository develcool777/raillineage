# @raillineage/parser

The format of a city's files, and the door every file comes in and goes out by. What a network, an
outline, a story and the list of cities are (`format/`), the checks that hold a file to them
(`validation/`), where each is kept and its readers and writers (`files/`), and a plan built on a network
(`plan/`). No map, no city named (`../../docs/CONVENTIONS.md`).

```text
src/
  format/       the types: network.types.ts (Network, its stations, lines, segments and plans, the ids'
                brands), boundary.types.ts (CityBoundary), cities.types.ts (CityList: cities.json),
                story.types.ts (CityStory)
  validation/   the Zod shape (shape.schema.ts) and the checks between its parts, each a problem in words
                (checks.utils.ts: track ends on its stations, no turn sharper than its trains can;
                plans.utils.ts: a plan's sections in order, its track unbroken); each file's check
                (network, boundary, story, cities .schema.ts), which only files/ calls
  files/        where each file is kept (files.utils.ts: fileOf, a city's file at <country>/<city>/;
                an outline's layout, a ring to a line; the folders a list names), and the door below:
                stored.utils.ts in Node, served.utils.ts in the browser
  plan/         PlanBuilder, buildPlan: a plan's sections laid on the network, built track split where
                a plan's station sits on it, new track curved through its stations (track.utils.ts)
```

## The door

Only the parser knows where a city's files are kept, and only it reads or writes one: no other code names
a file or the folder (`house/data-files`), and a file becomes a typed value here, never by `as` elsewhere
(`house/served-files`, `house/checked-ids`):

```ts
import { readNetwork, readBoundary, readStory, storedCity, storedCities, listedCities } from '@raillineage/parser/stored.utils';
import { writeBoundary, writePicture } from '@raillineage/parser/stored.utils';
import { servedAddressOf, fetchNetwork, fetchBoundary } from '@raillineage/parser/served.utils';
import { isStationIn, isLineIn, isPlanIn } from '@raillineage/parser/ids.utils';

readNetwork(storedCity(id)); // Node: read and checked whole, throws Zod's error with every problem listed
listedCities(); // Node: the cities the site lists, in the menu's order, each found where the list says
writeBoundary(city, outline); // Node: checked, then written in its layout; false if it held this already
fetchNetwork(`${baseURL}${servedAddressOf(id, 'network')}`); // the browser: trusted, as CI checked it
isStationIn(network, 'north-square'); // a string from an address becomes a StationId only here
```

In Node a city is a handle, `StoredCity`: its folder and the data's (`DATA_FOLDER`, or a test's own, made
by `@raillineage/parser/testing/folders`), so a test reads and writes a folder apart. The browser knows a city
by its id, its folder found in the list of cities the site is built with. The list is written by hand alone: no
writer. The site's build server cannot find the folder itself (Nitro rewrites `import.meta`): the Nuxt config
passes `DATA_FOLDER` to it.

Tests name their ids and write networks with `@raillineage/parser/testing/ids` (`stationId('a')`,
`asNetwork({…})`), which trust what they are given: source never imports them (`house/test-helpers`).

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
