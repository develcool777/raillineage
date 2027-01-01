import { hiddenNetwork } from '@raillineage/engine/testing/hiddenNetwork';
import { lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { openExplorer } from '@test/support/factories/explorer.utils';
import { standInMap } from '@test/support/factories/transitMap.utils';
import type { PanelView } from '~/features/explorer/explorer.types';
import { useLayoutStore } from '~/features/explorer/layout.store';
import { useMapStore } from '~/features/explorer/map/map.store';
import { useNetworkStore } from '~/features/explorer/network.store';
import { useTimeStore } from '~/features/explorer/time/time.store';
import { useToolsStore } from '~/features/explorer/tools.store';

const line = (id: string): PanelView => ({ kind: 'line', id: lineId(id) });
const station = (id: string): PanelView => ({ kind: 'station', id: stationId(id) });

describe('ExplorerStore', () => {
  test('opens on what the address says, leaving out a line or station the network has not', () => {
    const explorer = openExplorer({ tab: 'stations', line: 'red', station: 'nowhere', names: 'off', view: '3d' });
    expect(explorer.section).toBe('stations');
    expect(explorer.views).toEqual([line('red')]);
    expect(explorer.stationNames).toBe(false);
    expect(explorer.viewMode).toBe('3d');
  });

  test('runs no trains until asked, keeps them in the address, and takes them off the map while history plays', () => {
    const explorer = openExplorer();
    expect(explorer.mapProps?.trains).toBe(false);
    explorer.SET_TRAINS(true);
    expect(explorer.mapProps?.trains).toBe(true);
    expect(explorer.address.trains).toBe('on');
    useMapStore().ATTACH(standInMap(() => explorer.mapProps).map);
    useTimeStore().PLAY();
    expect(explorer.mapProps?.trains).toBe(false);
    expect(explorer.trains).toBe(true);
    expect(openExplorer({ trains: 'on' }).trains).toBe(true);
  });

  test('opens on Plans with a plan, on Lines without, and leaves the section it opens on out of the address', () => {
    expect(openExplorer({ plan: 'extension' }).section).toBe('plans');
    const explorer = openExplorer();
    expect(explorer.section).toBe('lines');
    expect(explorer.address.tab).toBeUndefined();
    explorer.OPEN_SECTION('stations');
    expect(explorer.address.tab).toBe('stations');
  });

  test('keeps the tab of a section left open as another plan changes the one a page opens on', () => {
    const onPlan = openExplorer({ plan: 'extension' });
    expect(onPlan.address.tab).toBeUndefined();
    onPlan.SHOW_PLAN(undefined);
    expect(onPlan.section).toBe('plans');
    expect(onPlan.address.tab).toBe('plans');
    const built = openExplorer({ tab: 'plans' });
    expect(built.address.tab).toBe('plans');
    built.SHOW_PLAN(planId('extension'));
    expect(built.address.tab).toBeUndefined();
    expect(built.address.plan).toBe('extension');
  });

  test('keeps by its id a station a link names on a line hidden at first, drawn once the line shows, and drops one the city has not', () => {
    const explorer = openExplorer({ route: 'a,x', reach: 'x' }, hiddenNetwork());
    const tools = useToolsStore();
    expect(tools.routeEnds).toEqual({ from: 'a', to: 'x' });
    expect(tools.routeEndsShown).toEqual({ from: 'a', to: null });
    expect(tools.reachFromShown).toBeNull();
    expect(explorer.address).toMatchObject({ route: 'a,x', reach: 'x' });
    explorer.SHOW_LINES([lineId('grey')], true);
    expect(tools.routeEndsShown).toEqual({ from: 'a', to: 'x' });
    expect(tools.reachFromShown).toBe('x');

    openExplorer({ route: 'a,nowhere' }, hiddenNetwork());
    expect(useToolsStore().routeEnds).toEqual({ from: 'a', to: null });
  });

  test('opens on what a network hides at first, its counts and the map without it', () => {
    const explorer = openExplorer({}, hiddenNetwork());
    expect(useNetworkStore().hidden).toEqual(['grey']);
    expect(explorer.mapProps?.facts.hidden).toEqual(['grey']);
  });

  test('writes in the address what a link needs, from every store, and nothing that is as a page opens', () => {
    const explorer = openExplorer({ route: 'a,c', walk: '400', speed: '4' });
    explorer.PICK_STATION(stationId('b'));
    expect(explorer.address).toEqual({ station: 'b', route: 'a,c', walk: '400', speed: '4' });
    expect(openExplorer().address).toEqual({});
  });

  test("picks a station clicked on the map as the route's end with Route in sight, else opens it", () => {
    const explorer = openExplorer({ tab: 'route' });
    explorer.CLICK_STATION(stationId('a'));
    expect(useToolsStore().routeEnds.from).toBe('a');
    expect(explorer.views).toEqual([]);
    explorer.OPEN_SECTION('lines');
    explorer.CLICK_STATION(stationId('a'));
    expect(explorer.views).toEqual([station('a')]);
    explorer.CLICK_STATION(null);
    expect(explorer.views).toEqual([]);
  });

  /**
   * The network shown.
   *
   * @returns Its facts.
   */
  const shownFacts = () => required(useNetworkStore().facts ?? undefined, 'the facts');

  test('opens on the moment the address names, and gives the map that time to draw', () => {
    const explorer = openExplorer({ at: '1935-06-01' });
    const day = shownFacts().playheads.on(Date.UTC(1935, 5, 1));
    expect(useTimeStore().time).toMatchObject({ ...day, atRest: false });
    expect(explorer.mapProps?.time).toEqual(day);
  });

  test('shows another plan with it built, and the network as built at today, the map given each with its time', () => {
    const explorer = openExplorer();
    explorer.SHOW_PLAN(planId('extension'));
    expect(useTimeStore().time).toMatchObject({ ...shownFacts().playheads.end(), atRest: true, inPlan: true });
    expect(explorer.mapProps).toMatchObject({ facts: shownFacts(), time: shownFacts().playheads.end() });
    explorer.SHOW_PLAN(undefined);
    expect(useTimeStore().time).toMatchObject({ ...shownFacts().playheads.today(), atToday: true });
    expect(explorer.mapProps).toMatchObject({ facts: shownFacts(), time: shownFacts().playheads.today() });
  });

  test('hides a line on the day shown, closing its view, and shows it again on that day', () => {
    const explorer = openExplorer({ line: 'blue', at: '1935-01-01' });
    const day = Date.UTC(1935, 0, 1);
    explorer.SHOW_LINES([lineId('blue')], false);
    expect(useNetworkStore().hidden).toEqual(['blue']);
    // The line hidden is gone from what is open.
    expect(explorer.views).toEqual([]);
    expect(useTimeStore().time).toMatchObject(shownFacts().playheads.on(day));
    explorer.SHOW_LINES([lineId('blue')], true);
    expect(useTimeStore().time).toMatchObject(shownFacts().playheads.on(day));
  });

  test('keeps a plan built as a line is hidden and shown: where the map rests stays its rest', () => {
    const explorer = openExplorer({ plan: 'extension' });
    explorer.SHOW_LINES([lineId('green')], false);
    explorer.SHOW_LINES([lineId('green')], true);
    expect(useTimeStore().time).toMatchObject({ ...shownFacts().playheads.end(), atRest: true });
  });

  test('sees the map in 3D in the middle of a change: the clock as far through it as it had got', () => {
    const explorer = openExplorer();
    const { map } = standInMap(() => explorer.mapProps);
    useMapStore().ATTACH(map);
    const timeStore = useTimeStore();
    const secondsNow = () => map.schedule.timeOf(required(timeStore.clock ?? undefined, 'the clock').at);
    timeStore.SEEK(playheads => playheads.after(1, 0.5));
    timeStore.PLAY();
    timeStore.FRAME(0);
    timeStore.FRAME(16);
    const flat = { seconds: secondsNow(), step: map.schedule.pointAt(secondsNow()).step };
    expect(flat.step).toMatchObject({ index: 1, phase: 'draw' });
    explorer.SET_VIEW_MODE('3d');
    expect(explorer.mapProps?.viewMode).toBe('3d');
    // Drawn more slowly up close: further into the play, as far through the change.
    expect(secondsNow()).toBeGreaterThan(flat.seconds);
    const tilted = map.schedule.pointAt(secondsNow()).step;
    expect(tilted).toMatchObject({ index: 1, phase: 'draw' });
    expect(tilted?.progress).toBeCloseTo(flat.step?.progress ?? NaN);
  });

  test("wants the city's outline once Coverage is open, as the page opens or later", () => {
    openExplorer();
    expect(useToolsStore().boundaryState).toBe('idle');
    openExplorer({ tab: 'coverage' });
    expect(useToolsStore().boundaryState).toBe('loading');
    const explorer = openExplorer();
    explorer.PICK_SECTION('coverage');
    expect(useToolsStore().boundaryState).toBe('loading');
  });

  test("folds the panel with the open section's own icon beside the map; on a phone it opens it", () => {
    const explorer = openExplorer();
    explorer.PICK_SECTION('lines');
    expect(explorer.panelOpen).toBe(false);
    useLayoutStore().SET_SCREEN({ phone: true, tabLabels: false });
    explorer.PICK_SECTION('lines');
    expect(useLayoutStore().sheet).toBe('half');
  });

  test('opens one dialog at a time, closing only its own', () => {
    const explorer = openExplorer();
    explorer.OPEN_DIALOG('search');
    explorer.OPEN_DIALOG('help');
    expect(explorer.dialog).toBe('help');
    explorer.CLOSE_DIALOG('search');
    expect(explorer.dialog).toBe('help');
    explorer.CLOSE_DIALOG('help');
    expect(explorer.dialog).toBeNull();
    explorer.OPEN_DIALOG('help');
    explorer.SET_MAP_ONLY(true);
    expect(explorer.dialog).toBeNull();
  });
});
