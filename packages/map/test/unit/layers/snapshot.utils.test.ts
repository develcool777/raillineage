import type { Scene, SceneStation } from '@raillineage/engine/scene.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId, segmentId, stationId } from '@raillineage/parser/testing/ids';
import { fromEntriesOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { buildNetworkSnapshot } from '../../../src/layers/snapshot.utils';
import { UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import type { BaseNetwork } from '../../../src/steps/animation.types';
import { playbackOf, renderStateOf, snapshotOf, standAt } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/** A scene with nothing in it, for a test to fill. */
const NOTHING: Scene = {
  sideBySide: new Map(),
  identities: new Map(),
  track: [],
  stations: new Map(),
  gone: [],
  statuses: new Map(),
  transfers: [],
  closures: [],
  badges: [],
};

/**
 * A station in a scene, served by some lines.
 *
 * @param lines - The lines calling there.
 * @param more - What else it is.
 * @returns The station.
 */
const servedBy = (lines: string[], more: Partial<SceneStation> = {}): SceneStation => ({
  lines: lines.map(line => ({ id: lineId(line) })),
  away: [],
  planned: false,
  closing: false,
  interchange: false,
  ...more,
});

describe('NetworkSnapshotUtils', () => {
  describe('buildNetworkSnapshot', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts } = playback;
    const state = renderStateOf(playback);
    const [aToB, bToC, cToD] = [segmentId('a', 'b'), segmentId('b', 'c'), segmentId('c', 'd')].map(facts.trackOf);
    /**
     * A scene made features of, as a frame makes them.
     *
     * @param scene - What the scene has in it.
     * @param base - What the change playing asks of the map: none unless told.
     * @returns The snapshot.
     */
    const featuresOf = (scene: Partial<Scene>, base: BaseNetwork = UNTOUCHED_BASE) =>
      buildNetworkSnapshot({ ...state, base }, { ...NOTHING, ...scene }, PLAIN_TEXT);

    test('draws each line on its segment in its colour, tagged with its line, side by side where the scene puts lines together', () => {
      const snapshot = featuresOf({
        sideBySide: new Map([[bToC!.id, [lineId('red'), lineId('blue')]]]),
        track: [
          { segment: aToB!.id, line: { id: lineId('red') }, state: 'open' },
          { segment: bToC!.id, line: { id: lineId('red') }, state: 'open' },
          { segment: bToC!.id, line: { id: lineId('blue') }, state: 'open' },
        ],
      });
      expect(snapshot.lines.features.map(({ geometry, properties }) => [geometry.coordinates, properties.line, properties.color, properties.offset])).toEqual([
        [aToB!.coordinates, 'red', '#ff0000', 0],
        [bToC!.coordinates, 'red', '#ff0000', -bToC!.travel / 2],
        [bToC!.coordinates, 'blue', '#0000ff', bToC!.travel / 2],
      ]);
      expect(snapshot.sideBySide.get(bToC!.id)).toEqual(['red', 'blue']);
    });

    test("draws a plan's track dashed apart from built track, track away for a spell in its place, and track gone grey, alone on its segment", () => {
      const snapshot = featuresOf({
        sideBySide: new Map([[bToC!.id, [lineId('red'), lineId('blue')]]]),
        track: [
          { segment: aToB!.id, line: { id: lineId('red') }, state: 'planned' },
          { segment: bToC!.id, line: { id: lineId('blue') }, state: 'paused' },
          { segment: cToD!.id, line: { id: lineId('green') }, state: 'gone' },
        ],
      });
      const drawn = (features: typeof snapshot.lines.features) =>
        features.map(({ properties }) => [properties.line, properties.color, properties.offset, properties.planned]);
      expect([drawn(snapshot.lines.features), drawn(snapshot.planned.features), drawn(snapshot.paused.features), drawn(snapshot.gone.features)]).toEqual([
        [],
        [['red', '#ff0000', 0, true]],
        [['blue', '#0000ff', bToC!.travel / 2, false]],
        [['green', '', 0, false]],
      ]);
    });

    test('blends a line becoming its own from the colour it was drawn in, as far as the change has got, its track and its stations alike', () => {
      const pink = { id: lineId('pink'), previousId: lineId('red') };
      const scene = {
        track: [{ segment: aToB!.id, line: pink, state: 'open' as const }],
        stations: new Map([[stationId('a'), { ...servedBy([]), lines: [pink] }]]),
      };
      const colours = (blend: number | null) => {
        const snapshot = featuresOf(scene, { stepping: blend !== null, blend });
        return [snapshot.lines.features[0]!.properties.color, snapshot.stations.get(stationId('a'))?.get(lineId('pink'))];
      };
      expect([colours(0), colours(0.5), colours(null)]).toEqual([
        ['#ff0000', '#ff0000'],
        ['#ff4466', '#ff4466'],
        ['#ff88cc', '#ff88cc'],
      ]);
    });

    test('puts each station served on the map with its lines, one no line calls at out of service with the lines to call again, and marks those a plan alone reaches, those the change takes, and the interchanges', () => {
      const snapshot = featuresOf({
        stations: new Map([
          [stationId('a'), servedBy(['red'], { interchange: true })],
          [stationId('b'), servedBy(['red', 'blue'], { interchange: true })],
          [stationId('c'), { ...servedBy([]), away: [{ id: lineId('blue') }], interchange: true }],
          [stationId('d'), servedBy(['red'], { closing: true })],
          [stationId('e'), servedBy(['red'], { planned: true })],
        ]),
      });
      expect([...snapshot.stations].map(([station, lines]) => [station, fromEntriesOf(lines)])).toEqual([
        ['a', { red: '#ff0000' }],
        ['b', { red: '#ff0000', blue: '#0000ff' }],
        ['d', { red: '#ff0000' }],
        ['e', { red: '#ff0000' }],
      ]);
      expect([...snapshot.outOfService].map(([station, lines]) => [station, fromEntriesOf(lines)])).toEqual([['c', { blue: '#0000ff' }]]);
      expect([[...snapshot.plannedStations], [...snapshot.closingOnly], [...snapshot.interchanges]]).toEqual([['e'], ['d'], ['a', 'b', 'c']]);
    });

    test('puts a station gone for good where it stands, with the line that called there', () => {
      const snapshot = featuresOf({ gone: [{ station: stationId('d'), line: { id: lineId('red') } }] });
      expect(snapshot.goneStations.features.map(({ geometry, properties }) => [geometry.coordinates, properties])).toEqual([
        [facts.coordinateOf(stationId('d')), { id: 'd', line: 'red' }],
      ]);
    });

    test("says each station's status as the app's words say it, but none of a station closed with its stretch: the stretch's pill says it, once", () => {
      const snapshot = featuresOf({
        statuses: new Map([
          [stationId('b'), { kind: 'partly', away: [{ line: lineId('blue'), until: toTimestamp('1945-01-01') }] }],
          [stationId('c'), { kind: 'closed', until: toTimestamp('1945-01-01') }],
          [stationId('d'), { kind: 'gone', since: toTimestamp('1960-01-01') }],
        ]),
      });
      expect(fromEntriesOf(snapshot.statuses)).toEqual({ b: 'Blue away until 1945-01-01', d: 'gone since 1960-01-01' });
    });

    test("links each of the scene's transfers, no line's, and its stations as linked", () => {
      const snapshot = featuresOf({ transfers: [[stationId('a'), stationId('d')]] });
      expect(snapshot.transfers.features.map(({ geometry, properties }) => [geometry.coordinates, properties.line])).toEqual([
        [[facts.coordinateOf(stationId('a')), facts.coordinateOf(stationId('d'))], ''],
      ]);
      expect([...snapshot.linked]).toEqual(['a', 'd']);
    });

    test("makes the facts' scene at the player's moment its features, as a frame does: a spell's track paused, its pill, its badge and its station's words", () => {
      const at1942 = playbackOf(asCity(tinyNetwork()));
      standAt(at1942, at1942.facts.playheads.on(toTimestamp('1942-01-01')));
      const snapshot = snapshotOf(at1942);
      expect({
        paused: snapshot.paused.features.map(({ properties }) => properties.line),
        pills: snapshot.pills.features.map(({ properties }) => properties.label),
        badges: snapshot.interchangePauses.features.map(({ geometry }) => geometry.coordinates),
        statuses: fromEntriesOf(snapshot.statuses),
        interchanges: snapshot.interchanges.has(stationId('b')),
      }).toEqual({
        paused: ['blue'],
        pills: ['closed until 1945-01-01'],
        badges: [facts.coordinateOf(stationId('b'))],
        statuses: { b: 'Blue away until 1945-01-01' },
        interchanges: true,
      });
    });
  });
});
