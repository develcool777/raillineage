import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { FactsAt } from '@raillineage/engine/moment.service';
import type { TrainService } from '@raillineage/engine/trains.service';
import type { City } from '@raillineage/parser/city.types';
import type { PlanId } from '@raillineage/parser/network.types';
import { required } from '@raillineage/utils/required.utils';
import type { NetworkSnapshot } from '../../src/layers/snapshot.types';
import { buildNetworkSnapshot } from '../../src/layers/snapshot.utils';
import type { RenderState } from '../../src/layers/style.types';
import { trainsAt } from '../../src/layers/trains.utils';
import type { PlannedStep, StepPlanner } from '../../src/planning/camera.types';
import { PlayPosition } from '../../src/playback/position.service';
import type { StepDrawing } from '../../src/steps/animation.types';
import { emptyDrawing } from '../../src/steps/animation.utils';
import type { PlayTime, ViewMode } from '../../src/transitMap.types';
import type { Playback, PlaybackOptions, PlayedHistory } from './playback.types';
import { PLAIN_TEXT } from './text.constants';

/**
 * A camera that takes as long to get to each change as its schedule first has it (`CAMERA_PRE_SECONDS`):
 * a schedule's planner where the camera is not what is tested.
 *
 * @param step - The change's step.
 * @returns Its lead-in, as it is.
 */
export const asScheduled: StepPlanner = step => step.leadIn;

/**
 * A city's facts and where its play stands, at today, 1 January 2026, wired as `TransitMap` wires them,
 * its camera taking as long to each change as the schedule first has it (`asScheduled`) unless told.
 *
 * @param city - The city.
 * @param options - What the playback is of.
 * @param options.plan - One of its plans to build on it, as `TransitMap`'s `plan` option does.
 * @param options.hidden - Its lines hidden, as the facts `TransitMap` is given are made: those hidden at first without them.
 * @param options.view - How the map is seen as the steps play: flat unless told.
 * @param options.planner - What plans each change's camera.
 * @returns The pieces.
 */
export const playbackOf = (city: City, { plan, hidden, view = '2d', planner = asScheduled }: PlaybackOptions = {}): Playback => {
  const facts = NetworkFacts.create(city, { ...(plan && { plan }), ...(hidden && { hidden }), today: Date.UTC(2026, 0, 1) });
  return { facts, position: new PlayPosition(facts, planner, { time: facts.playheads.today(), viewMode: view }, null), view };
};

/**
 * Stands the play at a time, as the map's `time` prop does.
 *
 * @param playback - The pieces from `playbackOf`.
 * @param time - A playhead, or seconds at 1× into the play.
 */
export const standAt = (playback: Playback, time: PlayTime): void => {
  playback.position.stand({ time, viewMode: playback.view }, null);
};

/**
 * Plays on from where the play stands, as a clock playing the map does (`Schedule.reach`): each change it
 * gets to the start of planned first, in turn, no further than the end.
 *
 * @param playback - The pieces from `playbackOf`.
 * @param seconds - How far, seconds at 1×.
 * @returns Whether it got to the end.
 */
export const playOn = (playback: Playback, seconds: number): boolean => {
  const { schedule, seconds: from } = playback.position;
  const to = schedule.reach(from, from + seconds);
  standAt(playback, to);
  return to >= schedule.length;
};

/**
 * Sees the map another way as it plays, as the app does as its view is changed: the play where it stood,
 * on the play as now seen (`Schedule.seen`, `Schedule.timeAt`).
 *
 * @param playback - The pieces from `playbackOf`.
 * @param view - How the map is now seen.
 */
export const seeAs = (playback: Playback, view: ViewMode): void => {
  const { schedule, seconds } = playback.position;
  playback.view = view;
  standAt(playback, schedule.seen(view).timeAt(schedule.pointAt(seconds)));
};

/**
 * Skips on, as a clock skipping to the next change does (`Schedule.skipFrom`): nowhere once every step has ended.
 *
 * @param playback - The pieces from `playbackOf`.
 */
export const skipOn = (playback: Playback): void => {
  const to = playback.position.schedule.skipFrom(playback.position.seconds);
  if (to !== null) standAt(playback, to);
};

/** How far into its lead-in a change is once a frame has started it, seconds at 1×. */
const FRAME_SECONDS = 1 / 60;

/**
 * Starts the change after the play's place, as playing starts it: on to its date, then a frame into its lead-in.
 *
 * @param playback - The pieces from `playbackOf`, its play before the change.
 * @returns The step playing.
 */
export const startNext = (playback: Playback): PlannedStep => {
  standAt(playback, playback.facts.playheads.before(playback.position.cursor));
  playOn(playback, FRAME_SECONDS);
  return required(playback.position.step ?? undefined, 'the change started');
};

/**
 * The network at the play's moment: as the app asks of it.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns The questions, answered for that moment.
 */
export const networkNow = (playback: Playback): FactsAt => playback.facts.asOf(playback.position.playhead);

/**
 * The render state where the play stands, as the step playing has it, in each line's own colour.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns The render state.
 */
export const renderStateOf = (playback: Playback): RenderState => ({
  geometry: playback.facts,
  scene: moment => playback.facts.scene(moment),
  lineName: line => playback.facts.line(line).name,
  cursor: playback.position.cursor,
  base: playback.position.base,
  baseColor: line => playback.facts.colorOf(line).light,
});

/**
 * What the map has on it in a render state: the facts' scene there, made features of, as a frame makes them.
 *
 * @param playback - The pieces from `playbackOf`.
 * @param state - The render state: its cursor, and whether the step there has its say.
 * @returns The snapshot.
 */
export const snapshotIn = (playback: Playback, state: RenderState): NetworkSnapshot =>
  buildNetworkSnapshot(state, playback.facts.scene({ cursor: state.cursor, stepping: state.base.stepping }), PLAIN_TEXT);

/**
 * What the map has on it where the play stands.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns The snapshot.
 */
export const snapshotOf = (playback: Playback): NetworkSnapshot => snapshotIn(playback, renderStateOf(playback));

/**
 * The trains on the map where the play stands, at a moment, as a frame draws them.
 *
 * @param playback - The pieces from `playbackOf`.
 * @param snapshot - What the map has on it there.
 * @param service - The trains, as the map keeps them while the cursor stays.
 * @param seconds - The clock, seconds.
 * @returns The trains, as movers.
 */
export const trainsOf = (playback: Playback, snapshot: NetworkSnapshot, service: TrainService, seconds: number): ReturnType<typeof trainsAt> =>
  trainsAt(service.placesAt(seconds), renderStateOf(playback), snapshot.sideBySide);

/**
 * Draws the step playing, as far through it as the play stands, as the map would, or further through its hold.
 *
 * @param playback - The pieces from `playbackOf`.
 * @param holdProgress - How far through its hold: where the play stands, unless given.
 * @returns What the step drew, or `null` if none is playing.
 */
const drawnStep = (playback: Playback, holdProgress = playback.position.holdProgress): StepDrawing | null => {
  const { position } = playback;
  if (!position.animation) return null;
  const state = renderStateOf(playback);
  const drawing = emptyDrawing();
  position.animation.draw({ state, snapshot: snapshotIn(playback, state), progress: position.progress, holdProgress }, drawing);
  return drawing;
};

/**
 * Plays a network at 1× from where its play stands to its end, in one go, as its schedule times it;
 * then draws each change as its hold starts, drawn whole, and as it ends, as the map would.
 *
 * @param playback - The pieces from `playbackOf`, its play stood where to start.
 * @param skipped - Changes before the start, left out of the count.
 * @returns How it went.
 */
const playOut = (playback: Playback, skipped: number): PlayedHistory => {
  const { facts, position } = playback;
  const ended = playOn(playback, Infinity);
  const cursor = position.cursor - skipped;
  const changes = facts.changes().slice(skipped);
  const held = changes.map(change => {
    standAt(playback, { cursor: change.index, time: 0, progress: 1 });
    return { highlighted: drawnStep(playback)?.highlighted.size ?? 0, since: Math.min(...(drawnStep(playback, 1)?.since.values() ?? [])) };
  });
  return {
    steps: changes.length,
    cursor,
    ended,
    mostHighlighted: Math.max(0, ...held.map(({ highlighted }) => highlighted)),
    mostBrought: Math.max(0, ...changes.map(change => change.stations.length)),
    leastSinceAtEnd: Math.min(Infinity, ...held.map(({ since }) => since)),
  };
};

/**
 * Plays a city's whole history at 1×, from its first day, drawing each change as the map would.
 *
 * @param city - The city.
 * @param options - What is played: a plan built on it, played after its history, and its lines hidden; without them, as the app opens it.
 * @returns How it went.
 */
export const playWholeHistory = (city: City, options: PlaybackOptions = {}): PlayedHistory => {
  const playback = playbackOf(city, options);
  standAt(playback, playback.facts.playheads.on(playback.facts.range.start));
  return playOut(playback, 0);
};

/**
 * Plays a plan on its city from today, as "Play the plan" does: only the plan's sections.
 *
 * @param city - The city.
 * @param options - The plan, and its lines hidden; without them, as the app opens it.
 * @returns How it went, counting the changes from today alone.
 */
export const playPlan = (city: City, options: PlaybackOptions & { plan: PlanId }): PlayedHistory => {
  const playback = playbackOf(city, options);
  // The play opens at today: whatever is dated after it plays first, as in the app.
  return playOut(playback, playback.position.cursor);
};
