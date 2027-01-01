import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { StepPlanner } from '../../src/planning/camera.types';
import { Schedule } from '../../src/planning/schedule.service';
import type { PlaySchedule, ViewMode } from '../../src/transitMap.types';
import { asScheduled } from './playback.utils';

/**
 * A network's play as a map schedules it (`TransitMap.schedule`), without a map: what an app's clock
 * plays the map through, for its tests (`@raillineage/map/testing/schedule`).
 *
 * @param facts - The network.
 * @param view - How the map is seen: flat unless told.
 * @param planner - What plans each change's camera as the play gets to its start: one taking as long as the schedule first has it, unless told (`asScheduled`).
 * @returns The schedule.
 */
export const scheduleOf = (facts: NetworkFacts, view: ViewMode = '2d', planner: StepPlanner = asScheduled): PlaySchedule => new Schedule(facts, view, planner);
