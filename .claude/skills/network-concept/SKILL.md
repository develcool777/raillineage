---
name: network-concept
description: Required before drawing or reworking a concept plan (a city's network in 2070, or any future the city has not planned itself), usually for a city video's ending. Builds it the way a route study does, from the city's real plans, where people live and work, the gaps no station reaches, and the physical limits of each line (rivers, depth, gradient, depots, ground), at the pace the city has ever built at, each line with the reason it is there, so the people who live there find it credible.
---

# Network concept

A concept plan (`status: 'concept'`) is the city's network as it could be, not as the city plans it. Its audience is
the people who live there, who know every street it crosses. Budapest 2070 was redrawn three times (#221, #224, #227)
and corrected after its video (#236): stations snapped to roads made lines zigzag, lines crossed with no shared
station, M1 went under the Danube at a depth it cannot reach, and the comments said so. Each of those is a question
this protocol asks before a line is drawn.

Three rules hold throughout:

1. **Real plans first.** Run the `city-research` skill on the city's plans before anything else: every plan being
   built, adopted, proposed or abandoned is in the data, with why each was dropped. The concept grows out of them.
2. **Every line has a reason and passes every check.** Which people it serves and which gap it fills, in a sentence;
   and each physical check in section 4, with its numbers, in the ledger.
3. **No faster than the city has ever built.** Or the description says what it assumes instead.

## 1. What is real

- Every plan in the data with its status (`city-research` first). The concept takes each line being built and each
  adopted plan as given, by its station ids; a proposed one where it serves a gap; an abandoned one only after reading
  why it was abandoned, and answering that reason.
- What the city has said no to, and why: a line it refused (cost, geology, heritage), a crossing it ruled out. Search
  the city's press and forums in its language for the objections to each idea the concept would revive.
- The railway: main stations, suburban lines, their planned tunnels. A metro meets them; it does not duplicate them.
- The trams: a strong tram corridor is served already. The metro takes the long, heavy trips.

## 2. Where it is needed

- **People:** where they live now (census by district, a population grid: GHSL's 100 m grid or Eurostat's 1 km
  census grid), and the city's own forecast to 2050 and beyond.
- **Work:** where the jobs are (the city's or the statistics office's jobs by district).
- **Growth:** the development areas the city's plan names (brownfields, new districts, their expected residents).
- **Commuters:** how many come in from the region each day, and by which railway stations.
- **The gaps:** dense places more than 800 m to 1 km from any station (the app's Coverage section shows the reach
  of today's network; the common measure is people within 1 km, ITDP's "People Near Transit"). List the biggest,
  with their people: each new line or extension names the gaps it closes.

## 3. The shape

- Lines through the centre for the heavy flows; a line across the city (tangential, or an arc of a ring) to spare
  the centre's interchanges, where the city's own plans have one.
- Wherever two lines cross, they share a station; each pair of lines meets once, at a main railway station where
  one is near.
- An extension starts in the direction of the line it continues and keeps its technology (gauge, power, a driverless
  line's automation).
- Each line is one run of track with no forks, so the map and the video read it (#227), unless the city's own plan
  forks it.
- Every line stays within the city's outline (`<city>.boundary.json`).

## 4. The physical checks, line by line

Answer each with numbers, in the ledger. A line that fails one moves, or goes.

- **Rivers:** a line crosses where it can be deep enough: below the riverbed with cover (Prague's line C runs 6–7 m
  under the Vltava's bed), its stations either side deep enough to reach that. Find the depth of the stations it
  continues from (their Wikipedia articles, the operator).
- **Gradient:** about 4 % at most on the line, near level at stations. To change depth by `d` metres takes at least
  `d / 0.04` metres of track: 25 m takes 625 m. A shallow line (cut-and-cover, a historic line just under the street)
  cannot dive under a river or a valley in one station's distance.
- **Ground:** the city's geology where it is known to be hard (soft ground, water, karst, springs) and what the city's
  own tunnels met there; hills and valleys, which make stations deep or put the line on a bridge.
- **Heritage:** under a protected historic centre only deep bored tunnels; no new cut-and-cover there.
- **Depots:** each new line needs one, about 25–40 ha of flat land at or near one end, or a link to another line's.
  Name the site.
- **Crossings:** where it passes under another line, it goes under or over that line's tunnel, with room; at a shared
  station, the platforms can be reached in a short walk.

## 5. The pace

- Measure how fast the city has built: its metro's length against the years since it opened, and its fastest
  stretch of the concept's length in years (the city's file has every segment's opening date).
- The concept adds no more than that pace for its years (2026 to 2070 is 44), or its description says what it
  assumes and why (a new funding source, a technology).
- Plays in an order it could be built in (the plan's sections, line by line, as DATA.md says).

## 6. Drawing it

- Each new line is one smooth curve through its fixed stations: transfers, termini, stations from the city's other
  plans. The stations between go on that curve, about 1 km apart (#224), 600–900 m in the centre;
  never snapped one by one to the nearest road, which zigzags the line.
- A station sits where an entrance would be: on a real street or square, near a real stop or railway station
  (OpenStreetMap), named after it, its English name and its own by DATA.md's rule.
- Track by DATA.md: its ends on its stations, no turn sharper than a metro's 50 m, a station on its line's track.
- New lines' names: the city's own scheme (letters, numbers, colours), continued.

## 7. The ledger, the description and the pull request

Keep a ledger in the scratchpad, `research/<city>-concept.md`: per line, its reason (the gaps and people it serves),
each physical check with its numbers and sources, what it reuses from which plan, what was dropped and why.

- **The plan's description** says it is a concept, not a city plan; what it assumes (its pace, its funding, the city
  limits); and each line in a clause: where it runs and what for.
- **The pull request:** a table of lines (in 2070, from which plan or new, why), the checks that moved or dropped a
  line, its size (stations, new stations, km) against the pace, and its sources.
- On screen: play the plan in the explorer, and check the Coverage section before and after it.
