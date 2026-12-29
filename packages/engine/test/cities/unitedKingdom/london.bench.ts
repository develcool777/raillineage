import { readBoundary, storedCity } from '@raillineage/parser/stored.utils';
import { stationId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { benchAgainstLastRun } from '@raillineage/utils/testing/bench';
import { describe, expect, test } from 'vitest';
import { CityEngine } from '../../../src/facts/city.service';
import { NetworkFacts } from '../../../src/facts/facts.service';
import { sceneAt } from '../../../src/facts/scene.utils';
import { cityNetwork } from '../../support/cities.utils';
import { factsOf } from '../../support/facts.utils';

/** London: the largest network, where a slow way of working something out shows first. */
const LONDON = cityNetwork('london');

/** Its outline, which its coverage is measured within. */
const OUTLINE = required(readBoundary(storedCity('london')) ?? undefined, "London's outline");

// Each checks once that the work does its job, so a slip (a station that is not there) cannot pass for
// speed, then times it against its last run.
describe('London', () => {
  test('opens: its facts made, the index, the timeline and its playheads', async ({ bench }) => {
    expect(NetworkFacts.create(LONDON).today().stats().stations).toBeGreaterThan(400);
    await benchAgainstLastRun(bench, 'London opens', () => {
      // A copy each time, as a visitor's page reads the city afresh: a city's engine is made once, and kept while it is.
      NetworkFacts.create({ ...LONDON });
    });
  });

  test('finds the ways between two stations far apart', async ({ bench }) => {
    const today = NetworkFacts.create(LONDON).today();
    expect(today.routes(stationId('heathrow-terminal-5'), stationId('epping')).length).toBeGreaterThan(0);
    await benchAgainstLastRun(bench, 'London route', () => {
      today.routes(stationId('heathrow-terminal-5'), stationId('epping'));
    });
  });

  test('finds where a station reaches', async ({ bench }) => {
    const today = NetworkFacts.create(LONDON).today();
    expect(today.reach(stationId('bank'))?.stations.length).toBeGreaterThan(100);
    await benchAgainstLastRun(bench, 'London reach', () => {
      today.reach(stationId('bank'));
    });
  });

  test('measures how its coverage grew, year by year', async ({ bench }) => {
    expect(NetworkFacts.create(LONDON).coverage(OUTLINE).history(800).length).toBeGreaterThan(100);
    await benchAgainstLastRun(bench, 'London coverage history', () => {
      // Made again each time: a city's facts keep the coverage they measured.
      NetworkFacts.create(LONDON).coverage(OUTLINE).history(800);
    });
  });

  test('works out the scene today, what the map draws: once each time the cursor moves', async ({ bench }) => {
    const facts = factsOf(LONDON);
    const { index, timeline } = CityEngine.for(LONDON).engine(facts.hidden, null);
    const moment = { cursor: facts.playheads.today().cursor, stepping: false };
    expect(sceneAt(index, timeline, moment).stations.size).toBeGreaterThan(400);
    await benchAgainstLastRun(bench, 'London scene', () => {
      // Worked out each time, not asked of the facts, which keep the last few they gave.
      sceneAt(index, timeline, moment);
    });
  });

  test('works out the trains it runs: once each time the date changes', async ({ bench }) => {
    const facts = factsOf(LONDON);
    const today = facts.playheads.today();
    expect(facts.asOf(today).trains().fleet).toBeGreaterThan(40);
    await benchAgainstLastRun(bench, 'London train service', () => {
      facts.asOf(today).trains();
    });
  });
});
