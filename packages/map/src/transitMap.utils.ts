import type { NetworkFacts } from '@raillineage/engine/facts.service';
import { CameraPlan } from './planning/camera.service';
import type { CameraPose, CameraSetup } from './planning/camera.types';
import { fitOf } from './planning/mercator.utils';
import { Schedule } from './planning/schedule.service';
import { NO_COVER, WORLD_VIEW } from './transitMap.constants';
import type { PlaySeen } from './transitMap.types';

/**
 * How long a play of a network lasts, from where playing it starts (`Playheads.start`) to its end,
 * seconds at 1×, seen as asked: the map's own schedule, each change waiting for its camera's move
 * there, every move planned ahead by the map's own planner (`CameraPlan`) from where the camera opens,
 * as a clock playing the map through it plans them one by one (`Schedule.reach`). Its speed scales all
 * of it but the shortest moves (`MIN_MOVE_MS`, at any speed), so an app that plays a history in a
 * length of its own, at up to 1/0.7×, plays it at this over that length.
 *
 * @param facts - The network.
 * @param seen - How it is seen, in a frame of a size, from where its camera opens.
 * @returns The seconds.
 */
export const playSecondsOf = (facts: NetworkFacts, seen: PlaySeen): number => {
  const { size, opening, ...props } = seen;
  const setup: CameraSetup = { ...props, speed: 1, frame: { ...size, cover: NO_COVER } };
  const framed = opening.bounds && fitOf(opening.bounds, setup.frame, opening.padding, Infinity, 0);
  const camera: CameraPose = { ...(framed ?? WORLD_VIEW), bearing: 0, pitch: 0 };
  const plan = new CameraPlan(facts);
  const schedule = new Schedule(facts, setup.viewMode, step => plan.shoot(step, step.start, camera, setup));
  const from = schedule.timeOf(facts.playheads.start());
  return schedule.reach(from, Infinity) - from;
};
