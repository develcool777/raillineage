import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { SegmentTrack } from '@raillineage/engine/geometry.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { TrainRun } from '@raillineage/engine/trains.types';
import { asCity, lineId, stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { buildNetworkSnapshot } from '../../../src/layers/snapshot.utils';
import type { RenderState } from '../../../src/layers/style.types';
import { TRAIN_LENGTH_KM } from '../../../src/layers/trains.constants';
import { stretchOf, trainsAt, trainStretchOf } from '../../../src/layers/trains.utils';
import { UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import { PLAIN_TEXT } from '../../support/text.constants';

/** One km of straight track, A to B, as far along it at each point. */
const SEGMENT: Pick<SegmentTrack, 'coordinates' | 'distances'> = {
  coordinates: [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  distances: [0, 0.5, 1],
};

/** A run three km long. */
const RUN: TrainRun = { line: lineId('red'), mode: 'metro', ends: [stationId('a'), stationId('b')], legs: [], lengthKm: 3, stopsKm: [] };

describe('TrainUtils', () => {
  describe('trainStretchOf', () => {
    test('takes up track behind the way it heads', () => {
      expect(trainStretchOf({ run: RUN, km: 1, heading: 1 })).toEqual([1 - TRAIN_LENGTH_KM, 1]);
      expect(trainStretchOf({ run: RUN, km: 1, heading: -1 })).toEqual([1, 1 + TRAIN_LENGTH_KM]);
    });

    test('stands whole at either end of the run, never off it', () => {
      expect(trainStretchOf({ run: RUN, km: 0, heading: 1 })).toEqual([0, TRAIN_LENGTH_KM]);
      expect(trainStretchOf({ run: RUN, km: 3, heading: -1 })).toEqual([3 - TRAIN_LENGTH_KM, 3]);
    });
  });

  describe('stretchOf', () => {
    test('takes the track between two points along it, with the corners between', () => {
      expect(stretchOf(SEGMENT, 0.25, 0.75)).toEqual([
        [0.5, 0],
        [1, 0],
        [1.5, 0],
      ]);
    });
  });

  describe('trainsAt', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()));
    const moment = facts.playheads.on(Date.UTC(1935, 0, 1));
    const { cursor } = moment;
    const state: RenderState = {
      geometry: facts,
      scene: shown => facts.scene(shown),
      lineName: line => facts.line(line).name,
      cursor,
      base: UNTOUCHED_BASE,
      baseColor: line => facts.colorOf(line).dark,
    };
    const scene = facts.scene({ cursor, stepping: false });
    const snapshot = buildNetworkSnapshot(state, scene, PLAIN_TEXT);
    const places = facts.asOf(moment).trains().placesAt(3);

    test('draws each train on track of its line', () => {
      const trains = trainsAt(places, state, snapshot.sideBySide);
      expect(trains.length).toBeGreaterThanOrEqual(places.length);
      expect(trains.map(train => train.path.flat().length)).toEqual(trains.map(train => train.path.length * 2));
      expect(new Set(trains.map(train => train.group))).toEqual(new Set(places.map(({ run }) => scene.identities.get(run.line)?.id)));
    });

    test('says the line as drawn: one drawn as another is that line, as focus reads it', () => {
      const then = facts.playheads.on(Date.UTC(1985, 0, 1));
      const pinkAsRed = then.cursor;
      const stateThen: RenderState = { ...state, cursor: pinkAsRed };
      const placesThen = facts.asOf(then).trains().placesAt(3);
      expect(placesThen.map(({ run }) => run.line)).toContain('pink');
      const trains = trainsAt(placesThen, stateThen, facts.scene({ cursor: pinkAsRed, stepping: false }).sideBySide);
      expect(trains.map(train => train.group)).not.toContain('pink');
    });

    test('sits on its own line on shared track: as far across as the line is drawn', () => {
      const offsets = trainsAt(places, state, snapshot.sideBySide).map(train => train.slot);
      const drawn = new Set(snapshot.lines.features.map(line => line.properties.offset));
      expect(offsets.every(offset => drawn.has(offset))).toBe(true);
    });
  });
});
