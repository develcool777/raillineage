# Data

The rules a city's files keep, and its videos' projects, which the parser and the engine's city tests hold them to.
Read it before editing a city's network, plans or outline, or a video's project. [CONVENTIONS.md](CONVENTIONS.md)
holds the code's conventions.

`data/cities/<country>/<city>/<city>.json` is the city's network and its source of truth: edit
it directly (a date, a station name), keeping its layout (one station or segment per line), never
regenerate it. The tests read every city through the parser, so one it refuses fails them, a key it
does not know (a misspelt `formerNames`) included; a city's folder is its `meta.country` as a slug.
`data/cities/cities.json` is the site's one list of cities, written by hand: each country's folder, in the
menu's order, with its cities' ids in theirs. A new city is listed by its id, under its country; a city
being researched is kept, not yet listed. What the site shows of each (its name, its counts) is worked out
from its network as the site is built, never stored.
A station's `name`, and each of its former names, is its English one, read first: the words saying what
it is translated (a square, a street, a station, a bridge), the names of people and places kept as the
city writes them (`Hősök tere` is `Heroes' Square`, `Deák Ferenc tér` `Deák Ferenc Square`). Its name in
the city's own language goes in `names`, by language code, shown beneath it, unless it is the same.
A segment's track starts and ends on its stations' coordinates, within 15 m (`STATION_GAP_METRES` in
`packages/parser/src/validation/checks.constants.ts`), or the parser refuses it: the line would miss the station's dot.
Nor does track turn sharper than its trains can: measured over `CURVE_SPAN_METRES` either side of each
point, a turn is held to its mode's tightest curve (`MIN_CURVE_RADIUS_METRES`: a metro's 50 m, a
tram's 15 m), inside a segment and through a station, from one of a line's segments into another it
runs on at the same time. A corner, or a point run past a station and pulled back to it, is plain up
close in 3D. A station sits on its lines' track: where it does not, move the station onto the track,
never the track out to the station. Where an interchange's lines run apart underground, each line's
track curves gently to the one station point. Where a line's trains end at a station from two
directions and go back the way they came, the station says so (`reverses`); nowhere else may a line
turn back through it. A plan's station on track already built sits on that track: the plan splits it there.
A plan's new track runs where its `track` says, between two stations a section links (over a bridge,
round a curve), as a segment's, one per line; where it says nothing, the plan curves it through its
line's stations, on from the track the line already has. Either way the parser holds it as it holds
built track: its ends on its stations, no turn sharper than its trains can, inside it or through a station.
A plan plays in its order, line by line: a line's sections go together and play as one, the line
growing from an end, never from its middle one way and back, a branch after the way it leaves, built whole
before the next, and its track unbroken, a section adding only stations on it before or after the
sections laying it, never between (the parser refuses either).
A station's `infill` on a line is dated once the line runs there (dated after the line has left, it
says the line never called there); its `closed` while the line runs there; its `suspended`, spells it
closed for a while and reopened, each while the line runs there and calls, in order. The parser refuses
any other. A spell, a station's or a line's on a segment, is closed still while nobody has said when it
is back: its `until` is left out, never guessed, and only the last may be; the map says it is closed,
its caption that no return is announced. Dated once it is back. A plan plays its return first, as a
plan is laid on the network whole. A line's fast track beside another's stopping one runs on the same segments, drawn side
by side, and each station it runs through without calling says so (`passes`): never a segment of
its own laid over theirs, which draws one line on top of the other. A segment's lines share one track, their trains
timed round one another's, unless it says which run on tracks of their own beside each other (`tracks`, each of its
lines on one): lines in tunnels of their own between the same two stations, a fast pair beside a stopping one.
Where two stations are joined by two ways apart, each by a path of its own (a line's loop through an airport and
another's branch to it), each is a segment of its own, and each has an `id`, lower-case words joined by hyphens
(London's Heathrow: `heathrow-terminal-4-piccadilly`, `heathrow-terminal-4-elizabeth`), first on its line, as its
stations do not tell it apart. Every other segment is known by its two stations, with no `id`: the parser refuses
one where no other segment joins its stations, one given twice, and a plan whose track would join two stations
twice, a plan's track having no `id`.

Any line, or a network's lines at once, can be hidden (the Lines panel's eyes, for the visit). Hidden, it is as if it were not there:
`NetworkFacts.create(network, { hidden })` leaves out the line, the track and stations only it has,
and a plan's sections on it (the plan with none left), so every count, the history, the coverage and the routes are without
it; a station only it has that a plan builds on is the plan's own again, and so is the track only it has
between two stations a plan's section links: the plan runs on it still, never laying its own beside it; the years another line was
drawn as it (an alias) go too: that line's gap, which the engine cuts its runs at, the line going as
what it was drawn as and coming back as itself, with no step saying it changed. There is no other hiding: the map
draws what the facts have. A network beside the city's own (main-line suburban trains beside a
metro) is `hidden` at first: in the city's data, with its history, but hidden until shown, so the
city list counts the city's own. One older than the city gives its own `start`, where the timeline
starts while one of its lines shows; the parser refuses a line opening before its timeline starts,
which would never play.

The engine's city tests list every date a city's line comes apart (`SPLITS` in
`packages/engine/test/cities/cities.test.ts`), with a comment saying why: a works closure, a stretch that
opened on its own. A wrong date looks just the same and fails the test: fix the date, or, if history really
parted the line, add it with its reason.

Each city has its outline beside its network, `<city>.boundary.json` (`CityBoundary`, from
OpenStreetMap's administrative boundary, simplified): what the Coverage section measures within. It is
the city's limits, or the county a network spans (Greater Manchester, Tyne and Wear), never a wider
region: a plan running out to the next towns stays outside. `pnpm data:boundary <city> [relation]`
fetches it (`packages/tooling/src/data/boundary/`): again from the relation its `source` names, or from the
OpenStreetMap relation given, for a new city; it writes nothing the parser refuses or that holds half the
city's stations or fewer (its plans' where nothing is built). A test checks every city has one, in its
layout, holding more than half its stations.

A city may have its story, `<city>.story.json` (`CityStory`): why its network is as it is, in chapters, then
questions people ask, read on its overview. It is written by hand from the city's research, every fact from a
source it lists, never from a template or to fill a page; a city with none shows its lists alone. It names
stations as its network does, with their own name after where theirs is better known, and says what a figure was
counted from (`note`). A figure the network can give (its stations, its track) or a date still to come goes stale
when the network changes: read the story again with every change to the city's lines or plans.

A city's videos keep their projects in `data/videos/<city>/`, the studio's alone (the site serves none of it):
a file a video, `<video>.json`, its name the video's id, lower-case words joined by hyphens (`warsaw-2070`), which
the studio opens it by (`video=<id>`), and the city's `pronunciations.json`, which they share. What a video says is
its own, never its network's. A project names the plan the video plays after its history (`plan`, by its id among
the city's plans, whatever its status); with none, it plays its history alone. It may say what the video says over
the plan as it plays (`narration`, in English, sentence by sentence): the plan as a whole, who drew it up and how
far it got, where its lines run and what for; the city's plan as it was planned, a concept's as we draw it, never
the one for the other. The sentences are said one after another from the plan's start, whatever is drawn as each
is said, and the plan is slowed, the whole of it evenly, if they would outlast it. A project with none plays its
plan with nothing said. It may say what the video says as it ends on the plan, over its end card (`closing`, the
same way): what building it would take and what it would reach, by the card's own figures, in the card's order (its
lines, stations and track, then how much of the city is within a walk of a station, as the map shades it). The
figures roll in one after another as it is said, the last as its last word does; then the card holds a few seconds,
its chord ringing out, before the outro. A project that plays no plan says nothing: the parser refuses its words.
Its thumbnail's words (`thumbnail`: `title`, `year`, `hook`) stand in for the city's own, each where it gives one:
the network's name, the year in the plan's name (or, with no plan, the year the network opened), and no hook;
`pnpm video:thumbnail <city> --video <id>` lays them over the map. Its page on YouTube (`youtube`) is what it is
published with: its `titles`, one, or up to three for YouTube to test against each other, the first its own; its
`description`, paragraph by paragraph, each its text or its lines, one under another, with its chapters listed once
where they stand (`{ "chapters": [...] }`); and its `tags`. A chapter is its `title` and the one point it starts at:
a `part` of the video (`title`, `history`, `today`, `numbers`, `plan`, `finale`, `end` or `outro`, the plan's two
only in a video that plays one), a `day`, the first of its history's changes on it or after it, or a `line`, the
first of its plan's changes on it, a line the plan builds on. The studio times each where the video, as it is set
up, comes to it, and writes the description with them, ready to paste (the setup page's YouTube card), saying what
YouTube would refuse or drop: a title over 100 characters, a description over 5,000, tags over 500 in all or one over
100, a `<` or a `>`, more than three titles, fewer than three chapters, the first not at 0:00, or one under ten
seconds, as a chapter after a short one may be, flat or faster. The voice reads English: the city gives the
sounds of the names its videos' words use (`pronunciations.json`, by the name as written there, in the voice's
phonemes: `"Gocław": "ɡˈɔtswɑf"`), an English speaker's sounds for the city's own word, each tried with
`pnpm video:say "[Gocław](/ɡˈɔtswɑf/)"` and kept once it sounds as the city says it. A name not given is read as
English reads it. The tests read every project through the parser, checked against its city: one naming a plan the
city has not, or a key it does not know, fails them.

There is no importer: London was imported from OpenStreetMap once and is curated from here. Its
dates are checked against Wikipedia's line, station and railway-company articles; a correction
goes in the network with that source in mind.
