import type { NamedChange } from '@raillineage/core/changes.types';
import type { PlayClock } from '@raillineage/core/clock.types';
import { clockAt, clockMoved, clockPlayed, clockSeen, clockSkipped } from '@raillineage/core/clock.utils';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { Moment, Playhead } from '@raillineage/engine/facts.types';
import type { ViewMode } from '@raillineage/map/transitMap.types';
import { endOfYear, YEAR_MS, yearOf } from '@raillineage/utils/date.utils';
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';
import type { ExplorerUrlState } from '~/features/explorer/address/address.types';
import { linkedMomentOf } from '~/features/explorer/address/address.utils';
import type { PlayerSettings, TimeMode } from '~/features/explorer/explorer.types';
import { useMapStore } from '~/features/explorer/map/map.store';
import { useNetworkStore } from '~/features/explorer/network.store';
import { DEFAULT_PLAYER, END_OVERVIEW_MS } from '~/features/explorer/time/time.constants';

/**
 * Time in the explorer: its clock (`@raillineage/core/clock.utils`), whose time the map draws
 * (`MapProps.time`) and never moves. How playback is set; where the history is and the change playing,
 * and so what the time control shows (the player while the clock plays, else the timeline); each frame,
 * the clock on through the map's schedule (`TransitMap.schedule`), a change held as its camera arrives
 * until the map's tiles there are in; and every command that moves through time. It reads the network
 * shown and the map.
 */
export const useTimeStore = defineStore(STORE_IDS.EXPLORER_TIME, () => {
  const network = useNetworkStore();
  const mapStore = useMapStore();

  // ---- State
  /** How playback is set: its speed, its camera, the minimap. */
  const player = ref<PlayerSettings>({ ...DEFAULT_PLAYER });
  /** The clock on the network shown; `null` with none open. */
  const clock = shallowRef<PlayClock | null>(null);
  /** When the last frame ran, ms on the page's clock; `null` before the first. */
  const frameAt = ref<number | null>(null);
  /** The clock played to its end, and has not played since. */
  const playedOut = ref(false);

  // ---- Getters
  /** Where the history is, as the clock says it; `null` with no network open. */
  const time = computed(() => clock.value?.time ?? null);
  /** What the time control shows: the player while the clock plays; else the timeline. */
  const timeMode = computed((): TimeMode => (clock.value?.playing ? 'playing' : 'timeline'));
  /** The time control shows the player. */
  const playerShown = computed(() => timeMode.value === 'playing');
  /** The change playing, its stations named, as its caption shows it; `null` while none plays. */
  const caption = computed((): NamedChange | null => {
    const step = clock.value?.step ?? null;
    return step === null ? null : (network.changes[step] ?? null);
  });
  /** Where the history is, as the address names it. */
  const linkedMoment = computed(() => (time.value && network.facts ? linkedMomentOf(time.value, network.facts.playheads) : null));
  /** The year shown; `null` in a plan, or with no network open. */
  const shownYear = computed(() => (!time.value || time.value.inPlan ? null : yearOf(time.value.time)));

  // ---- Actions
  /**
   * A network is shown: the clock on it, paused where the moment says, or where the network rests. A
   * cursor means something only to its own network, so none of the last is ever read against this one.
   *
   * @param moment - The moment; `null` for where the network rests.
   */
  const ARRIVE = (moment: Moment | null) => {
    const facts = network.facts;
    clock.value = facts && clockAt(facts, moment ? facts.playheads.atMoment(moment) : facts.playheads.rest());
  };
  /**
   * Sets time for a page opening: playback set as the address says, and the clock where in the history
   * it asks for, so all that is read for a moment is there before the map is.
   *
   * @param address - What the address asks for.
   */
  const OPEN = (address: ExplorerUrlState) => {
    player.value = { speed: address.speed, camera: address.camera, minimap: address.minimap };
    playedOut.value = false;
    ARRIVE(address.at ?? null);
  };
  /**
   * Moves the clock to a playhead of the network shown, playing on from there if it played: a jump in
   * time, the map's camera left where it is until the next change takes it.
   *
   * @param where - Picks it from the network's playheads.
   */
  const SEEK = (where: (playheads: NetworkFacts['playheads']) => Playhead) => {
    if (network.facts) clock.value = clockAt(network.facts, where(network.facts.playheads), clock.value?.playing ?? false);
  };
  /**
   * The clock played to its end: the whole network back in view, as the camera comes to rest on it.
   */
  const END_PLAYBACK = () => {
    playedOut.value = true;
    mapStore.FIT_NETWORK(END_OVERVIEW_MS);
  };
  /**
   * A frame: the clock on by it while it plays, through the map's schedule at the speed set, a change
   * held as its camera arrives until the map's tiles there are in (`clockMoved`); at its end, played out.
   *
   * @param now - The page's clock, ms.
   */
  const FRAME = (now: number) => {
    const seconds = frameAt.value === null ? 0 : (now - frameAt.value) / 1000;
    frameAt.value = now;
    const { map } = mapStore;
    if (!clock.value || !map || !network.facts) return;
    const moved = clockMoved(network.facts, clock.value, map.schedule, { seconds, speed: player.value.speed, tilesLoaded: map.tilesLoaded });
    clock.value = moved.clock;
    if (moved.ended) END_PLAYBACK();
  };
  /**
   * Changes how playback is set.
   *
   * @param change - The settings changed.
   */
  const SET_PLAYER = (change: Partial<PlayerSettings>) => {
    player.value = { ...player.value, ...change };
  };
  /**
   * Plays on from where the clock stands, where the timeline was dragged or paused (from the start
   * again once at its end); the panel stays on what is open in it (Changes, open, follows along).
   */
  const PLAY = () => {
    const { map } = mapStore;
    if (!clock.value || !map || !network.facts) return;
    playedOut.value = false;
    clock.value = clockPlayed(network.facts, clock.value, map.schedule);
  };
  /** Pauses where it is: the timeline, at the date reached. */
  const PAUSE = () => {
    if (clock.value) clock.value = { ...clock.value, playing: false };
  };
  /** Pauses while the clock plays; else plays. */
  const TOGGLE_PLAY = () => {
    if (playerShown.value) PAUSE();
    else PLAY();
  };
  /**
   * Leaves for one of the network's places: today, where the map rests (today, or a plan built) or the
   * end; in the player, it stops, the whole network back in view.
   *
   * @param place - Where to, as `Playheads` names it.
   */
  const LEAVE_TO = (place: 'today' | 'rest' | 'end') => {
    if (playerShown.value) {
      PAUSE();
      mapStore.FIT_NETWORK();
    }
    SEEK(playheads => playheads[place]());
  };
  /** To just before the change before the one playing, or the last played: in the player, it plays again. */
  const PREVIOUS_CHANGE = () => {
    const now = clock.value;
    if (now) SEEK(playheads => playheads.before(Math.max((now.step ?? now.time.cursor - 1) - 1, 0)));
  };
  /** Finishes the change playing, or goes on to the next one, its camera there (`clockSkipped`). */
  const NEXT_CHANGE = () => {
    const { map } = mapStore;
    if (!clock.value || !map || !network.facts) return;
    const skipped = clockSkipped(network.facts, clock.value, map.schedule);
    clock.value = skipped.clock;
    if (skipped.ended) END_PLAYBACK();
  };
  /**
   * Shows the moment the timeline was picked at: in the player, it plays on from there.
   *
   * @param moment - A day, or how far through the plan.
   */
  const PICK = (moment: Moment) => {
    SEEK(playheads => playheads.atMoment(moment));
  };
  /**
   * A change picked in a line's history: the map shows it done; in the player, it plays on from there.
   *
   * @param index - The change.
   */
  const SHOW_CHANGE = (index: number) => {
    SEEK(playheads => playheads.after(index + 1));
  };
  /**
   * A change picked in the list of changes: in the player, playback goes back to play it; otherwise the
   * map shows it done.
   *
   * @param index - The change.
   */
  const PICK_CHANGE = (index: number) => {
    if (playerShown.value) SEEK(playheads => playheads.before(index));
    else SHOW_CHANGE(index);
  };
  /**
   * A year back or on; in the player, the change before or the next.
   *
   * @param direction - Back (-1) or on (1).
   */
  const STEP_TIME = (direction: -1 | 1) => {
    const now = time.value;
    if (network.planOnly || !now) return;
    if (!playerShown.value) SEEK(playheads => playheads.on(now.time + direction * YEAR_MS));
    else if (direction > 0) NEXT_CHANGE();
    else PREVIOUS_CHANGE();
  };
  /**
   * A year picked on a chart: the map at its end (today, for this year), which the timeline shows.
   *
   * @param year - The year.
   */
  const SHOW_YEAR = (year: number) => {
    SEEK(playheads => playheads.on(Math.min(endOfYear(year), playheads.today().time)));
  };
  /**
   * The map is to be seen another way: the clock where it stands on the map's schedule as now seen
   * (`clockSeen`), before the map is given the view.
   *
   * @param view - 3D or flat.
   */
  const SEE = (view: ViewMode) => {
    const { map } = mapStore;
    if (clock.value && map) clock.value = clockSeen(clock.value, map.schedule, view);
  };

  return {
    // State
    player,
    clock,
    frameAt,
    playedOut,
    // Getters
    time,
    timeMode,
    playerShown,
    caption,
    linkedMoment,
    shownYear,
    // Actions
    OPEN,
    ARRIVE,
    SEEK,
    FRAME,
    SET_PLAYER,
    PLAY,
    END_PLAYBACK,
    PAUSE,
    TOGGLE_PLAY,
    LEAVE_TO,
    PREVIOUS_CHANGE,
    NEXT_CHANGE,
    PICK,
    SHOW_CHANGE,
    PICK_CHANGE,
    STEP_TIME,
    SHOW_YEAR,
    SEE,
  };
});
