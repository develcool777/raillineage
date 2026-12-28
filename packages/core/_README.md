# @raillineage/core

What both apps are built on: the site, and the studio once it exists (`../../docs/REDESIGN.md`). It sits
above the map and below the apps (`utils ← parser ← engine ← renderer ← core ← web`), and takes nothing of
Nuxt, each module importing what it uses, so it runs under Nuxt and plain Vite alike (ESLint: no
`#imports`, no Nuxt module, no MapLibre, no `NetworkEngine`). So far it holds the start of the wording:
which of a name leads, and the words a map draws.

```ts
import { mapTextOf } from '@raillineage/core/mapText.utils';
import { namesLed } from '@raillineage/core/names.utils';

namesLed(line, 'local'); // its names in the order shown: the city's own first, English last; 'english' keeps the engine's order
new TransitMap({ container, props: { facts, text: mapTextOf('english') } }); // the map's words: each station named with English leading
```

The engine answers in names (`Names`: the English `name`, then the others by language code), and decides
nothing by them; which leads is said here, for the lead each page gives (`NameLead`): English on the site's
pages, the city's own in a video. A map's text is made once for a page and kept (`EXPLORER_MAP_TEXT`,
`VIDEO_MAP_TEXT`), as the map names every label again when it is given a new one.

```text
src/
└── wording/
    ├── names.utils.ts     namesLed: which of a station's, a line's or a plan's names leads; names.types.ts, NameLead
    └── mapText.utils.ts   mapTextOf: the words a map draws, for the lead a page gives (MapProps.text)
```
