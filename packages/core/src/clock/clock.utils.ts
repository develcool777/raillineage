import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { Playhead } from '@raillineage/engine/facts.types';
import type { PlaySchedule, ViewMode } from '@raillineage/map/transitMap.types';
import { dayOf } from '@raillineage/utils/date.utils';
import { MAX_FRAME_SECONDS, MAX_TILE_WAIT_SECONDS } from './clock.constants';
import type { ClockFrame, ClockMove, PlayClock, TileWait, TimeState } from './clock.types';

/**
 * Whether a plan's change plays or has where a clock stands (`Playheads.inPlan`): a change playing
 * counts from its camera's beat on, as if drawn, which its playhead does not tell (none of it is yet).
 *
 * @param facts - The network.
 * @param playhead - Where the clock stands.
 * @param step - The change playing, or `null`.
 * @returns True in a plan.
 */
const inPlanAt = (facts: NetworkFacts, playhead: Playhead, step: number | null): boolean =>
  facts.playheads.inPlan(step === null ? playhead : { ...playhead, progress: 1 });

/**
 * Says where a clock stands: what it said before, while that says the same (the same day, the same
 * changes done, as far through the next to its hundredth, `Playheads.hundredths`, in a plan or not), so
 * what reads it is worked out again only once there is something new.
 *
 * @param facts - The network.
 * @param playhead - Where it stands.
 * @param inPlan - Whether a plan's change plays there or has (`inPlanAt`).
 * @param before - What it said before, on the same network; `null` for nothing.
 * @returns The time state.
 */
const timeStateOf = (facts: NetworkFacts, playhead: Playhead, inPlan: boolean, before: TimeState | null): TimeState => {
  const { playheads } = facts;
  const same =
    before !== null &&
    before.cursor === playhead.cursor &&
    before.inPlan === inPlan &&
    dayOf(before.time) === dayOf(playhead.time) &&
    playheads.hundredths(before.progress) === playheads.hundredths(playhead.progress);
  if (same) return before;
  return {
    ...playhead,
    atToday: playheads.isToday(playhead),
    atRest: playheads.isRest(playhead),
    inPlan,
    moment: playheads.moment(playhead),
    stats: facts.asOf(playhead).stats(),
  };
};

/**
 * A clock standing at a playhead of a network, as a jump in time puts it there: a page opening, a seek,
 * a change picked, another network. A change drawn in part plays there; none has waited for the tiles.
 *
 * @param facts - The network.
 * @param playhead - Where, held to its history (`Playheads.hold`).
 * @param playing - Whether it plays on from there.
 * @param before - Where a clock on the same network stood before, kept while it says the same; `null` for none.
 * @returns The clock.
 */
export const clockAt = (facts: NetworkFacts, playhead: Playhead, playing = false, before: TimeState | null = null): PlayClock => {
  const held = facts.playheads.hold(playhead);
  const step = held.progress > 0 ? held.cursor : null;
  return { at: held, playing, time: timeStateOf(facts, held, inPlanAt(facts, held, step), before), step, waited: null };
};

/**
 * A clock standing at a time on a schedule of the map's, as a clock playing on through it is moved
 * there: the change playing there named, from its camera's beat on, and what the clock said before kept
 * while it says the same, as it plays or not and as long as it had held a change for the tiles; at the
 * end, or past it, stood there afresh, paused, as every play ends, whatever way the map is seen
 * (`Playheads.end`).
 *
 * @param facts - The network.
 * @param schedule - The schedule: the map's (`TransitMap.schedule`), or a film's play's (`Film.scheduleAt`).
 * @param seconds - Seconds at 1× into it.
 * @param before - The clock on the same network before; `null` for none, paused.
 * @returns The clock.
 */
export const clockOn = (facts: NetworkFacts, schedule: PlaySchedule, seconds: number, before: PlayClock | null): PlayClock => {
  if (seconds >= schedule.length) return clockAt(facts, facts.playheads.end());
  const step = schedule.pointAt(seconds).step?.index ?? null;
  const playhead = schedule.playheadAt(seconds);
  const time = timeStateOf(facts, playhead, inPlanAt(facts, playhead, step), before?.time ?? null);
  return { at: seconds, playing: before?.playing ?? false, time, step, waited: before?.waited ?? null };
};

/**
 * A clock moved to a time on the map's schedule (`clockOn`), and ended if it played there to the end.
 *
 * @param facts - The network.
 * @param clock - The clock.
 * @param schedule - The map's schedule.
 * @param to - Seconds at 1× into it.
 * @returns The clock moved, and whether its play ended.
 */
const movedTo = (facts: NetworkFacts, clock: PlayClock, schedule: PlaySchedule, to: number): ClockMove => ({
  clock: clockOn(facts, schedule, to, clock),
  ended: to >= schedule.length && clock.playing,
});

/**
 * How long a clock will have held the change playing for the map's tiles, this frame with it, if it
 * holds it now: as the frame would take it past its camera's beat, where the camera got to is not all
 * loaded yet, and it has held it less than `MAX_TILE_WAIT_SECONDS`, so its line grows over the streets,
 * not over a blank that fills in as it goes.
 *
 * @param clock - The clock, playing.
 * @param schedule - The map's schedule.
 * @param from - Where it stands, seconds at 1× into the schedule.
 * @param real - The frame's real seconds.
 * @param frame - The frame.
 * @returns How long it will have held the change; `null` where it plays on.
 */
const tileWaitOf = (clock: PlayClock, schedule: PlaySchedule, from: number, real: number, frame: ClockFrame): TileWait | null => {
  if (frame.tilesLoaded !== false) return null;
  const { step } = schedule.pointAt(from);
  const next = schedule.pointAt(from + real * frame.speed).step;
  if (step?.phase !== 'pre' || (next?.index === step.index && next.phase === 'pre')) return null;
  const waited = clock.waited?.change === step.index ? clock.waited.seconds : 0;
  return waited < MAX_TILE_WAIT_SECONDS ? { change: step.index, seconds: waited + real } : null;
};

/**
 * A frame of a clock: playing, on by the frame's real seconds (`MAX_FRAME_SECONDS` at most) at its
 * speed, through the map's schedule, each change's camera planned as it gets to its start
 * (`Schedule.reach`), unless it holds a change for the map's tiles (`ClockFrame.tilesLoaded`); paused,
 * where it is.
 *
 * @param facts - The network.
 * @param clock - The clock.
 * @param schedule - The map's schedule (`TransitMap.schedule`).
 * @param frame - The frame.
 * @returns The clock moved on, and whether its play ended this frame.
 */
export const clockMoved = (facts: NetworkFacts, clock: PlayClock, schedule: PlaySchedule, frame: ClockFrame): ClockMove => {
  const real = Math.min(frame.seconds, MAX_FRAME_SECONDS);
  if (!clock.playing || real <= 0) return { clock, ended: false };
  const from = schedule.timeOf(clock.at);
  const waited = tileWaitOf(clock, schedule, from, real, frame);
  if (waited) return { clock: { ...clock, waited }, ended: false };
  return movedTo(facts, clock, schedule, schedule.reach(from, from + real * frame.speed));
};

/**
 * Plays a clock on from where it stands; from the start (`Playheads.start`) once it is at the end.
 *
 * @param facts - The network.
 * @param clock - The clock.
 * @param schedule - The map's schedule.
 * @returns The clock, playing.
 */
export const clockPlayed = (facts: NetworkFacts, clock: PlayClock, schedule: PlaySchedule): PlayClock =>
  schedule.timeOf(clock.at) >= schedule.length ? clockAt(facts, facts.playheads.start(), true) : { ...clock, playing: true };

/**
 * Skips a clock on through the map's schedule (`Schedule.skipFrom`): to where the next change starts to
 * draw, its camera there; from inside a change, to its end; nowhere once every change has played. A
 * clock playing plays on from there, and ends if that is the end.
 *
 * @param facts - The network.
 * @param clock - The clock.
 * @param schedule - The map's schedule.
 * @returns The clock skipped on, and whether its play ended.
 */
export const clockSkipped = (facts: NetworkFacts, clock: PlayClock, schedule: PlaySchedule): ClockMove => {
  const to = schedule.skipFrom(schedule.timeOf(clock.at));
  return to === null ? { clock, ended: false } : movedTo(facts, clock, schedule, to);
};

/**
 * A clock as the map is seen another way: seconds given where the same place is on the map's schedule
 * as now seen (`Schedule.timeAt`); a playhead stands where it stands however the map is seen.
 *
 * @param clock - The clock.
 * @param schedule - The map's schedule, as seen until now.
 * @param view - How the map is now seen.
 * @returns The clock.
 */
export const clockSeen = (clock: PlayClock, schedule: PlaySchedule, view: ViewMode): PlayClock =>
  typeof clock.at !== 'number' || schedule.view === view ? clock : { ...clock, at: schedule.seen(view).timeAt(schedule.pointAt(clock.at)) };
