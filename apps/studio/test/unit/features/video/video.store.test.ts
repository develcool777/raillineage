import { clockAt, clockOn } from '@raillineage/core/clock.utils';
import { AROUND_TINY } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { mapOnStandIn, standInMap } from '@raillineage/map/testing/standInMap';
import type { Network, PlanId } from '@raillineage/parser/network.types';
import { asCity, lineId, planId } from '@raillineage/parser/testing/ids';
import { keysOf } from '@raillineage/utils/collection.utils';
import { dayOf } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test, vi } from 'vitest';
import { TALL, WIDE } from '@test/support/composition.utils';
import { type ServedAnswer, type ServedRequest, serveRoutes } from '@test/support/server.utils';
import { videoEndingOn, videosOf } from '@test/support/videos.utils';
import { END_HOLD_MS, END_MS, SHORT_HISTORY_SECONDS, VIDEO_PLAN_PACE } from '~/features/video/composition/composition.constants';
import { LOUDNESS, MUSIC_LEVELS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import { instrumentOf, toneOf } from '~/features/video/sound/sound.utils';
import { FADE_MS, VIDEO_MAP_TEXT, VIDEO_SPEED } from '~/features/video/video.constants';
import { useVideoStore } from '~/features/video/video.store';
import type { VideoSize } from '~/features/video/video.types';
import { frameAt } from '~/features/video/video.utils';
import { NARRATION_GAPS, VOICE_ROUTE } from '~/features/video/voice/voice.constants';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';

/**
 * A sentence said, its samples at the soundtrack's rate: as long as asked, a steady quarter of full scale.
 *
 * @param seconds - How long it takes to say.
 * @returns Its samples.
 */
const clipLasting = (seconds: number): Float32Array<ArrayBuffer> => new Float32Array(Math.round(seconds * SAMPLE_RATE)).fill(0.25);

/**
 * A sentence said, as the dev server answers it: its samples' bytes.
 *
 * @param seconds - How long it takes to say.
 * @returns The answer.
 */
const saidLasting = (seconds: number): ServedAnswer => {
  const clip = clipLasting(seconds);
  return { bytes: new Uint8Array(clip.buffer, clip.byteOffset, clip.byteLength) };
};

/**
 * The sentence a request to the voice asks said.
 *
 * @param request - The request.
 * @returns The sentence; none for a request not so.
 */
const sentenceIn = ({ body }: ServedRequest): string =>
  typeof body === 'object' && body !== null && 'sentence' in body && typeof body.sentence === 'string' ? body.sentence : '';

describe('VideoStore', () => {
  /** The test network's outline, served as a fetch reads one. */
  const OUTLINE = `data:application/json,${encodeURIComponent(JSON.stringify(AROUND_TINY))}`;

  /**
   * A video opened on a network in a frame, its map made and ready, its outline come.
   *
   * @param size - The frame's size: wide, or tall for a Short.
   * @param network - The city's network.
   * @param plan - The plan the video its address names ends on; `null` for none, its history alone.
   * @param speed - How fast it plays.
   * @returns The store.
   */
  const readyIn = async (size: VideoSize, network: Network, plan: PlanId | null, speed = 2) => {
    setActivePinia(createPinia());
    const store = useVideoStore();
    const video = plan === null ? null : videoEndingOn(plan);
    store.OPEN({ network: asCity(network), videos: videosOf(video), size, outline: OUTLINE, asked: { video: video?.id ?? null, view: '3d', speed } });
    const { map } = standInMap();
    store.ATTACH(map);
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    return store;
  };

  /**
   * A video opened on a network in a wide frame, its map made and ready, its outline come.
   *
   * @param network - The city's network.
   * @param plan - The plan the video its address names ends on; `null` for none, its history alone.
   * @returns The store.
   */
  const readyVideo = async (network = tinyNetwork(), plan: PlanId | null = null) => readyIn(WIDE, network, plan);

  /**
   * The video composed, once opened.
   *
   * @param store - The video's store.
   * @returns The composition.
   */
  const composedIn = (store: ReturnType<typeof useVideoStore>) => required(store.composition ?? undefined, 'the video composed');

  /**
   * The video's film, once opened.
   *
   * @param store - The video's store.
   * @returns The film.
   */
  const filmOf = (store: ReturnType<typeof useVideoStore>) => composedIn(store).film;

  /**
   * A clip of the video, where its film places it: the first of a name after a place.
   *
   * @param store - The video's store.
   * @param label - What the clip is called.
   * @param after - The place it comes after.
   * @returns The clip.
   */
  const clipOf = (store: ReturnType<typeof useVideoStore>, label: string, after = -1) =>
    required(
      composedIn(store).clips.find(clip => clip.place > after && clip.label === label),
      `the clip ${label}`,
    );

  /**
   * When a clip of the video starts, seconds into it: the first of a name after a place.
   *
   * @param store - The video's store.
   * @param label - What the clip is called.
   * @param after - The place it comes after.
   * @returns Seconds into the video.
   */
  const startOf = (store: ReturnType<typeof useVideoStore>, label: string, after = -1) => clipOf(store, label, after).start;

  /**
   * Moves the page's clock to a time of the video, started at the page's 0: to the microsecond the video
   * reads its time to (`videoSecondsOf`), at or after it.
   *
   * @param store - The video's store.
   * @param seconds - Seconds into the video.
   */
  const tickTo = (store: ReturnType<typeof useVideoStore>, seconds: number) => store.TICK(Math.ceil(seconds * 1_000_000) / 1000);

  /**
   * A video started at the page's 0, ready as `readyVideo` makes it.
   *
   * @param network - The city's network.
   * @param plan - The plan the video its address names ends on; `null` for none, its history alone.
   * @returns The store.
   */
  const startedVideo = async (network = tinyNetwork(), plan: PlanId | null = null) => {
    const store = await readyVideo(network, plan);
    store.START();
    return store;
  };

  test("is ready once its map is and its outline has come, at its film's start: the network as the video leaves it, close in at its heart, dark, as a video's map looks", async () => {
    const store = await readyVideo();
    expect([store.clipIndex, store.clip?.label]).toEqual([0, 'Title']);
    expect(store.pageState).toBe('ready');
    expect(store.boundary).toEqual(AROUND_TINY);
    const film = filmOf(store);
    expect(store.mapProps).toEqual({ text: VIDEO_MAP_TEXT, theme: 'dark', boundary: AROUND_TINY, streetLabels: false, boldPlans: true, ...film.propsAt(0) });
    expect(store.mapProps).toMatchObject({ facts: store.facts, time: store.facts?.playheads.end() });
    // Each station by its own name first.
    expect(store.mapProps?.text.names({ name: 'D', otherNames: ['Д'] })).toEqual({ name: 'Д', otherNames: ['D'] });
    // Its camera close in at the network's heart.
    const heart = store.facts?.asOf(store.facts.playheads.end()).heart();
    expect(film.poseAt(0).center).toEqual(store.facts?.coordinateOf(required(heart ?? undefined, 'its heart')));
    expect(film.poseAt(0).pitch).toBeGreaterThan(0);
  });

  test('stands at its start until it is started, and takes the map being ready once', async () => {
    const store = await readyVideo();
    const shown = store.mapProps;
    store.MAP_READY();
    store.TICK(5000);
    expect([store.seconds, store.pageState]).toEqual([0, 'ready']);
    expect(store.mapProps).toEqual(shown);
    expect(store.score.cues.length).toBeGreaterThan(0);
    // Started at 5 s on the page's clock: its time counts from there.
    store.START();
    store.START();
    store.TICK(6000);
    expect([store.seconds, store.pageState, store.clip?.label]).toEqual([1, 'playing', 'Title']);
  });

  test("comes to each clip at its time however its clock got there: a frame at a time, as a recorder moves it, the title's end the history's first", async () => {
    const store = await readyVideo();
    // Its clock a sum of frames, as a recording's is, started after some of them.
    let clock = 0;
    const frames = (count: number) => {
      for (let frame = 0; frame < count; frame++) {
        clock += 1000 / 30;
        store.TICK(clock);
      }
    };
    frames(74);
    store.START();
    const history = startOf(store, 'History');
    frames(Math.round(history * 30));
    expect([store.seconds, store.clip?.label]).toEqual([history, 'History']);
  });

  test("plays its film from its start, each clip at its time: the title, the history, the whole network, its numbers, the end card and the outro, then over, the map shown the film's frame at each", async () => {
    const store = await startedVideo();
    const { clips, film } = composedIn(store);
    const played = clips.map(clip => {
      tickTo(store, clip.start + clip.seconds / 2);
      expect(store.mapProps).toMatchObject(film.propsAt(store.seconds));
      return [store.clipIndex, store.clip?.label];
    });
    expect(played).toEqual(clips.map(clip => [clip.place, clip.label]));
    expect(clips.map(clip => clip.label)).toEqual(['Title', 'History', 'Whole network', 'Numbers', 'End card', 'Outro']);
    expect(store.pageState).toBe('playing');
    tickTo(store, film.length + 60);
    expect([store.seconds, store.pageState, store.clip?.label]).toEqual([film.length, 'done', 'Outro']);
    expect(store.planFacts).toBeNull();
  });

  test('shows any time of its film the same, whatever frames came before: a jump back as played to', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const step = required(film.steps[1], 'a change');
    const seen = () => ({ props: store.mapProps, clip: store.clipIndex, caption: store.caption?.index, layers: store.layers });
    for (let frame = 0; frame * 50 < (step.drawStart + 0.3) * 1000; frame++) store.TICK(frame * 50);
    tickTo(store, step.drawStart + 0.3);
    const played = { ...seen(), day: dayOf(store.time?.time ?? 0), cursor: store.time?.cursor };
    tickTo(store, film.length - 1);
    tickTo(store, step.drawStart + 0.3);
    expect({ ...seen(), day: dayOf(store.time?.time ?? 0), cursor: store.time?.cursor }).toEqual(played);
    expect(played.caption).toBe(step.index);
  });

  test('stands still where it is paused however the clock moves, plays on from there, and from its start again once over', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    expect(store.playing).toBe(true);
    tickTo(store, startOf(store, 'History') + 1);
    store.PAUSE();
    const seen = () => ({ seconds: store.seconds, props: store.mapProps, clip: store.clipIndex, layers: store.layers });
    const held = seen();
    store.TICK(store.now + 5000);
    expect([store.playing, seen()]).toEqual([false, held]);
    store.PLAY();
    store.TICK(store.now + 500);
    expect(store.playing).toBe(true);
    expect(store.seconds).toBeCloseTo(held.seconds + 0.5, 6);
    // Played to its end, it is over; played again, from its start.
    store.TICK(store.now + film.length * 1000);
    expect([store.seconds, store.playing, store.pageState]).toEqual([film.length, false, 'done']);
    store.PLAY();
    expect([store.seconds, store.playing, store.clip?.label]).toEqual([0, true, 'Title']);
  });

  test('stands at any time asked, shown as played to it: still if it stood still, playing on from there if it played, held to the video', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const step = required(film.steps[1], 'a change');
    const moment = Math.ceil((step.drawStart + 0.3) * 1_000_000) / 1_000_000;
    const seen = () => ({
      props: store.mapProps,
      clip: store.clipIndex,
      caption: store.caption?.index,
      layers: store.layers,
      day: dayOf(store.time?.time ?? 0),
    });
    tickTo(store, moment);
    const played = seen();
    tickTo(store, film.length - 1);
    store.PAUSE();
    store.SEEK(moment);
    expect([store.seconds, store.playing, seen()]).toEqual([moment, false, played]);
    store.TICK(store.now + 1000);
    expect(store.seconds).toBe(moment);
    store.PLAY();
    store.SEEK(startOf(store, 'Whole network'));
    store.TICK(store.now + 250);
    expect(store.playing).toBe(true);
    expect(store.seconds).toBeCloseTo(startOf(store, 'Whole network') + 0.25, 6);
    store.SEEK(-5);
    expect(store.seconds).toBe(0);
    store.SEEK(film.length + 5);
    expect([store.seconds, store.playing, store.pageState]).toEqual([film.length, false, 'done']);
  });

  test('stands at the very time asked, however fine: each clip from its first moment, and over at its end, so it plays again from its start', async () => {
    // At 1.5 times as fast, its clips' times run past the microsecond.
    const store = await readyIn(WIDE, tinyNetwork(), null, 1.5);
    store.START();
    const { clips, film } = composedIn(store);
    expect(clips.map(clip => clip.start).some(start => Math.round(start * 1_000_000) / 1_000_000 !== start)).toBe(true);
    const stood = clips.map(clip => {
      store.SEEK(clip.start);
      return [store.seconds, store.clipIndex];
    });
    expect(stood).toEqual(clips.map(clip => [clip.start, clip.place]));
    store.SEEK(film.length);
    expect([store.seconds, store.playing, store.pageState]).toEqual([film.length, false, 'done']);
    store.PLAY();
    expect([store.seconds, store.playing, store.clip?.label]).toEqual([0, true, 'Title']);
  });

  test("steps a frame at a time on its recording's frames, frame n at n / fps, stood still, held to its first and its last", async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const atFrame = (frame: number) => frame / 30;
    // 2.004 s into it is frame 60 at 30 fps.
    tickTo(store, 2.004);
    store.STEP(1, 30);
    expect([store.playing, store.seconds]).toEqual([false, atFrame(61)]);
    store.STEP(-2, 30);
    store.TICK(store.now + 1000);
    expect(store.seconds).toBe(atFrame(59));
    store.STEP(-1000, 30);
    expect(store.seconds).toBe(0);
    store.STEP(1_000_000, 30);
    expect(store.seconds).toBe(atFrame(frameAt(film.length, 30)));
  });

  test('takes no play, pause, time or frame asked of it before it is started', async () => {
    const store = await readyVideo();
    store.PLAY();
    store.PAUSE();
    store.SEEK(10);
    store.STEP(5, 30);
    store.TICK(5000);
    expect([store.playback, store.seconds, store.pageState, store.playing]).toEqual([null, 0, 'ready', false]);
  });

  test('dates each frame as the film has it: where its play stands on the history, and held where a clip holds it, kept from the frame before while it says the same', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const facts = required(store.facts ?? undefined, 'the network');
    const step = required(film.steps[2], 'a change');
    tickTo(store, step.drawStart + 0.2);
    const time = required(film.propsAt(store.seconds).time, 'its time');
    expect(typeof time).toBe('number');
    const schedule = required(film.scheduleAt(store.seconds) ?? undefined, 'the play');
    expect(store.time).toEqual(clockOn(facts, schedule, Number(time), null).time);
    const shown = store.time;
    // A thousandth of a second on: the same day, the change as far drawn to the hundredth.
    tickTo(store, step.drawStart + 0.201);
    expect(store.time).toBe(shown);
    tickTo(store, startOf(store, 'Whole network') + 1);
    expect(store.time).toEqual(clockAt(facts, facts.playheads.end()).time);
  });

  test('captions each change as it starts, its stations named, and fades it out once it goes', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    expect(store.caption).toBeNull();
    const [first, second] = [required(film.steps[0], 'the first change'), required(film.steps[1], 'the second')];
    tickTo(store, first.start + 0.3);
    expect(store.caption).toMatchObject({ index: first.index, line: lineId('red'), lineName: 'Червона лінія' });
    expect(store.layers.caption).toBeCloseTo(0.5);
    tickTo(store, first.end + 0.3);
    // Gone as the clock runs on to the next: half faded.
    expect(second.start).toBeGreaterThan(first.end + 0.6);
    expect(store.caption?.index).toBe(first.index);
    expect(store.layers.caption).toBeCloseTo(0.5);
    tickTo(store, second.start);
    expect(store.caption?.index).toBe(second.index);
    expect(store.layers.caption).toBeCloseTo(0, 5);
  });

  test('plays a Short in a tall frame: its history alone, as fast as fits it in, the whole network held flat, its camera free, then its end card', async () => {
    const network = tinyNetwork();
    const store = await readyIn(TALL, network, keysOf(network.plans ?? {})[0] ?? null);
    expect(store.cut).toBe('short');
    expect([store.project?.plan, store.planFacts]).toEqual([null, null]);
    store.START();
    const { clips, film } = composedIn(store);
    expect(clips.map(clip => clip.label)).toEqual(['Title', 'History', 'End card']);
    const history = clipOf(store, 'History');
    tickTo(store, history.start + 1);
    expect(store.clip?.label).toBe('History');
    expect(store.mapProps).toMatchObject({ viewMode: '2d', camera: 'free' });
    expect(history.seconds).toBeCloseTo(SHORT_HISTORY_SECONDS);
    tickTo(store, startOf(store, 'End card') + 1);
    expect(store.clip?.label).toBe('End card');
    tickTo(store, film.length);
    expect(store.pageState).toBe('done');
  });

  test("scores its film whole, timed from its start: a swell as its title rises, the music, and each change as it starts to draw, each station as it comes on its line's instrument; opened afresh, the new network's", async () => {
    const store = await readyVideo();
    const film = filmOf(store);
    expect(store.score.cues.slice(0, 2)).toEqual([
      { atMs: 0, tone: SOUND_VOICES.swell.tone, loudness: LOUDNESS[SOUND_VOICES.swell.role] },
      { atMs: 0, music: MUSIC_LEVELS.history },
    ]);
    const first = required(film.steps[0], 'the first change');
    const red = instrumentOf(
      lineId('red'),
      required(store.facts ?? undefined, 'the network')
        .lines()
        .map(line => line.id),
    );
    expect(store.score.cues).toContainEqual({ atMs: first.drawStart * 1000, tone: toneOf('opens', 0, red), loudness: LOUDNESS[SOUND_VOICES.opens.role] });
    const cues = store.score.cues;
    store.OPEN({ network: asCity(tinyNetwork()), videos: videosOf(null), size: WIDE, outline: OUTLINE, asked: { video: null, view: '2d', speed: 2 } });
    expect(store.score.cues).not.toBe(cues);
    expect(store.composition?.film).not.toBe(film);
  });

  test('plays the history, the whole network, its numbers, the end card over them, and the outro, at the speed asked, playing no plan unless asked', async () => {
    const store = await startedVideo();
    tickTo(store, startOf(store, 'History') + 1);
    expect(store.clip?.label).toBe('History');
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '3d', speed: 2, overlay: null });
    tickTo(store, startOf(store, 'Whole network') + 1);
    // At the history's end, all of it played, flat.
    expect(store.time).toMatchObject(required(store.facts ?? undefined, 'the network').playheads.end());
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '2d', overlay: null });
    tickTo(store, startOf(store, 'Numbers') + 1);
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '2d', overlay: { kind: 'coverage' } });
    tickTo(store, startOf(store, 'End card') + 1);
    expect(store.insights?.stats).toEqual(store.facts?.today().stats());
    tickTo(store, startOf(store, 'Outro') + 1);
    // The outro: the whole network alone, flat, the panels and their coverage gone.
    expect(store.pageState).toBe('playing');
    expect(store.insights).toBeNull();
    expect(store.mapProps).toMatchObject({ viewMode: '2d', overlay: null });
    expect(store.planFacts).toBeNull();
  });

  test('goes on past its numbers to the plan its address names, whatever its status, on its own network, faster, and ends on it built', async () => {
    const network = tinyNetwork();
    const named = keysOf(network.plans ?? {})[0] ?? null;
    for (const plan of Object.values(network.plans ?? {})) {
      plan.status = 'concept';
      plan.names = { uk: 'Продовження' };
    }
    const store = await startedVideo(network, named);
    const laid = store.planFacts;
    expect(laid?.plan).toBe(named);
    // It opens on it built.
    expect(store.mapProps).toMatchObject({ facts: laid, time: laid?.playheads.end() });
    tickTo(store, startOf(store, 'History') + 1);
    expect(store.mapProps).toMatchObject({ facts: store.facts, speed: 2 });
    expect(store.plan).toBeNull();
    tickTo(store, startOf(store, 'Plan') + 0.5);
    expect(store.clip?.label).toBe('Plan');
    // Named in the city's own language first, as the video names everything, English under it.
    expect(store.plan).toMatchObject({ id: named, name: 'Продовження', otherNames: ['Extension'] });
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '3d', overlay: null, boldPlans: true, speed: 2 * VIDEO_PLAN_PACE });
    // Its finale: the network with it built, flat, today's coverage and what the plan gains drawn; its end card from its clip on.
    tickTo(store, startOf(store, 'Whole network', clipOf(store, 'Plan').place) + 1);
    expect(store.time).toMatchObject(required(laid ?? undefined, 'the plan laid').playheads.end());
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '2d', overlay: { kind: 'coverage', gain: true } });
    expect(store.planGain).toBeNull();
    tickTo(store, startOf(store, 'End card') + 1);
    expect(store.planGain?.map(gain => gain.label)).toContain('Stations');
    // The plan's card stays as the outro comes, to fade there, rather than the city's taking its place.
    const outro = startOf(store, 'Outro');
    tickTo(store, outro + FADE_MS / 2000);
    expect(store.planGain).not.toBeNull();
    tickTo(store, outro + FADE_MS / 1000);
    expect(store.planGain).toBeNull();
    expect(store.planFacts).toBe(laid);
  });

  test("draws the plan on the map itself from the store's props: the film's frame there, on the plan's own network", async () => {
    const network = tinyNetwork();
    const video = videoEndingOn(required(keysOf(network.plans ?? {})[0], 'a plan'));
    setActivePinia(createPinia());
    const store = useVideoStore();
    // No outline, so no coverage to paint on a canvas this test has not got.
    store.OPEN({
      network: asCity(network),
      videos: videosOf(video),
      size: WIDE,
      outline: 'http://127.0.0.1:9/outline.json',
      asked: { video: video.id, view: '2d', speed: VIDEO_SPEED },
    });
    const { map, frame, ready } = mapOnStandIn(required(store.mapProps ?? undefined, 'the props'), {});
    store.ATTACH(map);
    ready();
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    store.START();
    tickTo(store, startOf(store, 'Plan') + 0.5);
    map.update(required(store.mapProps ?? undefined, 'the props'));
    frame();
    expect(store.mapProps).toMatchObject({ facts: store.planFacts, film: { film: filmOf(store), seconds: store.seconds } });
    expect(map.drawn).toBe(true);
  });

  test("has its project's narration said before it is ready, one sentence at a time, each name the city gives the sounds of marked with them, kept to be heard, says it sentence by sentence from the plan's start, and slows the whole plan evenly to say it all", async () => {
    const network = tinyNetwork();
    const video = videoEndingOn(required(keysOf(network.plans ?? {})[0], 'a plan'), { narration: ['Red runs on.', 'It reaches E.'] });
    setActivePinia(createPinia());
    const answers: ((seconds: number) => void)[] = [];
    const asked = serveRoutes({
      [VOICE_ROUTE]: () =>
        new Promise(resolve => {
          answers.push(seconds => resolve(saidLasting(seconds)));
        }),
    });
    const store = useVideoStore();
    store.OPEN({
      network: asCity(network),
      videos: videosOf(video, { Red: 'ɹˈɛd' }),
      size: WIDE,
      outline: OUTLINE,
      asked: { video: video.id, view: '3d', speed: 2 },
    });
    store.ATTACH(standInMap().map);
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    // Its sentences asked all at once, the voice saying them one after another: loading till the last is said.
    await expect.poll(() => answers.length).toBe(2);
    answers[0]?.(4);
    expect(store.pageState).toBe('loading');
    answers[1]?.(3);
    await expect.poll(() => store.pageState).toBe('ready');
    expect(asked).toEqual([
      { route: VOICE_ROUTE, request: { method: 'POST', body: { sentence: '[Red](/ɹˈɛd/) runs on.' } } },
      { route: VOICE_ROUTE, request: { method: 'POST', body: { sentence: 'It reaches E.' } } },
    ]);
    // Each kept as said, to be heard, and as long as its samples last.
    expect(store.voiceClips.get('It reaches E.')).toEqual(clipLasting(3));
    expect(store.spoken).toEqual({ '[Red](/ɹˈɛd/) runs on.': 4, 'It reaches E.': 3 });
    const film = filmOf(store);
    const plan = clipOf(store, 'Plan');
    const planAt = plan.start * 1000;
    const { lead } = NARRATION_GAPS;
    expect(store.score.cues.filter(cue => 'says' in cue)).toEqual([
      { atMs: planAt + lead * 1000, says: '[Red](/ɹˈɛd/) runs on.', loudness: LOUDNESS.voice },
      { atMs: planAt + required(plan.said.said[1], 'the second sentence').atSeconds * 1000, says: 'It reaches E.', loudness: LOUDNESS.voice },
    ]);
    // The music held lower from the plan's start, under every sentence alike.
    expect(store.score.cues.filter(cue => 'music' in cue)).toEqual([
      { atMs: 0, music: MUSIC_LEVELS.history },
      { atMs: planAt, music: MUSIC_LEVELS.plan },
    ]);
    // So short a plan, played at its own pace, would be over before the words are: the whole of it is slowed until they fit.
    expect(plan.seconds).toBeCloseTo(plan.said.seconds, 1);
    expect(film.propsAt(plan.start + 0.1).speed).toBeLessThan(2 * VIDEO_PLAN_PACE);
    vi.unstubAllGlobals();
  });

  test("says its project's closing over its plan's end card, its figures rolling on one after another as it is said, its chord after the words, and holds the card after them", async () => {
    const network = tinyNetwork();
    const video = videoEndingOn(required(keysOf(network.plans ?? {})[0], 'a plan'), {
      narration: ['Red runs on.'],
      closing: ['Red gains a station.', 'It reaches more of the city.'],
    });
    setActivePinia(createPinia());
    const lengths = new Map([
      ['Red runs on.', 2],
      ['Red gains a station.', 6],
      ['It reaches more of the city.', 7],
    ]);
    const asked = serveRoutes({ [VOICE_ROUTE]: request => saidLasting(lengths.get(sentenceIn(request)) ?? 0) });
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), videos: videosOf(video), size: WIDE, outline: OUTLINE, asked: { video: video.id, view: '2d', speed: VIDEO_SPEED } });
    store.ATTACH(standInMap().map);
    store.MAP_READY();
    await expect.poll(() => store.pageState).toBe('ready');
    expect(asked.map(({ request }) => sentenceIn(request))).toEqual(['Red runs on.', 'Red gains a station.', 'It reaches more of the city.']);
    store.START();
    const end = clipOf(store, 'End card');
    const endAt = end.start * 1000;
    const { lead, breath } = NARRATION_GAPS;
    expect(store.score.cues.filter(cue => 'says' in cue).slice(1)).toEqual([
      { atMs: endAt + lead * 1000, says: 'Red gains a station.', loudness: LOUDNESS.voice },
      { atMs: endAt + required(end.said.said[1], 'the second sentence').atSeconds * 1000, says: 'It reaches more of the city.', loudness: LOUDNESS.voice },
    ]);
    const saidMs = (lead + 6 + breath + 7) * 1000;
    expect(saidMs + END_HOLD_MS).toBeGreaterThan(END_MS);
    // The card's chord rings as the last word ends, not under the first.
    const chord = SOUND_VOICES.end.tone;
    expect(store.score.cues.filter(cue => 'tone' in cue && cue.tone === chord)).toEqual([{ atMs: endAt + saidMs, tone: chord, loudness: LOUDNESS.close }]);
    // The first figure rolls on as the closing starts, the last still on today's until its share of the words.
    tickTo(store, (endAt + lead * 1000 + 500) / 1000);
    const [first, ...rest] = store.planFigures;
    expect(first?.count.now).toBeGreaterThan(first?.gain.from ?? Infinity);
    expect(rest.at(-1)?.count.now).toBe(rest.at(-1)?.gain.from);
    tickTo(store, (endAt + saidMs) / 1000);
    expect(store.planFigures.map(({ count }) => count.now)).toEqual(store.planFigures.map(({ gain }) => gain.to));
    tickTo(store, (endAt + saidMs + END_HOLD_MS - 1) / 1000);
    expect(store.clip?.label).toBe('End card');
    tickTo(store, (endAt + saidMs + END_HOLD_MS) / 1000);
    expect(store.clip?.label).toBe('Outro');
    vi.unstubAllGlobals();
  });

  test('is heard where it is watched until muted, and the next video opened stays muted until it is heard again', async () => {
    const store = await readyVideo();
    expect(store.muted).toBe(false);
    store.MUTE();
    store.OPEN({
      network: asCity(tinyNetwork()),
      videos: videosOf(null),
      size: WIDE,
      outline: OUTLINE,
      asked: { video: null, view: '2d', speed: VIDEO_SPEED },
    });
    expect(store.muted).toBe(true);
    store.UNMUTE();
    expect(store.muted).toBe(false);
  });

  test('stays loading when the dev server cannot say its sentences, so it is never recorded without them', async () => {
    setActivePinia(createPinia());
    serveRoutes({ [VOICE_ROUTE]: () => ({ status: 500, body: { error: 'the voice could not say it' } }) });
    const store = useVideoStore();
    await expect(store.LOAD_VOICE(['Red runs on.'])).rejects.toMatchObject({ data: { error: 'the voice could not say it' } });
    expect(store.voiceSettled).toBe(false);
    await store.LOAD_VOICE([]);
    expect(store.voiceSettled).toBe(true);
    vi.unstubAllGlobals();
  });

  test('lays the plan on the network once, for the clips that show it, and takes it off with the network', async () => {
    const network = tinyNetwork();
    const store = await startedVideo(network, keysOf(network.plans ?? {})[0] ?? null);
    const laid = store.planFacts;
    const shownIn = (label: string) => {
      tickTo(store, startOf(store, label) + 0.5);
      return store.mapProps?.facts;
    };
    expect(['Title', 'History', 'Numbers', 'Plan', 'End card', 'Outro'].map(shownIn)).toEqual([laid, store.facts, store.facts, laid, laid, laid]);
    expect(store.planFacts).toBe(laid);
    store.RESET();
    expect(store.planFacts).toBeNull();
    expect(store.composition).toBeNull();
    expect(store.mapProps).toBeNull();
  });

  test("gives the panels' charts the same numbers every frame, so none is drawn again", async () => {
    const store = await startedVideo();
    const insightsAt = startOf(store, 'Numbers');
    tickTo(store, insightsAt);
    const series = store.insights?.stationYears;
    expect(series?.length).toBeGreaterThan(0);
    tickTo(store, insightsAt + 1);
    expect(store.insights?.stationYears).toBe(series);
  });

  test("counts the end card's numbers from its clip's start, and rests on them once it has gone", async () => {
    const store = await startedVideo();
    expect(store.endCounted).toBe(Infinity);
    tickTo(store, startOf(store, 'End card') + 0.5);
    expect(store.endCounted).toBeCloseTo(500);
    tickTo(store, startOf(store, 'Outro') + FADE_MS / 1000);
    expect(store.endCounted).toBe(Infinity);
  });

  test('takes a video its city does not have for none named: its history alone', async () => {
    setActivePinia(createPinia());
    const store = useVideoStore();
    const video = videoEndingOn(planId('extension'), { narration: ['Red runs on.'] });
    store.OPEN({ network: asCity(tinyNetwork()), videos: videosOf(video), size: WIDE, outline: OUTLINE, asked: { video: 'nowhere', view: '3d', speed: 2 } });
    expect(store.project).toMatchObject({ plan: null, narration: [] });
    expect(store.clips.filter(clip => clip.network === 'planned')).toEqual([]);
  });

  test('has numbers only while the panels show', async () => {
    const store = await startedVideo();
    tickTo(store, startOf(store, 'Whole network') + 1);
    expect(store.insights).toBeNull();
    tickTo(store, startOf(store, 'Numbers') + 1);
    expect(store.insights?.stats).toEqual(store.facts?.today().stats());
  });
});
