import { namedChangeOf } from '@raillineage/core/changes.utils';
import type { PlayClock } from '@raillineage/core/clock.types';
import { clockAt, clockOn } from '@raillineage/core/clock.utils';
import { namesLed } from '@raillineage/core/names.utils';
import { fetchAskedBoundary } from '@raillineage/core/outline.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { TransitMap } from '@raillineage/map/transitMap.service';
import type { Credit, TransitMapOptions, ViewMode } from '@raillineage/map/transitMap.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { ofetch } from 'ofetch';
import { defineStore } from 'pinia';
import { computed, markRaw, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';
import { videoFilmOf } from '~/features/video/film.utils';
import { insightsMotionOf, planFiguresOf, planGainOf, videoInsightsOf } from '~/features/video/insights/insights.utils';
import { emptyScore, scoreOf } from '~/features/video/sound/sound.utils';
import { VIDEO_MAP_TEXT, VIDEO_NAME_LEAD, VIDEO_SPEED } from '~/features/video/video.constants';
import type { VideoBeat, VideoOpening, VideoPlayback, VideoSize } from '~/features/video/video.types';
import {
  frameAt,
  frameSecondsOf,
  historySpan,
  pageStateOf,
  sceneMsOf,
  videoCutOf,
  videoLayersOf,
  videoPlanOf,
  videoScriptOf,
  videoSecondsOf,
} from '~/features/video/video.utils';
import { VOICE_ROUTE } from '~/features/video/voice/voice.constants';
import { narrationOf } from '~/features/video/voice/voice.utils';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';
import { markedOf } from '~/node/voice/marks.utils';

/**
 * A video's state: the city's network and how it is seen, the script it follows, the city's outline, the
 * words it says, the page's clock, read each frame, and how the video plays on it, started, paused or stood
 * at a time. All it shows is a function of its time, seconds into it: its film (`videoFilmOf`), every shot
 * of the script planned whole as it is opened, says
 * what the map shows then (`Film.propsAt`), the beat and how long it has shown, the change captioned and
 * the network's date and size there (`clock.utils`); what shows over the map (`layers`, `insights`) is
 * worked out from them by the rules in `video.utils.ts` and `insights/insights.utils.ts`, and its sounds,
 * every cue at its time, from the film (`scoreOf`). The view makes the map with core's `useTransitMap`,
 * which gives it each change of `mapProps`, and calls these actions with what the map says and each frame.
 */
export const useVideoStore = defineStore(STORE_IDS.VIDEO, () => {
  // ---- State
  /** The city's network it was opened with, as it is kept, which its plan is laid on. */
  const network = shallowRef<VideoOpening['network'] | null>(null);
  /** The city's network today, once opened. */
  const facts = shallowRef<NetworkFacts | null>(null);
  /** The video, beat by beat, once opened. */
  const script = shallowRef<VideoBeat[]>([]);
  /** Each sentence the video says, said in the videos' voice, by its words: its samples at the soundtrack's rate, once the dev server has said them all. */
  const clips = shallowRef<ReadonlyMap<string, Float32Array>>(new Map());
  /** The sentences asked said: an answer for any others is dropped. */
  const voiceAsked = shallowRef<readonly string[] | null>(null);
  /** The sentences have been said, or there are none to ask. */
  const voiceSettled = ref(false);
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
  /** How fast its history plays, as asked: its film plays a Short's as fast as fits it in. */
  const speed = ref(VIDEO_SPEED);
  /** The page's clock, ms: moved on each frame, by the recorder when one records it. */
  const now = ref(0);
  /** What the map owes credit to, once it is ready. */
  const credits = shallowRef<Credit[]>([]);
  /** The map, while mounted. */
  const map = shallowRef<TransitMap | null>(null);
  /** The map is ready, and with it the video, to start. */
  const mapReady = ref(false);
  /** Its sound left unheard where it is watched (`useVideoSound`), kept from one video to the next; a recording mixes its own. */
  const muted = ref(false);
  /** How the video plays on the page's clock, which its time is read from (`videoSecondsOf`); `null` until started. */
  const playback = shallowRef<VideoPlayback | null>(null);

  // ---- Getters
  /** The whole video, or a Short, as its frame is wide or tall. */
  const cut = computed(() => videoCutOf(size.value));
  /** The plan the video plays after its history; `null` for none. */
  const played = computed(() => script.value.find(beat => beat.plan)?.plan ?? null);
  /** The city's network with that plan laid on it, made once for the beats that show it; `null` for none. */
  const planFacts = computed(() => (network.value && played.value ? markRaw(NetworkFacts.create(network.value, { plan: played.value.id })) : null));
  /**
   * What the video says of the plan it plays: over it (`PlanInfo.narration`), and over its end card
   * (`PlanInfo.closing`), each name the city gives the sounds of marked with them, for the voice to say as
   * given (`markedOf`); none for no plan, or one that says nothing.
   */
  const words = computed(() => {
    const sounds = facts.value?.pronunciations() ?? {};
    const marked = (said: readonly string[]) => said.map(sentence => markedOf(sentence, sounds));
    return { narration: marked(played.value?.narration ?? []), closing: marked(played.value?.closing ?? []) };
  });
  /** Every sentence the video says, in order, which the dev server is asked to say. */
  const sentences = computed(() => [...words.value.narration, ...words.value.closing]);
  /** How long each sentence the video says takes to say, seconds by its words: its samples at the soundtrack's rate. */
  const spoken = computed(() => Object.fromEntries([...clips.value].map(([says, clip]) => [says, clip.length / SAMPLE_RATE])));
  /** When each sentence over the plan is said, and how long the plan must play for them, once their lengths are known. */
  const narration = computed(() => narrationOf(words.value.narration, spoken.value));
  /** When each sentence over its end card is said, and how long the card must show for them. */
  const closing = computed(() => narrationOf(words.value.closing, spoken.value));
  /** The video as a film, every frame of it known at once, once opened (`videoFilmOf`). */
  const film = computed(() => {
    if (!facts.value) return null;
    const networks = { built: facts.value, planned: planFacts.value };
    const asked = { viewMode: viewMode.value, size: size.value, speed: speed.value };
    return markRaw(videoFilmOf(script.value, networks, asked, { narration: narration.value, closing: closing.value }));
  });
  /** How long the video lasts, seconds: none until it is opened. */
  const length = computed(() => film.value?.length ?? 0);
  /** The video's time, seconds into it (`videoSecondsOf`): none before it is started. */
  const seconds = computed(() => videoSecondsOf(now.value, playback.value, length.value));
  /** Whether it plays on: started, not stood still, and not over. */
  const playing = computed(() => playback.value?.playing === true && seconds.value < length.value);
  /** The beat the video is at, by its place in the script: ready until started; -1 while its map loads. */
  const beatIndex = computed(() => {
    if (!film.value || !mapReady.value) return -1;
    return playback.value === null ? 0 : film.value.indexAt(seconds.value);
  });
  /** The beat the video is at; `null` while its map loads. */
  const beat = computed(() => script.value[beatIndex.value] ?? null);
  /** The scene shown. */
  const scene = computed(() => beat.value?.scene ?? 'loading');
  /** How the map is seen. */
  const framing = computed(() => beat.value?.framing ?? 'playing');
  /** The plan laid on the network, named as the video names it, its own language first; `null` while none is. */
  const plan = computed(() => {
    const laid = beat.value?.plan;
    return laid ? namesLed(laid, VIDEO_NAME_LEAD) : null;
  });
  /** How long the scene shown shows, ms (`sceneMsOf`); `undefined` for one that lasts as long as its play. */
  const sceneMs = computed(() => sceneMsOf(scene.value, closing.value));
  /** How long the scene has shown, ms. */
  const elapsed = computed(() => (film.value && beatIndex.value >= 0 ? (seconds.value - film.value.startOf(beatIndex.value)) * 1000 : 0));
  /** What the film shows at the video's time: its network, where its play stands and how it is seen. */
  const shot = computed(() => film.value?.propsAt(seconds.value) ?? null);
  /** What the map shows, once there is a film: the film's frame at the video's time, dark, as a video's map looks. */
  const mapProps = computed((): TransitMapOptions['props'] | null =>
    shot.value ? { text: VIDEO_MAP_TEXT, theme: 'dark', boundary: boundary.value, streetLabels: false, boldPlans: true, ...shot.value } : null,
  );
  /** The clock on the network a film shows at a time, and that network: a clock is kept from frame to frame only on it. */
  type ShownClock = { facts: NetworkFacts; clock: PlayClock };
  /**
   * The clock where the film stands, on the network it shows: in a play, at its time on its schedule
   * (`clockOn`); else at the moment held (`clockAt`). Kept from the frame before while it says the same.
   */
  const clock = computed<ShownClock | null>(previous => {
    const shown = shot.value;
    if (!shown || !film.value) return null;
    const { facts: on, time } = shown;
    const before = previous?.facts === on ? previous.clock : null;
    if (typeof time !== 'number') return { facts: on, clock: clockAt(on, time, false, before?.time ?? null) };
    return { facts: on, clock: clockOn(on, required(film.value.scheduleAt(seconds.value) ?? undefined, 'the play shown'), time, before) };
  });
  /** Where the history is, as the clock says it, and the network's size there. */
  const time = computed(() => clock.value?.clock.time ?? null);
  /** The change last captioned, as the film plays it: the last to have started, kept while its caption fades out. */
  const step = computed(() => film.value?.steps.findLast(each => each.start <= seconds.value) ?? null);
  /** That change, its stations named, its line's own name first. */
  const caption = computed(() => {
    const shown = step.value;
    return shown && namedChangeOf(shown.facts, required(shown.facts.changes()[shown.index], `change ${shown.index}`), VIDEO_NAME_LEAD);
  });
  /** How much of each piece over the map shows this frame. */
  const layers = computed(() => {
    const shown = step.value;
    return videoLayersOf({
      scene: scene.value,
      cut: cut.value,
      planned: plan.value !== null,
      tilted: viewMode.value === '3d',
      elapsed: elapsed.value,
      sinceCaption: shown ? (seconds.value - shown.start) * 1000 : 0,
      sinceCaptionGone: shown && seconds.value >= shown.end ? (seconds.value - shown.end) * 1000 : null,
    });
  });
  /** The network's numbers for the panels, while they show. */
  const insights = computed(() => (framing.value === 'insights' && facts.value ? videoInsightsOf(facts.value, boundary.value) : null));
  /** What the plan changes, for its end card, from its scene on: shown, then going as the outro comes. */
  const planGain = computed(() => (['end', 'outro', 'done'].includes(scene.value) && planFacts.value ? planGainOf(planFacts.value, boundary.value) : null));
  /** How far each panel has come this frame: they go with their scene if the next beat has none. */
  const insightsMotion = computed(() =>
    insightsMotionOf(scene.value, elapsed.value, script.value[beatIndex.value + 1]?.framing === 'insights' ? null : (sceneMs.value ?? 0)),
  );
  /** How long the end card's numbers have counted, ms: rested on once its scene is over. */
  const endCounted = computed(() => (scene.value === 'end' ? elapsed.value : Infinity));
  /** The plan's end card's figures this frame, rolling on one after another as its closing is said (`planFiguresOf`). */
  const planFigures = computed(() => (planGain.value ? planFiguresOf(planGain.value, endCounted.value, closing.value) : []));
  /** Where the video is, as the page tells a recorder. */
  const pageState = computed(() => pageStateOf(scene.value, outlineSettled.value && voiceSettled.value));
  /** The years the city's history spans, for the title. */
  const span = computed(() => historySpan(facts.value?.span() ?? null));
  /** Every sound the video makes, each at its time on its film (`scoreOf`): its cues for the recorder (`VideoPageHandle.sounds`). */
  const score = computed(() =>
    film.value && facts.value
      ? scoreOf(
          film.value,
          script.value,
          { narration: narration.value, closing: closing.value },
          facts.value.lines().map(line => line.id),
        )
      : emptyScore([]),
  );

  // ---- Actions
  /** Back to nothing open: no network, no script, no outline, no map. */
  const RESET = () => {
    network.value = null;
    facts.value = null;
    script.value = [];
    clips.value = new Map();
    voiceAsked.value = null;
    voiceSettled.value = false;
    boundary.value = null;
    outlineAsked.value = null;
    outlineSettled.value = false;
    credits.value = [];
    map.value = null;
    mapReady.value = false;
    playback.value = null;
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
   * Asks the dev server to say each of the plan's sentences, all at once, which says each in the videos'
   * voice, one after another, and keeps it for the recording: how long each takes is how
   * long it lasts said (`spoken`), and the page where the video is watched plays it; an answer once another
   * video is open is dropped. With none to ask, it is settled at once. One it cannot have is thrown, for the
   * recorder to say, and the video stays loading: a video meant to say its plan is never recorded without it.
   *
   * @param said - The sentences.
   * @throws {Error} For the dev server failing to say one.
   */
  const LOAD_VOICE = async (said: readonly string[]) => {
    voiceAsked.value = said;
    voiceSettled.value = said.length === 0;
    if (said.length === 0) return;
    const saying = await Promise.all(
      [...new Set(said)].map(async sentence => {
        // Its samples' bytes, as the route types them (`application/octet-stream`); a refusal, as JSON.
        const samples = await ofetch<Blob>(VOICE_ROUTE, { method: 'POST', body: { sentence } });
        return [sentence, new Float32Array(await samples.arrayBuffer())] as const;
      }),
    );
    if (voiceAsked.value !== said) return;
    clips.value = markRaw(new Map(saying));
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
    size.value = opening.size;
    script.value = videoScriptOf(videoPlanOf(facts.value.plans(), facts.value.planOnly, opening.plan), cut.value);
    viewMode.value = opening.viewMode;
    speed.value = opening.speed;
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
  /** The map is ready, and the video with it, to start: at its start, where its film opens. */
  const MAP_READY = () => {
    if (mapReady.value || !map.value) return;
    credits.value = map.value.credits;
    mapReady.value = true;
  };
  /** Starts the video, once ready: from its start, playing on from now. */
  const START = () => {
    if (scene.value !== 'ready') return;
    playback.value = { since: now.value, seconds: 0, playing: true };
  };
  /** Plays the video on from where it stands, once started: from its start again once it is over. */
  const PLAY = () => {
    if (!playback.value) return;
    playback.value = { since: now.value, seconds: seconds.value < length.value ? seconds.value : 0, playing: true };
  };
  /** Stands the video still where it is, once started. */
  const PAUSE = () => {
    if (!playback.value) return;
    playback.value = { since: now.value, seconds: seconds.value, playing: false };
  };
  /**
   * Stands the video at a time, once started, playing on from there if it plays.
   *
   * @param to - Seconds into it; held to its length.
   */
  const SEEK = (to: number) => {
    if (!playback.value) return;
    playback.value = { since: now.value, seconds: clamp(to, 0, length.value), playing: playing.value };
  };
  /**
   * Stands the video still on another frame of its recording, once started: some frames on from the one it
   * shows, or back, held to its first and its last (`frameAt`).
   *
   * @param frames - How many frames on; back, for fewer than none.
   * @param fps - The recording's frames a second.
   */
  const STEP = (frames: number, fps: number) => {
    if (!playback.value) return;
    const frame = clamp(frameAt(seconds.value, fps) + frames, 0, frameAt(length.value, fps));
    playback.value = { since: now.value, seconds: frameSecondsOf(frame, fps), playing: false };
  };
  /**
   * A frame: the page's clock moved on, and with it the video's time.
   *
   * @param frameTime - The page's clock, ms.
   */
  const TICK = (frameTime: number) => {
    now.value = frameTime;
  };
  /** Leaves its sound unheard where it is watched. */
  const MUTE = () => {
    muted.value = true;
  };
  /** Lets its sound be heard where it is watched again. */
  const UNMUTE = () => {
    muted.value = false;
  };

  return {
    // State
    network,
    facts,
    script,
    clips,
    voiceAsked,
    voiceSettled,
    boundary,
    outlineAsked,
    outlineSettled,
    size,
    viewMode,
    speed,
    now,
    credits,
    map,
    mapReady,
    muted,
    playback,
    // Getters
    cut,
    played,
    planFacts,
    words,
    sentences,
    spoken,
    narration,
    closing,
    film,
    length,
    seconds,
    playing,
    beatIndex,
    beat,
    scene,
    framing,
    plan,
    sceneMs,
    elapsed,
    shot,
    mapProps,
    clock,
    time,
    step,
    caption,
    layers,
    insights,
    planGain,
    insightsMotion,
    endCounted,
    planFigures,
    pageState,
    span,
    score,
    // Actions
    RESET,
    LOAD_BOUNDARY,
    LOAD_VOICE,
    OPEN,
    ATTACH,
    DETACH,
    MAP_READY,
    START,
    PLAY,
    PAUSE,
    SEEK,
    STEP,
    TICK,
    MUTE,
    UNMUTE,
  };
});
