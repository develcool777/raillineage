# @raillineage/core

What both apps are built on: the site and the studio. It sits
above the map and below the apps (`utils ← parser ← engine ← map ← core ← site, studio`), and takes nothing of
Nuxt, each module importing what it uses, so it runs under Nuxt and plain Vite alike (ESLint: no
`#imports`, no Nuxt module, no MapLibre, no tag a component does not import). It holds the wording: which of
a name leads, a line's names as people say them, each change in the history said, the words a map draws, a
reach's and coverage's bands, a plan's status, and how counts, shares, sizes, decades, dates and durations are
written, English only for now, another language later a parameter here; the clock both apps play the map
with; the list of cities, each summed up as an app is built, and where the site is published; the contract between a
page recorded and the recorder, which each app keeps a side of; and the Vue both apps show, on Nuxt UI, whose Vite plugin each app runs: the components, the map
mounted, the helpers they run on, and the theme.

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
const mapProps = { facts, text: mapTextOf('english'), time: clock.at }; // the map's words, in its props (MapProps.text): names, statuses, cards, pills, a reach's times
reachBandSaid(reach.bands, 1); // "15–30 min", of the band's edges; coverageBandSaid(coverage.bands, 2): "800 m – 1.2 km"
formatPlanFacts(plan.facts); // "adds 4 stations · 6 km"; formatKm(line.km): "1,102 km"
```

The clock (`clock/`) is where an app's play of the map stands, and every way it moves: the map has none of
its own, and draws the time it is given (`MapProps.time`, the clock's `at`). It plays through the map's
schedule (`TransitMap.schedule`), whose `reach` plans each change's camera as the clock gets to its start, so
a frame's seconds at the speed set land where the camera's move says; a jump to a playhead is exact, and
lets the camera's plan go.

```ts
import { clockAt, clockMoved, clockOn, clockPlayed, clockSeen, clockSkipped } from '@raillineage/core/clock.utils';

let clock = clockAt(facts, facts.playheads.today()); // paused there: at, playing, time (a TimeState), step, waited
clock = clockOn(facts, schedule, seconds, clock); // at seconds into a schedule, however it got there: a video's, its film's play's (Film.scheduleAt)
clock = clockPlayed(facts, clock, map.schedule); // on from here; played out, again from the start
const moved = clockMoved(facts, clock, map.schedule, { seconds, speed, tilesLoaded: map.tilesLoaded }); // a frame
clock = moved.clock; // moved.ended: played to its end, standing there, paused
clock = clockSkipped(facts, clock, map.schedule).clock; // on to where the next change starts to draw; inside one, past it
clock = clockSeen(clock, map.schedule, '3d'); // the same place on the schedule as now seen
map.update({ time: clock.at, viewMode: '3d' });
```

The map is mounted by one composable, both apps' (`map/`): it holds nothing, every value the app's stores',
so each of what it is given reads a store or calls one of its actions (`TransitMapBinding`). It makes the map
on mount, its element laid out, with MapLibre's worker the map's own (`WORKER_URL`), so no app takes MapLibre;
gives it each change of its props and the app each frame's clock; and takes it down on unmount.

```ts
import { useTransitMap } from '@raillineage/core/map.composable';

useTransitMap(
  { container, minimapContainer }, // its elements (useTemplateRef)
  {
    open: size => store.OPEN({ ...opening, size }), // its element laid out: an app that frames by its size opens at it, before the map is made
    props: () => store.mapProps, // what it shows, its words among them: read as it is made, given again on each change; none made while null
    view: () => mapStore.view, // where it opens; without, it fits the network
    on: { stationClick: id => store.CLICK_STATION(id) }, // what it says
    attach: map => store.ATTACH(map), // made: kept, for its commands and its schedule
    detach: () => store.DETACH(), // being taken down
    frame: now => timeStore.FRAME(now), // each frame, the page's clock (performance.now), which a recorder moves
    unavailable: () => mapStore.MARK_UNAVAILABLE(), // a browser that cannot draw it (no WebGL2); without, the error stands
  },
);
```

A page recorded (`recorded/`) and the recorder, the studio's Node side's, meet on the page's `window`
(`RecordedWindow`), their contract: the recorder's clock, which it installs before the page's scripts run and
moves a frame at a time (`RecorderClock`), and the page's handle (`VideoPageHandle`): where the page is
(`VideoPageState`), which starts it, whether what it shows is drawn, the map answering, and what it asks to be
heard, as data (`SoundCue`: a tone, a sentence said, how loud the music is). Both apps keep a side of it, the
explorer and the video, so it is here, and so is the one effect each offers its handle with, from when the page
is mounted until it is taken down (`useRecordedPage`); what the handle says is the app's, from its stores.

```ts
import { useRecordedPage } from '@raillineage/core/recorded.composable';

useRecordedPage({
  state: () => store.pageState, // 'loading', 'ready', 'playing' or 'done'
  start: () => store.START(), // once ready, its play from the start
  drawn: () => store.map?.drawn ?? false, // what it shows now is drawn, asked with the clock held
  sounds: () => store.score.cues, // what it asks to be heard, read once it is over; a page with none has no sound
});
```

The components each import what they use, Nuxt UI's by their path (`@nuxt/ui/components/Chart.vue`), and
are given what they show; none reads a store or fetches. An app takes the theme, `theme.css` in its stylesheet
and `THEME` as its Nuxt UI options, and adds its own pages' looks to both; the site takes the components by
tag, as its own (`apps/site/modules/core.ts`: their folders as Nuxt's components), and the studio imports them.
Each app's build bundles the icons they name, those it can (`coreIconsOf`), and resolves Nuxt UI from its own
folder alone (`RESOLVED_ONCE`, as `resolve.dedupe`), so core's components run on the copy the app's own do.

```ts
import CitySelect from '@raillineage/core/CitySelect.vue'; // the header's city picker, given the cities, by country
import CountingNumber from '@raillineage/core/CountingNumber.vue'; // a number rolling to each value given, on reels; CountingDate a day
import MapCredits from '@raillineage/core/MapCredits.vue'; // what the map owes, which it leaves to the app to show; the app's own after them, in its slot
import { THEME } from '@raillineage/core/theme.constants'; // Nuxt UI's colours, tabs and dropdowns: ui({ ui: THEME }), or an app config's ui: { ...THEME }
import { lineColor } from '@raillineage/core/theme.utils'; // a line's colour as CSS, light-dark(); lineInk the text on it
```

```css
@import '@raillineage/core/theme.css'; /* Tailwind, Nuxt UI, the brand's palette, type and corners, core's classes scanned */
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
├── captions/
│   ├── components/        ChangeCaption: a change's caption (its line's badge or its status sample, a ChangeGlyph; what happened, to what, when), sized by where it is shown
│   └── captions.utils.ts  changeGlyphOf: a change's sample, of what it does; captions.types.ts, captions.constants.ts its sizes (CAPTION_PX)
├── charts/
│   ├── components/        YearChart: a measure by year on round years' ticks; GrowthChart, DecadeChart and CoverageChart on it
│   ├── yearChart.utils.ts yearChartOf, yearTicksOf: the chart's definition, its ticks; yearChart.types.ts, yearChart.constants.ts
│   └── growth.utils.ts    growthSeries: a measure of a network's size, year by year
├── brand/
│   ├── components/        LogoMark, LogoWordmark: the brand's mark and its name, as each app's header shows them
│   └── brand.constants.ts SITE_URL: where the site is published, every page's canonical address, which a video names
├── cities/
│   ├── components/        CitySelect: the header's city picker, given the cities
│   ├── cities.utils.ts    citiesByCountry, cityMenuOf: the cities by country, as a picker lists them; cities.types.ts, ListedCity
│   ├── listed.constants.ts LISTED_CITIES: every city the apps list, each summed up as the app was built, its code the build's
│   ├── citiesPlugin.utils.ts citiesPlugin: that code, written in an app's build from the data, and again as it changes (Node only)
│   ├── listed.utils.ts    isCity, cityNameOf, citySummaryOf: a city by its id, as the list has it
│   └── outline.utils.ts   fetchAskedBoundary: a city's outline, handed over only while it is still the one asked for
├── reels/
│   ├── components/        ReelNumber, ReelDate: a number and a date on rolling reels; CountingValues counts numbers to each value on one clock, the page's, which a recorder moves; CountingNumber and CountingDate are the two
│   ├── reels.utils.ts     a count between two values, its reels, a day's parts and its words' reels; reels.types.ts, reels.constants.ts how long and how blurred
│   └── motion.utils.ts    easedOut, fadedIn: how a part moves, of the page's clock, never a CSS transition
├── map/
│   ├── map.composable.ts  useTransitMap: the map made on mount with the app's props and listeners, its worker the map's, and taken down; map.types.ts, TransitMapBinding
│   └── components/        MapCredits: what the map owes, each linked to its source, the app's own after them
├── recorded/
│   ├── videoPage.types.ts RecordedWindow: the recorder's clock (RecorderClock) and the page's handle (VideoPageHandle), what it asks to be heard (SoundCue)
│   └── recorded.composable.ts useRecordedPage: the page's handle on its window, from mount until it is taken down
├── theme/
│   ├── theme.css          Tailwind and Nuxt UI, the brand's palette, type and corners, core's classes scanned
│   ├── theme.constants.ts THEME: Nuxt UI's colours, tabs and dropdowns; THEME_FONTS, the weights of its type each app fetches
│   ├── theme.utils.ts     lineColor, lineInk: a line's colour as CSS, and the text on it
│   ├── sources.constants.ts SOURCE_FOLDER, ICON_SCAN, RESOLVED_ONCE: where core's source is, how its icons are found, what an app resolves once (Node only)
│   └── sources.utils.ts   coreIconsOf: the icons core's components name, those an app can bundle, for its build (Node only)
├── clock/
│   ├── clock.utils.ts     clockAt, clockOn, clockMoved, clockPlayed, clockSkipped, clockSeen: the clock, and every way it moves on the map's schedule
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
    ├── plans.utils.ts     planStatusSaid: a plan's status said ("Under construction", "Concept")
    ├── components/        NameLabel: a station's, a line's or a plan's names, the lead given first, the others smaller, as the map writes them
    ├── sizes.utils.ts     how big: a walk (formatWalk: "1.2 km"), coverage's band (coverageBandSaid: "800 m – 1.2 km"), track (formatKm), an area (formatArea), a network (formatStats, formatStat), what a plan adds (formatPlanFacts)
    └── counts.utils.ts    a number, a count of something and a share (formatNumber, counted: "1,284 stations", "3 cities"; shareNumberOf, formatShare: "4.2%"); counts.types.ts, WrittenNumber
```

Its tests take the engine's made-up networks (`@raillineage/engine/testing/tinyNetwork`) and say each kind
of change of their facts; a change already said, for a test of what shows it, is `changeAt`
(`@raillineage/core/testing/change`), which the site's tests take too. The clock's play the map's own schedule
(`@raillineage/map/testing/schedule`, `scheduleOf`), its camera's moves as scheduled, so what they say of a
frame is what the map does. The list of cities is made as an app's build makes it (`citiesPlugin`, in core's Vitest config),
and the plugin is tested on a Vite dev server of its own: a change to the data makes the list again and reloads the page.
The icons the components name are found as an app's build finds them (`coreIconsOf`): those of a collection the app has
installed, none of what the scan reads as an icon in a class.
The map composable's spec mounts the map where it cannot be drawn, as in a browser
with no WebGL2 (happy-dom): what a drawn map does is the site's browser tests'. A component's spec renders it in plain Vue, as the studio does (`renderInApp`,
`test/support/component.utils.ts`: in `<UApp>`, on Nuxt UI's Vue plugin, its icons bundled, never fetched),
and finds it as a visitor would, by role and name.
