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
import { Player } from '../../src/playback/player.service';
import type { ActivePlayback, StepPlanner } from '../../src/playback/player.types';
import type { StepDrawing } from '../../src/steps/animation.types';
import { emptyDrawing } from '../../src/steps/animation.utils';
import type { Playback, PlaybackOptions, PlayedHistory } from './playback.types';
import { PLAIN_TEXT } from './text.constants';

/**
 * A camera that takes as long to get to each change as its schedule first has it (`CAMERA_PRE_SECONDS`):
 * a player's planner where the camera is not what is tested.
 *
 * @param step - The change's step.
 * @returns Its lead-in, as it is.
 */
export const asScheduled: StepPlanner = step => step.leadIn;

/**
 * A city's facts and a player at today, 1 January 2026, wired as `TransitMap` wires them, its camera
 * taking as long to each change as the schedule first has it (`asScheduled`).
 *
 * @param city - The city.
 * @param options - What the playback is of.
 * @param options.plan - One of its plans to build on it, as `TransitMap`'s `plan` option does.
 * @param options.hidden - Its lines hidden, as the facts `TransitMap` is given are made: those hidden at first without them.
 * @param options.view - How the map is seen as the steps play: flat unless told.
 * @returns The pieces.
 */
export const playbackOf = (city: City, { plan, hidden, view = '2d' }: PlaybackOptions = {}): Playback => {
  const facts = NetworkFacts.create(city, { ...(plan && { plan }), ...(hidden && { hidden }), today: Date.UTC(2026, 0, 1) });
  const player = new Player(facts, () => ({ speed: 1, viewMode: view }), asScheduled);
  return { facts, player };
};

/** How far into its lead-in a change is once a frame has started it, seconds at 1×. */
const FRAME_SECONDS = 1 / 60;

/**
 * Starts the change after the player's place, as playing starts it: on to its date, then a frame into
 * its lead-in, playing or paused as before.
 *
 * @param playback - The pieces from `playbackOf`, its player before the change.
 * @returns The step playing.
 */
export const startNext = (playback: Playback): Readonly<ActivePlayback> => {
  const { facts, player } = playback;
  const { playing } = player;
  player.seek(facts.playheads.before(player.cursor));
  player.play();
  player.tick(FRAME_SECONDS);
  if (!playing) player.pause();
  return required(player.active ?? undefined, 'the change started');
};

/**
 * The network at the player's moment: as the app asks of it.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns The questions, answered for that moment.
 */
export const networkNow = (playback: Playback): FactsAt => playback.facts.asOf(playback.player.playhead);

/**
 * The render state at the player's position, as the step playing has it, in each line's own colour.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns The render state.
 */
export const renderStateOf = (playback: Playback): RenderState => ({
  geometry: playback.facts,
  scene: moment => playback.facts.scene(moment),
  lineName: line => playback.facts.line(line).name,
  cursor: playback.player.cursor,
  base: playback.player.base,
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
 * What the map has on it at the player's position.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns The snapshot.
 */
export const snapshotOf = (playback: Playback): NetworkSnapshot => snapshotIn(playback, renderStateOf(playback));

/**
 * The trains on the map at the player's position, at a moment, as a frame draws them.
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
 * Draws the step playing, at the player's progress through it, as the map would, or further through its hold.
 *
 * @param playback - The pieces from `playbackOf`.
 * @param holdProgress - How far through its hold: the player's, unless given.
 * @returns What the step drew, or `null` if none is playing.
 */
const drawnStep = (playback: Playback, holdProgress = playback.player.holdProgress): StepDrawing | null => {
  const { player } = playback;
  if (!player.active) return null;
  const state = renderStateOf(playback);
  const drawing = emptyDrawing();
  player.active.animation.draw({ state, snapshot: snapshotIn(playback, state), progress: player.progress, holdProgress }, drawing);
  return drawing;
};

/**
 * Plays a network at 1× from where its player stands to its end, in one go, as its schedule times it;
 * then draws each change as its hold starts, drawn whole, and as it ends, as the map would.
 *
 * @param playback - The pieces from `playbackOf`, its player placed where to start.
 * @param skipped - Changes before the start, left out of the count.
 * @returns How it went.
 */
const playOut = (playback: Playback, skipped: number): PlayedHistory => {
  const { facts, player } = playback;
  player.play();
  const ended = player.tick(Infinity);
  const cursor = player.cursor - skipped;
  const changes = facts.changes().slice(skipped);
  const held = changes.map(change => {
    player.seek({ cursor: change.index, time: 0, progress: 1 });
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
  playback.player.seek(playback.facts.playheads.on(playback.facts.range.start));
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
  // The player opens at today: whatever is dated after it plays first, as in the app.
  return playOut(playback, playback.player.cursor);
};
