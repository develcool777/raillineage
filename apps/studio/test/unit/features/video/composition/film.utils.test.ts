import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { BUILT, composedOf, PLAN, PLANNED, projectOf, TALL, WIDE } from '@test/support/composition.utils';
import { videoClipsOf } from '~/features/video/composition/clips.utils';
import {
  END_HOLD_MS,
  END_MS,
  FINALE_RISE_MS,
  FIT,
  FRAMINGS,
  NUMBERS_MS,
  OPENING_REVEAL_MS,
  OUTRO_MS,
  SHORT_HISTORY_SECONDS,
  TITLE_MS,
  VIDEO_PLAN_PACE,
  WHOLE_FIT_MS,
  WHOLE_MS,
} from '~/features/video/composition/composition.constants';
import type { VideoClip, VideoFraming } from '~/features/video/composition/composition.types';
import { fittedPaceOf, videoFilmOf, videoPaddingOf } from '~/features/video/composition/film.utils';
import { INSIGHTS_COLUMN_CQW } from '~/features/video/insights/insights.constants';
import { PLAN_END_CQW, VIDEO_SPEED } from '~/features/video/video.constants';
import { NARRATION_GAPS } from '~/features/video/voice/voice.constants';
import type { Narration } from '~/features/video/voice/voice.types';
import { narrationOf, spokenSpanOf } from '~/features/video/voice/voice.utils';

/** Each held shot's seconds, as its clip holds it with nothing said. */
const [TITLE, WHOLE, NUMBERS, END, OUTRO] = [TITLE_MS, WHOLE_MS, NUMBERS_MS, END_MS, OUTRO_MS].map(held => held / 1000);

/** The place of a whole video's plan among its film's shots: after the opening's two, the history, the whole network and the numbers. */
const PLAN_SHOT = 5;

/**
 * The room a framing keeps in a frame, pixels.
 *
 * @param framing - The framing.
 * @param frame - The frame's size.
 * @returns The room.
 */
const roomOf = (framing: VideoFraming, frame = WIDE) => videoPaddingOf(frame, framing.padding);

/**
 * A video's film on a network as built, its clips as its project makes them, nothing said.
 *
 * @param facts - The network.
 * @param project - The project.
 * @returns The film.
 */
const filmOn = (facts: NetworkFacts, project: ReturnType<typeof projectOf>) => {
  const clips = videoClipsOf(project);
  const seen = { view: project.view, speed: project.speed, size: project.cut === 'short' ? TALL : WIDE };
  return videoFilmOf(
    clips,
    { built: facts, planned: null },
    seen,
    clips.map(() => narrationOf([], {})),
  );
};

/** Nothing said. */
const NOTHING = narrationOf([], {});

/** A play of the network fitted to its clip's words. */
const WORDS_PLAY = { framing: FRAMINGS.playing, shows: { plays: 1, fits: 'words', captions: true } } as const;

/**
 * The film of one clip of some shots on the network as built, in a wide frame, silent and with nothing over the map but its words.
 *
 * @param shots - The clip's shots.
 * @param words - Its words, as said.
 * @param speed - The speed asked.
 * @returns The film.
 */
const saidFilmOf = (shots: VideoClip['shots'], words: Narration, speed = 2) =>
  videoFilmOf(
    [{ label: 'Said', network: 'built', shots, pieces: { shows: [], own: [] }, sounds: [], music: null, says: [] }],
    { built: BUILT, planned: null },
    { view: '3d', speed, size: WIDE },
    [words],
  );

/**
 * One sentence said, the words of a clip that take some seconds all told: its lead, the sentence and its tail.
 *
 * @param seconds - How long they take.
 * @returns The words, as said.
 */
const wordsLasting = (seconds: number) => narrationOf(['Red runs on.'], { 'Red runs on.': seconds - NARRATION_GAPS.lead - NARRATION_GAPS.tail });

describe('FilmUtils', () => {
  const [end, start] = [BUILT.playheads.end(), BUILT.playheads.start()];
  const heart = BUILT.asOf(end).heart();

  describe('videoPaddingOf', () => {
    test('keeps room for the date above and the caption below as it plays, more below, in proportion to the size', () => {
      expect(roomOf(FRAMINGS.playing)).toEqual({ top: 173, bottom: 281, left: 154, right: 154 });
      expect(roomOf(FRAMINGS.playing, TALL).bottom).toBe(499);
    });

    test("keeps a plan's end card clear down one side, the network given the rest", () => {
      const { left, right, top } = roomOf(FRAMINGS.finale);
      expect(left).toBeGreaterThan(right);
      expect(top).toBeLessThan(roomOf(FRAMINGS.whole).top);
    });

    test.each([WIDE, TALL])('keeps the network off the panels and the plan card as they are laid out, at $width by $height', size => {
      // Each stands in from the frame's edge: the panels by 2.5cqmin, the plan's card by 5.
      const edge = Math.min(size.width, size.height) / 100;
      expect(roomOf(FRAMINGS.insights, size).left).toBeGreaterThan((size.width * INSIGHTS_COLUMN_CQW) / 100 + 2.5 * edge);
      expect(roomOf(FRAMINGS.insights, size).right).toBeGreaterThan((size.width * INSIGHTS_COLUMN_CQW) / 100 + 2.5 * edge);
      expect(roomOf(FRAMINGS.finale, size).left).toBeGreaterThan((size.width * PLAN_END_CQW) / 100 + 5 * edge);
    });
  });

  describe('fittedPaceOf', () => {
    test('plays at the pace it was measured at when it lasts long enough, and slows the whole of it evenly when it would not, so it lasts as long', () => {
      // 13.3 s at a pace of 1.5, longer than the 10 asked.
      expect(fittedPaceOf(1.5, 40 / 3, 10)).toBe(1.5);
      // 6 s at a pace of 1.5: 10 s at a pace of 0.9.
      expect(fittedPaceOf(1.5, 6, 10)).toBeCloseTo(0.9);
      // Asked to last no time, it keeps its pace, however short it is.
      expect([fittedPaceOf(1.5, 6, 0), fittedPaceOf(1.5, 0, 0)]).toEqual([1.5, 1.5]);
    });
  });

  describe('videoFilmOf', () => {
    test('shoots the whole video clip by clip on the network as built: close in at its heart at once, rising to it whole and flat as the title shows, the history played from its start, the network held at its end after it, drawn back to whole as the framing changes, its coverage drawn with the panels', () => {
      const { film } = composedOf(projectOf('full'));
      expect(heart).not.toBeNull();
      expect(film.shots.map(shot => shot.shows)).toEqual([
        { holds: end, seconds: 0, move: { closesUp: heart, ms: 0 } },
        { holds: end, seconds: TITLE, move: { frames: 'network', ms: OPENING_REVEAL_MS } },
        { plays: start, speed: 2 },
        { holds: end, seconds: WHOLE, move: { frames: 'network', ms: WHOLE_FIT_MS } },
        { holds: end, seconds: NUMBERS, move: { frames: 'network', ms: WHOLE_FIT_MS } },
        { holds: end, seconds: END, move: null },
        { holds: end, seconds: OUTRO, move: { frames: 'network', ms: WHOLE_FIT_MS } },
      ]);
      expect(film.shots.every(shot => shot.facts === BUILT)).toBe(true);
      // Seen as asked close in and while it plays, flat for the rest; following every change, drifting while nothing moves it.
      expect(film.shots.map(shot => shot.seen.viewMode)).toEqual(['3d', '2d', '3d', '2d', '2d', '2d', '2d']);
      expect(film.shots.every(shot => shot.seen.camera === 'follow' && shot.seen.drift)).toBe(true);
      const framings = [FRAMINGS.closeUp, FRAMINGS.opening, FRAMINGS.playing, FRAMINGS.whole, FRAMINGS.insights, FRAMINGS.insights, FRAMINGS.whole];
      expect(film.shots.map(shot => shot.seen.padding)).toEqual(framings.map(framing => roomOf(framing)));
      const coverage = { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES };
      expect(film.shots.map(shot => shot.overlay)).toEqual([null, null, null, null, coverage, coverage, null]);
    });

    test("lays the video's plan on where its clips lay it: it opens on it built, plays it from its start at its own pace, rises slowly to it whole in its finale and frames it no more, today's coverage and what it gains drawn, its end card held for its closing, never shorter than its own", () => {
      const closing = ['It adds a station.', 'It reaches more of the city.'];
      const { film, clips } = composedOf(projectOf('full', { plan: PLAN, view: '2d', closing }), {
        'It adds a station.': 8,
        'It reaches more of the city.': 9,
      });
      expect(film.shots.map(shot => (shot.facts === PLANNED ? 'planned' : 'built'))).toEqual([
        'planned',
        'planned',
        'built',
        'built',
        'built',
        'planned',
        'planned',
        'planned',
        'planned',
      ]);
      const planEnd = PLANNED.playheads.end();
      expect(film.shots[0]?.shows).toEqual({ holds: planEnd, seconds: 0, move: { closesUp: PLANNED.asOf(planEnd).heart(), ms: 0 } });
      const heldMs = (spokenSpanOf(clips[6]?.said ?? narrationOf([], {}))?.toMs ?? 0) + END_HOLD_MS;
      expect(heldMs).toBeGreaterThan(END_MS);
      expect(film.shots.slice(PLAN_SHOT).map(shot => shot.shows)).toEqual([
        { plays: PLANNED.playheads.start(), speed: 2 * VIDEO_PLAN_PACE },
        { holds: planEnd, seconds: WHOLE, move: { frames: 'network', ms: FINALE_RISE_MS } },
        { holds: planEnd, seconds: heldMs / 1000, move: null },
        { holds: planEnd, seconds: OUTRO, move: null },
      ]);
      expect(film.shots.slice(PLAN_SHOT + 1).map(shot => shot.seen)).toEqual(
        film.shots.slice(PLAN_SHOT + 1).map(() => ({ viewMode: '2d', camera: 'follow', drift: true, padding: roomOf(FRAMINGS.finale) })),
      );
      expect(film.shots.slice(PLAN_SHOT + 1).map(shot => shot.overlay)).toEqual(
        film.shots.slice(PLAN_SHOT + 1).map(() => ({ kind: 'coverage', metres: COVERAGE_DEFAULT_METRES, gain: true })),
      );
      expect(film.shots[PLAN_SHOT]?.overlay).toBeNull();
      // A closing said quickly, its end card holds for its own time.
      expect(composedOf(projectOf('full', { plan: PLAN, closing: ['It adds a station.'] }), { 'It adds a station.': 1 }).film.secondsOf(PLAN_SHOT + 2)).toBe(
        END,
      );
    });

    test('opens on the whole network at once where it ends with no station on the map', () => {
      const network = tinyNetwork();
      // Every line closed by 1999.
      for (const segment of network.segments) for (const line of Object.values(segment.lines)) line.close ??= '1999-01-01';
      const closed = NetworkFacts.create(asCity(network));
      expect(filmOn(closed, projectOf('full')).shots[0]?.shows).toEqual({ holds: closed.playheads.end(), seconds: 0, move: { frames: 'network', ms: 0 } });
    });

    test("holds a Short's whole network flat in its tall frame, its camera free as it plays, and frames it no more after the title", () => {
      const { film } = composedOf(projectOf('short'));
      expect(film.shots.map(shot => shot.seen.viewMode)).toEqual(['3d', '2d', '2d', '2d']);
      expect(film.shots.map(shot => shot.seen.camera)).toEqual(['follow', 'free', 'free', 'free']);
      expect(film.shots.slice(1).map(shot => shot.seen.padding)).toEqual(film.shots.slice(1).map(() => roomOf(FRAMINGS.timelapse, TALL)));
      expect(film.shots.map(shot => ('holds' in shot.shows ? shot.shows.move : 'plays'))).toEqual([
        { closesUp: heart, ms: 0 },
        { frames: 'network', ms: OPENING_REVEAL_MS },
        'plays',
        null,
      ]);
      expect(film.shots.map(shot => shot.overlay)).toEqual(film.shots.map(() => null));
    });

    test('takes no clip showing the plan without its network laid', () => {
      const clips = videoClipsOf(projectOf('full', { plan: PLAN }));
      expect(() =>
        videoFilmOf(
          clips,
          { built: BUILT, planned: null },
          { view: '3d', speed: 2, size: WIDE },
          clips.map(() => narrationOf([], {})),
        ),
      ).toThrow('Missing the network with its plan laid on it');
    });

    test("plays the whole video's history at the speed asked and its plan faster, at its pace, each shot after the one before", () => {
      const { film } = composedOf(projectOf('full', { plan: PLAN }));
      const speedIn = (shot: number) => film.propsAt(film.startOf(shot) + 0.1).speed;
      expect([speedIn(2), speedIn(PLAN_SHOT), speedIn(PLAN_SHOT + 1)]).toEqual([2, 2 * VIDEO_PLAN_PACE, 1]);
      expect(film.shots).toHaveLength(9);
      for (const place of film.shots.keys()) expect(film.startOf(Math.min(place + 1, film.shots.length - 1))).toBeGreaterThanOrEqual(film.startOf(place));
      expect(film.secondsOf(4)).toBe(NUMBERS);
    });

    test("plays a Short's history in its length, whatever the speed asked, and never slower than a video's own", () => {
      const [asked, faster] = [filmOn(BUILT, projectOf('short', { speed: VIDEO_SPEED })), filmOn(BUILT, projectOf('short', { speed: 2 }))];
      expect(asked.secondsOf(2)).toBeCloseTo(SHORT_HISTORY_SECONDS);
      expect(faster.secondsOf(2)).toBeCloseTo(SHORT_HISTORY_SECONDS);
      const playing = asked.propsAt(asked.startOf(2) + 0.1).speed;
      expect(playing).toBeGreaterThan(VIDEO_SPEED);
      expect(faster.propsAt(faster.startOf(2) + 0.1).speed).toBeCloseTo(playing);
      // A history so short it would play slower in its length plays at a video's own.
      const blue = filmOn(NetworkFacts.create(asCity(tinyNetwork()), { hidden: [lineId('red'), lineId('pink'), lineId('green')] }), projectOf('short'));
      expect(blue.propsAt(blue.startOf(2) + 0.1).speed).toBe(VIDEO_SPEED);
      expect(blue.secondsOf(2)).toBeLessThan(SHORT_HISTORY_SECONDS);
    });

    test('slows a plan evenly to say all its narration over it, and plays it at its pace where it fits', () => {
      const own = composedOf(projectOf('full', { plan: PLAN })).film;
      const narration = ['Red runs on.', 'It reaches E.'];
      const slowed = composedOf(projectOf('full', { plan: PLAN, narration }), { 'Red runs on.': 4, 'It reaches E.': 3 });
      const said = slowed.clips[4]?.said.seconds ?? 0;
      expect(own.secondsOf(PLAN_SHOT)).toBeLessThan(said);
      expect(slowed.film.secondsOf(PLAN_SHOT)).toBeCloseTo(said);
      expect(slowed.film.propsAt(slowed.film.startOf(PLAN_SHOT) + 0.1).speed).toBeLessThan(2 * VIDEO_PLAN_PACE);
      // Its history as it was.
      expect(slowed.film.secondsOf(2)).toBe(own.secondsOf(2));
      // Played slower as asked, it lasts longer than a word and its gaps take.
      const brief = composedOf(projectOf('full', { plan: PLAN, narration: ['Red.'], speed: 1 }), { 'Red.': 0.1 });
      expect(brief.clips[4]?.said.seconds).toBeLessThan(composedOf(projectOf('full', { plan: PLAN, speed: 1 })).film.secondsOf(PLAN_SHOT));
      expect(brief.film.propsAt(brief.film.startOf(PLAN_SHOT) + 0.1).speed).toBe(VIDEO_PLAN_PACE);
    });

    test("fits a clip's words said from its start: a play after a hold in it lasts for what they leave, and a hold after it waits until a while after them", () => {
      const words = wordsLasting(80);
      const hold = { framing: FRAMINGS.whole, shows: { holdsMs: 3000, afterWordsMs: null } };
      expect(saidFilmOf([hold, WORDS_PLAY], NOTHING).secondsOf(1)).toBeLessThan(words.seconds - 3);
      expect(saidFilmOf([hold, WORDS_PLAY], words).secondsOf(1)).toBeCloseTo(words.seconds - 3, 1);
      const waiting = { framing: FRAMINGS.whole, shows: { holdsMs: 1000, afterWordsMs: 500 } };
      expect(saidFilmOf([hold, waiting], words).secondsOf(1)).toBeCloseTo(((spokenSpanOf(words)?.toMs ?? 0) + 500 - 3000) / 1000);
      // Nothing said, a hold keeps its own time.
      expect(saidFilmOf([hold, waiting], NOTHING).secondsOf(1)).toBe(1);
    });

    test('leaves a play as it plays where its words take barely longer, within `FIT.seconds` of it', () => {
      const alone = saidFilmOf([WORDS_PLAY], NOTHING).secondsOf(0);
      const words = wordsLasting(alone + FIT.seconds / 2);
      expect(words.seconds).toBeGreaterThan(alone);
      expect(saidFilmOf([WORDS_PLAY], words).secondsOf(0)).toBe(alone);
    });

    test('measures a play for its words `FIT.measures` times at the most: played so fast that its camera keeps most of its time, it is left short of them', () => {
      const alone = saidFilmOf([WORDS_PLAY], NOTHING, 50).secondsOf(0);
      const words = wordsLasting(alone * 1.2);
      const fitted = saidFilmOf([WORDS_PLAY], words, 50).secondsOf(0);
      expect(fitted).toBeGreaterThan(alone);
      expect(fitted).toBeLessThan(words.seconds - FIT.seconds);
    });
  });
});
