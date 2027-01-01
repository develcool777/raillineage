import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { PlanInfo } from '@raillineage/engine/facts.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { PlanStatus } from '@raillineage/parser/network.types';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import type { CityVideos } from '@raillineage/parser/video.types';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { videoEndingOn, videosOf } from '@test/support/videos.utils';
import { VIDEO_SPEED } from '~/features/video/video.constants';
import {
  historySpan,
  pageStateOf,
  spokenAddress,
  videoAddressOf,
  videoAskedOf,
  videoCutOf,
  videoNamedOf,
  videoPlanOf,
  videoQueryOf,
  videoSecondsOf,
  frameAt,
  frameSecondsOf,
  videoSetupAddressOf,
} from '~/features/video/video.utils';

/**
 * A plan of a status, as the network gives it.
 *
 * @param id - Its id.
 * @param status - How far it has got.
 * @returns The plan.
 */
const planOf = (id: string, status: PlanStatus): PlanInfo => ({
  id: planId(id),
  name: id,
  otherNames: [],
  status,
  facts: { stations: 0, km: 0, lines: [] },
});

describe('VideoUtils', () => {
  describe('videoCutOf', () => {
    test('makes a tall frame a Short, any other the whole video', () => {
      expect(videoCutOf({ width: 1080, height: 1920 })).toBe('short');
      expect(videoCutOf({ width: 1920, height: 1080 })).toBe('full');
      expect(videoCutOf({ width: 1080, height: 1080 })).toBe('full');
    });
  });

  describe('videoSecondsOf', () => {
    /** Long enough for every time the cases read. */
    const LENGTH = 60;

    test("reads a time the same however the page's clock got there: frames added one at a time, as a recorder moves it, or at once", () => {
      // Started after some frames, as a recording is: its clock a sum of them.
      let clock = 0;
      for (let frame = 0; frame < 74; frame++) clock += 1000 / 30;
      const started = { since: clock, seconds: 0, playing: true };
      for (let frame = 0; frame < 180; frame++) clock += 1000 / 30;
      expect(clock - started.since).not.toBe(6000);
      expect([videoSecondsOf(clock, started, LENGTH), videoSecondsOf(started.since + 6000, started, LENGTH)]).toEqual([6, 6]);
    });

    test('is none before the video is started, and, playing, where it stood then and as far on as the clock has moved, to the microsecond', () => {
      const playing = { since: 1000, seconds: 2.5, playing: true };
      expect([videoSecondsOf(5000, null, LENGTH), videoSecondsOf(1500.25, playing, LENGTH), videoSecondsOf(1000.0004, playing, LENGTH)]).toEqual([
        0, 3.00025, 2.5,
      ]);
    });

    test("stands at the time it was set at as it was set, however fine, a beat's start or the end: the clock alone read to the microsecond", () => {
      // A length past the microsecond, as a film's is.
      const end = LENGTH / 11;
      const still = { since: 1000, seconds: 1 / 3, playing: false };
      expect([videoSecondsOf(90_000, still, LENGTH), videoSecondsOf(1250.0004, { ...still, playing: true }, LENGTH)]).toEqual([1 / 3, 1 / 3 + 0.25]);
      expect([videoSecondsOf(1000, { ...still, seconds: end }, end), videoSecondsOf(90_000, { ...still, seconds: 0, playing: true }, end)]).toEqual([end, end]);
    });

    test('stands where it stood, stood still, however the clock moves; and, playing, stops at its end', () => {
      const still = { since: 1000, seconds: 2.5, playing: false };
      expect([videoSecondsOf(1000, still, LENGTH), videoSecondsOf(90_000, still, LENGTH)]).toEqual([2.5, 2.5]);
      expect(videoSecondsOf(90_000, { ...still, playing: true }, LENGTH)).toBe(LENGTH);
    });
  });

  describe('frameAt', () => {
    test('is frame n at n / fps, the first at the start, as the recorder takes them', () => {
      expect([0, 1 / 60, 0.5, 0.51, 2].map(seconds => frameAt(seconds, 60))).toEqual([0, 1, 30, 30, 120]);
      expect([0.7, 0.71, 74 / 30].map(seconds => frameAt(seconds, 30))).toEqual([21, 21, 74]);
    });

    test("takes a frame's time read to the microsecond, a hair either side of it, for that frame", () => {
      const read = (seconds: number) => Math.round(seconds * 1_000_000) / 1_000_000;
      const frames = Array.from({ length: 600 }, (_, frame) => frame);
      expect(frames.map(frame => frameAt(read(frameSecondsOf(frame, 60)), 60))).toEqual(frames);
      expect(frames.map(frame => frameAt(read(frameSecondsOf(frame, 60)) - 1e-6, 60))).toEqual(frames);
      expect(frames.map(frame => frameAt(read(frameSecondsOf(frame, 60) - 1 / 120), 60))).toEqual(frames.map(frame => Math.max(0, frame - 1)));
    });
  });

  describe('videoPlanOf', () => {
    const plans = [planOf('now', 'under-construction'), planOf('idea', 'concept')];

    test('plays the plan its project names, whatever its status', () => {
      expect(videoPlanOf(plans, false, planId('idea'))?.name).toBe('idea');
    });

    test('plays none unless its project names one, nor one the network does not have', () => {
      expect(videoPlanOf(plans, false, null)).toBeNull();
      expect(videoPlanOf(plans, false, planId('nowhere'))).toBeNull();
    });

    test('plays none after a network never built, whose history is its plan', () => {
      expect(videoPlanOf(plans, true, planId('idea'))).toBeNull();
    });
  });

  describe('videoNamedOf', () => {
    const videos: CityVideos = {
      videos: [
        { ...videoEndingOn(planId('now')), id: 'now-built' },
        { ...videoEndingOn(planId('idea')), id: 'idea-drawn' },
      ],
      pronunciations: {},
    };

    test("finds the video its address names among its city's", () => {
      expect(videoNamedOf(videos, 'idea-drawn')?.plan).toBe('idea');
    });

    test('finds none for an id none of them has, nor for none named, the history then playing alone', () => {
      expect(videoNamedOf(videos, 'nowhere')).toBeNull();
      expect(videoNamedOf(videos, null)).toBeNull();
      expect(videoNamedOf(videosOf(null), 'idea-drawn')).toBeNull();
    });
  });

  describe('historySpan', () => {
    test("spans the year the network opened to its last change's, a plan built on it left out", () => {
      expect(historySpan({ from: toTimestamp('1960-11-06'), to: toTimestamp('2023-01-01') })).toBe('1960 – 2023');
      // The tiny network's first line opened in 1900, a year after its history starts; pink became a line of its own last.
      expect(historySpan(NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') }).span())).toBe('1900 – 1990');
    });

    test('names the one year of a history in one year, and nothing for a network never built', () => {
      expect(historySpan({ from: toTimestamp('1960-11-06'), to: toTimestamp('1960-12-01') })).toBe('1960');
      expect(historySpan(null)).toBe('');
    });
  });

  describe('pageStateOf', () => {
    const ready = { loaded: true, started: false, over: false, settled: true };

    test('tells a recorder loading until the video is composed and its map ready, then ready, playing once started, and over at its end', () => {
      expect([{ ...ready, loaded: false }, ready, { ...ready, started: true }, { ...ready, started: true, over: true }].map(pageStateOf)).toEqual([
        'loading',
        'ready',
        'playing',
        'done',
      ]);
    });

    test("is not ready while the city's outline or its sentences' lengths are still coming: the take would miss them", () => {
      expect(pageStateOf({ ...ready, settled: false })).toBe('loading');
      expect(pageStateOf({ ...ready, started: true, settled: false })).toBe('playing');
    });
  });

  describe('videoAskedOf', () => {
    test('reads what the address asks: the video as written, flat only if asked, a speed offered, a value repeated none', () => {
      expect(videoAskedOf({})).toEqual({ video: null, view: '3d', speed: VIDEO_SPEED });
      expect(videoAskedOf({ video: 'kyiv-2070', view: '2d', speed: '2' })).toEqual({ video: 'kyiv-2070', view: '2d', speed: 2 });
      expect(videoAskedOf({ speed: '1.25', view: '3d' })).toMatchObject({ view: '3d', speed: 1.25 });
      expect(videoAskedOf({ speed: '3' }).speed).toBe(VIDEO_SPEED);
      expect(videoAskedOf({ video: ['kept', 'other'], speed: ['2'] })).toMatchObject({ video: null, speed: VIDEO_SPEED });
    });
  });

  describe('videoQueryOf', () => {
    test('writes what is asked as the address reads it back, the speed only if not the video’s own', () => {
      expect(videoQueryOf({ video: 'kyiv-2070', view: '3d', speed: VIDEO_SPEED })).toBe('video=kyiv-2070');
      expect(videoQueryOf({ video: null, view: '3d', speed: VIDEO_SPEED })).toBe('');
      const asked = { video: 'kyiv-2070', view: '2d' as const, speed: 1.25 };
      expect(videoQueryOf(asked)).toBe('video=kyiv-2070&view=2d&speed=1.25');
      expect(videoAskedOf(Object.fromEntries(new URLSearchParams(videoQueryOf(asked))))).toEqual(asked);
    });
  });

  describe('videoAddressOf', () => {
    test("opens the city's video as it is recorded, as asked, with no ? for nothing asked", () => {
      expect(videoAddressOf('kyiv', { video: 'kyiv-2070', view: '2d', speed: VIDEO_SPEED })).toBe('/kyiv/preview?video=kyiv-2070&view=2d');
      expect(videoAddressOf('kyiv', { video: null, view: '3d', speed: VIDEO_SPEED })).toBe('/kyiv/preview');
    });
  });

  describe('videoSetupAddressOf', () => {
    test("opens the city's video setup as asked, the city's own page in the studio, at its slash", () => {
      expect(videoSetupAddressOf('london', { video: null, view: '2d', speed: 2 })).toBe('/london/?view=2d&speed=2');
      expect(videoSetupAddressOf('kyiv', { video: null, view: '3d', speed: VIDEO_SPEED })).toBe('/kyiv/');
    });
  });

  describe('spokenAddress', () => {
    test('says an address without its scheme or its last slash', () => {
      expect(spokenAddress('https://example.org/')).toBe('example.org');
      expect(spokenAddress('http://localhost:5180/')).toBe('localhost:5180');
    });
  });
});
