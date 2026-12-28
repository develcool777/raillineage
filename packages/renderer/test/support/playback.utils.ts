import { engineOf } from '@raillineage/engine/engine.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { FactsAt } from '@raillineage/engine/moment.service';
import type { TrainService } from '@raillineage/engine/trains.service';
import type { Network, PlanId } from '@raillineage/parser/network.types';
import type { NetworkSnapshot } from '../../src/layers/snapshot.types';
import { buildNetworkSnapshot } from '../../src/layers/snapshot.utils';
import type { RenderState } from '../../src/layers/style.types';
import { trainsAt } from '../../src/layers/trains.utils';
import { playerOf } from '../../src/playback/player.utils';
import type { StepDrawing } from '../../src/steps/animation.types';
import { emptyDrawing } from '../../src/steps/animation.utils';
import type { Playback, PlaybackOptions, PlayedHistory } from './playback.types';
import { PLAIN_TEXT } from './text.constants';

/**
 * A network's facts, its index and timeline, and a player at today, 1 January 2026, wired as `TransitMap` wires them.
 *
 * @param network - The network.
 * @param options - What the playback is of.
 * @param options.plan - One of its plans to build on it, as `TransitMap`'s `plan` option does.
 * @param options.hidden - Its lines hidden, as the facts `TransitMap` is given are made: those hidden at first without them.
 * @param options.view - How the map is seen as the steps play: flat unless told.
 * @returns The pieces.
 */
export const playbackOf = (network: Network, { plan, hidden, view = '2d' }: PlaybackOptions = {}): Playback => {
  const facts = NetworkFacts.create(network, { ...(plan && { plan }), ...(hidden && { hidden }), today: Date.UTC(2026, 0, 1) });
  const { index, timeline } = engineOf(facts);
  const player = playerOf(facts, () => ({ speed: 1, viewMode: view }));
  return { facts, index, timeline, player };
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
  index: playback.index,
  timeline: playback.timeline,
  cursor: playback.player.cursor,
  base: playback.player.base,
  baseColor: line => playback.index.lineOf(line).color,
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
 * Draws the step playing, at the player's progress through it, as the map would.
 *
 * @param playback - The pieces from `playbackOf`.
 * @returns What the step drew, or `null` if none is playing.
 */
const drawnStep = (playback: Playback): StepDrawing | null => {
  const { player } = playback;
  if (!player.active) return null;
  const state = renderStateOf(playback);
  const drawing = emptyDrawing();
  player.active.animation.draw({ state, snapshot: snapshotIn(playback, state), progress: player.progress, holdProgress: player.holdProgress }, drawing);
  return drawing;
};

/** A frame's length when a history is played out, seconds at 1×: 20 frames a second. */
const FRAME_SECONDS = 1 / 20;

/** How long a history may play at 1× before it is cut off as one that never ends, seconds: the longest kept plays under an hour. */
const LONGEST_PLAY_SECONDS = 2 * 60 * 60;

/**
 * Plays a network at 1× from where its player stands until it ends, drawing every fifth frame of each
 * step as the map would.
 *
 * @param playback - The pieces from `playbackOf`, its player placed where to start.
 * @param skipped - Changes before the start, left out of the count.
 * @returns How it went.
 */
const playOut = (playback: Playback, skipped: number): PlayedHistory => {
  const { facts, player } = playback;
  player.play();
  let seconds = 0;
  let started = 0;
  let mostHighlighted = 0;
  let frame = 0;
  while (player.playing && seconds < LONGEST_PLAY_SECONDS) {
    started += player.tick(FRAME_SECONDS).filter(event => event.type === 'stepStart').length;
    seconds += FRAME_SECONDS;
    frame += 1;
    if (frame % 5 !== 0 || player.phase === 'pre') continue;
    mostHighlighted = Math.max(mostHighlighted, drawnStep(playback)?.highlighted.size ?? 0);
  }
  const changes = facts.changes().slice(skipped);
  return {
    steps: changes.length,
    started,
    cursor: player.cursor - skipped,
    ended: !player.playing,
    mostHighlighted,
    mostBrought: Math.max(0, ...changes.map(change => change.stations.length)),
  };
};

/**
 * Plays a network's whole history at 1×, from its first day, drawing frames as the map would.
 *
 * @param network - The network.
 * @param options - What is played: a plan built on it, played after its history, and its lines hidden; without them, as the app opens it.
 * @returns How it went.
 */
export const playWholeHistory = (network: Network, options: PlaybackOptions = {}): PlayedHistory => {
  const playback = playbackOf(network, options);
  playback.player.seek(playback.facts.playheads.on(playback.facts.range.start));
  return playOut(playback, 0);
};

/**
 * Plays a plan on its network from today, as "Play the plan" does: only the plan's sections.
 *
 * @param network - The network.
 * @param options - The plan, and its lines hidden; without them, as the app opens it.
 * @returns How it went, counting the changes from today alone.
 */
export const playPlan = (network: Network, options: PlaybackOptions & { plan: PlanId }): PlayedHistory => {
  const playback = playbackOf(network, options);
  // The player opens at today: whatever is dated after it plays first, as in the app.
  return playOut(playback, playback.player.cursor);
};
