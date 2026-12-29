import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import { keysOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import type { LineSegment, Step } from '../engine/engine.types';
import type { NetworkIndex } from '../engine/index.service';
import { awayForSpell, goneForGood, inLineSpell, spellStretches } from '../engine/spells.utils.ts';
import { stationStatusAt } from '../engine/stationStatus.utils.ts';
import type { Timeline } from '../engine/timeline.service';
import type { StationStatus } from './facts.types';
import { leavingAt, pillAt } from './marks.utils.ts';
import type { GoneStation, LineIdentity, Scene, SceneBadge, SceneClosure, SceneMoment, SceneStation, SceneTrack } from './scene.types';
import type { SceneChange, SceneSource, StationsFound, TrackWalked } from './sceneSource.types';

// The network as the map draws it at a moment: the one place it is worked out, what is on the map and
// what each piece of it is, for the map to draw and the facts at a moment to answer from.

/** A moment's change with no say over the map: between changes, or one that leaves the track be. */
const UNCHANGED: SceneChange = { brings: new Set(), takes: new Set(), pausing: new Set(), redraws: false };

/**
 * What a change does to the map under it once it has its say: an opening brings its track, which the
 * rest makes room for, and a return too, ending the spell of the track it comes back to; a closure takes
 * its track, and a suspension too, starting one; an identity change draws its lines as their own. A
 * station's change, or a rename, leaves the track be.
 *
 * @param step - The change.
 * @returns What it does.
 */
const sceneChangeOf = (step: Step): SceneChange => {
  switch (step.kind) {
    case 'open': {
      return { ...UNCHANGED, brings: new Set(step.lineSegments) };
    }
    case 'resume': {
      // Its spell's marks are on the track it brings back from, away until it plays.
      return { ...UNCHANGED, brings: new Set(step.lineSegments), pausing: new Set(step.lineSegments.flatMap(lineSegment => lineSegment.previous ?? [])) };
    }
    case 'close': {
      return { ...UNCHANGED, takes: new Set(step.lineSegments) };
    }
    case 'suspend': {
      const track = new Set(step.lineSegments);
      return { ...UNCHANGED, takes: track, pausing: track };
    }
    case 'identity': {
      return { ...UNCHANGED, redraws: true };
    }
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend':
    case 'rename': {
      return UNCHANGED;
    }
  }
};

/**
 * A line as the scene draws it.
 *
 * @param source - What the scene is worked out from.
 * @param line - The line's id.
 * @returns It, as drawn.
 */
const identityOf = (source: SceneSource, line: LineId): LineIdentity => required(source.identities.get(line), 'a line as drawn');

/**
 * Which lines run side by side on each segment: those open, those away for a spell, whose track keeps
 * its place, and those the change playing brings, so the track already on the map moves aside before
 * the new line draws in.
 *
 * @param source - What the scene is worked out from.
 * @returns The lines on each segment, by its id, in the network's order.
 */
const sideBySideOf = (source: SceneSource): Map<SegmentId, LineId[]> => {
  const { index, timeline, cursor, change } = source;
  const sideBySide = new Map<SegmentId, LineId[]>();
  for (const lineSegment of index.lineSegments) {
    const onMap = timeline.isOpen(lineSegment, cursor) || inLineSpell(timeline, lineSegment, cursor) || change.brings.has(lineSegment);
    if (!onMap) continue;
    const { id } = identityOf(source, lineSegment.line);
    const onSegment = sideBySide.get(lineSegment.segment.id) ?? [];
    if (!onSegment.includes(id)) onSegment.push(id);
    sideBySide.set(lineSegment.segment.id, onSegment);
  }
  return new Map([...sideBySide].map(([segment, lines]) => [segment, lines.toSorted(index.compareLines)]));
};

/**
 * Adds a line's track to those drawn on a segment, unless a line drawn as the same is there already.
 *
 * @param drawn - The lines drawn on each segment so far.
 * @param lineSegment - The line's track on a segment.
 * @param line - The line, as drawn.
 * @returns Whether it is added: the first of its line there.
 */
const firstDrawn = (drawn: Map<SegmentId, Set<LineId>>, lineSegment: LineSegment, line: LineIdentity): boolean => {
  const drawnHere = drawn.get(lineSegment.segment.id) ?? new Set<LineId>();
  if (drawnHere.has(line.id)) return false;
  drawn.set(lineSegment.segment.id, drawnHere.add(line.id));
  return true;
};

/**
 * Adds a line to a station's, unless a line drawn as the same is there already.
 *
 * @param stations - The stations so far, each with its lines.
 * @param station - The station.
 * @param line - The line, as drawn.
 */
const addLine = (stations: Map<StationId, Map<LineId, LineIdentity>>, station: StationId, line: LineIdentity): void => {
  const lines = stations.get(station) ?? new Map<LineId, LineIdentity>();
  if (!lines.has(line.id)) lines.set(line.id, line);
  stations.set(station, lines);
};

/**
 * Adds the stations of a line's track suspended for a spell that it will call at again when back.
 *
 * @param source - What the scene is worked out from.
 * @param lineSegment - The line's track on a segment.
 * @param line - The line, as drawn.
 * @param resting - The stations so far.
 */
const addSpellStations = (source: SceneSource, lineSegment: LineSegment, line: LineIdentity, resting: StationsFound['resting']): void => {
  const { timeline, cursor } = source;
  if (!inLineSpell(timeline, lineSegment, cursor)) return;
  const { segment } = lineSegment;
  for (const station of [segment.stationA, segment.stationB]) if (timeline.servesStation(station, lineSegment.line, cursor)) addLine(resting, station, line);
};

/**
 * Adds the stations an open line's track serves at its ends to those it calls at.
 *
 * @param source - What the scene is worked out from.
 * @param lineSegment - The line's track on a segment, open at the cursor.
 * @param line - The line, as drawn.
 * @param taken - The change playing takes it from the network: its stations stay only by another line.
 * @param found - The stations so far.
 */
const addServedStations = (source: SceneSource, lineSegment: LineSegment, line: LineIdentity, taken: boolean, found: StationsFound): void => {
  const { timeline, cursor } = source;
  const { segment } = lineSegment;
  for (const station of [segment.stationA, segment.stationB]) {
    if (!timeline.servesStation(station, lineSegment.line, cursor)) {
      // Skipped for a spell, the line running on through: back once it is over.
      if (timeline.stationSpellAt(station, lineSegment.line, cursor)) addLine(found.resting, station, line);
      continue;
    }
    addLine(found.calling, station, line);
    if (!taken) found.staying.add(station);
    if (lineSegment.section === null) found.built.add(station);
  }
};

/**
 * Walks the network's track: each line's drawn on each segment, open, a plan's or paused, once a line
 * drawn as one; the track away for a spell; and the stations its lines call at, or will again.
 *
 * @param source - What the scene is worked out from.
 * @returns What it found.
 */
const walkTrack = (source: SceneSource): TrackWalked => {
  const { index, timeline, cursor, change } = source;
  const track: SceneTrack[] = [];
  const away: LineSegment[] = [];
  // The lines drawn on each segment, open and paused: a line drawn as another is drawn once.
  const drawn = new Map<SegmentId, Set<LineId>>();
  const drawnPaused = new Map<SegmentId, Set<LineId>>();
  const found: StationsFound = { calling: new Map(), staying: new Set(), built: new Set(), resting: new Map() };
  for (const lineSegment of index.lineSegments) {
    const segment = lineSegment.segment.id;
    const taken = change.takes.has(lineSegment);
    const line = identityOf(source, lineSegment.line);
    if (awayForSpell(timeline, lineSegment, cursor, taken)) {
      away.push(lineSegment);
      if (firstDrawn(drawnPaused, lineSegment, line)) track.push({ segment, line, state: 'paused' });
    }
    addSpellStations(source, lineSegment, line, found.resting);
    if (!timeline.isOpen(lineSegment, cursor)) continue;
    const state = lineSegment.section === null ? 'open' : 'planned';
    if (!taken && firstDrawn(drawn, lineSegment, line)) track.push({ segment, line, state });
    addServedStations(source, lineSegment, line, taken, found);
  }
  return { track, away, found, drawn: segment => drawn.has(segment) || drawnPaused.has(segment) };
};

/**
 * Track gone for good where no line is drawn, open or paused, once a segment, and the stations on it
 * that a line of it called at and none calls at now, nor will again, or that the change playing takes
 * off the map.
 *
 * @param source - What the scene is worked out from.
 * @param walked - The track walked, and the stations found on it.
 * @returns The track and its stations.
 */
const goneOf = (source: SceneSource, walked: TrackWalked): { track: SceneTrack[]; stations: GoneStation[] } => {
  const { index, timeline, cursor, change } = source;
  const { found } = walked;
  const track: SceneTrack[] = [];
  const done = new Set<SegmentId>();
  const stations = new Map<StationId, GoneStation>();
  for (const lineSegment of index.lineSegments) {
    const { segment } = lineSegment;
    if (done.has(segment.id) || walked.drawn(segment.id) || !goneForGood(index, timeline, lineSegment, cursor, change.takes.has(lineSegment))) continue;
    done.add(segment.id);
    const line = identityOf(source, lineSegment.line);
    track.push({ segment: segment.id, line, state: 'gone' });
    for (const station of [segment.stationA, segment.stationB]) {
      const left = timeline.everServes(station, lineSegment.line) && !found.staying.has(station) && !found.resting.has(station);
      if (left && !stations.has(station)) stations.set(station, { station, line });
    }
  }
  return { track, stations: [...stations.values()] };
};

/**
 * What each station is, where it is not simply served: as the change playing leaves the network, once
 * it takes track from it, as the track is drawn.
 *
 * @param source - What the scene is worked out from.
 * @param stations - The stations: on the map, out of service, and gone.
 * @returns Each one's status; those simply served left out.
 */
const statusesOf = (source: SceneSource, stations: Iterable<StationId>): Map<StationId, StationStatus> => {
  const { index, timeline, change } = source;
  const cursor = change.takes.size > 0 ? source.cursor + 1 : source.cursor;
  const statuses = new Map<StationId, StationStatus>();
  for (const station of stations) {
    const status = stationStatusAt(index, timeline, station, cursor);
    if (status) statuses.set(station, status);
  }
  return statuses;
};

/**
 * Whether a station is served in a scene: a line calls there.
 *
 * @param stations - The stations on the map, with their lines calling.
 * @param station - The station.
 * @returns Whether one does.
 */
const servedIn = (stations: ReadonlyMap<StationId, Pick<SceneStation, 'lines'>>, station: StationId): boolean => (stations.get(station)?.lines.length ?? 0) > 0;

/**
 * The lines to be had at a station on the map: those calling there and those away from it for a spell,
 * to call there again; then, while it is served, those calling at the stations it has a transfer to
 * that are served too, a change away; each once, as drawn.
 *
 * @param index - The network, indexed.
 * @param stations - The stations on the map, with their lines calling and away.
 * @param station - The station.
 * @returns The lines' ids: its own in the network's order, then those across.
 */
export const linesAt = (index: NetworkIndex, stations: ReadonlyMap<StationId, Pick<SceneStation, 'lines' | 'away'>>, station: StationId): LineId[] => {
  const here = stations.get(station);
  const across = servedIn(stations, station)
    ? index
        .transfersAt(station)
        .filter(other => servedIn(stations, other))
        .flatMap(other => stations.get(other)?.lines ?? [])
    : [];
  return [...new Set([...(here?.lines ?? []), ...(here?.away ?? []), ...across].map(line => line.id))];
};

/**
 * Whether a station on the map is an interchange: more than one line is to be had there (`linesAt`),
 * of its own, calling or away for a spell to call again, or, served, a change away, at a station it has
 * a transfer to that is served too. The one rule of an interchange.
 *
 * @param index - The network, indexed.
 * @param station - The station.
 * @param here - Its lines, calling and away: each once, as drawn, those away not calling.
 * @param served - Whether a station is served: a line calls there.
 * @returns Whether it is one.
 */
const isInterchange = (index: NetworkIndex, station: StationId, here: Pick<SceneStation, 'lines' | 'away'>, served: (station: StationId) => boolean): boolean =>
  here.lines.length + here.away.length > 1 || (here.lines.length > 0 && index.transfersAt(station).some(served));

/**
 * The stations on the map: each one served, in the order the track reaches it, then each out of
 * service, kept by its lines away; each with its lines, and whether it is a plan's, closing, or an
 * interchange.
 *
 * @param index - The network, indexed.
 * @param found - The stations found on the track.
 * @returns The stations.
 */
const stationsOf = (index: NetworkIndex, found: StationsFound): Map<StationId, SceneStation> => {
  const inOrder = (lines: LineIdentity[]) => (lines.length > 1 ? lines.toSorted((first, second) => index.compareLines(first.id, second.id)) : lines);
  const served = (station: StationId) => found.calling.has(station);
  const stationOf = (station: StationId, here: Pick<SceneStation, 'lines' | 'away'>): SceneStation => ({
    ...here,
    planned: here.lines.length > 0 && !found.built.has(station),
    closing: here.lines.length > 0 && !found.staying.has(station),
    interchange: isInterchange(index, station, here, served),
  });
  const stations = new Map<StationId, SceneStation>();
  for (const [station, calling] of found.calling) {
    const resting = found.resting.get(station);
    const away = resting ? [...resting.values()].filter(line => !calling.has(line.id)) : [];
    stations.set(station, stationOf(station, { lines: inOrder([...calling.values()]), away: inOrder(away) }));
  }
  for (const [station, resting] of found.resting)
    if (!served(station)) stations.set(station, stationOf(station, { lines: [], away: inOrder([...resting.values()]) }));
  return stations;
};

/**
 * The transfers with both stations served.
 *
 * @param index - The network, indexed.
 * @param stations - The stations on the map.
 * @returns Each pair once, as the network has it.
 */
const transfersOf = (index: NetworkIndex, stations: ReadonlyMap<StationId, SceneStation>): [StationId, StationId][] =>
  index.city.transfers
    .filter(({ stationA, stationB }) => servedIn(stations, stationA) && servedIn(stations, stationB))
    .map(({ stationA, stationB }) => [stationA, stationB]);

/**
 * Each stretch closed for a spell, cut where the day its trains return differs, with where its pill goes.
 *
 * @param source - What the scene is worked out from.
 * @param away - The track away for a spell.
 * @returns The stretches.
 */
const closuresOf = (source: SceneSource, away: readonly LineSegment[]): SceneClosure[] =>
  spellStretches(source.index, source.timeline, away, source.cursor).map(({ lineSegments, until }) => ({
    line: identityOf(source, required(lineSegments[0], 'a stretch of track').line),
    until,
    at: pillAt(lineSegments),
    stepping: lineSegments.some(lineSegment => source.change.pausing.has(lineSegment)),
  }));

/**
 * A line's badge beside a station the rest of whose lines call: where its track leaves it, its paused
 * track first, so the badge says which.
 *
 * @param source - What the scene is worked out from.
 * @param station - The station.
 * @param line - The line away, as drawn.
 * @param paused - The track away for a spell.
 * @returns The badge; `null` where the line has no track there.
 */
const badgeOf = (source: SceneSource, station: StationId, line: LineId, paused: ReadonlySet<LineSegment>): SceneBadge | null => {
  const track = source.index
    .lineSegmentsAt(station)
    .filter(lineSegment => identityOf(source, lineSegment.line).id === line)
    .toSorted((first, second) => Number(paused.has(second)) - Number(paused.has(first)));
  const leaving = track[0];
  if (!leaving) return null;
  return {
    station,
    line: identityOf(source, leaving.line),
    ...leavingAt(leaving.segment, station),
    stepping: track.some(lineSegment => source.change.pausing.has(lineSegment)),
  };
};

/**
 * The badges of the lines away from stations the rest of whose lines call: one a line, each station's
 * lines away in turn.
 *
 * @param source - What the scene is worked out from.
 * @param statuses - What each station is, where it is not simply served.
 * @param paused - The track away for a spell.
 * @returns The badges.
 */
const badgesOf = (source: SceneSource, statuses: ReadonlyMap<StationId, StationStatus>, paused: ReadonlySet<LineSegment>): SceneBadge[] =>
  [...statuses].flatMap(([station, status]) =>
    status.kind === 'partly' ? status.away.flatMap(({ line }) => badgeOf(source, station, line, paused) ?? []) : [],
  );

/**
 * The network as the map draws it at a moment, the change at the cursor having its say if the moment
 * says so: who each line is; each line's track and what it is, side by side; the stations on the map,
 * out of service and gone, and what each is; the transfers linked; and each stretch and station closed
 * for a spell, with where its marks go.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param moment - The moment.
 * @returns The scene.
 */
export const sceneAt = (index: NetworkIndex, timeline: Timeline, moment: SceneMoment): Scene => {
  const step = moment.stepping ? timeline.steps[moment.cursor] : undefined;
  const change = step ? sceneChangeOf(step) : UNCHANGED;
  // Every line the network names, those only drawn as among them.
  const identities = new Map(keysOf(index.city.lines).map(line => [line, timeline.identityOf(line, moment.cursor, change.redraws)]));
  const source: SceneSource = { index, timeline, cursor: moment.cursor, change, identities };
  const walked = walkTrack(source);
  const gone = goneOf(source, walked);
  const stations = stationsOf(index, walked.found);
  const statuses = statusesOf(
    source,
    new Set([...walked.found.calling.keys(), ...walked.found.resting.keys(), ...gone.stations.map(({ station }) => station)]),
  );
  return {
    sideBySide: sideBySideOf(source),
    identities,
    track: [...walked.track, ...gone.track],
    stations,
    gone: gone.stations,
    statuses,
    transfers: transfersOf(index, stations),
    closures: closuresOf(source, walked.away),
    badges: badgesOf(source, statuses, new Set(walked.away)),
  };
};
