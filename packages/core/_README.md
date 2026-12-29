# @raillineage/core

What both apps are built on: the site, and the studio once it exists (`../../docs/REDESIGN.md`). It sits
above the map and below the apps (`utils ← parser ← engine ← renderer ← core ← web`), and takes nothing of
Nuxt, each module importing what it uses, so it runs under Nuxt and plain Vite alike (ESLint: no
`#imports`, no Nuxt module, no MapLibre, no `NetworkEngine`). So far it holds the wording: which of a name
leads, each change in the history said, the words a map draws, and how counts, dates and durations are
written. English only for now; another language later is a parameter here.

```ts
import { captionKickerOf, changeHeadingOf, namedChangeOf } from '@raillineage/core/changes.utils';
import { mapTextOf } from '@raillineage/core/mapText.utils';
import { namesLed } from '@raillineage/core/names.utils';

namesLed(line, 'local'); // its names in the order shown: the city's own first, English last; 'english' keeps the engine's order
const change = namedChangeOf(facts, facts.change(index), 'english'); // a change said: "Extended", "after 5 years", "B – Old D", its stations named
changeHeadingOf(change); // "Red line · Extended", where it is listed; captionKickerOf(change) beside a badge
new TransitMap({ container, props: { facts, text: mapTextOf('english') } }); // the map's words: names, statuses, cards, pills, a reach's times
```

The engine answers in names (`Names`: the English `name`, then the others by language code), and decides
nothing by them; which leads is said here, for the lead each page gives (`NameLead`): English on the site's
pages, the city's own in a video. It answers a change in facts (`ChangeInfo`: what it did, to what, an
extension or not, the whole line or not, until and since when, its other lines), a station's own
change and status too (`StationChange`, `StationStatus`), and a line's status (`LineStatus`); each is said
here, once, for a list, a panel, a caption and the map alike. A map's text is made once for a page and kept (`EXPLORER_MAP_TEXT`,
`VIDEO_MAP_TEXT`), as the map says every label and sentence again when it is given a new one.

```text
src/
└── wording/
    ├── names.utils.ts     namesLed: which of a station's, a line's or a plan's names leads; names.types.ts, NameLead
    ├── changes.utils.ts   namedChangeOf: a change said, what happened (its kicker), how long and on which lines (its detail), its line, what it happened to (its title) and its stations, each by the name leading; its heading, subject, a caption's kicker and when it was; changes.types.ts, NamedChange
    ├── stations.utils.ts  a station on the map, said: what it is (closed until when, its lines away, gone), what its change does on its card, a closed stretch's pill, a reach's stop and its time
    ├── lines.utils.ts     a line, said: what it is where its view would list its stops (lineStatusSaid: "Closed until August 2006", "Closed in 1975", "Not open yet")
    ├── mapText.utils.ts   mapTextOf: the words a map draws, for the lead a page gives (MapProps.text)
    ├── durations.utils.ts how long, from the exact days (durationSaid: "9 weeks", "2½ years"), and a time in minutes ("1 h 52 min")
    ├── dates.utils.ts     a day, a span of days, a day's month (formatDay, formatDays, monthYearOf); dates.constants.ts, the months' names
    └── counts.utils.ts    a number and a count of something (formatNumber, counted: "1,284 stations")
```

Its tests take the engine's made-up networks (`@raillineage/engine/testing/tinyNetwork`) and say each kind
of change of their facts; a change already said, for a test of what shows it, is `changeAt`
(`@raillineage/core/testing/change`), which `web`'s tests take too.
