import type { LineSegment } from '@raillineage/engine/engine.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { Network, SegmentLine } from '@raillineage/parser/network.types';
import { lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { fromEntriesOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import { describe, expect, test } from 'vitest';
import { buildNetworkSnapshot } from '../../../src/layers/snapshot.utils';
import { UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import { playbackOf, renderStateOf } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/**
 * The tiny network with green also on a branch from D to a station E of its own, opening in 1970.
 *
 * @param dates - Green's dates there after it opens: a spell, or its closing.
 * @returns The network.
 */
const withGreenBranch = (dates: Omit<SegmentLine, 'open'>): Network => {
  const network = tinyNetwork();
  network.stations[stationId('e')] = { name: 'E', coordinate: [0.0576, 51.5] };
  network.segments.push({
    stationA: stationId('d'),
    stationB: stationId('e'),
    lines: { [lineId('green')]: { open: '1970-01-01', ...dates } },
    coordinates: [
      [0.0432, 51.5],
      [0.0576, 51.5],
    ],
  });
  return network;
};

describe('NetworkSnapshotUtils', () => {
  describe('buildNetworkSnapshot', () => {
    test('gathers what is on the map at a date, with shared track side by side', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1935-01-01')));
      const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      expect(snapshot.stations.size).toBe(4);
      expect(snapshot.sideBySide.get(1)).toEqual(['red', 'blue']);
    });

    test('leaves out what a step takes from the network, and stations only it served marked as going', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1935-01-01')));
      const state = renderStateOf(playback);
      const blue = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('blue')));
      const red = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('red')));
      const lines = (leavesOut: typeof blue) =>
        buildNetworkSnapshot({ ...state, base: { ...UNTOUCHED_BASE, leavesOut } }, PLAIN_TEXT).lines.features.map(feature => feature.properties.line);
      expect(new Set(lines(new Set()))).toEqual(new Set(['red', 'blue']));
      expect(new Set(lines(blue))).toEqual(new Set(['red']));
      const taken = buildNetworkSnapshot({ ...state, base: { ...UNTOUCHED_BASE, leavesOut: red } }, PLAIN_TEXT);
      // Pink, drawn as red, serves A too, and blue B: C and D are red's alone.
      expect([...taken.closingOnly].toSorted(byCodeUnits)).toEqual(['c', 'd']);
      expect(buildNetworkSnapshot(state, PLAIN_TEXT).closingOnly.size).toBe(0);
    });

    test('moves the track on the map aside for a line a step is bringing, before it is open', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1925-01-01')));
      const state = renderStateOf(playback);
      const blue = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('blue')));
      expect(buildNetworkSnapshot(state, PLAIN_TEXT).sideBySide.get(1)).toEqual(['red']);
      expect(buildNetworkSnapshot({ ...state, base: { ...UNTOUCHED_BASE, makesRoom: blue } }, PLAIN_TEXT).sideBySide.get(1)).toEqual(['red', 'blue']);
    });

    test('tags each stretch of track with its line, so lines can be brought forward', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1935-01-01')));
      const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      expect(new Set(snapshot.lines.features.map(feature => feature.properties.line))).toEqual(new Set(['red', 'blue']));
      expect(snapshot.transfers.features.every(feature => feature.properties.line === '')).toBe(true);
    });

    test("draws a plan's track as planned, and a station only it reaches", () => {
      const playback = playbackOf(tinyNetwork(), { plan: planId('extension') });
      playback.player.seek(playback.facts.playheads.end());
      const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      const extension = playback.index.segments.at(-1)!.coordinates;
      expect(snapshot.planned.features.map(feature => feature.geometry.coordinates)).toEqual([extension]);
      expect(snapshot.lines.features.map(feature => feature.geometry.coordinates)).not.toContainEqual(extension);
      // D is long closed on red, and F stands on built track: only E is a plan's alone.
      expect([...snapshot.plannedStations]).toEqual(['e']);
      expect(snapshot.stations.has(stationId('f'))).toBe(true);
    });

    test('links a transfer once both its stations are on the map, and draws both as interchanges', () => {
      const playback = playbackOf(tinyNetwork());
      const snapshotOn = (date: string) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        return buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      };
      expect(snapshotOn('1905-01-01').transfers.features).toHaveLength(0);
      const linked = snapshotOn('1915-01-01');
      expect(linked.transfers.features).toHaveLength(1);
      expect([...linked.linked].toSorted(byCodeUnits)).toEqual(['a', 'd']);
    });

    test('draws a section away for a spell faded in its place, its line keeping its side, with its marks, until its line is back there', () => {
      const playback = playbackOf(tinyNetwork());
      const blueTrack = playback.index.lineSegments.find(lineSegment => lineSegment.line === 'blue' && lineSegment.next !== null)!.segment;
      const drawnOn = (date: string) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
        return {
          paused: snapshot.paused.features.map(feature => feature.properties.line),
          gone: snapshot.gone.features.length,
          badges: snapshot.interchangePauses.features.map(({ properties }) => [properties.line, properties.stepping]),
          pills: snapshot.pills.features.map(({ properties }) => properties.label),
          sides: snapshot.sideBySide.get(blueTrack.index),
        };
      };
      expect(drawnOn('1942-01-01')).toEqual({
        paused: ['blue'],
        gone: 0,
        // Beside B, where red still calls; and its pill, saying it once.
        badges: [['blue', false]],
        pills: ['closed until 1945-01-01'],
        sides: ['red', 'blue'],
      });
      expect(drawnOn('1947-01-01')).toMatchObject({ paused: [], gone: 0, badges: [], pills: [] });
      expect(drawnOn('1960-01-01')).toMatchObject({ paused: [], gone: 0, badges: [], pills: [] });
    });

    test('sets a pause badge beside a station some of whose lines are away, towards their track, and draws it as an interchange still', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1942-01-01')));
      const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      // Blue is away from B, red calls: its badge is set off east, where its track to C runs.
      expect(snapshot.interchangePauses.features.map(({ geometry, properties }) => [geometry.coordinates, properties.offset[0] > 0])).toEqual([
        [playback.index.coordOf(stationId('b')), true],
      ]);
      expect([...snapshot.partlyServed]).toEqual(['b']);
      expect(snapshot.statuses.get(stationId('b'))).toBe('Blue away until 1945-01-01');
    });

    test("draws track the step playing takes for a spell paused, its marks and its stations' words the step's, and none it closes for good where a line runs on", () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1939-01-01')));
      const onBC = playback.index.lineSegments.filter(lineSegment => lineSegment.segment.stationA === 'b' && lineSegment.segment.stationB === 'c');
      const blue = new Set(onBC.filter(lineSegment => lineSegment.line === 'blue' && lineSegment.next !== null));
      const red = new Set(onBC.filter(lineSegment => lineSegment.line === 'red'));
      const taking = (track: Set<LineSegment>, pausing: Set<LineSegment>) =>
        buildNetworkSnapshot({ ...renderStateOf(playback), base: { ...UNTOUCHED_BASE, leavesOut: track, pausing } }, PLAIN_TEXT);
      const suspended = taking(blue, blue);
      expect([
        suspended.paused.features.length,
        suspended.gone.features.length,
        suspended.pills.features.every(feature => feature.properties.stepping),
      ]).toEqual([1, 0, true]);
      // B says it, and has its badge, the step's, as the track is drawn paused: red still calls there.
      expect([suspended.statuses.get(stationId('b')), suspended.interchangePauses.features.map(feature => feature.properties.stepping)]).toEqual([
        'Blue away until 1945-01-01',
        [true],
      ]);
      expect(buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT).interchangePauses.features).toEqual([]);
      const closed = taking(red, new Set());
      // Blue runs on over B – C: nothing grey under it.
      expect([closed.paused.features.length, closed.gone.features.length]).toEqual([0, 0]);
    });

    test('says what each station it names is, where it is not simply served: partly closed, or gone', () => {
      const playback = playbackOf(withGreenBranch({ close: '1980-01-01' }));
      const statusesOn = (date: string) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        return fromEntriesOf(buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT).statuses);
      };
      expect(statusesOn('1942-01-01')).toEqual({ b: 'Blue away until 1945-01-01' });
      expect(statusesOn('1935-01-01')).toEqual({});
      expect(statusesOn('1985-01-01')).toEqual({ e: 'gone since 1980-01-01' });
    });

    test("says nothing under a station closed with its stretch: the stretch's pill says it, once", () => {
      const playback = playbackOf(withGreenBranch({ suspended: [{ from: '1975-01-01', until: '1978-01-01' }] }));
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1976-01-01')));
      const snapshot = buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      // E, green's alone, is closed with it.
      expect(fromEntriesOf(snapshot.statuses)).toEqual({});
      expect(snapshot.pills.features.map(feature => feature.properties.label)).toEqual(['closed until 1978-01-01']);
    });

    test('draws track gone for good grey as its closure takes it and after, with the stations its line called at and none does now', () => {
      const playback = playbackOf(withGreenBranch({ close: '1980-01-01' }));
      const branch = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('green') && lineSegment.closes !== null));
      const goneOn = (date: string, leavesOut = new Set<LineSegment>()) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        const snapshot = buildNetworkSnapshot({ ...renderStateOf(playback), base: { ...UNTOUCHED_BASE, leavesOut } }, PLAIN_TEXT);
        return [snapshot.gone.features.map(feature => feature.properties.line), snapshot.goneStations.features.map(feature => feature.geometry.coordinates)];
      };
      const gone = [['green'], [[0.0576, 51.5]]];
      expect(goneOn('1975-01-01')).toEqual([[], []]);
      expect(goneOn('1975-01-01', branch)).toEqual(gone);
      expect(goneOn('1985-01-01')).toEqual(gone);
    });

    test('keeps a station no line calls at for a spell out of service, with the lines to call again, until one is back', () => {
      // Green runs on from D to E of its own from 1970, suspended there 1980 – 1985; red and pink stop calling at B 1915 – 1926.
      const network = withGreenBranch({ suspended: [{ from: '1980-01-01', until: '1985-01-01' }] });
      const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
      const playback = playbackOf(network);
      const snapshotOn = (date: string) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        return buildNetworkSnapshot(renderStateOf(playback), PLAIN_TEXT);
      };
      const stationSpell = snapshotOn('1920-01-01');
      // Pink is drawn as red then: one line.
      expect([stationSpell.outOfService, stationSpell.stations.has(stationId('b'))]).toEqual([new Map([['b', new Map([['red', '#ff0000']])]]), false]);
      const lineSpell = snapshotOn('1982-01-01');
      // D, which green runs through without calling, has nothing to come back to.
      expect([lineSpell.outOfService, lineSpell.paused.features.length]).toEqual([new Map([['e', new Map([['green', '#00aa00']])]]), 1]);
      expect(snapshotOn('1987-01-01').outOfService.size).toBe(0);
    });
  });
});
