# @raillineage/core

What both apps are built on: the site, and the studio once it exists (`../../docs/REDESIGN.md`). It sits
above the map and below the apps (`utils ← parser ← engine ← map ← core ← web`), and takes nothing of
Nuxt, each module importing what it uses, so it runs under Nuxt and plain Vite alike (ESLint: no
`#imports`, no Nuxt module, no MapLibre). So far it holds the wording: which of a name
leads, a line's names as people say them, each change in the history said, the words a map draws, a reach's
and coverage's bands, and how counts, shares, sizes, decades, dates and durations are written, English only
for now, another language later a parameter here; and the clock both apps play the map with.

```ts
import { captionKickerOf, changeHeadingOf, namedChangeOf } from '@raillineage/core/changes.utils';
import { reachBandSaid } from '@raillineage/core/durations.utils';
import { lineNamesSaid } from '@raillineage/core/lines.utils';
import { mapTextOf } from '@raillineage/core/mapText.utils';
import { namesLed } from '@raillineage/core/names.utils';
import { coverageBandSaid, formatKm, formatPlanFacts } from '@raillineage/core/sizes.utils';

namesLed(lineNamesSaid(line), 'local'); // a line's names as said ("Red line", a full name where it has one), the city's own first, English last; 'english' keeps the engine's order
const change = namedChangeOf(facts, facts.changes()[index], 'english'); // a change said: "Extended", "after 5 years", "B – Old D", its stations named
changeHeadingOf(change); // "Red line · Extended", where it is listed; captionKickerOf(change) beside a badge
new TransitMap({ container, props: { facts, text: mapTextOf('english'), time: clock.at } }); // the map's words: names, statuses, cards, pills, a reach's times
reachBandSaid(reach.bands, 1); // "15–30 min", of the band's edges; coverageBandSaid(coverage.bands, 2): "800 m – 1.2 km"
formatPlanFacts(plan.facts); // "adds 4 stations · 6 km"; formatKm(line.km): "1,102 km"
```

The clock (`clock/`) is where an app's play of the map stands, and every way it moves: the map has none of
its own, and draws the time it is given (`MapProps.time`, the clock's `at`). It plays through the map's
schedule (`TransitMap.schedule`), whose `reach` plans each change's camera as the clock gets to its start, so
a frame's seconds at the speed set land where the camera's move says; a jump to a playhead is exact, and
lets the camera's plan go.

```ts
import { clockAt, clockMoved, clockPlayed, clockSeen, clockSkipped } from '@raillineage/core/clock.utils';

let clock = clockAt(facts, facts.playheads.today()); // paused there: at, playing, time (a TimeState), step, waited
clock = clockPlayed(facts, clock, map.schedule); // on from here; played out, again from the start
const moved = clockMoved(facts, clock, map.schedule, { seconds, speed, tilesLoaded: map.tilesLoaded }); // a frame
clock = moved.clock; // moved.ended: played to its end, standing there, paused
clock = clockSkipped(facts, clock, map.schedule).clock; // on to where the next change starts to draw; inside one, past it
clock = clockSeen(clock, map.schedule, '3d'); // the same place on the schedule as now seen
map.update({ time: clock.at, viewMode: '3d' });
```

A frame moves it on by its real seconds, at most `MAX_FRAME_SECONDS` (a tab come back, a long frame), times
the speed; given whether the map's tiles are in (the explorer's), it holds a change where its camera
arrives until they are, at most `MAX_TILE_WAIT_SECONDS`, and a recorder, which waits for each frame to draw,
gives none. Where it stands is said once, as its `TimeState`: the playhead, the moment the address names
(`Playheads.moment`), today or at rest, in a plan, and the network's size there, the same object until its
cursor, its day or a hundredth of its progress changes, so what reads it is asked again no more often. Its
`step` is the change playing, from when its camera sets off for it: what a caption names.

The engine answers in names (`Names`: the English `name`, then the others by language code), and decides
nothing by them; which leads is said here, for the lead each page gives (`NameLead`): English on the site's
pages, the city's own in a video. A line's are its own, short ("Red"), and its full name where people say it
otherwise (`LineNames`); how it is said, "Red line", is here (`lineNamesSaid`), and a band of a reach or of
coverage, which the engine gives by its edges and colour (`reachBandSaid`, `coverageBandSaid`). It answers a change in facts (`ChangeInfo`: what it did, to what, an
extension or not, the whole line or not, until and since when, its other lines), a station's own
change and status too (`StationChange`, `StationStatus`), and a line's status (`LineStatus`); each is said
here, once, for a list, a panel, a caption and the map alike. A map's text is made once for a page and kept (`EXPLORER_MAP_TEXT`,
`VIDEO_MAP_TEXT`), as the map says every label and sentence again when it is given a new one.

```text
src/
├── clock/
│   ├── clock.utils.ts     clockAt, clockMoved, clockPlayed, clockSkipped, clockSeen: the clock, and every way it moves on the map's schedule
│   ├── clock.types.ts     PlayClock, its TimeState, ClockFrame, ClockMove
│   └── clock.constants.ts the most a frame moves it, and the longest it holds a change for tiles
└── wording/
    ├── names.utils.ts     namesLed: which of a station's, a line's or a plan's names leads; names.types.ts, NameLead
    ├── changes.utils.ts   namedChangeOf: a change said, what happened (its kicker), how long and on which lines (its detail), its line, what it happened to (its title) and its stations, each by the name leading; its heading, subject, a caption's kicker and when it was; changes.types.ts, NamedChange
    ├── stations.utils.ts  a station on the map, said: what it is (closed until when, its lines away, gone), what its change does on its card, a closed stretch's pill, a reach's stop and its time
    ├── lines.utils.ts     a line, said: its names as people say them (lineNamesSaid: "Red line"), what it is where its view would list its stops (lineStatusSaid: "Closed until August 2006", "Closed in 1975", "Not open yet")
    ├── mapText.utils.ts   mapTextOf: the words a map draws, for the lead a page gives (MapProps.text)
    ├── durations.utils.ts how long, from the exact days (durationSaid: "9 weeks", "2½ years"), a time in minutes ("1 h 52 min"), a reach's band (reachBandSaid: "15–30 min", "Over an hour")
    ├── dates.utils.ts     a day, a span of days, a day's month (formatDay, formatDays, monthYearOf), a decade (decadeSaid: "1930s", decadeHeading); dates.constants.ts, the months' names
    ├── sizes.utils.ts     how big: a walk (formatWalk: "1.2 km"), coverage's band (coverageBandSaid: "800 m – 1.2 km"), track (formatKm), an area (formatArea), a network (formatStats, formatStat), what a plan adds (formatPlanFacts)
    └── counts.utils.ts    a number, a count of something and a share (formatNumber, counted: "1,284 stations", "3 cities"; shareNumberOf, formatShare: "4.2%"); counts.types.ts, WrittenNumber
```

Its tests take the engine's made-up networks (`@raillineage/engine/testing/tinyNetwork`) and say each kind
of change of their facts; a change already said, for a test of what shows it, is `changeAt`
(`@raillineage/core/testing/change`), which `web`'s tests take too. The clock's play the map's own schedule
(`@raillineage/map/testing/schedule`, `scheduleOf`), its camera's moves as scheduled, so what they say of a
frame is what the map does.
