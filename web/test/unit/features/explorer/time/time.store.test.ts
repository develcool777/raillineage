import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { YEAR_MS } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { openExplorer } from '@test/support/factories/explorer.utils';
import { standInMap } from '@test/support/factories/transitMap.utils';
import { useMapStore } from '~/features/explorer/map/map.store';
import { useNetworkStore } from '~/features/explorer/network.store';
import { END_OVERVIEW_MS } from '~/features/explorer/time/time.constants';
import { useTimeStore } from '~/features/explorer/time/time.store';

/**
 * The explorer opened on an address, with a stand-in map handed to it as the map arrives, playing on the
 * schedule of the explorer's props.
 *
 * @param query - The address's query.
 * @returns The time store, the network's facts, and the map: its commands, its schedule and its tiles.
 */
const withMap = (query: Record<string, string> = {}) => {
  const explorer = openExplorer(query);
  const standIn = standInMap(() => explorer.mapProps);
  useMapStore().ATTACH(standIn.map);
  return { timeStore: useTimeStore(), facts: required(useNetworkStore().facts ?? undefined, 'the network'), ...standIn };
};

/**
 * Frames for some real seconds, 60 a second, on from the last.
 *
 * @param timeStore - The time store.
 * @param seconds - How long.
 */
const playFor = (timeStore: ReturnType<typeof useTimeStore>, seconds: number): void => {
  const from = timeStore.frameAt ?? 0;
  for (let frame = 1; frame <= Math.round(seconds * 60); frame++) timeStore.FRAME(from + (frame * 1000) / 60);
};

/**
 * Where the clock stands, seconds into the schedule the map plays.
 *
 * @param played - The time store and the map.
 * @returns The seconds.
 */
const secondsOf = ({ timeStore, map }: ReturnType<typeof withMap>): number => map.schedule.timeOf(required(timeStore.clock ?? undefined, 'the clock').at);

describe('TimeStore', () => {
  test('sets playback as the address says, else as a page opens', () => {
    openExplorer({ speed: '4', minimap: 'off' });
    expect(useTimeStore().player).toEqual({ speed: 4, camera: 'follow', minimap: false });
    openExplorer();
    expect(useTimeStore().player).toEqual({ speed: 2, camera: 'follow', minimap: true });
  });

  test('stands where the address asks from the moment a page opens, paused, before the map is there', () => {
    openExplorer({ at: '1935-06-01' });
    const day = Date.UTC(1935, 5, 1);
    const facts = useNetworkStore().facts;
    expect(useTimeStore().clock).toMatchObject({ at: facts?.playheads.atMoment({ day }), playing: false, step: null });
    expect(useTimeStore().time?.moment).toEqual({ day });
    openExplorer();
    expect(useTimeStore().time).toMatchObject({ atRest: true, atToday: true });
  });

  test("stands on another network from the moment it is given it, paused, nothing of the last network's", () => {
    const { timeStore } = withMap();
    timeStore.SEEK(playheads => playheads.before(1));
    timeStore.PLAY();
    playFor(timeStore, 0.2);
    expect(timeStore.clock?.step).toBe(1);
    const day = Date.UTC(1935, 5, 1);
    timeStore.ARRIVE({ day });
    expect(timeStore.clock).toMatchObject({ at: useNetworkStore().facts?.playheads.atMoment({ day }), playing: false, step: null });
  });

  test('plays on by each frame at the speed set, through the schedule the map plays, and stands still paused', () => {
    const played = withMap({ speed: '4', at: '1905-01-01' });
    const { timeStore } = played;
    timeStore.PLAY();
    const from = secondsOf(played);
    timeStore.FRAME(1000);
    timeStore.FRAME(1020);
    expect(secondsOf(played)).toBeCloseTo(from + 0.08);
    timeStore.PAUSE();
    timeStore.FRAME(1040);
    expect(secondsOf(played)).toBeCloseTo(from + 0.08);
  });

  test("holds a change where its camera arrives until the map's tiles there are in", () => {
    const played = withMap();
    const { timeStore, map, tiles } = played;
    timeStore.SEEK(playheads => playheads.before(1));
    timeStore.PLAY();
    tiles.loaded = false;
    playFor(timeStore, 1);
    expect(map.schedule.pointAt(secondsOf(played)).step).toMatchObject({ index: 1, phase: 'pre' });
    tiles.loaded = true;
    playFor(timeStore, 0.5);
    expect(timeStore.time?.progress).toBeGreaterThan(0);
  });

  test('captions the change playing, its stations named, from when its camera sets off for it', () => {
    const { timeStore } = withMap();
    timeStore.SEEK(playheads => playheads.before(1));
    expect(timeStore.caption).toBeNull();
    timeStore.PLAY();
    playFor(timeStore, 0.1);
    expect(timeStore.time?.progress).toBe(0);
    expect(timeStore.caption).toEqual(useNetworkStore().changes[1]);
  });

  test('shows the player while the clock plays, and the timeline once it does not', () => {
    const { timeStore } = withMap();
    expect(timeStore.timeMode).toBe('timeline');
    timeStore.TOGGLE_PLAY();
    expect(timeStore.timeMode).toBe('playing');
    expect(timeStore.playerShown).toBe(true);
    timeStore.TOGGLE_PLAY();
    expect(timeStore.timeMode).toBe('timeline');
  });

  test('stands at the end once played to it, played out, the whole network back in view, and plays again from the start', () => {
    const { timeStore, facts, commands } = withMap();
    timeStore.SEEK(playheads => playheads.before(facts.changes().length - 1));
    timeStore.PLAY();
    for (let frame = 0; frame < 60 * 600 && !timeStore.playedOut; frame++) playFor(timeStore, 1 / 60);
    expect(timeStore.playedOut).toBe(true);
    expect(timeStore.clock).toMatchObject({ at: facts.playheads.end(), playing: false, step: null });
    expect(commands).toContainEqual({ name: 'fitNetwork', args: [END_OVERVIEW_MS] });
    timeStore.PLAY();
    expect(timeStore.playedOut).toBe(false);
    expect(timeStore.clock).toMatchObject({ at: facts.playheads.start(), playing: true });
  });

  test('steps a year on the timeline, a change in the player, and nothing in a network never built', () => {
    const { timeStore, facts } = withMap({ at: '1935-06-01' });
    const day = Date.UTC(1935, 5, 1);
    timeStore.STEP_TIME(1);
    expect(timeStore.clock?.at).toEqual(facts.playheads.on(day + YEAR_MS));
    timeStore.PICK({ day });
    timeStore.PLAY();
    const next = facts.playheads.on(day).cursor;
    timeStore.STEP_TIME(1);
    expect(timeStore.clock?.step).toBe(next);
    timeStore.STEP_TIME(-1);
    expect(timeStore.clock).toMatchObject({ at: facts.playheads.before(next - 1), playing: true });
    const planOnly = openExplorer({}, planOnlyNetwork());
    useMapStore().ATTACH(standInMap(() => planOnly.mapProps).map);
    const neverBuilt = useTimeStore();
    const before = neverBuilt.clock;
    neverBuilt.STEP_TIME(1);
    expect(neverBuilt.clock).toBe(before);
  });

  test('stands where the timeline is picked, a day or how far through the plan, playing on from there if it played', () => {
    const { timeStore } = withMap({ plan: 'extension' });
    timeStore.PICK({ day: Date.UTC(1935, 5, 1) });
    expect(timeStore.time?.moment).toEqual({ day: Date.UTC(1935, 5, 1) });
    timeStore.PLAY();
    timeStore.PICK({ day: null, partway: { done: 1, progress: 0.5 } });
    expect(timeStore.time?.moment).toEqual({ day: null, partway: { done: 1, progress: 0.5 } });
    expect(timeStore.clock?.playing).toBe(true);
  });

  test('shows a change picked in the list done; in the player, plays it again', () => {
    const { timeStore, facts } = withMap();
    timeStore.PICK_CHANGE(2);
    expect(timeStore.clock).toMatchObject({ at: facts.playheads.after(3), playing: false });
    timeStore.PLAY();
    timeStore.PICK_CHANGE(2);
    expect(timeStore.clock).toMatchObject({ at: facts.playheads.before(2), playing: true });
  });

  test('leaves the player for a place: paused there, the whole network back in view', () => {
    const { timeStore, facts, commands } = withMap({ at: '1905-01-01' });
    timeStore.PLAY();
    timeStore.LEAVE_TO('today');
    expect(timeStore.clock).toMatchObject({ at: facts.playheads.today(), playing: false });
    expect(commands.map(command => command.name)).toEqual(['fitNetwork']);
  });

  test('names where the history is as the address opened, and then as the clock stands', () => {
    const { timeStore } = withMap({ at: '1935-06-01' });
    expect(timeStore.linkedMoment).toEqual({ day: Date.UTC(1935, 5, 1) });
    timeStore.SHOW_YEAR(1905);
    expect(timeStore.linkedMoment).toEqual({ day: Date.UTC(1905, 11, 31) });
  });
});
