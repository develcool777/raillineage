import type { StationId } from '@raillineage/parser/network.types';
import { storedCities } from '@raillineage/parser/stored.utils';
import { keysOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { NetworkFacts } from '../../src/facts/facts.service';
import type { TrainRun } from '../../src/trains/trains.types';
import { cityNetwork, lineSplits } from '../support/cities.utils';
import { factsOf } from '../support/facts.utils';
import { tightestHeadway } from '../support/trains.utils';

/**
 * Where a city's history parts a line, each with why: a works closure, a stretch that opened on its
 * own. Every other city keeps each line in one piece. A wrong date parts a line just the same, so a new
 * one fails until it is fixed or explained here.
 */
const SPLITS: Partial<Record<string, string[]>> = {
  prague: [
    // After the 2002 flood B's ends came back first, Zličín's and Černý Most's, its middle under water.
    'b 2002-08-16: 2 pieces',
    // The 2013 flood closed B and C through the centre, their outer ends running on.
    'c 2013-06-03: 2 pieces',
    'b 2013-06-03: 2 pieces',
    // C's summer works close its middle for a week or more, its two ends running on their own.
    'c 2016-07-02: 2 pieces',
    'c 2017-07-01: 2 pieces',
    'c 2019-06-29: 2 pieces',
    'c 2020-07-04: 2 pieces',
    'c 2021-07-03: 2 pieces',
    'c 2023-07-01: 2 pieces',
    'c 2025-08-02: 2 pieces',
    'c 2026-07-04: 2 pieces',
  ],
  budapest: [
    // M3's renovation closed its middle from November 2020, its ends running on their own.
    'm3 2020-11-07: 2 pieces',
  ],
  warsaw: [
    // Its first line parted through the centre while the second line's station was joined to it, twice.
    'm1 2012-03-21: 2 pieces',
    'm1 2013-06-29: 2 pieces',
    // A cable fire under Racławicka: the south ran on its own for a day.
    'm1 2025-07-02: 2 pieces',
  ],
  lisbon: [
    // The fire at Alameda cut the Blue line's east in two, the winter before it became the Green line.
    'azul 1997-10-19: 2 pieces',
    // Works above ground broke through the Blue line's tunnel by Praça de Espanha.
    'azul 2020-09-30: 2 pieces',
    // New track between Praça de Espanha and São Sebastião, trains on either side.
    'azul 2022-08-11: 2 pieces',
    // Track works at Cidade Universitária, trains on either side.
    'amarela 2022-10-31: 2 pieces',
    // Amarela parted at Campo Grande for the Circular line's works.
    'amarela 2023-05-02: 2 pieces',
    'amarela 2024-08-03: 2 pieces',
  ],
  'kryvyi-rih': [
    // 10 January 2024: a missile had broken the track at Vechirnii Bulvar; the north ran its own shuttle, the south its own.
    '2m 2024-01-10: 2 pieces',
  ],
  kyiv: [
    // Its first line parted through the centre for half a year, while Teatralna was joined to it.
    'm1 1987-03-31: 2 pieces',
    // Its third line ran on each side of the river on its own, no trains on the bridge, as the full-scale invasion
    // began; twice in March a curfew stopped the whole metro for a day, and it came back in two again.
    'm3 2022-02-28: 2 pieces',
    'm3 2022-03-17: 2 pieces',
    'm3 2022-03-23: 2 pieces',
    // Its second line's south ran on its own from Demiivska, while the tunnel to Lybidska was rebuilt.
    'm2 2023-12-13: 2 pieces',
    // Its third line parted at the South Bridge each time an attack damaged it; since 27 October no train has crossed.
    'm3 2026-10-02: 2 pieces',
    'm3 2026-10-22: 2 pieces',
    'm3 2026-10-27: 2 pieces',
  ],
  london: [
    // Metropolitan and District trains onto the East London from 1 October 1884, the link through Aldgate East from the 6th.
    'metropolitan 1884-10-01: 2 pieces',
    'district 1884-10-01: 2 pieces',
    // The Metropolitan took over the Aylesbury & Buckingham a year before its own line reached Aylesbury.
    'metropolitan 1891-07-01: 2 pieces',
    // The City & South London's north end closed for rebuilding while its south ran on.
    'northern 1922-08-08: 2 pieces',
    // The Piccadilly took Ealing–South Harrow; an isolated District service ran on to Uxbridge until 1933.
    'district 1932-07-04: 2 pieces',
    // The bomb at Balham closed Clapham South–Tooting Bec; Morden's end ran on alone until January.
    'northern 1940-10-15: 2 pieces',
    // The Jubilee extension opened from Stratford first, joined to the rest that autumn.
    'jubilee 1999-05-14: 2 pieces',
    // The East London line reopened before it joined the North London; then the West Anglia lines and Romford–Upminster joined, apart.
    'london-overground 2010-04-27: 2 pieces',
    'london-overground 2015-05-31: 3 pieces',
    // TfL Rail took over Paddington–Heathrow, apart from Liverpool Street–Shenfield until the tunnel opened.
    'tfl-rail 2018-05-20: 2 pieces',
  ],
  'tyne-and-wear': [
    // The wires down at Gateshead Stadium: no trains between the city and Heworth for a day.
    'yellow 2016-11-24: 2 pieces',
    'green 2016-11-24: 2 pieces',
    // New wires through the centre: both lines shut across it for two weeks.
    'yellow 2021-02-15: 2 pieces',
    'green 2021-02-15: 2 pieces',
    // 800 metres of wire down at Pelaw, where the lines part.
    'yellow 2023-03-31: 2 pieces',
    'green 2023-03-31: 2 pieces',
    // The Gateshead flyover, unsafe above the tunnels.
    'yellow 2024-12-20: 2 pieces',
    'green 2024-12-20: 2 pieces',
  ],
};

/**
 * The shortest time two trains, whichever lines', may run apart on the same track, the same way,
 * seconds: under what the signals ask only where a track is too full for every train's path, and the
 * timetable squeezes them.
 */
const TIGHTEST_HEADWAY_SECONDS = 80;

/**
 * Whether a route runs through a station twice, but for going round a loop at one of its ends.
 *
 * @param run - The route.
 * @returns Whether it doubles back.
 */
const doublesBack = ({ legs, ends }: TrainRun): boolean => {
  const stations = [...legs.map(({ segment, forward }) => (forward ? segment.stationA : segment.stationB)), ends[1]];
  const repeats = (some: StationId[]) => new Set(some).size < some.length;
  return repeats(stations.slice(1)) && repeats(stations.slice(0, -1));
};

describe('Every city', () => {
  /** Every city kept, its network as the parser reads it. */
  const CITIES = storedCities().map(({ id }) => ({ id, network: cityNetwork(id) }));

  /** Every plan of every city. */
  const PLANS = CITIES.flatMap(({ id, network }) => keysOf(network.plans).map(plan => ({ id, network, plan })));

  /** Every network a city shows: as built, if it was, and with each of its plans. */
  const SHOWN = [
    ...CITIES.filter(({ network }) => !NetworkFacts.create(network).planOnly).map(({ id, network }) => ({ id, network, plan: undefined, shown: 'as built' })),
    ...PLANS.map(({ id, network, plan }) => ({ id, network, plan, shown: plan })),
  ];

  test('lists where its history parts a line only for a city kept', () => {
    expect(keysOf(SPLITS).filter(id => CITIES.every(city => city.id !== id))).toEqual([]);
  });

  test.each(CITIES)('$id keeps each line in one piece, but where its history parts it', ({ id, network }) => {
    expect(lineSplits(network)).toEqual(SPLITS[id] ?? []);
  });

  test.each(PLANS)(
    '$id builds its $plan plan, the map growing by what its card says it adds, from the plan laid on the network to built',
    ({ network, plan }) => {
      const built = factsOf(network, plan);
      const laid = built.asOf(built.playheads.laid()).stats();
      const rest = built.asOf(built.playheads.rest()).stats();
      const card = required(
        factsOf(network)
          .plans()
          .find(each => each.id === plan),
        'its card',
      ).facts;
      expect(card.stations).toBe(rest.stations - laid.stations);
      expect(card.km).toBeCloseTo(rest.km - laid.km, 6);
    },
  );

  test.each(PLANS)('$id plays its $plan plan on its own history, change for change: a cursor means the same with it or without', ({ network, plan }) => {
    const history = factsOf(network).changes();
    expect(factsOf(network, plan).changes().slice(0, history.length)).toEqual(history);
  });

  test.each(SHOWN)(
    '$id $shown runs trains as a real line does: as far apart as signals keep them on shared track, never doubling back, and some in sight',
    ({ network, plan }) => {
      const facts = factsOf(network, plan);
      const service = facts.asOf(facts.playheads.rest()).trains();
      expect(service.routes.length).toBeGreaterThan(0);
      expect(tightestHeadway(service)).toBeGreaterThanOrEqual(TIGHTEST_HEADWAY_SECONDS);
      expect(service.routes.filter(({ run }) => doublesBack(run))).toEqual([]);
      expect(service.placesAt(600).length).toBeGreaterThan(0);
    },
  );

  test.each(CITIES)('$id sums up as its timeline counts it: today, or, never built, at the end of the plan it opens on', ({ network }) => {
    const opened = factsOf(network, NetworkFacts.planToOpen(network, undefined));
    const { lines, stations } = opened.asOf(opened.planOnly ? opened.playheads.end() : opened.playheads.today()).stats();
    expect(factsOf(network).summary()).toMatchObject({ lines, stations });
  });
});
