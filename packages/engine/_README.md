# @raillineage/engine

A city's network through time, and every fact about it: what it is and was on any date, its lines,
stations, routes, how far one gets, how much of the city is near a station, how it grew, and each
change in facts, for whoever shows it to say (`core`). Pure: no map, no clock; `map`, the app, the data's commands and the tests all ask
it (`../../ARCHITECTURE.md`).

```ts
import { NetworkFacts } from '@raillineage/engine/facts.service';

const facts = NetworkFacts.create(city, { plan, hidden, today }); // a City, as the parser reads it, as a moment shows it: a plan built on it, if one is asked for; lines hidden left out (those hidden at first, unless told); today the asker's
facts.range; // { start, end, today }: end is past today when a dated change is
facts.summary(); // the city summed up, for a list of cities: its name and country, the year it opened, and what today().stats() counts
facts.opening(); // its first opening, in facts: when the network opened, and with what (null for one never built); the summary's year is its
facts.span(); // the days its history spans: the day it opened to its last dated change's (null for one never built)
facts.sketch(); // each line's track open today, and the box round it, for a city's pictures (the studio's)
facts.attribution; // the credit for the city's data, as its map gives it
facts.extent; // the network's extent: the box round its track as shown, a plan built on it included (null for none): what the map and a thumbnail frame the whole network at
facts.coordinateOf(station); // where a station is, by its id
facts.trackOf(segment); // where a segment's track runs, by the id an answer names it by, measured both ways: read from either end with utils' sliceFrom and pointFrom
facts.plans(); // every plan, with what it would add to the network it is laid on: what the map grows by from playheads.laid() to built
facts.lines(); // every line, its colour in both themes
facts.line(line); // one of them, as the list tells of it: its names, its network, its colours, the day it opened
facts.compareLines(first, second); // which of two lines comes first in the network's order: the order they lie side by side in, a station's colour its first's
facts.changes(); // every change in facts (what it did, to what, until and since when), planned ones last: `core` says it
facts.changeOnMap(index); // a change as the map plays it (a ChangeOnMap): a stretch as its front runs it, where it stops, the lines it brings, the transfers it links; a station's lines, or whether it stays served; the track of lines taking their own colour; the card at each station: what the step animation times and draws
facts.growth(); // the network year by year, and openings by decade, each station by the day it opened; null for one never built
facts.scene({ cursor, stepping }); // the network as the map draws it at a moment, the change at the cursor having its say if asked (a Scene): who each line is, its track, its stations, what is closed for a spell; what the map makes features of
facts.playheads.on(day); // a Playhead { cursor, time, progress }: the map's position in the history
facts.playheads.after(cursor, progress); // after so many changes, the next drawn so far; .before(cursor), .today(), .start(), .rest(), .end()
facts.playheads.laid(); // a plan laid on the network: every dated change done, what is closed with no return dated back, its own changes to come
facts.playheads.hold(playhead); // its rules, in one place: the cursor to the timeline, the clock to its change's years; .dateOf(change), .isRest(), .isToday(), .inPlan()
const then = facts.asOf(playhead); // where the app's clock stands (its TimeState is a playhead), or one of facts.playheads; or facts.today(), or facts.built(): the network as it stands (one never built, its first plan whole)
then.stations(); // the stations on the map then, for a search: how many lines call at each, and their colours
then.station(station); // its lines, when each first called there (the station opening on it later included, a plan's with the plan) and stopped; when it opened, the day the records and the decades count it by too; its former names, its transfers
then.heart(); // the station with the most lines to be had, there or a transfer away, the first the scene lists of those that tie
then.line(line); // what it is then (LineStatus: open, closed for a spell, not open yet, gone for good), its stops in order, by branch, the other lines to be had at each, its km and its changes
then.directions(station); // the stops either side, on each line
then.routes(from, to); // up to three ways, fastest first: the fastest, the fewest changes, another way round; each ride timed as its line's trains run it
then.reach(from);
then.records(5); // the stations open longest, by the day each opened; those most lines call at; the longest lines
then.stats(); // how many stations, km and lines: a change partway counted as far as it is drawn
then.linesOpened(); // the lines opened as themselves by then
then.closures(); // what is closed for a while then, to come back: each stretch as far as it returns on one day, each station passed without a call
then.trains(); // the trains it runs then
facts.coverage(boundary).info(cursor, 800); // how much of the city is within 800 m of a station (400, 800, 1200, 1600 or 2000)
facts.coverage(boundary).cells(cursor, 800); // the same, cell by cell in its bands, for a picture
facts.coverage(boundary).history(800); // the share within it, year by year
facts.coverage(boundary).gain(laid, end, 800); // the cells the plan is laid on, and each cell only the end reaches, with its distance then
facts.coverage(boundary).stationsHeld(); // the share of its stations the outline holds
```

Behind it is `NetworkEngine` (`engine.service`, `engine.types`): the index and the timeline (each opening's
growth, `growths`, kept inside: the facts give it as `changeOnMap`), whatever day it is asked about; the range
and the playheads, which are where today stands, are the facts'.
The city's one engine (`CityEngine`, `facts/city.service`) makes one for each way the city is shown (its
lines hidden, a plan built on it or none), and each plan's build, the first time it is asked for, and
keeps them while the city is: every `NetworkFacts.create` of the city shares them. It is what the answers
come from, and no other package's: it is none of the package's exports, which are the facts, the types of what
they say and the services they hand out (`FactsAt`, `CoverageMeasure`, `TrainService`), nor any answer, the
facts keeping theirs to themselves; the map plays the facts' changes, draws their scenes and runs their
trains, as the app shows them. An answer is tested on the answers alone, what it should say written out or
another answer's; what is inside is tested built: an index and a timeline by their constructors, the raw
network of a city shown some way by the city's engine (`CityEngine.for(city).engine(hidden, plan)`). What no
fact says (where a line's track holds together past a junction its trains pass) is tested the same way, from
within: `test/cities/` holds each city kept, the one place a package beneath the data names a city, its own
facts (its closures, its renames, its trains' real times) in a test of its own and what every city holds
(each plan built, each line in one piece but where its history parts it) in `cities.test.ts`. Dates, geometry
and `required` are `@raillineage/utils`'s. A line's colour is a `LineColor`,
`{ light, dark }`: no question takes a theme. `testing/*` exports what the tests share: the networks and
outlines, and a city's facts on the tests' day with how many of its changes are dated (`testing/facts`).

It takes a city as the parser reads it (`City`, `@raillineage/parser/city.types`: `readCity` in Node,
`fetchCity` in the browser, `asCity` in a test), its dates timestamps and its defaults given, and every date
it answers with is a timestamp too, the day's UTC midnight: nothing here turns a date round or fills in what a
file leaves out. A segment is known by its id (`CitySegment.id`, a `SegmentId`), the index keeping each by it
(`index.segmentOf`), and every answer that names track names it so (the scene's, a change on the map's, a
route's, a reach's, `facts.trackOf(id)`), never by its place in the list.

Whatever names a station, a line or a plan does it as `Names`: its English `name`, and its
`otherNames`, the network's other languages (`names`) by language code, those the same as the English
left out (`namesOf`, `engine/names.utils.ts`, the one rule; `index.stationNames` gives a station's on a
date). A line's are `LineNames` (`lineNamesOf`, beside it): its own name, short, as the network writes
it ("Red"), and its `fullName` where people say it otherwise (an acronym, a brand, a line that stands for
those drawn as it, said by its name alone), in every answer that names a line (`index.namedLine`, a
list's, a plan's, a change's): how it is said, "Red line", is `core`'s (`lineNamesSaid`), and a reach's and
coverage's bands are their edges and colours, each said there too. An answer about stations gives each by its id, and decides nothing by a name: a
station's names at a moment are an answer of their own, the one door to them (`FactsAt.names`, and
`NetworkFacts.namesAt` for a playhead or a cursor and clock, both `timeline.names.ofStation`): the app and the
map ask there, and whoever shows a station names it, and orders a list by name. Which name leads is the
shower's too, worded by `core` (`namesLed`), never here.
A rename step says only its station; the name it had is read at its own cursor and date, before it
plays (`StationChange.formerAt`).

**Plans.** `NetworkFacts.create(city, { plan })` builds one of the city's `plans` on it
(`buildPlan` in `@raillineage/parser`), once for the city, whoever asks. A plan is undated: the timeline puts its sections after every
dated step, as `planned` steps at time `Infinity`, and a play plays them one by one once the
clock reaches its end, the clock standing there. Their track is drawn dashed in its line's colour, growing too, a
station only they reach is a ring, their `StepInfo.time` is `null`, and `Playheads.inPlan` is true
while one plays or once one has. A different plan is another `NetworkFacts` of the same city; `plans()` and `summary()`
are of the network shown, its lines hidden left out, whichever plan is built. A plan plays on the
network's own history, change for change, so a cursor means the same with it or without (`cities.test.ts`
checks every plan of every city): the network's centre, which its history plays out from (a line's
stretches of one day nearest it first, one that meets nothing on the map growing from its end nearest
it), is the middle of its own track (`NetworkIndex.centre`), a plan's left out; a network never built,
its plan's.

**As the map draws it.** Every answer at a moment (`FactsAt`, `then` above) says what the map draws
then. A line drawn as another (`LineAlias`) is that line: `then.station(id)` lists it once, dated from
the first of them; `then.line(id)` gives the whole of what the map shows; a route rides them as one
line, with no change. The rule is `Timeline.drawnAs`; `Timeline.linesCallingAt` answers in its terms.

## Structure

```text
src/
├── facts/                     the front door
│   ├── facts.service.ts       NetworkFacts: the whole network's answers; facts.types.ts, the answers' types, which import nothing of `engine/`
│   ├── geometry.types.ts      where things are, by id (`NetworkGeometry`: the extent, a station's coordinate, a segment's track, a `SegmentTrack`): an answer's shape, importing nothing of `engine/`
│   ├── moment.service.ts      FactsAt: every question at a moment, as the map draws it then
│   ├── changeOnMap.utils.ts   a change as the map plays it (`changeOnMapOf`, `NetworkFacts.changeOnMap`): a stretch's segments as its front runs them, the way a camera follows (`mainPathOf`), its stations and stops, the lines it brings or takes as drawn, whether its track is a plan's, the transfers it links; a station's lines once it opens, or whether another keeps it served as it closes; the track of lines taking their own colour; changeOnMap.types.ts, its shape, an answer's (importing nothing of `engine/`)
│   ├── scene.utils.ts         the network as the map draws it at a moment (`sceneAt`, `NetworkFacts.scene`): each line's track and what it is, side by side; the stations, what each is, and the one rule of an interchange; those gone; the transfers linked; each stretch closed for a spell and each line away from a station, with where its mark goes; what a change does to it as it has its say (`sceneChangeOf`); scene.types.ts, the scene's shape, an answer's (importing nothing of `engine/`); sceneSource.types.ts, what working it out hands on
│   ├── marks.utils.ts         where a spell's marks go: a stretch's pill at its middle, a line's badge the way its track leaves a station
│   ├── closures.utils.ts      what is closed for a while at a moment: stretches cut where their return differs, ends in the line's order
│   ├── facts.utils.ts         what a plan adds, a sketch, a reach's bands and track, the records; facts.constants.ts, the reach's bands, by their edges and colours
│   ├── city.service.ts        CityEngine: the city's one engine, each way it is shown (its lines hidden, a plan built on it) made once and shared
│   ├── networks.utils.ts      a network with lines hidden (`withLinesHidden`), the lines to show or hide, a network never built
│   └── aliases.utils.ts       the years a line was drawn as a line hidden: its gaps, and what they cut
├── engine/                    the network through time: what NetworkEngine holds
│   ├── engine.service.ts      NetworkEngine: the index and the timeline of one way the city is shown; engine.types.ts, its history's shapes (a step of each kind, a line on a segment, a line's gaps)
│   ├── index.service.ts       NetworkIndex: segments prepared, a LineSegment per (segment, line, period); the network's extent, by the one rule that frames track (`extentOf`)
│   ├── timeline.service.ts    Timeline: the history as ordered steps; the state at any cursor; what a line is drawn as, and where it calls
│   ├── growth.service.ts      Growths: how each opening grows and each closure retracts, worked out once; growth.types.ts, a growth's shape, the engine's own
│   ├── stationSteps.utils.ts  a day's stations opening and closing on existing track, a step each, for `Timeline` to number
│   ├── stationNames.service.ts StationNames: what each station is called at a cursor on a date, a rename shown once its own step has played (`timeline.names`)
│   ├── timeline.utils.ts      a day's openings cut into stretches, and how a stretch grows (`Growths.growthOf`)
│   ├── days.utils.ts          every change in the network gathered by its date, before the timeline cuts it into steps
│   ├── playheads.service.ts   Playheads: where in its history the map can be, and the rules of it
│   ├── stops.service.ts       StationStops: when each line calls at each station, through its spells closed
│   ├── spells.utils.ts        a line away from a segment for a spell at a cursor, or back, or gone for good, as a change playing takes it too, and its track away in stretches back on one day: the one rule, for the scene and the closures
│   ├── stationStatus.utils.ts what a station is at a cursor, where not simply served: closed or passed for a spell until when, some of its lines away, or gone since; each line's dates there, from its first call, the station opening on it later included; and the day each station opened: for the scene and the facts
│   ├── gaps.utils.ts          a run cut at the years its line is left out
│   ├── changes.utils.ts       a change in facts (`changeOf`): what it did, to what, an extension or not, the whole line or not, until and since when, its other lines, its line by name, by its code for a badge, and in its colour; and what it does to each station it is about (`stationChangesOf`), for the map to say at it (`ChangeOnMap.stationChanges`)
│   ├── orientation.utils.ts   a consistent direction of travel per segment
│   ├── history.utils.ts       the network year by year, openings by decade, its size at a cursor
│   ├── lineColor.utils.ts     a line's colour in both themes
│   └── lineDetails.utils.ts   a line's track: its runs, the way they go, its hops from stop to stop, the stops either side of a station
├── route/finder.service.ts    RouteFinder: Dijkstra at a cursor, on its own priority queue, over the lines as drawn; a reach too
├── trains/                    the trains a network runs: an illustration, worked out as an operator does
│   ├── trains.service.ts      TrainService: the trains' turns at each end of a line, the fleet, where each train is, from the clock alone
│   ├── tracks.service.ts      TrackTimetable: the tracks as a timetable fills them: each route's trains a cycle, and when each sets out, clear of the others
│   ├── trains.utils.ts        a route's ride, where its trains meet others, the clear times on a track, the turns at an end, the cycle's clock
│   ├── trains.constants.ts    TRAIN_PROFILES: how each kind of railway runs, published or fitted; the cycle, and the margin a track keeps
│   ├── motion.utils.ts        a ride from stop to stop: pulling away, running, braking
│   └── routes.utils.ts        every way along a line from end to end
└── coverage/                  CoverageGrid and CoverageMeasure (one file): a city's outline in cells, its share near a station
```

## Steps and cursors

The `Timeline` turns the network into an ordered list of steps. A **cursor** `k` means steps
`0..k-1` have happened; explore mode sits on a cursor, playback moves it one step at a time and
animates `steps[k]`. On one date the order is:

1. **identity**: lines stop being drawn as another line (`aliases` in the format): a branch becoming
   its own line, one line splitting into several.
2. **open**: one step per line and per connected stretch, nearest the centre first. Three lines
   opening on the same day play one after another, not at once. Track back after a spell suspended
   (`suspended` in the format) is a **resume**, its own stretch after the day's openings: it knows
   since when it was closed (`since`), for its caption to say how long (`core`: "Back in service", "after 17 months").
3. **infill**: a station opening on track already drawn. One that opened after a line had left its
   track for good was never a stop on that line: no step, and the line is not listed there. A station
   back after a spell closed (`suspended` in the format) is a **stationResume**, knowing `since` when.
4. **stationClose**: lines stop calling at a station for good but keep running through it (`closed`
   in the format); for a spell (`suspended`) it is a **stationSuspend**, knowing `until` when ("closes
   until 1926", or for how long when brief, below). The dot fades unless another line still calls there. A line that reaches a station only
   after it closed on every line it served passes it by, as does one the station says `passes`
   (a fast line on the stopping line's track): never a stop, no step. It comes before the day's
   closures: a station closes on its line while the line runs there.
5. **close**: one step per line and per connected stretch, as openings. Its track retracts as one
   front, the stretch's growth (`retreatOf`, given the map as `ChangeOnMap.stretch`) played backwards, from its far end to the stations that
   stay on the map; gone for good (`closedForGood`), it stays on the map in grey. A line `suspended` on a segment is a
   **suspend** there, after the day's closures, knowing `until` when it is all back (with no date while
   nobody has said, and then only a plan brings it back, before its sections), and a resume once it is: each period is its own `LineSegment` (`previous`, `next`), and its
   track stays on the map, faded, until the line is back, in stretches back on one day (`spellStretches`), each a pill saying it is closed and until when, in the app's words (`MapText.closed`; `core`'s: "closed until August 2006"). A station says what it is under its name
   (`stationStatusAt`, in facts; `core` words it, `stationStatusSaid`): "closed until August 2006" while no line calls
   there for a spell, "trains pass until May 2022" while they run through without calling, "Red closed
   until August 2006" while only some of its lines are away, or "closed 1973" once every line has left it for good.
6. **rename**: a station taking a new name that day (`formerNames`), with the name it had (`from`): a
   step each, so a day renaming many has as many, one after another in the network's order. A station is named at a cursor (`timeline.names`, which only the facts read: their one door, `FactsAt.names` and `NetworkFacts.namesAt`, is where the map's labels and the app ask): by the date shown, but a rename of that date waits for its own step, so one later in the day's keeps its old name until it plays.

A station's own change, opening or closing on lines running through it or renamed, is told of the
station too (`stationChangesOf`, a `StationChange` each, in facts), for the map to say at it in the
app's words (`MapText.change`); a stretch's stations have none, their change their line's.

A spell is two steps, its suspension and its return, each played where its date falls, whatever
plays between them: neither is moved or merged, so the network between them is as it was, closed.
One whose return is the very next step, nothing happening while it lasts, is **brief** (`brief` on
both, `markBriefSpells`), a stretch closing in parts brief if the next step brings all of it back:
its card says for how long (`core`'s "closes for 2 months"), as that is all there is to say, for the map
to play the two as one moment.

## Limits

- Distances use an equirectangular approximation at each pair of points' own latitude: fine at city
  scale anywhere, not for networks spanning hundreds of kilometres.
