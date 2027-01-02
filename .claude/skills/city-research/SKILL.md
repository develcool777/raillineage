---
name: city-research
description: Required before adding a city, auditing one, adding or reworking a plan, or acting on a report (a video's comment, an issue) that a city's history is missing or wrong. Researches every kind of fact a city's file can hold, from the operator's and the city's own sources in their own language, into a ledger with a source for each fact and a reason for each left out, before the first edit in data/cities.
---

# City research

A city's history is only as good as the search behind it. Budapest went out without M1's 1995 renovation closure
or M2's 2006–2007 summer closures, all on the operator's own pages in Hungarian; viewers found them in the video's
comments (#236). Nothing was wrong with the data that was there: the search never asked about closures. This
protocol asks about every kind of fact the format holds, for every line and station, before anything is written.

Three rules hold throughout:

1. **The inventory before the first edit.** Every fact goes into the ledger (below) first, with its source. Then the
   city's file is edited from the ledger, following [docs/DATA.md](../../../docs/DATA.md).
2. **Every fact has a source, every date two.** A date is checked in two independent sources; where they disagree,
   the operator wins over an encyclopedia, a source of the time over a later one, and the disagreement is noted.
3. **What is left out is listed, with why.** No source for its date, not a closure in the data's sense, a fact the
   format cannot hold. An empty "not added" list means the search was not done, not that there was nothing.

## 1. Scope

- **The networks:** which of the city's railways are in (metro, light metro, tram, suburban rail), which go in
  `hidden` beside the city's own, and which stay out. Say so to the user before researching the rest.
- **The words:** before searching, write down the city's language's words for opened, extension, closed, renovation,
  reconstruction, modernisation, replacement bus, reopened, renamed, station, line, plan, concept. Search in them,
  not in English alone: the fullest history of a city's railway is almost always in its own language.

## 2. Sources, in order

1. **The operator:** its history pages, its news and press archive (search its domain by year: `site:<operator>`),
   notices of replacement buses.
2. **The city and the transport authority:** master plans, strategies, council decisions: the plans and their status.
3. **Wikipedia in the city's language, then in English:** each line's article (its history section), each station's
   article (its names, its closures), the list of stations. The city's own is usually fuller.
4. **Specialists:** urbanrail.net, local enthusiasts' sites and histories, the city's newspapers' archives.
5. **OpenStreetMap:** coordinates and track only (station nodes, route relations), never dates.

## 3. The inventory: every field the format holds

Read [network.types.ts](../../../packages/parser/src/format/network.types.ts): each field is a question. Answer each,
for each line and each station.

**The city (`meta`, `networks`):** when the timeline starts (the first opening); the date the data is built to; each
network's name and own-language name; an older hidden network's own `start`.

**Each line (`lines`):**

- Its English name, short, as the app writes "<name> line"; its `fullName` where people say it otherwise; its name
  in the city's language; its `mode`.
- Its official colour, from the operator's map or brand guide, as hex; a `darkColor` where it is near black.
- Its identity over time: a branch drawn as its parent until it became its own line (`aliases`), a renumbering, a
  loop run one way (`way`). A change the format cannot hold (a recolouring) goes in "not added".

**Each stretch of track (`segments`):**

- Each opening, by day: the first section and every extension, stretch by stretch.
- Each closure for good (`close`).
- **Each temporary closure (`suspended`):** any spell of whole days without trains on part of a line, or all of it,
  for them to come back to, ended or not yet (no `until` while no return is announced): renovations, summer closures, multi-year reconstructions, floods, fires, epidemics, war damage,
  accidents. One planned for works counts from five days: a weekend's, or a long weekend's, goes in "not added", as
  do works in evenings and nights. One nobody planned (a flood, a fire, an order to stop) counts from its first whole day.
- Lines sharing a stretch on tracks of their own (`tracks`); a fast line running through another's stations
  (`passes` on the stations).

**Each station (`stations`):**

- Its place, on its lines' track (OpenStreetMap); its English name by DATA.md's rule; its name in the city's
  language.
- **Every former name, with the day it changed (`formerNames`).** Renames come in waves (a change of regime, a law
  renaming places, a street renamed, a sponsor): find the waves first, then check every station against each.
- Opened later than its line ran through it (`infill`); stopped calling while its line ran on (`closed`); closed for
  a while with trains passing through (`suspended`); a line's trains ending there and going back (`reverses`).
- Changes between differently named stations (`transfers`).

**Each plan (`plans`):** every line plan, with how far it got (`status`: being built, adopted, proposed by an official
body, an unofficial concept, abandoned), who drew it up and when, its source; its lines, stations and their order.

**Its outline:** the city's limits, or the county its network spans (DATA.md).

## 4. The sweep for what is easy to miss

Openings are easy to find; temporary closures, renames and the years between are not. For each line:

1. Read its whole history, in the city's language: its Wikipedia article's history section and the operator's history
   page. List every event in the ledger.
2. Search the line with each of the words for closure, renovation, reconstruction and replacement bus, in the city's
   language, without a year. Then decade by decade from its opening, wherever the first searches found nothing.
3. Search the city-wide events that close lines: floods, wars, strikes for whole days, big rebuilds of a junction
   station.
4. For each station, read its own article for its names and its closures.

Write down, for each line, what was searched and what was found, "nothing found" included: the next audit starts from
there rather than from nothing.

For a whole city, each line's sweep is independent: offer the user one research agent per line, each given this
section, the inventory and the ledger's format, returning ledger rows with their sources, the main thread
cross-checking them. Agents cost tokens: run them only when the user agrees.

## 5. The ledger

Keep it in the scratchpad, `research/<city>.md`, while the research runs:

| Fact | Field | Value | Source 1 | Source 2 | Note |
| ---- | ----- | ----- | -------- | -------- | ---- |

Then three lists: **not added**, each with why; **disagreements**, each with what was chosen and why; **searched**, by
line, with what was found.

The pull request carries it, as #236's does: **Sources** (each link, with what it gave), **What's not added** (each with
why). The data itself holds no links.

## 6. Into the data, and checked

- Edit the city's file by hand from the ledger, by [docs/DATA.md](../../../docs/DATA.md): its layout, a station per
  line; its English names; its track on its stations.
- A new city is listed by its id in `data/cities/cities.json`, under its country; after a change of colours or
  track, run `pnpm data:pictures <city>`, with `pnpm studio` running. A date where a line
  comes apart goes in the engine's every-city test (`SPLITS`, `packages/engine/test/cities/cities.test.ts`), with
  why; a closure, a rename or a train time worth holding, in the city's own (`packages/engine/test/cities/`).
- On screen, in the explorer: play each closure, rename and opening found; compare the stations and the length today
  with the operator's own figures.
- Every check CI runs, before a pull request.

## 7. A reported miss

A report of one missing fact is a report of a search that did not ask a question.

1. Confirm it from sources, into the ledger.
2. Sweep the same kind of fact (temporary closures, renames, infill) across every line of that city (section 4).
3. Then across every city: `grep` how many cities' files hold that field at all. A field that came to the format late
   (temporary closures came with #228) is likely missing from every city curated before it. Tell the user which
   cities hold none, and research them one city to a pull request.
