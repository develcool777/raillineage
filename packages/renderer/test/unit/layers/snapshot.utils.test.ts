import { toTimestamp } from '@raillineage/core/date.utils';
import { byCodeUnits } from '@raillineage/core/text.utils';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import type { Network } from '@raillineage/schema/network.types';
import { lineId, planId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { buildNetworkSnapshot } from '../../../src/layers/snapshot.utils';
import { UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import { playbackOf, renderStateOf } from '../../support/playback.utils';

/**
 * The tiny network with green also on a branch from D to a station E of its own, suspended 1980 – 1985:
 * E is left with no line for the spell.
 *
 * @returns The network.
 */
const withGreenSpell = (): Network => {
  const network = tinyNetwork();
  network.stations[stationId('e')] = { name: 'E', coordinate: [0.0576, 51.5] };
  network.segments.push({
    stationA: stationId('d'),
    stationB: stationId('e'),
    lines: { [lineId('green')]: { open: '1970-01-01', suspended: [{ from: '1980-01-01', until: '1985-01-01' }] } },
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
      const snapshot = buildNetworkSnapshot(renderStateOf(playback));
      expect(snapshot.stations.size).toBe(4);
      expect(snapshot.sideBySide.get(1)).toEqual(['red', 'blue']);
    });

    test('leaves out what a step takes from the network: its track a ghost, and stations only it served marked as going', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1935-01-01')));
      const state = renderStateOf(playback);
      const blue = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('blue')));
      const red = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('red')));
      const lines = (leavesOut: typeof blue) =>
        buildNetworkSnapshot({ ...state, base: { ...UNTOUCHED_BASE, leavesOut } }).lines.features.map(feature => feature.properties.line);
      expect(new Set(lines(new Set()))).toEqual(new Set(['red', 'blue']));
      expect(new Set(lines(blue))).toEqual(new Set(['red']));
      const taken = buildNetworkSnapshot({ ...state, base: { ...UNTOUCHED_BASE, leavesOut: red } });
      expect(taken.ghosts.features.map(feature => feature.properties.line)).toEqual(expect.arrayContaining(['red']));
      // Pink, drawn as red, serves A too, and blue B: C and D are red's alone.
      expect([...taken.closingOnly].toSorted(byCodeUnits)).toEqual(['c', 'd']);
      expect(buildNetworkSnapshot(state).closingOnly.size).toBe(0);
    });

    test('moves the track on the map aside for a line a step is bringing, before it is open', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1925-01-01')));
      const state = renderStateOf(playback);
      const blue = new Set(playback.index.lineSegments.filter(lineSegment => lineSegment.line === lineId('blue')));
      expect(buildNetworkSnapshot(state).sideBySide.get(1)).toEqual(['red']);
      expect(buildNetworkSnapshot({ ...state, base: { ...UNTOUCHED_BASE, makesRoom: blue } }).sideBySide.get(1)).toEqual(['red', 'blue']);
    });

    test('tags each stretch of track with its line, so lines can be brought forward', () => {
      const playback = playbackOf(tinyNetwork());
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1935-01-01')));
      const snapshot = buildNetworkSnapshot(renderStateOf(playback));
      expect(new Set(snapshot.lines.features.map(feature => feature.properties.line))).toEqual(new Set(['red', 'blue']));
      expect(snapshot.transfers.features.every(feature => feature.properties.line === '')).toBe(true);
    });

    test("draws a plan's track as planned, and a station only it reaches", () => {
      const playback = playbackOf(tinyNetwork(), { plan: planId('extension') });
      playback.player.seek(playback.facts.playheads.end());
      const snapshot = buildNetworkSnapshot(renderStateOf(playback));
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
        return buildNetworkSnapshot(renderStateOf(playback));
      };
      expect(snapshotOn('1905-01-01').transfers.features).toHaveLength(0);
      const linked = snapshotOn('1915-01-01');
      expect(linked.transfers.features).toHaveLength(1);
      expect([...linked.linked].toSorted(byCodeUnits)).toEqual(['a', 'd']);
    });

    test('draws a suspended section as a ghost until its line is back there, and none once it has closed for good', () => {
      const playback = playbackOf(tinyNetwork());
      const ghostsOn = (date: string) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        return buildNetworkSnapshot(renderStateOf(playback)).ghosts.features.length;
      };
      expect(ghostsOn('1942-01-01')).toBe(1);
      expect(ghostsOn('1947-01-01')).toBe(0);
      expect(ghostsOn('1960-01-01')).toBe(0);
    });

    test('keeps a station no line calls at for a spell out of service, with the lines to call again, until one is back', () => {
      // Green runs on from D to E of its own from 1970, suspended there 1980 – 1985; red and pink stop calling at B 1915 – 1926.
      const network = withGreenSpell();
      const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
      const playback = playbackOf(network);
      const snapshotOn = (date: string) => {
        playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
        return buildNetworkSnapshot(renderStateOf(playback));
      };
      const stationSpell = snapshotOn('1920-01-01');
      // Pink is drawn as red then: one line.
      expect([stationSpell.outOfService, stationSpell.stations.has(stationId('b'))]).toEqual([new Map([['b', new Map([['red', '#ff0000']])]]), false]);
      const lineSpell = snapshotOn('1982-01-01');
      // D, which green runs through without calling, has nothing to come back to.
      expect([lineSpell.outOfService, lineSpell.ghosts.features.length]).toEqual([new Map([['e', new Map([['green', '#00aa00']])]]), 1]);
      expect(snapshotOn('1987-01-01').outOfService.size).toBe(0);
    });
  });
});
