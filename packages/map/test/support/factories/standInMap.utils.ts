import type { NetworkFacts } from '@raillineage/engine/facts.service';
import { required } from '@raillineage/utils/required.utils';
import { TransitMap } from '../../../src/transitMap.service';
import type { MapProps, PlaySchedule, TransitMapListeners, TransitMapOptions, ViewMode } from '../../../src/transitMap.types';
import { scheduleOf } from '../schedule.utils';
import { fakeMap } from './fakeMap.utils';

/** A command a stand-in map was given: its name and what it was given. */
export type MapCommand = { name: string; args: unknown[] };

/** The props a stand-in map plays by: the network it draws and how it is seen, flat unless said. */
type PlayedProps = Pick<MapProps, 'facts'> & Partial<Pick<MapProps, 'viewMode'>>;

/** What the stores call on the map: its commands, and `update`, where a store gives it props itself. */
const COMMANDS = ['update', 'zoomIn', 'zoomOut', 'fitNetwork', 'closeUp'] as const;

/**
 * A stand-in for the map, as an app's stores use it, for their tests (`@raillineage/map/testing/standInMap`):
 * it owes one credit, and records each command it is given, in order, doing nothing else; its schedule is the
 * map's own for the props it is to have (one a network and a view, as the map keeps one), and its tiles are in
 * until a test says not.
 *
 * @param props - The props it is to have, as the store gives them; none for a map no clock plays.
 * @returns The map, the commands it has been given, and whether its tiles are in.
 */
export const standInMap = (props?: () => PlayedProps | null): { map: TransitMap; commands: MapCommand[]; tiles: { loaded: boolean } } => {
  const commands: MapCommand[] = [];
  const tiles = { loaded: true };
  const schedules = new WeakMap<NetworkFacts, Partial<Record<ViewMode, PlaySchedule>>>();
  const record = Object.fromEntries(
    COMMANDS.map(name => [
      name,
      (...args: unknown[]) => {
        commands.push({ name, args });
      },
    ]),
  );
  const scheduleNow = (): PlaySchedule => {
    const { facts, viewMode = '2d' } = required(props?.() ?? undefined, 'the props the map plays by');
    const seen = schedules.get(facts) ?? {};
    const schedule = seen[viewMode] ?? scheduleOf(facts, viewMode);
    schedules.set(facts, { ...seen, [viewMode]: schedule });
    return schedule;
  };
  const map = Object.defineProperties(
    { ...record, credits: [{ text: 'Tiles' }] },
    { schedule: { get: scheduleNow }, tilesLoaded: { get: () => tiles.loaded } },
  );
  return { map: map as unknown as TransitMap, commands, tiles };
};

/**
 * `TransitMap` on its stand-in for MapLibre, as a store drives it: its frames stepped by hand.
 *
 * @param props - What it is made with.
 * @param on - Its listeners.
 * @returns The map, a frame stepper, and what makes it ready: its style loaded, a frame run.
 */
export const mapOnStandIn = (props: TransitMapOptions['props'], on: TransitMapListeners): { map: TransitMap; frame: () => void; ready: () => void } => {
  const stand = fakeMap();
  const pending: ((now: number) => void)[] = [];
  const map = new TransitMap({
    container: {} as HTMLElement,
    props,
    on,
    createMap: () => stand.map,
    scheduler: {
      request: next => {
        pending.push(next);
        return pending.length;
      },
      cancel: () => (pending.length = 0),
    },
  });
  let now = 0;
  const frame = () => {
    now += 16;
    pending.shift()?.(now);
  };
  const ready = () => {
    stand.fire('style.load');
    frame();
  };
  return { map, frame, ready };
};
