import type { NamedChange } from '@raillineage/core/changes.types';
import { namedChangeOf } from '@raillineage/core/changes.utils';
import type { PlayClock } from '@raillineage/core/clock.types';
import { clockAt, clockMoved } from '@raillineage/core/clock.utils';
import { namesLed } from '@raillineage/core/names.utils';
import { fetchAskedBoundary } from '@raillineage/core/outline.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { TransitMap } from '@raillineage/map/transitMap.service';
import type { Credit, ViewMode } from '@raillineage/map/transitMap.types';
import { playSecondsOf } from '@raillineage/map/transitMap.utils';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { LineId } from '@raillineage/parser/network.types';
import { markedOf } from '@raillineage/video/marks.utils';
import { ofetch } from 'ofetch';
import { defineStore } from 'pinia';
import { computed, markRaw, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';
import { insightsMotionOf, planFiguresOf, planGainOf, videoInsightsOf } from '~/features/video/insights/insights.utils';
import type { VideoScore, VideoSound } from '~/features/video/sound/sound.types';
import { emptyScore, heardIn, musicIn, playedSoundsOf, saidIn, sceneMusicOf, sceneSoundsOf, stationsSound } from '~/features/video/sound/sound.utils';
import { OPENING_REVEAL_MS, VIDEO_NAME_LEAD, VIDEO_SPEED } from '~/features/video/video.constants';
import type { VideoBeat, VideoOpening, VideoSize } from '~/features/video/video.types';
import {
  historySpan,
  historySpeedOf,
  pageStateOf,
  playSeenOf,
  sceneClockOf,
  sceneEnded,
  sceneMsOf,
  videoCutOf,
  videoLayersOf,
  videoMapPropsOf,
  videoPlanOf,
  videoScriptOf,
  wholeFitMsOf,
} from '~/features/video/video.utils';
import { VOICE_ROUTE } from '~/features/video/voice/voice.constants';
import type { Narration } from '~/features/video/voice/voice.types';
import { narratedPaceOf, narrationOf } from '~/features/video/voice/voice.utils';

/**
 * A video's state, and what moves it on: the city's network and how it is seen, the script it follows and the beat it
 * is at, since when, the city's outline, its clock on the network shown (`clock.utils`), which the map draws, the change
 * captioned, and the page's clock, read each frame, which moves the video's on through the map's schedule. The script
 * says what each beat is (`videoScriptOf`); what shows over the map (`layers`, `insights`) and what the map shows
 * (`mapProps`) are worked out from the beat by the rules in `video.utils.ts` and `insights/insights.utils.ts`. The view
 * makes the map with core's `useTransitMap`, which delivers what changes in `mapProps` between commands, and calls these
 * actions with what the map says and with each frame; a beat's own props and commands go to the map from `ADVANCE`.
 */
export const useVideoStore = defineStore(STORE_IDS.VIDEO, () => {
  // ---- State
  /** The city's network it was opened with, as it is kept, which each plan is laid on. */
  const network = shallowRef<VideoOpening['network'] | null>(null);
  /** The city's network today, once opened. */
  const facts = shallowRef<NetworkFacts | null>(null);
  /** The video, beat by beat, once opened. */
  const script = shallowRef<VideoBeat[]>([]);
  /** How long each sentence the video says takes to say, seconds by its words, once the dev server has said them. */
  const spoken = shallowRef<Readonly<Record<string, number>>>({});
  /** The sentences whose lengths were asked for: an answer for any others is dropped. */
  const voiceAsked = shallowRef<readonly string[] | null>(null);
  /** The sentences' lengths have come, or there are none to ask. */
  const voiceSettled = ref(false);
  /** The beat it is at, by its place in the script; -1 while its map loads. */
  const beatIndex = ref(-1);
  /** The city's outline, which coverage is measured within; `null` until it comes, or for none. */
  const boundary = shallowRef<CityBoundary | null>(null);
  /** Where the outline was asked for: an answer from anywhere else is dropped. */
  const outlineAsked = ref<string | null>(null);
  /** The outline has come, or is known to be missing. */
  const outlineSettled = ref(false);
  /** The video's size, once its frame is laid out. */
  const size = ref<VideoSize>({ width: 0, height: 0 });
  /** In 3D, or flat, while it plays. */
  const viewMode = ref<ViewMode>('3d');
  /** How fast the history plays: as asked, or, in a Short, as fits it in. */
  const speed = ref(VIDEO_SPEED);
  /** The page's clock, ms: moved on each frame, by the recorder when one records it. */
  const now = ref(0);
  const sceneStartedAt = ref(0);
  /** The clock on the network shown, which the map draws (`MapProps.time`); `null` with none open. */
  const clock = shallowRef<PlayClock | null>(null);
  /** The change last captioned, its stations named, kept while its caption fades out. */
  const caption = shallowRef<NamedChange | null>(null);
  const captionShownAt = ref(0);
  /** When its caption went, or `null` while it shows. */
  const captionGoneAt = ref<number | null>(null);
  /** What the map owes credit to, once it is ready. */
  const credits = shallowRef<Credit[]>([]);
  /** The map, while mounted. */
  const map = shallowRef<TransitMap | null>(null);
  /** When the video was started, on the page's clock, which its sounds count from; `null` until it is. */
  const startedAt = ref<number | null>(null);
  /** What it has played since, its cues for the recorder (`VideoPageHandle.sounds`): changed by `sound.utils`, never watched. */
  const score = shallowRef<VideoScore>(emptyScore([]));
  /** How many of the change playing's stations have appeared. */
  const stationsShown = ref(0);

  // ---- Getters
  /** The whole video, or a Short, as its frame is wide or tall. */
  const cut = computed(() => videoCutOf(size.value));
  /** The beat the video is at; `null` while its map loads. */
  const beat = computed(() => script.value[beatIndex.value] ?? null);
  /** The scene shown. */
  const scene = computed(() => beat.value?.scene ?? 'loading');
  /** Whether the history or a plan plays: what moves on with the map's playback, and sounds as it does. */
  const playing = computed(() => scene.value === 'history' || scene.value === 'plan');
  /** How the map is seen. */
  const framing = computed(() => beat.value?.framing ?? 'playing');
  /** The plan laid on the network, named as the video names it, its own language first; `null` while none is. */
  const plan = computed(() => {
    const laid = beat.value?.plan;
    return laid ? namesLed(laid, VIDEO_NAME_LEAD) : null;
  });
  /** That plan's id, which the beats that play it share; `null` while none is laid on. */
  const planId = computed(() => beat.value?.plan?.id ?? null);
  /** The city's network with that plan laid on it, made once for the beats that share it; `null` while none is. */
  const planFacts = computed(() => (network.value && planId.value ? markRaw(NetworkFacts.create(network.value, { plan: planId.value })) : null));
  /**
   * What the video says of the plan it plays: over it (`PlanInfo.narration`), and over its end card
   * (`PlanInfo.closing`), each name the city gives the sounds of marked with them, for the voice to say as
   * given (`markedOf`); none for no plan, or one that says nothing.
   */
  const words = computed(() => {
    const sounds = facts.value?.pronunciations() ?? {};
    const played = script.value.find(each => each.plan)?.plan;
    const marked = (said: readonly string[]) => said.map(sentence => markedOf(sentence, sounds));
    return { narration: marked(played?.narration ?? []), closing: marked(played?.closing ?? []) };
  });
  /** Every sentence the video says, in order, which the dev server is asked to say. */
  const sentences = computed(() => [...words.value.narration, ...words.value.closing]);
  /** When each sentence over the plan is said, and how long the plan must play for them, once their lengths are known. */
  const narration = computed(() => narrationOf(words.value.narration, spoken.value));
  /** When each sentence over its end card is said, and how long the card must show for them. */
  const closing = computed(() => narrationOf(words.value.closing, spoken.value));
  /** How long the scene shown shows, ms (`sceneMsOf`); `undefined` for one that ends with its playback. */
  const sceneMs = computed(() => sceneMsOf(scene.value, closing.value));
  /**
   * How fast the beat plays, times the speed asked: its own pace; the plan's, slowed evenly if its narration
   * would outlast it as the map plays it (`narratedPaceOf`, `playSeenOf`), measured only for a plan that says something.
   */
  const pace = computed(() => {
    const own = beat.value?.pace ?? 1;
    const seen = playSeenOf(script.value, beatIndex.value, { built: facts.value, planned: planFacts.value }, { viewMode: viewMode.value, size: size.value });
    if (scene.value !== 'plan' || narration.value.seconds === 0 || !planFacts.value || !seen) return own;
    return narratedPaceOf(own, speed.value, playSecondsOf(planFacts.value, seen), narration.value);
  });
  /** How fast the clock plays the map, which the map plans its camera at: the speed asked, at the beat's pace. */
  const playSpeed = computed(() => speed.value * pace.value);
  /** The network the map shows: with the beat's plan laid on it, or today's. */
  const shown = computed(() => planFacts.value ?? facts.value);
  /** Where the history is, as the clock says it, and the network's size there. */
  const time = computed(() => clock.value?.time ?? null);
  /** What the map shows, once there is a network. */
  const mapProps = computed(() =>
    shown.value && clock.value
      ? videoMapPropsOf({
          facts: shown.value,
          size: size.value,
          viewMode: viewMode.value,
          time: clock.value.at,
          speed: playSpeed.value,
          framing: framing.value,
          boundary: boundary.value,
        })
      : null,
  );
  /** How much of each piece over the map shows this frame. */
  const layers = computed(() =>
    videoLayersOf({
      scene: scene.value,
      cut: cut.value,
      planned: planId.value !== null,
      tilted: viewMode.value === '3d',
      elapsed: now.value - sceneStartedAt.value,
      sinceCaption: now.value - captionShownAt.value,
      sinceCaptionGone: captionGoneAt.value === null ? null : now.value - captionGoneAt.value,
    }),
  );
  /** The network's numbers for the panels, while they show. */
  const insights = computed(() => (framing.value === 'insights' && facts.value ? videoInsightsOf(facts.value, boundary.value) : null));
  /** What the plan changes, for its end card, from its scene on: shown, then going as the outro comes. */
  const planGain = computed(() => (['end', 'outro', 'done'].includes(scene.value) && planFacts.value ? planGainOf(planFacts.value, boundary.value) : null));
  /** How far each panel has come this frame: they go with their scene if the next beat has none. */
  const insightsMotion = computed(() =>
    insightsMotionOf(scene.value, now.value - sceneStartedAt.value, script.value[beatIndex.value + 1]?.framing === 'insights' ? null : (sceneMs.value ?? 0)),
  );
  /** How long the end card's numbers have counted, ms: rested on once its scene is over. */
  const endCounted = computed(() => (scene.value === 'end' ? now.value - sceneStartedAt.value : Infinity));
  /** The plan's end card's figures this frame, rolling on one after another as its closing is said (`planFiguresOf`). */
  const planFigures = computed(() => (planGain.value ? planFiguresOf(planGain.value, endCounted.value, closing.value) : []));
  /** Where the video is, as the page tells a recorder. */
  const pageState = computed(() => pageStateOf(scene.value, outlineSettled.value && voiceSettled.value));
  /** The years the city's history spans, for the title. */
  const span = computed(() => historySpan(facts.value?.span() ?? null));

  // ---- Actions
  /**
   * Plays on the score, once the video has started: a change made to it now, ms since the start.
   *
   * @param change - What is played (`sound.utils`).
   */
  const play = (change: (played: VideoScore, atMs: number) => VideoScore) => {
    if (startedAt.value !== null) score.value = change(score.value, now.value - startedAt.value);
  };
  /**
   * Asks for a sound, from now or a while after (`heardIn`).
   *
   * @param sound - The sound.
   * @param afterMs - How long after now, ms.
   * @param line - The line it is for, which plays it if it is a station's; `null` for none.
   */
  const hear = (sound: VideoSound, afterMs = 0, line: LineId | null = null) => {
    play((played, atMs) => heardIn(played, sound, atMs + afterMs, line));
  };
  /**
   * Says sentences from now, each when it comes (`narrationOf`), the tones lowered under them.
   *
   * @param said - What is said, and when.
   */
  const SAY = (said: Narration) => {
    for (const { says, atSeconds } of said.said) play((cues, atMs) => saidIn(cues, says, atMs + atSeconds * 1000));
  };
  /**
   * The clock where it now stands, whatever moved it on: the change it plays captioned as it starts, none
   * of its stations shown yet, the caption fading once none plays; while the history or a plan plays, the
   * sounds it makes on the way (`playedSoundsOf`).
   *
   * @param next - Where it stands.
   */
  const clocked = (next: PlayClock) => {
    const before = clock.value;
    clock.value = next;
    const played = shown.value;
    if (next.step !== (before?.step ?? null)) {
      const change = next.step === null ? undefined : played?.changes()[next.step];
      if (change && played) {
        stationsShown.value = 0;
        caption.value = namedChangeOf(played, change, VIDEO_NAME_LEAD);
        captionShownAt.value = now.value;
        captionGoneAt.value = null;
      } else captionGoneAt.value ??= now.value;
    }
    if (!before || !playing.value) return;
    for (const { sound, afterMs, line } of playedSoundsOf(before.time, next.time, caption.value)) hear(sound, afterMs, line);
  };
  /**
   * Gives the map what the beat shows: its props, and the whole network framed as the beat frames it,
   * unless the beat before framed it so already (`wholeFitMsOf`).
   */
  const SHOW_BEAT = () => {
    if (mapProps.value) map.value?.update(mapProps.value);
    const fitMs = wholeFitMsOf(script.value, beatIndex.value);
    if (fitMs !== null) map.value?.fitNetwork(fitMs);
  };
  /**
   * Moves the video on to its next beat: its scene's sounds and the music's level asked for (`sceneSoundsOf`, `sceneMusicOf`),
   * its clock where it starts (`sceneClockOf`), the map given what the beat shows (`SHOW_BEAT`), then told
   * what it does with it, as a command acts on the props the map has: ready, at the network's end, close in
   * at its heart at once; the title, rising from there to the whole network, flat; the history played from its
   * start, the plan from its start on the plan's network, its narration said over it; the end card, a plan's
   * closing said over it. The effect gives the same props again as Vue flushes, which does nothing.
   */
  const ADVANCE = () => {
    beatIndex.value++;
    sceneStartedAt.value = now.value;
    for (const { sound, afterMs } of sceneSoundsOf(scene.value, closing.value)) hear(sound, afterMs);
    const music = sceneMusicOf(scene.value);
    if (music !== null) play((played, atMs) => musicIn(played, music, atMs));
    const starts = shown.value && sceneClockOf(scene.value, shown.value);
    if (starts) clocked(starts);
    SHOW_BEAT();
    switch (scene.value) {
      case 'ready': {
        const heart = shown.value?.asOf(shown.value.playheads.end()).heart();
        if (heart) map.value?.closeUp(heart, 0);
        else map.value?.fitNetwork(0);
        return;
      }
      case 'title': {
        map.value?.fitNetwork(OPENING_REVEAL_MS);
        return;
      }
      case 'plan': {
        SAY(narration.value);
        return;
      }
      case 'end': {
        SAY(closing.value);
        return;
      }
      case 'history':
      case 'insights':
      case 'overview':
      case 'outro':
      case 'loading':
      case 'done': {
        return;
      }
    }
  };
  /** Back to nothing open: no network, no script, no outline, no map. */
  const RESET = () => {
    network.value = null;
    facts.value = null;
    script.value = [];
    spoken.value = {};
    voiceAsked.value = null;
    voiceSettled.value = false;
    beatIndex.value = -1;
    boundary.value = null;
    outlineAsked.value = null;
    outlineSettled.value = false;
    sceneStartedAt.value = 0;
    clock.value = null;
    caption.value = null;
    captionGoneAt.value = null;
    credits.value = [];
    map.value = null;
    startedAt.value = null;
    score.value = emptyScore([]);
    stationsShown.value = 0;
  };
  /**
   * Fetches the city's outline, which coverage is measured within; one that comes once another city
   * is open is dropped.
   *
   * @param url - Where it is served.
   */
  const LOAD_BOUNDARY = async (url: string) => {
    outlineAsked.value = url;
    outlineSettled.value = false;
    await fetchAskedBoundary(
      url,
      () => outlineAsked.value,
      outline => {
        boundary.value = outline && markRaw(outline);
        outlineSettled.value = true;
      },
    );
  };
  /**
   * Asks the dev server how long each of the plan's sentences takes to say, which says each in the
   * videos' voice and keeps it for the recording; an answer once another video is open is dropped. With
   * none to ask, it is settled at once. One it cannot have is thrown, for the recorder to say, and the
   * video stays loading: a video meant to say its plan is never recorded without it.
   *
   * @param said - The sentences.
   * @throws {Error} For the dev server failing to say them.
   */
  const LOAD_VOICE = async (said: readonly string[]) => {
    voiceAsked.value = said;
    voiceSettled.value = said.length === 0;
    if (said.length === 0) return;
    const answer = await ofetch<{ seconds: Record<string, number> }>(VOICE_ROUTE, { method: 'POST', body: { sentences: said } });
    if (voiceAsked.value !== said) return;
    spoken.value = answer.seconds;
    voiceSettled.value = true;
  };
  /**
   * Opens a city's network, the video not started, and asks for its outline: the whole video, or a
   * Short in a tall frame (`videoCutOf`); its script goes on past today to the plan its address names,
   * if the network has it and the video is not a Short.
   *
   * @param opening - The network, the frame's size, how the map is seen, where the outline is served, and the plan named.
   */
  const OPEN = (opening: VideoOpening) => {
    RESET();
    network.value = markRaw(opening.network);
    facts.value = markRaw(NetworkFacts.create(opening.network));
    clock.value = clockAt(facts.value, facts.value.playheads.end());
    score.value = emptyScore(facts.value.lines().map(line => line.id));
    size.value = opening.size;
    script.value = videoScriptOf(videoPlanOf(facts.value.plans(), facts.value.planOnly, opening.plan), cut.value);
    viewMode.value = opening.viewMode;
    speed.value = historySpeedOf(script.value, opening, facts.value);
    void LOAD_BOUNDARY(opening.outline);
    void LOAD_VOICE(sentences.value);
  };
  /**
   * Takes the map, once it is made.
   *
   * @param mounted - The map.
   */
  const ATTACH = (mounted: TransitMap) => {
    map.value = markRaw(mounted);
  };
  /** Lets the map go, as it is taken down. */
  const DETACH = () => {
    map.value = null;
  };
  /** The map is ready, and the video with it, to start (`ADVANCE` sets the map where it opens). */
  const MAP_READY = () => {
    if (scene.value !== 'loading' || !map.value) return;
    credits.value = map.value.credits;
    ADVANCE();
  };
  /** Starts the video, once ready. */
  const START = () => {
    if (scene.value !== 'ready') return;
    startedAt.value = now.value;
    ADVANCE();
  };
  /**
   * A frame: the page's clock moved on, and with it the video's, through the map's schedule at the beat's
   * speed (`clockMoved`); a play at its end, on to the next beat, as is a scene whose time runs out.
   *
   * @param frameTime - The page's clock, ms.
   */
  const TICK = (frameTime: number) => {
    const seconds = (frameTime - now.value) / 1000;
    now.value = frameTime;
    const played = shown.value;
    if (clock.value?.playing && played && map.value) {
      const moved = clockMoved(played, clock.value, map.value.schedule, { seconds, speed: playSpeed.value });
      clocked(moved.clock);
      if (moved.ended) ADVANCE();
    }
    if (sceneEnded(scene.value, frameTime - sceneStartedAt.value, closing.value)) ADVANCE();
  };
  /**
   * More of the change playing's stations have appeared: each sounds the melody's next note on its
   * line's instrument, if the change is a line opening or a station added (`stationsSound`).
   *
   * @param appeared - How many have appeared.
   */
  const SET_STATIONS_SHOWN = (appeared: number) => {
    const more = appeared > stationsShown.value;
    stationsShown.value = appeared;
    const change = caption.value;
    if (!more || !change || !playing.value) return;
    if (stationsSound(change.kind)) hear('station', 0, change.line);
  };

  return {
    // State
    network,
    facts,
    script,
    spoken,
    voiceAsked,
    voiceSettled,
    beatIndex,
    boundary,
    outlineAsked,
    outlineSettled,
    size,
    viewMode,
    speed,
    now,
    sceneStartedAt,
    clock,
    caption,
    captionShownAt,
    captionGoneAt,
    credits,
    map,
    startedAt,
    score,
    stationsShown,
    // Getters
    cut,
    beat,
    scene,
    playing,
    framing,
    plan,
    planFacts,
    words,
    sentences,
    narration,
    closing,
    sceneMs,
    pace,
    playSpeed,
    shown,
    time,
    mapProps,
    layers,
    insights,
    planGain,
    insightsMotion,
    endCounted,
    planFigures,
    pageState,
    span,
    // Actions
    RESET,
    LOAD_BOUNDARY,
    LOAD_VOICE,
    OPEN,
    ATTACH,
    DETACH,
    MAP_READY,
    START,
    TICK,
    SET_STATIONS_SHOWN,
  };
});
