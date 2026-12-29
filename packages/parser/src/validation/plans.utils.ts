import { pairsOf, entriesOf, keysOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import type { City, CityPlan } from '../format/city.types';
import type { PlanTrack } from '../format/network.types';
import type { BuiltPlan } from '../plan/build.types';
import { buildPlan } from '../plan/build.utils.ts';
import { samePair } from '../plan/track.utils.ts';
import type { TrackOut } from './checks.types';
import { checkCity, datedTracksOut, pushTrack, segmentTurnProblem, throughStationProblems, tracksOut } from './checks.utils.ts';

/**
 * A plan's ids that are already the network's, and its sections' lines and stations that are no one's.
 *
 * @param city - The city.
 * @param plan - One of its plans.
 * @returns A problem for each.
 */
const planReferenceProblems = (city: City, plan: CityPlan): string[] => [
  ...keysOf(plan.lines)
    .filter(line => city.lines[line])
    .map(line => `line ${line} is already in the network`),
  ...keysOf(plan.stations)
    .filter(station => city.stations[station])
    .map(station => `station ${station} is already in the network`),
  ...plan.sections.flatMap((section, position) => [
    ...(city.lines[section.line] || plan.lines[section.line] ? [] : [`section ${position}: unknown line ${section.line}`]),
    ...section.stations.filter(station => !city.stations[station] && !plan.stations[station]).map(station => `section ${position}: unknown station ${station}`),
  ]),
];

/**
 * A plan's track that would never be laid: between a station no one has, two stations no section
 * links, or two the network links already; or given twice. Where it is laid, the network built is
 * checked as any other: its ends on its stations, no turn sharper than its trains can.
 *
 * @param city - The city.
 * @param plan - One of its plans.
 * @returns A problem for each.
 */
const planTrackProblems = (city: City, plan: CityPlan): string[] => {
  const links = plan.sections.flatMap(section => pairsOf(section.stations).map(([stationA, stationB]) => ({ stationA, stationB })));
  const seen: PlanTrack[] = [];
  return plan.track.flatMap(track => {
    const pair = [track.stationA, track.stationB].toSorted(byCodeUnits).join(' – ');
    const unknown = [track.stationA, track.stationB].filter(station => !city.stations[station] && !plan.stations[station]);
    const problems = [
      ...unknown.map(station => `track ${pair}: unknown station ${station}`),
      ...(links.some(link => samePair(link, track)) ? [] : [`track ${pair}: between stations no section links`]),
      ...(city.segments.some(segment => samePair(segment, track)) ? [`track ${pair}: between stations the network links already`] : []),
      ...(seen.some(other => samePair(other, track)) ? [`track ${pair}: given twice`] : []),
    ];
    seen.push(track);
    return problems;
  });
};

/**
 * A plan's sections of a line coming back after another line's: a plan plays in its order, so each
 * line's sections go together, the line built whole before the next.
 *
 * @param plan - One of the network's plans.
 * @returns A problem for each.
 */
const planOrderProblems = (plan: CityPlan): string[] =>
  plan.sections.flatMap((section, position) => {
    const before = plan.sections[position - 1];
    const earlier = plan.sections.slice(0, position - 1).some(other => other.line === section.line);
    return before && before.line !== section.line && earlier
      ? [`section ${position}: ${section.line} again, after ${before.line}: a line's sections go together`]
      : [];
  });

/**
 * A plan's sections adding only stations on its line's track between two that lay more of it: a line's
 * track plays unbroken, the stations it adds on it before or after, so no station breaks an extension.
 *
 * @param built - A plan built on the network.
 * @returns A problem for each.
 */
const planStationOrderProblems = (built: BuiltPlan): string[] =>
  built.sections.flatMap((section, position) => {
    const laysTrack = (other: BuiltPlan['sections'][number]) => other.line === section.line && other.segments.length > 0;
    const between = built.sections.slice(0, position).some(laysTrack) && built.sections.slice(position + 1).some(laysTrack);
    return section.segments.length === 0 && between
      ? [`section ${position}: only stations, between sections of ${section.line}'s track: its track goes unbroken`]
      : [];
  });

/**
 * A plan's lines turning sharper than their trains can, on the track its sections put them on, which
 * has no dates to say its lines: inside a segment, and through a station from one of a line's segments
 * into another, its own or the network's, unless the line ends there or reverses there. Held as the
 * network's are (`segmentTurnProblem`, `throughStationProblems`).
 *
 * @param built - A plan built on the network.
 * @returns A problem for each.
 */
const planCurveProblems = (built: BuiltPlan): string[] => {
  const { city } = built;
  const problems = new Set<string>();
  const leaving = datedTracksOut(city);
  const planned = new Set<TrackOut>();
  const segments = new Map(city.segments.map(segment => [segment.id, segment]));
  for (const section of built.sections) {
    const mode = city.lines[section.line]?.mode;
    if (!mode) continue;
    for (const id of section.segments) {
      const segment = required(segments.get(id), "a built section's segment");
      const turn = segmentTurnProblem(segment, [mode]);
      if (turn) problems.add(turn);
      for (const { station, ...out } of tracksOut(segment, null)) {
        pushTrack(leaving, station, section.line, out);
        planned.add(out);
      }
    }
  }
  // Only where a plan's track leaves: the network's own turns are its own problems.
  for (const message of throughStationProblems(city, leaving, out => planned.has(out))) problems.add(message);
  return [...problems];
};

/**
 * Two stations a plan's track would join twice once built, which only an id tells apart and a plan's track
 * gives none: a station it stands on a line's track, beside one it is joined to already. Two the network
 * joins twice are its own (`checkSegmentIds`).
 *
 * @param city - The city.
 * @param built - One of its plans, built on it.
 * @returns A problem for each.
 */
const planJoinProblems = (city: City, built: BuiltPlan): string[] => {
  const network = new Set(city.segments);
  return [...Map.groupBy(built.city.segments, segment => segment.id).values()].flatMap(stretches => {
    const { stationA, stationB } = required(stretches[0], 'a stretch with an id');
    return stretches.length > 1 && stretches.some(stretch => !network.has(stretch))
      ? [`segment ${stationA} – ${stationB}: joined twice once built: a plan joins two stations once`]
      : [];
  });
};

/**
 * Checks each plan as the network it would build: its own ids new, its references and dates sound.
 * A problem the network already has is reported once, not again for every plan.
 *
 * @param city - The city, its shape already valid.
 * @param problem - Reports one problem.
 */
export const checkPlans = (city: City, problem: (message: string) => void): void => {
  const known = new Set<string>();
  checkCity(city, message => known.add(message));
  for (const [planId, plan] of entriesOf(city.plans)) {
    const references = [...planReferenceProblems(city, plan), ...planTrackProblems(city, plan)];
    for (const message of [...references, ...planOrderProblems(plan)]) problem(`plan ${planId}: ${message}`);
    // Built only once its ids are sound: building needs every station's place.
    if (references.length > 0) continue;
    const built = buildPlan(city, planId);
    for (const message of [...planStationOrderProblems(built), ...planJoinProblems(city, built), ...planCurveProblems(built)])
      problem(`plan ${planId}: ${message}`);
    checkCity(built.city, message => {
      if (!known.has(message)) problem(`plan ${planId}: ${message}`);
    });
  }
};
