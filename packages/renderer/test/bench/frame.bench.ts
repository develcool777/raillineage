import { readNetwork, storedCities } from '@raillineage/parser/stored.utils';
import { keysOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import { benchAgainstLastRun } from '@raillineage/utils/testing/bench';
import { describe, expect, test } from 'vitest';
import { networkNow, playbackOf, snapshotOf, trainsOf } from '../support/playback.utils';

/** The largest network kept, by its stations: where a slow way of drawing a frame shows first. */
const LARGEST = required(
  storedCities()
    .map(readNetwork)
    .toSorted((first, second) => keysOf(second.stations).length - keysOf(first.stations).length)[0],
  'a city kept',
);

// Each checks once that the work does its job, so a slip (nothing drawn) cannot pass for speed, then
// times it against its last run.
describe('The largest city kept', () => {
  test('moves its trains: what a frame gives the map to draw, every frame while they run', async ({ bench }) => {
    const playback = playbackOf(LARGEST);
    const snapshot = snapshotOf(playback);
    const service = networkNow(playback).trains();
    expect(trainsOf(playback, snapshot, service, 60).length).toBeGreaterThan(0);
    await benchAgainstLastRun(bench, 'Largest city trains', () => {
      trainsOf(playback, snapshot, service, 60);
    });
  });

  test("draws the map today: the facts' scene made the features a frame shows, the scene itself timed in the engine's city benchmarks", async ({ bench }) => {
    const playback = playbackOf(LARGEST);
    expect(snapshotOf(playback).stations.size).toBeGreaterThan(0);
    await benchAgainstLastRun(bench, 'Largest city frame', () => {
      snapshotOf(playback);
    });
  });
});
