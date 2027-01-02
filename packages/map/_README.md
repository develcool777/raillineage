# @raillineage/map

Draws a network on a MapLibre basemap at any moment of its history, the time the app's clock gives it,
and says when each step of that history plays. It owns the map and nothing else: no buttons, no captions,
no facts, no words, no clock. Every fact about the
network (a station's lines, a route, a change) is `@raillineage/engine`'s, and every word it draws is the
app's (`MapProps.text`, from `@raillineage/core`): a station's names, what it is, its card, a closed
stretch's pill, a reach's times. Its contract (props,
commands, events, lifecycle) is in `../../ARCHITECTURE.md`. It owns MapLibre whole, its dependency, its CSS
(`transitMap.css`) and its worker: in a Vite app, the URL Vite serves the worker at (`WORKER_URL`,
`@raillineage/map/worker.constants`, a module of its own, so only a Vite build loads it). An app mounts the
map with `@raillineage/core`'s composable (`useTransitMap`), which makes it with that worker and takes it
down; made by hand, it is:

```ts
import { clockAt, clockMoved } from '@raillineage/core/clock.utils';
import { mapTextOf } from '@raillineage/core/mapText.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import { TransitMap } from '@raillineage/map/transitMap.service';
import { WORKER_URL } from '@raillineage/map/worker.constants';
import '@raillineage/map/transitMap.css';

const facts = NetworkFacts.create(network, { plan });
const text = mapTextOf('english'); // the words it draws (`MapText`), the app's: core's, for the lead a page gives
let clock = clockAt(facts, facts.playheads.today()); // the app's clock (core's), where the map stands
const map = new TransitMap({
  container,
  props: { facts, text, time: clock.at, theme: 'dark', selectedStation: 'north-square' }, // the network, its words, the time it draws and how it is set; the rest, DEFAULT_MAP_PROPS
  on: { stationClick: id => …, overlay: result => … },
  minimapContainer,
  workerUrl: WORKER_URL, // MapLibre's worker, where Vite serves it
});
map.update({ viewMode: '3d', overlay: { kind: 'route', from: 'north-square', to: 'riverside', option: 0 } });
map.update({ time: facts.playheads.on(Date.UTC(1950, 0, 1)) }); // a jump: any Playhead, .after(cursor, progress), .before(cursor), .today(), .end()
clock = clockAt(facts, facts.playheads.before(3), true); // playing, from just before a change
clock = clockMoved(facts, clock, map.schedule, { seconds, speed }).clock; // each frame, through the map's schedule
map.update({ time: clock.at }); // seconds into the schedule: the clock playing on
const planned = NetworkFacts.create(network, { plan: 'another' });
map.update({ facts: planned, time: planned.playheads.rest() }); // drawn on the same map, at the time given with it
map.destroy();
```

## A step, on its schedule

A play's times are worked out before anything draws, in closed form (`Schedule`, `planning/`): each change's
step on its date, in three phases, in seconds at 1×: **pre** (the camera moves, 1 s, in 3D up to 4 s as it flies across the city, and never quicker than 0.7 s of real time; a beat where the camera already frames the change, following, or has it in view, in overview, so it stays), **draw**
(the change animates, as long as its kind plays, `stepTimingOf`) and **hold** (what changed stays marked). The
clock stops on the step's date for all three. Between dates it runs at 4 years/s through quiet periods and
slows steadily to 1.2 years/s over the last years before the next change, as many years a second as are
left (`clockSeconds`, and back, `clockYears`), so the date it shows is where its time says, at any frame
rate.

The map has no clock: the app's (`@raillineage/core/clock.utils`) plays through the schedule
(`TransitMap.schedule`) and gives the map where it stands (`MapProps.time`), a playhead or seconds into the
schedule. `PlayPosition` is the play there: all it says (the changes done, the clock, the step playing, its
phase and how far through) is the schedule's at that time, however the clock got there: frame by frame, in
one go or by a jump, nothing lost where a phase ends mid-frame. A step starts as the clock leaves its date
and is done as its hold ends, so a playhead just before a change (`playheads.before`) is on its date with
nothing of it played, and a clock playing on from there starts it; the change it plays is the one inside
its step: none on its date before it starts, nor where the one before it on that date ends. A skip
(`Schedule.skipFrom`, the clock's `clockSkipped`) goes on from between two changes, or a change's date, to
the next change as it starts to draw, so the map frames it before any of it is drawn, paused or playing;
from inside a change, past it. The camera's lead-in is its plan's: as a clock plays to a change's start
(`Schedule.reach`), the camera's move to it is planned, and the change waits as long as the move takes,
from its start (the schedule's `StepPlanner`, `Schedule.setLeadIn`), every later step moving on as much, so
a change draws as the camera gets there; a skip plans the change it goes to as it gets to its start, and
lands where its move ends. The view turned on the way plans it again from there
(`PlayPosition.retimeLeadIn`), and another view times the changes again, each lead-in kept: the app gives
the map the same place on it, as far through its phase as it was (`Schedule.seen`, `timeAt`, the clock's
`clockSeen`). A playhead given is a jump: the camera's plan let go until the next change takes it.

Everything else a frame shows of the play is its time's too, so a frame is the same however the play got
there, and a jump lands on it exactly. A station a step brings pops in, and one it marks rings, as long
after the step got to it as the play's time says (`StepDrawing.since`, seconds at 1×: on a stretch, from
when its front gets there, `frontSecondsAt`, the far end first for a closure ridden back; for a station's
own change, from its drawing's start), the pop-in (`POP_IN_SECONDS`) and the ring (`PULSE_SECONDS`) pure
functions of it (`layers/stations.utils.ts`: `popInAt`, `ringAt`), each over before its step ends, in
either view. What answers the view rather than the play runs on the frames' clock from the first frame
that draws it (`FrameSpan`), paused or playing, as the camera's own moves do: the buildings rising into 3D and lying
down again (`BUILDINGS_FADE_MS`, eased as the tilt is), and coverage coming in (below); in a film, on its
time (below). MapLibre eases
nothing on a clock of its own (`basemapOptions`: no paint `transition`, no label `fadeDuration`), so a
value set is the one drawn. A layer sets a value only as it changes (the buildings' opacity, the coverage's
opacity and whether it shows, a station's look): MapLibre takes any value set as a change to paint, and the map is `drawn` only once it
has painted every one (`loaded`), so a frame drawn again at its time asks for none. The map is `settled`
once what the camera looks at is drawn and nothing moves on the frames' clock.

## The camera, planned

Where the camera is at each time of a play is planned, not flown: `CameraPlan` (`planning/camera.service.ts`)
holds each change's move as a function of the play's time, worked out without a map, so the camera at a time
is known however the play got there, and how long a change waits for it is known as it starts. Its moves are
MapLibre's own, its maths without a map: a fit (`fitOf`, `mercator.utils.ts`) puts the box's corners, turned by
the bearing, as close as fits them in the room the panels and the padding leave, ignoring the tilt as MapLibre
does; a flight is MapLibre's `flyTo` (`flightOf`, `flight.utils.ts`), its arc curving less where it would rise
past the map's farthest zoom, and a station come close to, a step in or out and a turn of the view its
`easeTo` (`easeOf`), all on its easing; in 3D
it rides along a stretch as its front runs (`ride.utils.ts`), the very front the step draws its stretch to, one rule
for both (`frontKmAt`, `growth.utils.ts`, the timing saying which way it runs, `StepTiming.retracts`), and drifts
round what it looks at as the play's
time passes. A fit in 3D keeps the way the camera faces. Each frame the camera is set where its plan has it at
the play's time, at once (`jumpTo`: MapLibre animates nothing of it), so a paused play holds it, a skip cuts to
the change it goes to, framed, and a recorder's clock moves it frame by frame. A plan is per frame size: a
video's 16:9 and a Short's 9:16 frame a change differently.

One planner, two callers. The explorer plans each change as the play gets to its start, from where the plan
has the camera or, once anything else moved it, from wherever it is (`CameraDirector.plannerOf`), so a person
who moved the map is never fought: their hand on the map, a command (`fitNetwork`, a zoom step, `jumpTo`)
or a jump in time lets the plan go, and the camera stays where it was left until the next change takes it
from there. A command's move and a turn of the view take real time, on the frames' clock; a turn while the
plan has the camera plans the change again as now seen and joins the plan as it tilts. A film plans every
move ahead, from where the shot before left the camera (below), so its play's length, every move in it, is
known before anything draws, and the plan keeps every take. The map says where it looks (`view`) once the
camera comes to rest: from a move of its own or its plan's, and from a hand's, whose own `moveend` says it.

## A film, at any time

A video is planned whole before anything draws, as a film (`Film`, `planning/film.service.ts`): its shots in
order (`FilmShot`), each a network held at a moment for some seconds, its camera's own move first (`ShotMove`:
drawn back to frame the whole network, or down to a station at street level, eased from where the shot before
left it, or at once), or played from a moment to its end at a speed (`ShotPlay`: its schedule, each change's
camera planned ahead from where the shot before left it); each seen its way (`ShotSeen`: flat or in 3D, how the
camera follows, its drift, its room) with what is over it. So every frame of it is known at any time, however
the time was reached: where the camera is (`poseAt`, each move holding at its end), how far the buildings stand
(`standingAt`: rising from the shot that tilts the map, lying down from the one that lays it flat, over the
tilt's time, from wherever they stood), the schedule its play stands on (`scheduleAt`), and the props it gives
the map there (`propsAt`); and so is what it cues: each change it plays (`FilmStep.change`, as its network lists
it), when its step starts, starts to draw and ends, and when each station it brings on comes (`steps`,
`arrivalsOf`), and each turn of the year as it
plays (`years`). The app gives the map its film and the seconds into it (`MapProps.film`) with the props there:
the map sets its camera where the film has it, its buildings as far as they stand, and coverage as far as it
has come in since the shot that first showed it, its play on the film's schedule, and sends the minimap every
frame, so the frame a recorder takes at a time is the film's then. A command moves nothing in a film.

A new stretch grows as a train runs (`planning/growth.utils.ts`): it speeds up out of a station, runs at
one pace (`GROWTH_PACE`: 2.5 km/s from above, 0.8 km/s in 3D), brakes into the next new station and
waits there a beat (0.3 s, 0.6 s in 3D). Its time is its length and its stations, never squeezed or
stretched, and every stretch, 500 m or 5 km, moves alike. A station the track only passes, opening
later, is no stop. In 3D the camera follows the front at one zoom (`CLOSE_UP_ZOOM`), so the streets pass
at the line's pace on every stretch: it keeps the front's pace on the whole, over a moment either side
(`chaseKmAt`), so it glides past each station the front stops at, never stopping and starting with it;
it sits on the line's middle over a short stretch round where it is, so a sharp bend is rounded, and
faces from a little behind to a little ahead, so it turns before a bend, smoothly, never in it
(`chaseAlong`). To where the next change starts it flies, up over the city, high enough that the
city lies below as its streets' pattern (`CHASE_FLIGHT_PEAK_ZOOM`), and down there, the farther the
longer (`CHASE_FLIGHT_MS_PER_KM`), never cutting; it faces as it did all the way, and turns to face
the change as it grows, as a turn on top of the flight swings the whole city round at once, which a
video's 1080p copy smears. How each kind of change plays is said once, for every map that plays it,
the explorer's and a video's alike (`CHANGE_PLAYS`): whether it is ridden, and its times. Following,
the camera goes to every change, one after another, and frames the change itself as close as it fits,
down to street level (`CLOSE_UP_ZOOM`), on the flat map and in 3D: in 3D it rides along a stretch
opening or closing for good (`StepTiming.ridden`), and frames any other, a spell's stretch, a
station, a station renamed, lines' colours, as the flat map does, still tilted. A spell's stretch is the
same both ways, so from a spell to its return the camera stays put. Told to drift
(`drift`), it turns slowly round what it looks at whenever playback plays and the line stands still
(held once grown, or none growing), easing in from still (`driftedBearing`), so the picture never freezes;
paused, it keeps still. The minimap, a second map, takes the line
growing at most thirty times a second, and outlines the camera's view with an element over it, placed every frame. A station reached is linked to those it changes to as the front
gets there, and ringed from then as it is once the change has played (`SceneStation.interchange`). A closed stretch plays the same way backwards
(the facts give it as it would grow from the network that stays, `ChangeOnMap.stretch`): one front retracts from its far end to the network that stays, at the same pace,
over what it leaves: track gone for good thin and grey under every line, in no line's colour
(`Palette.gone`), where no line runs on, its stations shrunk to grey dots as theirs fade, there for good after (`closedForGood`). The stretch stands whole until the front starts on it, the 3D camera following it facing the way it runs, and each
station it takes off the map fading while the front stops there. A spell's stretch, suspended or back
after it (`suspend`, `resume`), is never ridden: its front sweeps it end to end in one fixed time
(`CHANGE_PLAYS`), easing in and out, however long it is, its colour draining to its own faded
(`PAUSED_OPACITY`), in its place, its line keeping its side on shared track, which stays through whatever
plays until the line is back, and lighting up along it again as it returns. While it is away, it says
so once: a pill saying it is closed and when it is back, in the app's words (`MapText.closed`: `closed
until August 2006`), between two stations at its middle (where the scene puts it, `SceneClosure.at`), over the stations, so their
names make room for it (`PillLayer`), one for each stretch back on one day (`spellStretches`, the
stretches `then.closures()` lists). They come as the suspension holds, once the colour has drained, and
go as the return starts lighting up (`StepDrawing.marks`, a paint value each frame for the marks of the spell the
step starts or ends, `SceneClosure.stepping`), never by MapLibre's transitions, which run on
the browser's clock, not the play's. Its
stations, and a station its lines skip for a spell, are out of service, not gone: they empty to a ring
in their line's colour as a planned one is (`HOLLOW_FILL`), its pause (‖) in the ring, their names up but dimmed
(`OUT_OF_SERVICE_NAME_DIM`), until a line calls again (`NetworkSnapshot.outOfService`,
`StepDrawing.outOfService`). A station some of whose lines are away while the rest call stays an
interchange, ringed as one, and each line away has a smaller badge beside it, set off towards that
line's track, its paused track first, so the badge says which (`SceneBadge.way`, `NetworkSnapshot.interchangePauses`,
`INTERCHANGE_PAUSE_OFFSET`); the badge turns with the map, so it keeps to that side as the camera turns,
a disc in its line's colour with bars in ink that reads on it (`inkOn`, by the colour's luminance,
never by the line), and comes and goes with the spell's pill. Under its names a station says what it is, where it is not simply served,
in the app's words of what the network answers (`NetworkSnapshot.statuses`, `MapText.status`), and as the step playing leaves
the network once it takes track, as that track is drawn: smaller, in the colour of a
closure for a spell ("trains pass until May 2022", "Red closed until August 2006"); one closed with its
stretch says nothing more, its stretch's pill saying it once; one gone for good is
named by its grey dot all in grey, "closed 1973" under it, smaller, and placed after every other name, so it gives way (`stationLabel`). A spell whose return is the very next change is held only for its caption
to be read (`BRIEF_SPELL_HOLD_SECONDS`): the return follows, as one event. A plan's stretch grows dashed, as
the map draws a plan (`planned` on its features). The play's `progress` is linear: each kind of step moves through its time its own way. Every label naming a station, a route's stop or a reach's, is written one way (`namedLabel`,
`layers/label.utils.ts`): the name leading, as the app's text words a station's names (`MapProps.text`: English first on the site, the city's own in a video), under it
its other names (the feature's `others`), smaller, in the basemap's italic and a shade softer
(`otherNamesLabel`), so they read as the same name in another language. A name sits right of its dot; one the map may leave out for want of room (a station's label, a
reach's, a route's passed stop) tries the other sides when that is taken (`NAME_SIDES`), so a crowded name
moves rather than goes. A label names, no more: what a change does is its caption's to say. A station changing of its own, closing on lines running
through it, for good or for a spell, coming back, or renamed, has a card instead while its change plays
(`stationCardLabel`, the `rt-station-cards` layer): its text on a box in the labels' halo colour, what
it does over its name, in the app's words (`MapText.change`, of its `StationChange` from
`stationChangesOf`, said as the frame is drawn, `StationFrame.cards`: `CLOSES UNTIL 1926`, `REOPENS AFTER 11 YEARS`), in a colour for each kind
(`Palette.changes`); its name large. A renamed station's card reads down from what it was to what it
is: the name it had and its other names, softer, read at its step (`StationChange.formerAt`) and led as
every name is; a solid arrow (⬇) in the colour of a rename; its new name large, its other names under it;
all centred, the arrow between the names (`text-justify`), where any other card is flush left.
Written in the map's own font, no strike-through character, which the font draws lost in a letter's
own crossbar (н, и). A day's renames play one by one, each its own step. A station opening on lines
already running has no card: its name is new on the map, in the look every new station's has. A station is named as the map shows the changes (`PlayPosition.shownAt`): those
done and the one playing once it is on the map, past the camera's lead-in (`PlayPosition.drawing`), so one renamed later the same day keeps its old name until its turn
(`NetworkFacts.namesAt`, the facts' one door to a station's names). A card stands clear of its dot and the ring round it (`text-radial-offset`), a name of
some 30 letters on one line (`text-max-width`). The camera keeps room to the right of a change's cards
(`framingOf`, `STATION_CARD_ROOM`); the box is one image MapLibre
colours and stretches round the text (`cardImage`, an SDF). A stretch's stations have no card, their
change their line's, which its caption tells: while it plays they are named at any zoom, one closing
named while its dot fades and a ring closes in on it, in the look every label has (`rt-new-labels`), so
when the step ends, close in, the name stays as the label it becomes; farther out, where no label
shows, it fades with the step (`markOpacity`). Every frame places its labels anew (MapLibre's
`fadeDuration` 0, `basemapOptions`): a label new to MapLibre, a name changed or moved from a step's label to the
station's own, shows in the frame it changes in. Left to fade, MapLibre places labels only so often
while the camera moves, and such a name would be missing until then, as a video's drift has it.

When a step has its say over the network under it is the step's to say, by phase (`StepAnimation.baseAt`, a
`BaseNetwork`): whether it has yet, and how far its lines have blended. What it does then is the engine's: the
scene at the moment (`NetworkFacts.scene`, a `Scene`), what is on the map and what each piece of it is, who
each line is (`Scene.identities`, the one rule its features and the lines in focus go by), the change's say and all. The snapshot only makes features of the scene, in the theme's colours and the app's words, and
knows no kind of step: a closure takes its stretch out as it starts retracting, an opening has the track make room
from the start, an identity step gives a blend as it draws.

A frame draws only what changed (`FrameRenderer`): the snapshot is built again when the cursor or the theme moved or
when the step's answer differs (`sameBase`: a blend only as its value changes), and the step drawn again only once it
moved, or another view plays it. With nothing playing, or paused in a change, and the same snapshot, it sends MapLibre
nothing, so an idle map costs no script time and panning stays smooth.

Every `setData` has MapLibre cut that source's tiles again, in a worker, for every tile in view: at
street level in 3D, a score of them. So while a line grows:

- the overlay's sources are cut no closer than zoom 14 (`OVERLAY_SOURCE_MAX_ZOOM`), the growing piece
  13: within a metre, a few tiles in view;
- the track drawn whole is sent only as a segment is done; each frame, only the piece still growing
  and its head (`growing`), a few metres;
- a source is sent only when what it holds changed; the highlight's fade is a paint value;
- a station's or a ring's look (pop-in, fade, a ring growing) is feature state, never data: the
  stations are sent only when one is added, gone, or shows something new;
- the minimap takes all it is given at most thirty times a second (`MINIMAP_UPDATE_MS`), by the frames' own clock
  (`Minimap.flush(now)`), never a timer: a recorder's clock moves the frames, and the inset with them;
- as a step's camera move ends, it waits for the tiles where it arrived (`MAX_TILE_WAIT_SECONDS`), so
  the line grows over drawn streets, not a blank filling in.

What moves every frame, the trains, is no source at all: a worker cutting tiles for every move would
lag behind the frame and cost the most of anything on the map. `MotionLayer` (`motion/`) draws it in
the map's own WebGL as MapLibre draws a frame, where it is that frame, each kind as its `MoverStyle`
says: strokes laid on the ground in the map's pixels, as MapLibre lays a line, a shadow, its own colour
and a light body; standing in 3D, its own colour darkened up its sides (as many strokes as keep them
whole at the camera's tilt, `sideHeightsOf`) to its body as a roof. Each mover's strokes go in one
instanced draw, an instance a stroke, from the bottom up; flat, every mover is one draw, and standing,
each its own, the furthest from the camera first (`drawOrderOf`), so the nearer stands in front. It is
drawn as a lines' layer over the buildings, so none hides it, and touches none of MapLibre's depth.

## Coverage coming in

Coverage comes in as it opens, on the frames' clock from the first frame that draws it, paused or playing (in a
film, from the shot that first shows it, by the film's time), so a recording has it as a browser does: it fades
in (`COVERAGE_FADE_SECONDS`, a paint value each frame, `CoverageLayer.fade`), and asked for with its
`gain`, the network's as its plan is laid on it (`playheads.laid()`, where the plan's card counts from)
alone is held a moment (`GAIN_HOLD_SECONDS`), then what the plan gains on it by the date shown spreads over it, out from the stations that bring it to its full reach, slow in and slow out
(`GAIN_SPREAD_SECONDS`), in a pale veil of its own (`GAIN_COLOR`, `GAIN_ALPHA`): each cell the network's `gain` says only the
later moment reaches shows once the spread has got as far as its distance (`coverageMotionAt`,
`coverageImage`). The same coverage asked for again (another distance, another date) does not come in
again.

## Lines side by side

Where several lines share a segment, each is drawn with a `line-offset` slot (…-1, -0.5, 0, 0.5, 1…)
in the network's line order, signed by the segment's direction of travel so a line keeps its side
from one segment to the next. Lines drawn as the same line (an alias) share a slot.

## Structure

A folder per subject; inside it, files are named for what they are, not for the folder again
(`overlay/reach.service.ts` holds `ReachLayer`). What takes no map (`*.utils.ts`, the play position, `planning/`, `steps/`)
runs in the unit tests as it is; the layers, the minimap, `BasemapStill` and `TransitMap` whole run on a
stand-in map (`test/support/factories/fakeMap.utils.ts`, given as their `createMap`) with frames stepped
by hand; what needs a page's elements (the minimap, which adds its own, `BasemapStill`, drawn in the one it is given)
in happy-dom, as `*.spec.ts`. Every city kept plays, naming none: its whole history and each plan, to its end,
drawing every station a change brings, each popped in and rung by the time its step ends, a clock playing it through its schedule as an app's does (`test/unit/playback/position.service.test.ts`); and a frame of the largest is timed, its trains and its snapshot's
features (`test/bench/`, `pnpm test-bench`; the scene they are made of, in the engine's). The apps' tests take the map's
own stand-ins: its schedule without a map (`@raillineage/map/testing/schedule`), and the map as their stores drive it,
recording each command and playing that schedule (`@raillineage/map/testing/standInMap`).

```text
src/
├── transitMap.service.ts      TransitMap: the facade; owns MapLibre, the props, the frame loop and the event queue,
│                              and hands each command and effect to the part whose job it is
├── worker.constants.ts        WORKER_URL: where a Vite app serves MapLibre's worker, which core's composable gives
│                              the map
├── minimap/                   Minimap: the overview inset, and the box over it following the main camera's view
│                              (`minimap.utils.ts` places it)
├── playback/
│   ├── playback.service.ts    Playback: the history on the map, each frame at the time the props give, a playhead a
│   │                          jump: each change framed as it plays, the moment drawn, reported; another network or
│   │                          view taken up; a film's frame at its time; it holds what one network is drawn with,
│   │                          its schedule and its camera's plan among it
│   ├── position.service.ts    PlayPosition: where the play stands on its schedule, or a film's play's, at the time
│   │                          given, the changes done, the clock and each step's phases the schedule's there, the
│   │                          step's animation made as it starts; no clock of its own; pure
│   └── camera.service.ts      CameraDirector: the camera set each frame, at once: where a film has it, where its
│                              network's plan has it, on a command's or a turn's move of its own, or left to a hand;
│                              where it opens and the panels over the edges (`camera.utils.ts`)
├── planning/                  Schedule: a play's times, closed-form: each change's step on its date, its lead-in, its
│                              drawing and its hold (`stepTimingOf`, each kind's play, `CHANGE_PLAYS`, which way its
│                              front runs), and the clock's run between dates (`schedule.utils.ts`); where a change's
│                              front is as it draws, ridden stop by stop or swept in one go, for the step and the
│                              camera alike (`growth.utils.ts`), and the sweep's ease (`easing.utils.ts`); CameraPlan:
│                              where the camera is at each time of a play, what each change frames (`camera.utils.ts`),
│                              its fits (`mercator.utils.ts`), flights (`flight.utils.ts`) and rides (`ride.utils.ts`);
│                              Film: a video planned whole, its shots (`film.types.ts`), each play's its own
│                              (`shotPlay.service.ts`), its frame and its cues at any time (`film.service.ts`);
│                              nothing of MapLibre, nor at run time of the drawing (`house/planning-imports`), so it
│                              runs and is tested anywhere
├── steps/                     StepAnimation, one class for every kind of step: when it has its say over the network
│                              under it and what it draws, at the times its schedule gives it
├── layers/                    MapLayers (`stack.service.ts`): the groups in their order, installed and themed together;
│                              MapLayer; the network's layers and the active step, the stations (their looks at the play's
│                              time, `stations.utils.ts`), a spell's pills, the buildings;
│                              FrameRenderer, the snapshot (the facts' scene made features, `snapshot.utils.ts`), the line
│                              styles, the basemap, whole or bare (`showBasemap`, `MapProps.basemap`); a spell's marks and
│                              the images MapLibre colours (`pauses.utils.ts`, `sdf.utils.ts`, `card.utils.ts`)
├── motion/                    MotionLayer: what moves every frame, drawn in the map's own WebGL (StrokePainter, its shaders
│                              in `motion.constants.ts`); the strokes, their order and their vertices (`motion.utils.ts`)
├── overlay/                   OverlayController, and what it draws over the network: RouteLayer, ReachLayer,
│                              CoverageLayer, and their drawing (`overlay.utils.ts`)
├── support/                   EventEmitter (the map's listeners, held private), PropsReconciler (the props and the effect of each, in order), FrameSpan (a span on the frames' clock, from the first frame that draws it), a pop-in's ease and a layer's values to a hundredth (`drawing.utils.ts`)
└── still/basemap.service.ts   BasemapStill: the basemap with a track over it, framed on a box and standing still, in
                               the element it is given, for a city's pictures; drawn once its tiles are in
```

The play position and the map only ever talk to `StepAnimation`, one class for every kind of step: each kind's
play is a row of `CHANGE_PLAYS` (`planning/schedule.constants.ts`: ridden or not, its times: one ridden takes its stretch's), `baseAt` and `draw` a case each, and what it frames a case of `framingOf` (`planning/camera.utils.ts`).
What the change does is the facts' (`NetworkFacts.changeOnMap`, a `ChangeOnMap`): the stretch its front runs, its
segments, the way a camera follows, its stations and stops, the lines it brings, the transfers it links; a station's
lines, or whether it stays served; lines' track as they take their own colour. The play position plays the facts' changes
(`NetworkFacts.changes`) as its schedule times them, builds each one's animation as it starts, from what it does on
the map and its timing, and keeps the change it plays; the animation draws it. All the map knows of the network is what the facts answer, what they
answer from none of the engine's exports: where things are, by the ids every answer names them by (`NetworkGeometry`:
`facts.coordinateOf`, `trackOf`, `extent`); the stations an overview frames a change with, the scene's before the change
has its say; the lines' order (`compareLines`) and names (`line`); the trains at a moment (`facts.asOf(moment).trains()`).
A network with no track has nothing to frame, and the map, the minimap and a fit leave the camera where it is.

## Limits

- Slots are per segment, so where the number of lines on the track changes, strokes can step
  sideways at a station.
