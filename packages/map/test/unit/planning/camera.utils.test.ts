import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId, planId, segmentId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import {
  CHASE_FLIGHT_MAX_MS,
  CHASE_FLIGHT_MS_PER_KM,
  DRIFT_DEGREES_PER_SECOND,
  EDGE_SLACK_PX,
  MIN_MOVE_MS,
  OPENING_SIDE_PADDING,
  STATION_CARD_ROOM,
  VIEW_3D_BEARING,
  VIEW_3D_ENTRY_ZOOM,
  VIEW_3D_PITCH,
  VIEW_TILT_MS,
} from '../../../src/planning/camera.constants';
import type { CameraFrame, CameraPose } from '../../../src/planning/camera.types';
import {
  approachOf,
  chaseFlightMsOf,
  courseOf,
  driftedBearing,
  driftsIn,
  framesAt,
  fittingOf,
  framingMsOf,
  framingOf,
  hasInView,
  middleOf,
  openingPaddingOf,
  overviewStationsOf,
  paddingWith,
  ridesAlong,
  seenAs,
  standingAfter,
  tiltOf,
  turnOf,
} from '../../../src/planning/camera.utils';
import { easedAt } from '../../../src/planning/flight.utils';
import { fitOf, lngLatAt, mercatorOf, worldPixelsAt } from '../../../src/planning/mercator.utils';
import { chaseOf } from '../../../src/planning/ride.utils';
import { ONE_KM } from '../../support/stepFrames.constants';
import type { StartedStep } from '../../support/stepFrames.types';
import { stepAfter, stretchIn, withBranch } from '../../support/stepFrames.utils';

/** A frame with no panel over it. */
const FRAME: CameraFrame = { width: 1000, height: 600, cover: { top: 0, right: 0, bottom: 0, left: 0 } };
/** Room kept round what is framed. */
const PADDING = { top: 50, bottom: 50, left: 50, right: 50 };

/**
 * What a step frames, by its points as text: the order they come in left out.
 *
 * @param step - The step started.
 * @returns Its points.
 */
const framedBy = ({ animation, playback }: StartedStep): Set<string> =>
  new Set(framingOf(animation.change, playback.facts).points.map(point => point.join(',')));

/**
 * The stretch a step rides, as it is ridden.
 *
 * @param step - The step started.
 * @returns Its course.
 */
const courseIn = ({ animation, playback }: StartedStep) =>
  required(courseOf(animation.change, animation.timing, playback.facts) ?? undefined, 'the stretch ridden');

describe('CameraUtils', () => {
  describe('framingOf', () => {
    test('frames something of every kind of change', () => {
      // B closed for a spell on red: a station's suspension and its return, as well as the tiny network's own.
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      const facts = NetworkFacts.create(asCity(network), { plan: planId('extension') });
      const changes = facts.changes();
      expect(new Set(changes.map(change => change.kind))).toEqual(
        new Set(['open', 'resume', 'close', 'suspend', 'infill', 'stationResume', 'stationClose', 'stationSuspend', 'rename', 'identity']),
      );
      expect(changes.filter(change => framingOf(facts.changeOnMap(change.index), facts).points.length === 0)).toEqual([]);
    });

    test("frames the whole of a stretch opening, its track, and keeps no room for a card: a line's stations have none", () => {
      const step = stepAfter(tinyNetwork(), '1905-01-01');
      const { facts } = step.playback;
      expect(framingOf(step.animation.change, facts)).toEqual({
        points: [...facts.trackOf(segmentId('b', 'c')).coordinates, ...facts.trackOf(segmentId('c', 'd')).coordinates],
        room: {},
      });
    });

    test("frames the stretch away for a spell itself, not its line's whole track: the same as it closes and as it comes back", () => {
      // Green runs C – D from 1970, and on to E of its own, suspended there 1980 – 1985.
      const network = tinyNetwork();
      network.stations[stationId('e')] = { name: 'E', coordinate: [4 * ONE_KM, 51.5] };
      network.segments.push({
        stationA: stationId('d'),
        stationB: stationId('e'),
        lines: { [lineId('green')]: { open: '1970-01-01', suspended: [{ from: '1980-01-01', until: '1985-01-01' }] } },
        coordinates: [
          [3 * ONE_KM, 51.5],
          [4 * ONE_KM, 51.5],
        ],
      });
      const away = stepAfter(network, '1979-01-01');
      expect(framedBy(away)).toEqual(new Set([3, 4].map(km => `${km * ONE_KM},51.5`)));
      expect(framedBy(stepAfter(network, '1984-01-01'))).toEqual(framedBy(away));
    });

    test('frames a lone station as it opens on its line, closes or is renamed, the first of a day alone', () => {
      const framedAfter = (date: string, station: string, network = tinyNetwork()) => {
        const step = stepAfter(network, date);
        return [framingOf(step.animation.change, step.playback.facts).points, [step.playback.facts.coordinateOf(stationId(station))]];
      };
      for (const [date, station] of [
        ['1915-01-01', 'c'],
        ['1959-01-01', 'd'],
        ['1924-01-01', 'd'],
      ] as const) {
        const [framed, expected] = framedAfter(date, station);
        expect(framed).toEqual(expected);
      }
      const network = tinyNetwork();
      network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
      const [framed, expected] = framedAfter('1924-01-01', 'b', network);
      expect(framed).toEqual(expected);
    });

    test('keeps room beside a station for the card it writes there', () => {
      const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
      const network = tinyNetwork();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
      const { animation, playback } = stepAfter(network, '1915-01-01');
      expect(animation.change.kind).toBe('stationSuspend');
      expect(framingOf(animation.change, playback.facts).room).toBe(STATION_CARD_ROOM);
    });

    test('frames the track on the map as a line takes its own colour, not track it reaches later', () => {
      const network = tinyNetwork();
      // Pink reaches C – D only in 2000, after it took its own colour.
      network.segments[2]!.lines[lineId('pink')] = { open: '2000-01-01' };
      const { animation, playback } = stepAfter(network, '1989-01-01');
      expect(animation.change.kind).toBe('identity');
      expect(framingOf(animation.change, playback.facts).points).toEqual(playback.facts.trackOf(segmentId('a', 'b')).coordinates);
    });
  });

  describe('courseOf', () => {
    test('rides an opening from where it grows from to where it has grown to, as long as it is drawn', () => {
      const step = stepAfter(tinyNetwork(), '1905-01-01');
      const course = courseIn(step);
      const { facts } = step.playback;
      expect([course.backwards, course.drawSeconds]).toEqual([false, step.animation.timing.drawSeconds]);
      expect(chaseOf(course, 0).center).toEqual([ONE_KM, 51.5]);
      expect(chaseOf(course, course.drawSeconds).center).toEqual(facts.coordinateOf(stationId('d')));
    });

    test('rides a closure back from its far end to the network that stays, facing the way its front goes', () => {
      // Blue closes D – E alone in 1951: E leaves the map, D stays on red.
      const network = withBranch();
      network.segments.at(-1)!.lines[lineId('blue')]!.close = '1951-01-01';
      const step = stepAfter(network, '1950-06-01');
      const course = courseIn(step);
      const { facts } = step.playback;
      expect(course.backwards).toBe(true);
      expect(chaseOf(course, 0).center).toEqual(facts.coordinateOf(stationId('e')));
      expect(chaseOf(course, course.drawSeconds).center).toEqual(facts.coordinateOf(stationId('d')));
      const half = chaseOf(course, course.drawSeconds / 2);
      expect(half.ahead[0]).toBeLessThan(half.behind[0]);
    });

    test('rides nothing but a stretch opening or closing for good: not one away for a spell, nor back, nor a station', () => {
      for (const date of ['1939-01-01', '1944-01-01', '1915-01-01']) {
        const { animation, playback } = stepAfter(tinyNetwork(), date);
        expect(courseOf(animation.change, animation.timing, playback.facts)).toBeNull();
      }
    });

    test('rides nothing where a stretch has no way through to follow', () => {
      const { animation, playback } = stepAfter(tinyNetwork(), '1905-01-01');
      const nowhere = { ...animation.change, stretch: { ...stretchIn(animation.change), path: [] } };
      expect(courseOf(nowhere, animation.timing, playback.facts)).toBeNull();
    });
  });

  describe('overviewStationsOf', () => {
    test('frames a change with the stations on the map before it has its say: one closed for a spell among them, not one it opens', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      const facts = NetworkFacts.create(asCity(network));
      // C opens on red in 1920, while B is closed for its spell.
      const infill = facts.changes().find(change => change.kind === 'infill')!;
      expect([...overviewStationsOf(facts, infill.index)]).toEqual(['a', 'b', 'd']);
    });

    test('frames a stretch opening with the stations on the map before it, not those it brings as it has its say', () => {
      // Red's 1910 stretch from B, its one stop D at its end: the next change after 1905.
      const facts = NetworkFacts.create(asCity(tinyNetwork()));
      expect([...overviewStationsOf(facts, facts.playheads.on(toTimestamp('1905-01-01')).cursor)]).toEqual(['a', 'b']);
    });
  });

  describe('ridesAlong', () => {
    test('rides along a stretch ridden only in 3D, following', () => {
      expect(ridesAlong({ viewMode: '3d', camera: 'follow' }, { ridden: true })).toBe(true);
      expect(ridesAlong({ viewMode: '2d', camera: 'follow' }, { ridden: true })).toBe(false);
      expect(ridesAlong({ viewMode: '3d', camera: 'overview' }, { ridden: true })).toBe(false);
      expect(ridesAlong({ viewMode: '3d', camera: 'follow' }, { ridden: false })).toBe(false);
    });
  });

  describe('driftsIn', () => {
    test('drifts only in 3D, following, as asked', () => {
      expect(driftsIn({ viewMode: '3d', camera: 'follow', drift: true })).toBe(true);
      expect(driftsIn({ viewMode: '2d', camera: 'follow', drift: true })).toBe(false);
      expect(driftsIn({ viewMode: '3d', camera: 'free', drift: true })).toBe(false);
      expect(driftsIn({ viewMode: '3d', camera: 'follow', drift: false })).toBe(false);
    });
  });

  describe('driftedBearing', () => {
    test('turns on from still, easing up to its own speed, never past it', () => {
      expect(driftedBearing(10, 0)).toBe(10);
      const speedAt = (seconds: number) => (driftedBearing(10, seconds + 0.001) - driftedBearing(10, seconds)) / 0.001;
      expect(speedAt(0)).toBeLessThan(0.01);
      expect(speedAt(0.5)).toBeGreaterThan(0);
      expect(speedAt(0.5)).toBeLessThan(DRIFT_DEGREES_PER_SECOND);
      expect(speedAt(20)).toBeCloseTo(DRIFT_DEGREES_PER_SECOND, 2);
      const speeds = Array.from({ length: 100 }, (_, step) => speedAt(step / 5));
      expect(speeds.every((speed, step) => step === 0 || speed >= (speeds[step - 1] ?? 0))).toBe(true);
    });
  });

  describe('framingMsOf', () => {
    test('takes as long as asked, never less than a calm move', () => {
      expect(framingMsOf(1500)).toBe(1500);
      expect(framingMsOf(100)).toBe(MIN_MOVE_MS);
    });
  });

  describe('chaseFlightMsOf', () => {
    test('flies the longer the farther, up to its longest, the quicker the faster playback goes, never under a framing', () => {
      expect(chaseFlightMsOf(5, 1, 0)).toBe(5 * CHASE_FLIGHT_MS_PER_KM);
      expect(chaseFlightMsOf(5, 2, 0)).toBe((5 * CHASE_FLIGHT_MS_PER_KM) / 2);
      expect(chaseFlightMsOf(Infinity, 1, 0)).toBe(CHASE_FLIGHT_MAX_MS);
      expect(chaseFlightMsOf(0, 1, 0)).toBe(MIN_MOVE_MS);
      expect(chaseFlightMsOf(0, 1, 1500)).toBe(1500);
    });
  });

  describe('tiltOf', () => {
    test('keeps the way a camera faces in 3D, tilted; flat, facing north', () => {
      expect(tiltOf({ bearing: 33 }, '3d')).toEqual({ bearing: 33, pitch: VIEW_3D_PITCH });
      expect(tiltOf({ bearing: 33 }, '2d')).toEqual({ bearing: 0, pitch: 0 });
    });
  });

  describe('seenAs', () => {
    test('into 3D, tilts, a little from the side, down to where the buildings stand at least; flat, lies flat facing north where it is', () => {
      const pose = { center: [14.42, 50.08] as LngLat, zoom: 12, bearing: 33, pitch: 0 };
      expect(seenAs(pose, '3d')).toEqual({ center: pose.center, zoom: VIEW_3D_ENTRY_ZOOM, bearing: VIEW_3D_BEARING, pitch: VIEW_3D_PITCH });
      expect(seenAs({ ...pose, zoom: 17 }, '3d').zoom).toBe(17);
      expect(seenAs({ ...pose, pitch: 60 }, '2d')).toEqual({ center: pose.center, zoom: 12, bearing: 0, pitch: 0 });
    });
  });

  describe('turnOf', () => {
    test('turns the camera where it is as the map is now seen, eased as MapLibre eases, to as it is then', () => {
      const pose = { center: [0.02, 51.5] as LngLat, zoom: 12, bearing: 0, pitch: 0 };
      const turn = turnOf(pose, '3d');
      const midway = turn(0.5).pitch;
      expect([turn(0).pitch, midway > 0 && midway < VIEW_3D_PITCH, turn(1)]).toEqual([0, true, seenAs(pose, '3d')]);
    });
  });

  describe('fittingOf', () => {
    test("flies to frame a box as close as fits it in the room kept, up to a zoom, keeping the view's tilt; none where the room leaves nowhere to frame in", () => {
      const pose = { center: [0, 51.5] as LngLat, zoom: 10, bearing: 30, pitch: 60 };
      const box: [LngLat, LngLat] = [
        [0.01, 51.49],
        [0.05, 51.51],
      ];
      const fit = required(fitOf(box, FRAME, PADDING, 13, 30) ?? undefined, 'room');
      expect(required(fittingOf(pose, box, { viewMode: '3d', padding: PADDING, frame: FRAME }, 13) ?? undefined, 'a flight')(1)).toEqual({
        ...fit,
        bearing: 30,
        pitch: VIEW_3D_PITCH,
      });
      expect(fittingOf(pose, box, { viewMode: '2d', padding: { ...PADDING, top: 300, bottom: 300 }, frame: FRAME }, 13)).toBeNull();
    });
  });

  describe('approachOf', () => {
    test("comes to a point at least so close, keeping the view's tilt; closer already, as close", () => {
      const pose = { center: [0, 51.5] as LngLat, zoom: 10, bearing: 30, pitch: 60 };
      expect(approachOf(pose, [0.02, 51.5], 15.5, '3d')(1)).toEqual({ center: [0.02, 51.5], zoom: 15.5, bearing: 30, pitch: VIEW_3D_PITCH });
      expect(approachOf({ ...pose, zoom: 17 }, [0.02, 51.5], 15.5, '2d')(1)).toEqual({ center: [0.02, 51.5], zoom: 17, bearing: 0, pitch: 0 });
    });
  });

  describe('openingPaddingOf', () => {
    test("keeps the app's room at the top and the foot, narrow at the sides, and the panels over the edges besides", () => {
      expect(openingPaddingOf({ top: 10, right: 20, bottom: 30, left: 40 }, { top: 1, right: 2, bottom: 3, left: 4 })).toEqual({
        top: 11,
        bottom: 33,
        left: OPENING_SIDE_PADDING + 4,
        right: OPENING_SIDE_PADDING + 2,
      });
    });
  });

  describe('standingAfter', () => {
    test("rises or falls from where it stood to where it goes over the tilt's time, eased as it is, and stays there", () => {
      expect([0, VIEW_TILT_MS / 2, VIEW_TILT_MS, 5 * VIEW_TILT_MS].map(elapsed => standingAfter(0, 1, elapsed))).toEqual([0, easedAt(0.5), 1, 1]);
      expect(standingAfter(0.4, 0, VIEW_TILT_MS / 2)).toBeCloseTo(0.4 * (1 - easedAt(0.5)), 9);
    });
  });

  describe('paddingWith', () => {
    test("keeps the app's room and the room asked beyond it", () => {
      expect(paddingWith(PADDING, { right: 440, top: 10 })).toEqual({ top: 60, bottom: 50, left: 50, right: 490 });
      expect(paddingWith(PADDING, { bottom: 7, left: 3 })).toEqual({ top: 50, bottom: 57, left: 53, right: 50 });
      expect(paddingWith(PADDING, {})).toEqual(PADDING);
    });
  });

  describe('framesAt', () => {
    test('is where a fit would put the camera: its centre within a pixel of it, at about its zoom', () => {
      const framing = { center: [14.42, 50.08] as LngLat, zoom: 13 };
      const pose = { ...framing, bearing: 0, pitch: 0 };
      expect(framesAt(pose, framing)).toBe(true);
      expect(framesAt({ ...pose, zoom: 13.5 }, framing)).toBe(true);
      expect(framesAt({ ...pose, zoom: 14 }, framing)).toBe(false);
      expect(framesAt({ ...pose, center: [14.43, 50.08] }, framing)).toBe(false);
    });
  });

  describe('hasInView', () => {
    const points: LngLat[] = [
      [14.4, 50.07],
      [14.44, 50.09],
    ];
    const framing = required(fitOf([points[0]!, points[1]!], FRAME, PADDING, 15.5, 0) ?? undefined, 'a fit');

    test('has some points in view where each is inside the frame, clear of its padding, at about the zoom they would be framed at', () => {
      expect(hasInView({ ...framing, bearing: 0, pitch: 0 }, points, framing, FRAME, PADDING)).toBe(true);
      expect(hasInView({ ...framing, zoom: framing.zoom - 0.5, bearing: 0, pitch: 0 }, points, framing, FRAME, PADDING)).toBe(true);
    });

    test('has not where one is off the frame, or under the padding, or the camera is much farther out than they would be framed from', () => {
      expect(hasInView({ ...framing, center: [14.45, 50.08], bearing: 0, pitch: 0 }, points, framing, FRAME, PADDING)).toBe(false);
      // The two fill the room's height: more room kept above puts the northern one under it.
      expect(hasInView({ ...framing, bearing: 0, pitch: 0 }, points, framing, FRAME, { ...PADDING, top: 50 + 20 * EDGE_SLACK_PX })).toBe(false);
      expect(hasInView({ ...framing, zoom: framing.zoom - 1.5, bearing: 0, pitch: 0 }, points, framing, FRAME, PADDING)).toBe(false);
    });

    test('counts a point in view up to a rounding past each edge of the room, wherever the panels and the padding leave it', () => {
      // Panels over every edge, and room kept inside them: the room is 240 to 900 across, 40 to 520 down.
      const frame: CameraFrame = { width: 1000, height: 600, cover: { top: 30, right: 80, bottom: 50, left: 200 } };
      const padding = { top: 10, right: 20, bottom: 30, left: 40 };
      const pose: CameraPose = { center: [14.42, 50.08], zoom: 13, bearing: 0, pitch: 0 };
      // Facing north, the camera's centre shows at the middle of what the panels leave: (560, 290).
      const [centerX, centerY] = mercatorOf(pose.center);
      const scale = worldPixelsAt(pose.zoom);
      const shownAt = (x: number, y: number) => hasInView(pose, [lngLatAt([centerX + (x - 560) / scale, centerY + (y - 290) / scale])], pose, frame, padding);
      const [near, past] = [EDGE_SLACK_PX / 2, (3 * EDGE_SLACK_PX) / 2];
      expect([shownAt(240 - near, 300), shownAt(900 + near, 300), shownAt(500, 40 - near), shownAt(500, 520 + near)]).toEqual([true, true, true, true]);
      expect([shownAt(240 - past, 300), shownAt(900 + past, 300), shownAt(500, 40 - past), shownAt(500, 520 + past)]).toEqual([false, false, false, false]);
    });
  });

  describe('middleOf', () => {
    test("is a box's middle", () => {
      expect(
        middleOf([
          [14, 50],
          [15, 51],
        ]),
      ).toEqual([14.5, 50.5]);
    });
  });
});
