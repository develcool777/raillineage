---
name: proper-architecture
description: Required before every code change in raillineage, however small, a one-line fix included, and for a bug, a review comment, a CI failure, a feature or a refactor. Finds the concern's owner and every place it occurs before any edit, so the change is the design the code should have had, in the package that owns it, never a guess or a patch.
---

# Proper architecture

Every change is made where the concern it touches belongs, as the code would have been written had it been known from
the start. A one-line fix goes through the same steps; they are only quicker. A patch passes its test and is the next
bug: each one makes the next one likelier, until one package is propped up by guards in five others.

## Before the first edit

Answer these, from the code, and say the answers in the reply in a line or two each.

1. **Why it fails, read, not guessed.** Read the code the behaviour runs through, and reproduce it with a test that fails.
   A fix for a cause you cannot point at in the code is a guess: keep reading.
2. **The owner.** Which concept does the change touch, and which package and layer own it (the table in
   [ARCHITECTURE.md](../../../ARCHITECTURE.md), "Ownership" and "Where a change goes")? Does that owner exist and hold
   it? If not, the cause is that: make the owner, move the concept there, and have the rest read it. "This path reads X
   wrongly" is never the cause.
3. **Every occurrence.** Search (`grep`, not memory) for the concept's siblings, not the line's: every reader and writer
   of the data, every copy of the pattern, in every package and every app. A change to what stored data means (a city
   file's shape, a unit, who writes it) lists every reader before any code is written: the parser, the engine, the
   map, the site (`apps/site`), the studio (`apps/studio`, its pages and its Node side, `src/node/`), the data's
   commands (`tooling`). Fix them in the same change.
4. **The reach.** Does the change make one layer act on another by side effect: a composable holding state, the map
   moving the time the app gives it, a store reading one that reads it back? Dependencies go one way; a lower package never
   reaches up (`utils` ← `parser` ← `engine` ← `map` ← `core` ← `site`, `studio`).

## Patch signs: stop and redesign

- The same guard, condition or helper copied into a second place (a helper two packages need moves to `utils`; jscpd
  fails a copy).
- A condition added to an existing `if` at the line the report names, and nothing else.
- A fact about the network worked out in the site, a command or the map, rather than asked of `NetworkFacts`.
- A function that only passes a call on: its whole body another owner's answer, one call or a chain of them, nothing
  decided of its own (`openingStationOf = facts => facts.asOf(facts.playheads.end()).heart()`), or two calls joined
  that its one caller could join. Call the owner where the answer is needed. A function earns its name with a rule of
  its own: a check with its error, a transformation, wording, a choice more than one caller makes; a rename is none,
  and a test of it only repeats the owner's. A package's door asking its own insides (`NetworkFacts.colorOf`) is the
  fence, not a wrapper.
- A rule for one city, line or station in a generic package (`parser`, `engine`, `map`, `core`), or a number tuned to one
  city: the rule is the network's, from the data.
- The map taking UI, Vue or a `setX` method, or writing words of its own (they come from the app, `MapProps.text`);
  the app reaching into the map's MapLibre.
- A composable holding a `ref`, `computed` or `reactive`; one store synced into another by a watcher; correctness that
  depends on the order watchers run, `nextTick` or a timer.
- A comment explaining "otherwise X happens".
- A test-only prop or branch in production code; `vi.mock`; a lint exemption or a cast to quiet a check.
- Temporary code that a later change will rewrite: write the final form now.

## Where things belong here

- [ARCHITECTURE.md](../../../ARCHITECTURE.md) is the map: each package's one job, the map's contract, where a change
  goes, the stores and effects, who owns what. Read the section the change touches.
- A fact is `engine`'s, the scene the map draws at a moment among them (`NetworkFacts.scene`: the map only makes
  features of it), what each change does on it as it plays (`NetworkFacts.changeOnMap`: the step animation only
  times and draws it), and where everything is, by id (`coordinateOf`, `trackOf`, the network's `extent`, one rule
  for framing track); drawing is the map's; the wording both apps share is `core`'s (which name leads, a line's
  names said, each change said, the map's sentences, the reach's and coverage's bands, a plan's status, counts,
  shares, sizes, decades, dates and durations): the engine gives a change, a line's names and a band in facts and
  says none, and the site writes none of it by hand; the Vue both apps show is `core`'s too (rolling numbers and
  dates, names, captions, the charts, the city picker, the map's credits, the theme), each component importing what
  it uses and given what it shows, never a copy in each app, and so is mounting the map (`useTransitMap`, its
  MapLibre worker the map's: no app takes MapLibre), each app giving it its stores; presentation only the site has
  is its own (`apps/site`); a city's data is `data/`'s, edited by hand ([docs/DATA.md](../../../docs/DATA.md)).
- Pure first: rules go in `*.utils.ts` or a map-free class, tested without a map; a map layer is tested on the stand-in
  map.
- Conventions, with the ESLint rule that checks each: [docs/CONVENTIONS.md](../../../docs/CONVENTIONS.md).

## Designing something new

Before writing it, name the cross-cutting concerns it touches (time and the cursor, the camera, the address, what the map
props say, what a video records) and use each one's owner, making it first where there is none. Name where the obvious
build would turn into a patch later (a second path to the same action, a value read once instead of from its store, a
snapshot that misses a change) and design those places from the start.

## Making it hold

- A test that fails without the change and passes with it, through what the user sees; fake only what a test cannot run
  ([docs/TESTING.md](../../../docs/TESTING.md)).
- Where the rule can be checked, add it to ESLint (a block in `eslint/`, or a typed rule in `packages/tooling/src/lint/`),
  so a copy fails CI rather than review.

## Proposing it

- Lead with the owner-level change. Never offer the smaller fix first, and never ask whether to do it properly.
- Mention a smaller variant only as what it would leave broken.
- When the honest answer is "this is halfway", do the whole of it.
