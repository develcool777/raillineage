import { entriesOf, keysOf, pairsOf, pushTo } from '@raillineage/utils/collection.utils';
import { toIsoDate } from '@raillineage/utils/date.utils';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { cumulativeDistances, distanceKm, pointAt, turnDegrees } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import type { City, CityLine, CitySegment, CitySegmentLine, CityStation, CitySuspension } from '../format/city.types';
import type { LineId, Mode, Network, StationId } from '../format/network.types';
import { segmentIdOf } from '../normalise/segmentIds.utils.ts';
import { CURVE_SPAN_METRES, MAX_TURN_DEGREES, MIN_CURVE_RADIUS_METRES, STATION_GAP_METRES } from './checks.constants.ts';
import type { TrackOut } from './checks.types';

/**
 * The sharpest a line of a mode may turn over `CURVE_SPAN_METRES` either side of a point: as much as
 * its trains' tightest curve turns over that, and never so much it doubles back.
 *
 * @param mode - The line's mode.
 * @returns The turn, degrees.
 */
const maxTurnOf = (mode: Mode): number => Math.min(MAX_TURN_DEGREES, ((2 * CURVE_SPAN_METRES) / MIN_CURVE_RADIUS_METRES[mode]) * (180 / Math.PI));

/**
 * Whether dates that should each come after the last do not.
 *
 * @param dates - The dates, as timestamps.
 * @returns True if one is on or before the one ahead of it.
 */
const outOfOrder = (dates: readonly number[]): boolean => pairsOf(dates).some(([before, date]) => date <= before);

/**
 * The sharpest turn along a track, each point's measured from `CURVE_SPAN_METRES` before it to as far
 * after (less near the track's ends): the curve a train takes there.
 *
 * @param track - The track.
 * @returns The turn, degrees, and the point it is at; `null` for a track with no point between its ends.
 */
const sharpestTurn = (track: LngLat[]): { degrees: number; position: number } | null => {
  const distances = cumulativeDistances(track);
  const lengthKm = distances.at(-1) ?? 0;
  let sharpest: { degrees: number; position: number } | null = null;
  for (const [position, corner] of track.entries()) {
    const atKm = distances[position] ?? 0;
    const spanKm = Math.min(CURVE_SPAN_METRES / 1000, atKm, lengthKm - atKm);
    if (spanKm <= 0) continue;
    const degrees = turnDegrees(pointAt(track, distances, atKm - spanKm), corner, pointAt(track, distances, atKm + spanKm));
    if (!sharpest || degrees > sharpest.degrees) sharpest = { degrees, position };
  }
  return sharpest;
};

/**
 * A line's dates on each of its segments at a station.
 *
 * @param city - The city.
 * @param station - The station id.
 * @param line - The line id.
 * @returns The dates; none if the line never runs there.
 */
const linePeriodsAt = (city: City, station: StationId, line: LineId): CitySegmentLine[] =>
  city.segments.flatMap(segment => {
    const dates = segment.lines[line];
    return dates && (segment.stationA === station || segment.stationB === station) ? [dates] : [];
  });

/**
 * What is wrong with a station opening on a line later than the line came, if anything.
 * Dated after the line has left, it says the line never called there: that is sound.
 *
 * @param periods - The line's dates at the station.
 * @param date - The station's opening on it.
 * @returns The problem, or `null`.
 */
const infillProblem = (periods: CitySegmentLine[], date: number): string | null => {
  if (periods.length === 0) return "which doesn't run there";
  return periods.some(dates => dates.open <= date) ? null : 'before the line runs there';
};

/**
 * What is wrong with a line's spells of not calling at a station: each while the line runs there and
 * calls, after the station opened on it and before it closed, ending after it starts, in order; one with
 * no return dated, the last.
 *
 * @param city - The city.
 * @param stationId - The station id.
 * @param station - The station.
 * @param lineId - The line.
 * @param spells - Its spells, oldest first.
 * @returns Each problem, in words.
 */
const suspensionProblems = (city: City, stationId: StationId, station: CityStation, lineId: LineId, spells: CitySuspension[]): string[] => {
  if (!city.lines[lineId]) return ['an unknown line'];
  const periods = linePeriodsAt(city, stationId, lineId);
  const opened = station.infill[lineId];
  const closed = station.closed[lineId];
  return spells.flatMap(({ from, until }, position) => {
    const ahead = spells[position - 1];
    const spell = until === null ? `${toIsoDate(from)} with no return dated` : `${toIsoDate(from)} – ${toIsoDate(until)}`;
    const running = periods.some(dates => dates.open < from && (dates.close === null || !(until === null || dates.close < until)));
    return [
      ...(until !== null && until <= from ? [`${spell}, ending before it starts`] : []),
      ...(ahead && (ahead.until === null || from <= ahead.until) ? [`${spell}, before the spell ahead of it ends`] : []),
      ...(running ? [] : [`${spell}, when it doesn't run there`]),
      ...((opened !== undefined && from <= opened) || (closed !== undefined && (until === null || until >= closed))
        ? [`${spell}, outside when the station is open on it`]
        : []),
    ];
  });
};

/**
 * Checks each station's openings and closings on lines that already ran through it: on a line that
 * is there then, or the date does nothing.
 *
 * @param city - The city.
 * @param stationId - The station id.
 * @param station - The station.
 * @param problem - Reports one problem.
 */
const checkStationLines = (city: City, stationId: StationId, station: CityStation, problem: (message: string) => void): void => {
  for (const [lineId, date] of entriesOf(station.infill)) {
    const wrong = infillProblem(linePeriodsAt(city, stationId, lineId), date);
    if (wrong) problem(`station ${stationId}: opens on ${lineId} on ${toIsoDate(date)}, ${wrong}`);
  }
  for (const [lineId, date] of entriesOf(station.closed)) {
    const running = linePeriodsAt(city, stationId, lineId).some(dates => dates.open < date && (dates.close === null || dates.close > date));
    if (city.lines[lineId] && !running) problem(`station ${stationId}: closes on ${lineId} on ${toIsoDate(date)}, when it doesn't run there`);
  }
  for (const [lineId, spells] of entriesOf(station.suspended))
    for (const wrong of suspensionProblems(city, stationId, station, lineId, spells))
      problem(`station ${stationId}: closed for a while on ${lineId}, ${wrong}`);
  for (const lineId of station.passes) checkPass(city, stationId, station, lineId, problem);
};

/**
 * Checks a line a station says it runs through without calling: a known line that runs there, and
 * one the station dates no calls of.
 *
 * @param city - The city.
 * @param stationId - The station id.
 * @param station - The station.
 * @param lineId - The line passing it.
 * @param problem - Reports one problem.
 */
const checkPass = (city: City, stationId: StationId, station: CityStation, lineId: LineId, problem: (message: string) => void): void => {
  if (!city.lines[lineId]) problem(`station ${stationId}: passed by unknown line ${lineId}`);
  else if (linePeriodsAt(city, stationId, lineId).length === 0) problem(`station ${stationId}: passed by ${lineId}, which doesn't run there`);
  if ([station.infill, station.closed, station.suspended].some(byLine => Object.hasOwn(byLine, lineId)))
    problem(`station ${stationId}: passed by ${lineId}, which it also dates calling there`);
};

/**
 * Checks the stations' references and dates, and the transfers between them.
 *
 * @param city - The city, its shape already valid.
 * @param problem - Reports one problem.
 */
const checkStations = (city: City, problem: (message: string) => void): void => {
  for (const [stationId, station] of entriesOf(city.stations)) checkStation(city, stationId, station, problem);
  for (const { stationA, stationB } of city.transfers) {
    for (const station of [stationA, stationB]) if (!city.stations[station]) problem(`transfer ${stationA} – ${stationB}: unknown station ${station}`);
    if (stationA === stationB) problem(`transfer ${stationA}: to itself`);
  }
};

/**
 * Checks a station: its closings on known lines and after it opens there, its lines' dates, the
 * lines it reverses, and its former names in order.
 *
 * @param city - The city, its shape already valid.
 * @param stationId - The station id.
 * @param station - The station.
 * @param problem - Reports one problem.
 */
const checkStation = (city: City, stationId: StationId, station: CityStation, problem: (message: string) => void): void => {
  for (const [lineId, date] of entriesOf(station.closed)) {
    if (!city.lines[lineId]) problem(`station ${stationId}: closed on unknown line ${lineId}`);
    const opened = station.infill[lineId];
    if (opened !== undefined && date <= opened) problem(`station ${stationId}: closes on ${lineId} before it opens`);
  }
  checkStationLines(city, stationId, station, problem);
  for (const lineId of station.reverses) if (!city.lines[lineId]) problem(`station ${stationId}: reverses unknown line ${lineId}`);
  if (outOfOrder(station.formerNames.map(former => former.until))) problem(`station ${stationId}: former names out of order`);
};

/**
 * Where a line's timeline starts: its network's own, for one hidden at first that is older than the city, or the city's.
 *
 * @param city - The city.
 * @param lineId - One of its lines.
 * @returns The day.
 */
const startOf = (city: City, lineId: LineId): number => {
  const own = city.lines[lineId]?.network;
  const info = own === undefined ? undefined : city.networks[own];
  if (info?.hidden && info.start !== null) return info.start;
  return city.meta.start;
};

/**
 * A segment's track turning sharper than the trains on it can: up close, in 3D, a corner or a spike
 * shows the line missing its station. The most agile of its lines' modes sets the limit.
 *
 * @param segment - The segment.
 * @param modes - The modes of the lines on it; none, and it is not checked.
 * @returns The problem, or `null`.
 */
export const segmentTurnProblem = (segment: CitySegment, modes: Mode[]): string | null => {
  const sharpest = sharpestTurn(segment.coordinates);
  if (modes.length === 0 || !sharpest || sharpest.degrees <= Math.max(...modes.map(maxTurnOf))) return null;
  return `segment ${segment.stationA} – ${segment.stationB}: its track turns ${Math.round(sharpest.degrees)}° at point ${sharpest.position}, sharper than its trains can`;
};

/**
 * Checks a segment: its stations and lines exist, its track reaches its stations, its dates are in order, none before its timeline starts.
 *
 * @param city - The city, its shape already valid.
 * @param segment - One of its segments.
 * @param problem - Reports one problem.
 */
const checkSegment = (city: City, segment: CitySegment, problem: (message: string) => void): void => {
  // Named by its stations, not its place in the list: a plan's split moves the places on.
  const name = `segment ${segment.stationA} – ${segment.stationB}`;
  for (const station of [segment.stationA, segment.stationB]) if (!city.stations[station]) problem(`${name}: unknown station ${station}`);
  checkSegmentEnds(city, segment, name, problem);
  const turn = segmentTurnProblem(
    segment,
    keysOf(segment.lines).flatMap(lineId => city.lines[lineId]?.mode ?? []),
  );
  if (turn) problem(turn);
  for (const [lineId, dates] of entriesOf(segment.lines)) checkSegmentLine(city, name, lineId, dates, problem);
  for (const wrong of tracksProblems(segment)) problem(`${name}: ${wrong}`);
};

/**
 * What is wrong with a segment's tracks: each of its lines on one of them, and only its lines.
 *
 * @param segment - The segment.
 * @returns Each problem; none where it says nothing of its tracks.
 */
const tracksProblems = ({ lines, tracks }: CitySegment): string[] => {
  if (tracks.length === 0) return [];
  const listed = tracks.flat();
  const twice = listed.filter((lineId, place) => listed.indexOf(lineId) !== place);
  return [
    ...[...new Set(twice)].map(lineId => `${lineId} on more than one of its tracks`),
    ...listed.filter(lineId => !Object.hasOwn(lines, lineId)).map(lineId => `${lineId} on its tracks, not among its lines`),
    ...keysOf(lines)
      .filter(lineId => !listed.includes(lineId))
      .map(lineId => `${lineId} on none of its tracks`),
  ];
};

/**
 * Checks a segment's track starts at station A and ends at station B, or the line misses their dots.
 *
 * @param city - The city, its shape already valid.
 * @param segment - The segment.
 * @param name - The segment, as problems name it.
 * @param problem - Reports one problem.
 */
const checkSegmentEnds = (city: City, segment: CitySegment, name: string, problem: (message: string) => void): void => {
  const ends = [
    [segment.stationA, segment.coordinates[0]],
    [segment.stationB, segment.coordinates.at(-1)],
  ] as const;
  for (const [station, end] of ends) {
    const place = city.stations[station]?.coordinate;
    const gap = place && end ? distanceKm(place, end) * 1000 : 0;
    if (gap > STATION_GAP_METRES) problem(`${name}: its track ends ${Math.round(gap)} m from ${station}`);
  }
};

/**
 * Checks a line's dates on a segment: a known line, opening once its timeline starts, closing after
 * it opens, its spells in order between, nothing after one with no return dated.
 *
 * @param city - The city, its shape already valid.
 * @param name - The segment, as problems name it.
 * @param lineId - The line.
 * @param dates - Its dates on the segment.
 * @param problem - Reports one problem.
 */
const checkSegmentLine = (city: City, name: string, lineId: LineId, dates: CitySegmentLine, problem: (message: string) => void): void => {
  if (!city.lines[lineId]) problem(`${name}: unknown line ${lineId}`);
  // Before its timeline starts, a line's opening would never play.
  const start = startOf(city, lineId);
  if (dates.open < start) problem(`${name}: ${lineId} opens before its timeline starts, ${toIsoDate(start)}`);
  if (dates.close !== null && dates.close <= dates.open) problem(`${name}: ${lineId} closes before it opens`);
  // Open, then each spell's start and end, then close: each after the one before.
  const spells = dates.suspended;
  const changes = [
    dates.open,
    ...spells.flatMap(spell => [spell.from, ...(spell.until === null ? [] : [spell.until])]),
    ...(dates.close === null ? [] : [dates.close]),
  ];
  const afterNoReturn = spells.some((spell, position) => spell.until === null && (position < spells.length - 1 || dates.close !== null));
  if (outOfOrder(changes) || afterNoReturn) problem(`${name}: ${lineId} suspended out of order`);
};

/**
 * Whether a line's trains run from one of its tracks to another: only while both are open, a plan's
 * whenever the other is.
 *
 * @param first - One track's dates.
 * @param second - The other's.
 * @returns Whether they share a day.
 */
const overlap = (first: CitySegmentLine | null, second: CitySegmentLine | null): boolean =>
  !first || !second || ((second.close === null || first.open < second.close) && (first.close === null || second.open < first.close));

/**
 * How sharply a line turns through a station, from one segment's track into another's, over
 * `CURVE_SPAN_METRES` of each (less on a shorter one).
 *
 * @param into - The track it leaves the station on, backwards.
 * @param out - The track it leaves on.
 * @returns The turn, degrees.
 */
const turnThrough = (into: LngLat[], out: LngLat[]): number => {
  const [intoKm, outKm] = [cumulativeDistances(into), cumulativeDistances(out)];
  const spanKm = Math.min(CURVE_SPAN_METRES / 1000, intoKm.at(-1) ?? 0, outKm.at(-1) ?? 0);
  return turnDegrees(pointAt(into, intoKm, spanKm), required(out[0], 'the track leaving a station'), pointAt(out, outKm, spanKm));
};

/** Each line's tracks leaving each station: by station, then by line. */
export type TracksLeaving = Map<StationId, Map<LineId, TrackOut[]>>;

/**
 * Each line's dated track leaving each station.
 *
 * @param city - The city.
 * @returns The tracks, a list for each station and line.
 */
export const datedTracksOut = (city: City): TracksLeaving => {
  const leaving: TracksLeaving = new Map();
  for (const segment of city.segments)
    for (const [lineId, dates] of entriesOf(segment.lines)) for (const out of tracksOut(segment, dates)) pushTrack(leaving, out.station, lineId, out);
  return leaving;
};

/**
 * A segment's track leaving each of its stations.
 *
 * @param segment - The segment.
 * @param dates - When the line on it runs there, or `null` for a plan's.
 * @returns Its two ends' tracks, each with its station.
 */
export const tracksOut = (segment: CitySegment, dates: CitySegmentLine | null): (TrackOut & { station: StationId })[] => [
  { station: segment.stationA, track: segment.coordinates, dates },
  { station: segment.stationB, track: segment.coordinates.toReversed(), dates },
];

/**
 * Adds a line's track leaving a station to those already found.
 *
 * @param leaving - The tracks so far.
 * @param station - The station.
 * @param lineId - The line.
 * @param out - The track.
 */
export const pushTrack = (leaving: TracksLeaving, station: StationId, lineId: LineId, out: TrackOut): void => {
  const byLine = leaving.get(station) ?? new Map<LineId, TrackOut[]>();
  pushTo(byLine, lineId, out);
  leaving.set(station, byLine);
};

/**
 * Lines turning sharper through a station than their trains can: every track one leaves a station on
 * carries on smoothly from another it runs on then, unless it ends there or reverses there.
 *
 * @param city - The city the tracks are its.
 * @param leaving - Each line's tracks leaving each station (`datedTracksOut`, a plan's added).
 * @param checks - Which tracks leaving are checked; every one, unless said.
 * @returns A problem for each station and line.
 */
export const throughStationProblems = (city: City, leaving: TracksLeaving, checks: (out: TrackOut) => boolean = () => true): string[] => {
  const problems: string[] = [];
  for (const [station, byLine] of leaving)
    for (const [lineId, tracks] of byLine) {
      const mode = city.lines[lineId]?.mode;
      if (!mode || city.stations[station]?.reverses.includes(lineId)) continue;
      const sharpest = sharpestThrough(tracks, checks);
      if (sharpest > maxTurnOf(mode)) problems.push(`station ${station}: ${lineId} turns ${Math.round(sharpest)}° through it, sharper than its trains can`);
    }
  return problems;
};

/**
 * The sharpest a line turns through a station, into each track it leaves on that is checked, from
 * the smoothest of the others it runs on then.
 *
 * @param tracks - The line's tracks leaving the station.
 * @param checks - Which tracks leaving are checked.
 * @returns The turn, degrees; 0 where it carries on from none.
 */
const sharpestThrough = (tracks: TrackOut[], checks: (out: TrackOut) => boolean): number => {
  let sharpest = 0;
  for (const out of tracks) {
    if (!checks(out)) continue;
    const turns = tracks.filter(into => into !== out && overlap(into.dates, out.dates)).map(into => turnThrough(into.track, out.track));
    if (turns.length > 0) sharpest = Math.max(sharpest, Math.min(...turns));
  }
  return sharpest;
};

/**
 * Checks a line: its network and what it is drawn as exist, and its aliases come in the order they end.
 *
 * @param city - The city, its shape already valid.
 * @param lineId - The line id.
 * @param line - The line.
 * @param problem - Reports one problem.
 */
const checkLine = (city: City, lineId: LineId, line: CityLine, problem: (message: string) => void): void => {
  if (!city.networks[line.network]) problem(`line ${lineId}: unknown network ${line.network}`);
  for (const alias of line.aliases) if (!city.lines[alias.as]) problem(`line ${lineId}: alias to unknown line ${alias.as}`);
  if (outOfOrder(line.aliases.map(alias => alias.until))) problem(`line ${lineId}: aliases out of order`);
};

/**
 * Checks the ids a city's file gives its segments: where two stations are joined by more than one stretch (a
 * line's tunnels of its own), each has one, its stations not telling it apart; no other has one, being known
 * by its stations (`segmentIdOf`); and none is given twice.
 *
 * @param network - The network, as written: its shape sound.
 * @param problem - Reports one problem.
 */
export const checkSegmentIds = (network: Network, problem: (message: string) => void): void => {
  for (const stretches of Map.groupBy(network.segments, segment => segmentIdOf(segment.stationA, segment.stationB)).values()) {
    const { stationA, stationB, id } = required(stretches[0], 'a stretch between two stations');
    const name = `segment ${stationA} – ${stationB}`;
    if (stretches.length > 1 && stretches.some(stretch => stretch.id === undefined))
      problem(`${name}: ${stretches.length} stretches join these stations: each needs an id of its own`);
    if (stretches.length === 1 && id !== undefined) problem(`${name}: an id, ${id}, where no other stretch joins these stations: it is known by them`);
  }
  const given = network.segments.flatMap(segment => segment.id ?? []);
  for (const [id, times] of Map.groupBy(given, segmentId => segmentId)) if (times.length > 1) problem(`segment id ${id}: given to ${times.length} stretches`);
};

/**
 * Checks the references between a city's parts, and its dates.
 *
 * @param city - The city, its shape already valid.
 * @param problem - Reports one problem.
 */
export const checkCity = (city: City, problem: (message: string) => void): void => {
  for (const [networkId, info] of entriesOf(city.networks)) {
    // Only a network hidden at first may start apart, and only before the city: the city's own history starts with it.
    if (info.start !== null && (!info.hidden || info.start >= city.meta.start))
      problem(`network ${networkId}: a start of its own, ${toIsoDate(info.start)}, but it is not a network hidden at first, older than the city`);
  }
  for (const [lineId, line] of entriesOf(city.lines)) checkLine(city, lineId, line, problem);
  checkStations(city, problem);
  for (const segment of city.segments) checkSegment(city, segment, problem);
  for (const message of throughStationProblems(city, datedTracksOut(city))) problem(message);
};
