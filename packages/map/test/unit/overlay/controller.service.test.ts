import { NetworkFacts } from '@raillineage/engine/facts.service';
import { TINY_WITH_HOLE as CITY } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { OverlayController, overlaySubjectOf } from '../../../src/overlay/controller.service';
import { COVERAGE_FADE_SECONDS, GAIN_HOLD_SECONDS, GAIN_SPREAD_SECONDS } from '../../../src/overlay/overlay.constants';
import type { CoverageDrawing } from '../../../src/overlay/overlay.types';
import { coverageImage } from '../../../src/overlay/overlay.utils';
import { NO_COVER } from '../../../src/planning/camera.constants';
import { Film } from '../../../src/planning/film.service';
import type { FilmShot } from '../../../src/planning/film.types';
import type { FilmTime, OverlayRequest } from '../../../src/transitMap.types';
import { PLAIN_TEXT } from '../../support/text.constants';

/** A frame at 60 a second, in seconds. */
const FRAME_SECONDS = 1 / 60;

/** The frames' clock as the first frame of a test shows it, ms: any time will do. */
const FIRST_FRAME_MS = 5000;

/**
 * A controller drawing on a plan's network where it ends, what it paints of coverage written down: B
 * closed since 2021 with no return dated, which comes back as the plan is laid on the network.
 *
 * @returns It, the network, every picture and fade it painted, in order, how often it framed, and the film it draws, which a test may give.
 */
const controllerOf = () => {
  const network = tinyNetwork();
  const spell = [{ from: '2021-01-01' }];
  network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
  const facts = NetworkFacts.create(asCity(network), { plan: planId('extension'), today: toTimestamp('2026-01-01') });
  const pictures: Uint8ClampedArray[] = [];
  const fades: number[] = [];
  const framed = { times: 0 };
  const filmed: { time: FilmTime | null } = { time: null };
  const controller = new OverlayController({
    route: { update: () => {} },
    reach: { update: () => {} },
    coverage: {
      update: (drawing: CoverageDrawing) => {
        if (drawing) pictures.push(drawing.image.pixels);
      },
      fade: shown => {
        fades.push(shown);
      },
    },
    camera: {
      fit: () => {
        framed.times += 1;
      },
    },
    facts: () => facts,
    moment: () => facts.playheads.end(),
    theme: () => 'dark',
    text: () => PLAIN_TEXT,
    filmed: () => filmed.time,
    report: () => {},
  });
  const clock = { now: FIRST_FRAME_MS };
  /**
   * Plays frames for a while, on the frames' clock: the first at its time, each after it a frame later.
   *
   * @param request - What the props ask for.
   * @param seconds - For how long.
   * @param frame - How long each frame takes, seconds: 60 a second, unless told.
   */
  const playFor = (request: OverlayRequest, seconds: number, frame = FRAME_SECONDS) => {
    for (let played = 0; played < seconds; played += frame) {
      controller.follow(request, CITY, clock.now);
      clock.now += frame * 1000;
    }
  };
  return { controller, facts, pictures, fades, framed, filmed, playFor };
};

describe('OverlayController', () => {
  test("brings coverage asked for with its gain in on the frames' clock, from the first frame: the plan's laid on, fading in, held, then what the plan gains spreading to its full reach", () => {
    const { controller, facts, pictures, fades, playFor } = controllerOf();
    const request: OverlayRequest = { kind: 'coverage', metres: 800, gain: true };
    const { before, gained } = facts.coverage(CITY).gain(facts.playheads.laid().cursor, facts.playheads.end().cursor, 800);
    // B, back as the plan is laid on the network, is not the plan's to gain.
    expect(before).not.toEqual(facts.coverage(CITY).cells(facts.playheads.today().cursor, 800));
    controller.draw(request, CITY);
    expect(fades).toEqual([0]);
    expect(pictures).toEqual([coverageImage(before)]);

    playFor(request, COVERAGE_FADE_SECONDS + GAIN_HOLD_SECONDS);
    expect(fades.at(-1)).toBe(1);
    // The coverage it is laid on alone, as long as it is held.
    expect(pictures).toHaveLength(1);

    playFor(request, GAIN_SPREAD_SECONDS + 2 * FRAME_SECONDS);
    expect(pictures.length).toBeGreaterThan(2);
    expect(pictures.at(-1)).toEqual(coverageImage(before, { gained, reached: 800 }));
    expect(pictures.at(-1)).not.toEqual(pictures[0]);
    // Come all the way in, it is painted no more.
    const painted = pictures.length;
    playFor(request, 1);
    expect(pictures).toHaveLength(painted);
  });

  test('fades plain coverage in once, at the moment shown, framing it, and leaves it be as the same coverage is drawn again', () => {
    const { controller, facts, pictures, fades, framed, playFor } = controllerOf();
    const request: OverlayRequest = { kind: 'coverage', metres: 800 };
    controller.draw(request, CITY);
    expect(pictures).toEqual([coverageImage(facts.coverage(CITY).cells(facts.playheads.end().cursor, 800))]);
    expect(framed.times).toBe(1);
    playFor(request, COVERAGE_FADE_SECONDS + FRAME_SECONDS);
    expect(fades[0]).toBe(0);
    expect(fades.at(-1)).toBe(1);
    expect(pictures).toHaveLength(1);
    // Asked for again, as the theme changes, it is the same coverage: it does not fade in again, nor is it framed again.
    controller.draw({ kind: 'coverage', metres: 400 }, CITY);
    expect(fades.at(-1)).toBe(1);
    expect(framed.times).toBe(1);
  });

  test("comes in as far as its time on the frames' clock has it, however the frames fall, and says so until it has", () => {
    const request: OverlayRequest = { kind: 'coverage', metres: 800 };
    const fadedAfter = (frame: number) => {
      const { controller, fades, playFor } = controllerOf();
      expect(controller.comingIn).toBe(false);
      // A frame with nothing over the map paints nothing.
      controller.follow(null, CITY, FIRST_FRAME_MS);
      expect(fades).toEqual([]);
      controller.draw(request, CITY);
      playFor(request, COVERAGE_FADE_SECONDS / 2 + frame, frame);
      return { faded: fades.at(-1), comingIn: controller.comingIn };
    };
    const [smooth, coarse] = [fadedAfter(FRAME_SECONDS), fadedAfter(COVERAGE_FADE_SECONDS / 4)];
    expect([smooth.comingIn, coarse.comingIn]).toEqual([true, true]);
    expect(smooth.faded).toBeCloseTo(coarse.faded!, 9);
    expect(smooth.faded).toBeGreaterThan(0);
    // Come in whole, it says so.
    const { controller, playFor } = controllerOf();
    controller.draw(request, CITY);
    playFor(request, COVERAGE_FADE_SECONDS + 2 * FRAME_SECONDS);
    expect(controller.comingIn).toBe(false);
  });

  test("in a film, has come in as long since the shot that first showed it as the film's time has it, later or earlier, however long since a frame, and frames nothing", () => {
    const { controller, facts, fades, framed, filmed } = controllerOf();
    const request: OverlayRequest = { kind: 'coverage', metres: 800 };
    const held = (seconds: number, overlay: OverlayRequest | null): FilmShot => ({
      facts,
      shows: { holds: facts.playheads.end(), seconds, move: null },
      seen: { viewMode: '2d', camera: 'follow', drift: false, padding: NO_COVER },
      overlay,
    });
    // Two seconds with none, then the same coverage over two shots, then another distance's.
    const film = new Film([held(2, null), held(3, request), held(3, request), held(3, { kind: 'coverage', metres: 400 })], { width: 800, height: 600 });
    const fadedAt = (seconds: number) => {
      filmed.time = { film, seconds };
      controller.follow(request, CITY, FIRST_FRAME_MS);
      return fades.at(-1);
    };
    filmed.time = { film, seconds: 2 + COVERAGE_FADE_SECONDS / 2 };
    controller.draw(request, CITY);
    expect(fades.at(-1)).toBeCloseTo(0.5, 9);
    expect(fadedAt(2 + COVERAGE_FADE_SECONDS / 4)).toBeCloseTo(0.25, 9);
    // In the next shot it is still the one the first showed: come in.
    expect([fadedAt(5.1), controller.comingIn]).toEqual([1, false]);
    expect(fadedAt(2 + COVERAGE_FADE_SECONDS / 2)).toBeCloseTo(0.5, 9);
    // Coverage of another distance is coverage still.
    expect(fadedAt(8.1)).toBe(1);
    expect(framed.times).toBe(0);
  });
});

describe('ControllerUtils', () => {
  describe('overlaySubjectOf', () => {
    test('tells overlays apart by what they are of: a route by its ends and the way drawn, a reach by its start', () => {
      const subjects = [
        overlaySubjectOf({ kind: 'route', from: stationId('a'), to: stationId('b'), option: 0 }),
        overlaySubjectOf({ kind: 'route', from: stationId('b'), to: stationId('a'), option: 0 }),
        overlaySubjectOf({ kind: 'route', from: stationId('a'), to: stationId('b'), option: 1 }),
        overlaySubjectOf({ kind: 'reach', from: stationId('a') }),
        overlaySubjectOf({ kind: 'reach', from: stationId('b') }),
        overlaySubjectOf({ kind: 'coverage', metres: 800 }),
        overlaySubjectOf({ kind: 'coverage', metres: 800, gain: true }),
      ];
      expect(new Set(subjects).size).toBe(subjects.length);
      expect(overlaySubjectOf({ kind: 'reach', from: stationId('a') })).toBe(overlaySubjectOf({ kind: 'reach', from: stationId('a') }));
      // Another distance is the same city: the camera stays where it is.
      expect(overlaySubjectOf({ kind: 'coverage', metres: 400 })).toBe(overlaySubjectOf({ kind: 'coverage', metres: 1200 }));
    });

    test('has none for no overlay', () => {
      expect(overlaySubjectOf(null)).toBeNull();
    });
  });
});
