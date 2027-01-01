import { namedChangeOf } from '@raillineage/core/changes.utils';
import type { PlayClock } from '@raillineage/core/clock.types';
import { clockAt, clockOn } from '@raillineage/core/clock.utils';
import { namesLed } from '@raillineage/core/names.utils';
import { fetchAskedBoundary } from '@raillineage/core/outline.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { TransitMap } from '@raillineage/map/transitMap.service';
import type { Credit, TransitMapOptions } from '@raillineage/map/transitMap.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { ofetch } from 'ofetch';
import { defineStore } from 'pinia';
import { computed, markRaw, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';
import { videoClipsOf, videoProjectOf } from '~/features/video/composition/clips.utils';
import type { VideoProject } from '~/features/video/composition/composition.types';
import { clipIndexAt, compositionOf } from '~/features/video/composition/composition.utils';
import { countedIn, runAt, runsOf, videoLayersOf } from '~/features/video/composition/pieces.utils';
import { insightsMotionOf, planFiguresOf, planGainOf, videoInsightsOf } from '~/features/video/insights/insights.utils';
import { emptyScore } from '~/features/video/sound/sound.utils';
import { VIDEO_MAP_TEXT, VIDEO_NAME_LEAD } from '~/features/video/video.constants';
import type { VideoOpening, VideoPlayback, VideoSize } from '~/features/video/video.types';
import { frameAt, frameSecondsOf, historySpan, pageStateOf, videoCutOf, videoSecondsOf } from '~/features/video/video.utils';
import { VOICE_ROUTE } from '~/features/video/voice/voice.constants';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';

/**
 * A video's state: the city's network, the project it is made of, the city's outline, its words said, the
 * page's clock, read each frame, and how the video plays on it, started, paused or stood at a time. All it
 * shows is a function of its time, seconds into it: its composition (`compositionOf`), its project's clips
 * placed on its film, every shot planned whole as it is opened, says what the map shows then
 * (`Film.propsAt`), the clip it is in, the change captioned and the network's date and size there
 * (`clock.utils`); what shows over the map (`layers`, `insights`) is each piece's runs over the clips
 * (`composition/pieces.utils.ts`, `insights/insights.utils.ts`), and its sounds, every cue at its time, the
 * composition's score. The view makes the map with core's `useTransitMap`, which gives it each change of
 * `mapProps`, and calls these actions with what the map says and each frame.
 */
export const useVideoStore = defineStore(STORE_IDS.VIDEO, () => {
  // ---- State
  /** The city's network it was opened with, as it is kept, which its plan is laid on. */
  const network = shallowRef<VideoOpening['network'] | null>(null);
  /** The city's network today, once opened. */
  const facts = shallowRef<NetworkFacts | null>(null);
  /** What the video is made of, once opened: its cut, its plan, how it is seen and how fast, and its words. */
  const project = shallowRef<VideoProject | null>(null);
  /** Each sentence the video says, said in the videos' voice, by its words: its samples at the soundtrack's rate, once the dev server has said them all. */
  const voiceClips = shallowRef<ReadonlyMap<string, Float32Array>>(new Map());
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
  const cut = computed(() => project.value?.cut ?? 'full');
  /** The city's network with the plan it plays laid on it, made once for the clips that show it; `null` for none. */
  const planFacts = computed(() => {
    const plan = project.value?.plan;
    return network.value && plan ? markRaw(NetworkFacts.create(network.value, { plan: plan.id })) : null;
  });
  /** The video's clips, in order, as its project makes it (`videoClipsOf`). */
  const clips = computed(() => (project.value ? videoClipsOf(project.value) : []));
  /** Every sentence the video says, in order, which the dev server is asked to say. */
  const sentences = computed(() => clips.value.flatMap(clip => clip.says));
  /** How long each sentence the video says takes to say, seconds by its words: its samples at the soundtrack's rate. */
  const spoken = computed(() => Object.fromEntries([...voiceClips.value].map(([says, clip]) => [says, clip.length / SAMPLE_RATE])));
  /** The video composed of its clips, once opened (`compositionOf`): made again once the voice says how long its words take. */
  const composition = computed(() => {
    if (!facts.value || !project.value) return null;
    const seen = { view: project.value.view, speed: project.value.speed, size: size.value };
    return markRaw(compositionOf(clips.value, { built: facts.value, planned: planFacts.value }, seen, spoken.value));
  });
  /** How long the video lasts, seconds: none until it is opened. */
  const length = computed(() => composition.value?.length ?? 0);
  /** The video's time, seconds into it (`videoSecondsOf`): none before it is started. */
  const seconds = computed(() => videoSecondsOf(now.value, playback.value, length.value));
  /** Whether it plays on: started, not stood still, and not over. */
  const playing = computed(() => playback.value?.playing === true && seconds.value < length.value);
  /** The clip the video is at, by its place: the first until started; -1 while its map loads. */
  const clipIndex = computed(() => {
    if (!composition.value || !mapReady.value) return -1;
    return playback.value === null ? 0 : clipIndexAt(composition.value, seconds.value);
  });
  /** The clip the video is at; `null` while its map loads. */
  const clip = computed(() => composition.value?.clips[clipIndex.value] ?? null);
  /** The plan laid on the network, named as the video names it, its own language first; `null` while none is. */
  const plan = computed(() => {
    const laid = project.value?.plan;
    return laid && clip.value?.network === 'planned' ? namesLed(laid, VIDEO_NAME_LEAD) : null;
  });
  /** What the film shows at the video's time: its network, where its play stands and how it is seen. */
  const shot = computed(() => composition.value?.film.propsAt(seconds.value) ?? null);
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
    const film = composition.value?.film;
    if (!shown || !film) return null;
    const { facts: on, time } = shown;
    const before = previous?.facts === on ? previous.clock : null;
    if (typeof time !== 'number') return { facts: on, clock: clockAt(on, time, false, before?.time ?? null) };
    return { facts: on, clock: clockOn(on, required(film.scheduleAt(seconds.value) ?? undefined, 'the play shown'), time, before) };
  });
  /** Where the history is, as the clock says it, and the network's size there. */
  const time = computed(() => clock.value?.clock.time ?? null);
  /** The change last captioned, as the film plays it: the last to have started of those its shots caption, kept while its caption fades out. */
  const step = computed(() => composition.value?.captioned.findLast(each => each.start <= seconds.value) ?? null);
  /** That change, its stations named, its line's own name first. */
  const caption = computed(() => {
    const shown = step.value;
    return shown && namedChangeOf(shown.facts, required(shown.facts.changes()[shown.index], `change ${shown.index}`), VIDEO_NAME_LEAD);
  });
  /** Each piece's runs over the video's clips: none until it is composed. */
  const runs = computed(() => composition.value?.runs ?? runsOf([]));
  /** How much of each piece over the map shows this frame. */
  const layers = computed(() => videoLayersOf(runs.value, { seconds: seconds.value, tilted: project.value?.view === '3d', captioned: step.value }));
  /** The panels' run at the video's time, the same from frame to frame while they show; `null` while they do not. */
  const panelsRun = computed(() => runAt(runs.value.panels, seconds.value));
  /** The network's numbers for the panels, while they show. */
  const insights = computed(() => (panelsRun.value && facts.value ? videoInsightsOf(facts.value, boundary.value) : null));
  /** How far each panel has come this frame. */
  const insightsMotion = computed(() => insightsMotionOf(panelsRun.value, seconds.value));
  /** The plan's end card's run at the video's time; `null` while it does not show. */
  const planEndRun = computed(() => runAt(runs.value.planEnd, seconds.value));
  /** What the plan changes, for its end card, while it shows. */
  const planGain = computed(() => (planEndRun.value && planFacts.value ? planGainOf(planFacts.value, boundary.value) : null));
  /** How long the end card's numbers have counted, ms (`countedIn`): rested on while it does not show. */
  const endCounted = computed(() => countedIn(runs.value.end, seconds.value));
  /** The plan's end card's figures this frame, rolling on one after another as the words said over it are (`planFiguresOf`). */
  const planFigures = computed(() => {
    const run = planEndRun.value;
    const said = run && composition.value?.clips[run.clip]?.said;
    return planGain.value && said ? planFiguresOf(planGain.value, countedIn(runs.value.planEnd, seconds.value), said) : [];
  });
  /** Where the video is, as the page tells a recorder. */
  const pageState = computed(() =>
    pageStateOf({
      loaded: clipIndex.value >= 0,
      started: playback.value !== null,
      over: seconds.value >= length.value,
      settled: outlineSettled.value && voiceSettled.value,
    }),
  );
  /** The years the city's history spans, for the title. */
  const span = computed(() => historySpan(facts.value?.span() ?? null));
  /** Every sound the video makes, each at its time on its film: its cues for the recorder (`VideoPageHandle.sounds`). */
  const score = computed(() => composition.value?.score ?? emptyScore([]));

  // ---- Actions
  /** Back to nothing open: no network, no project, no outline, no map. */
  const RESET = () => {
    network.value = null;
    facts.value = null;
    project.value = null;
    voiceClips.value = new Map();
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
   * Asks the dev server to say each of the video's sentences, all at once, which says each in the videos'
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
    voiceClips.value = markRaw(new Map(saying));
    voiceSettled.value = true;
  };
  /**
   * Opens a city's network, the video not started, and asks for its outline and its words said: its
   * project as its address asks (`videoProjectOf`), the whole video, or a Short in a tall frame
   * (`videoCutOf`), going on past today to the plan the video its address names plays, if it is not a Short.
   *
   * @param opening - The network and its videos, the frame's size, where the outline is served, and what its address asks.
   */
  const OPEN = (opening: VideoOpening) => {
    RESET();
    network.value = markRaw(opening.network);
    facts.value = markRaw(NetworkFacts.create(opening.network));
    size.value = opening.size;
    project.value = videoProjectOf(opening.asked, opening.videos, facts.value, videoCutOf(opening.size));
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
  /** Starts the video, once it is composed and its map ready: from its start, playing on from now. */
  const START = () => {
    if (!composition.value || !mapReady.value || playback.value) return;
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
    project,
    voiceClips,
    voiceAsked,
    voiceSettled,
    boundary,
    outlineAsked,
    outlineSettled,
    size,
    now,
    credits,
    map,
    mapReady,
    muted,
    playback,
    // Getters
    cut,
    planFacts,
    clips,
    sentences,
    spoken,
    composition,
    length,
    seconds,
    playing,
    clipIndex,
    clip,
    plan,
    shot,
    mapProps,
    clock,
    time,
    step,
    caption,
    runs,
    layers,
    panelsRun,
    insights,
    insightsMotion,
    planEndRun,
    planGain,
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
