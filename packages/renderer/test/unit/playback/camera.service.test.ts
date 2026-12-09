import { toTimestamp } from '@raillineage/core/date.utils';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import { stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import {
  CHASE_FLIGHT_MAX_MS,
  CHASE_FLIGHT_MS_PER_KM,
  CHASE_FLIGHT_PEAK_ZOOM,
  CHASE_ZOOM,
  FOLLOW_MAX_ZOOM,
  MIN_MOVE_MS,
  OVERVIEW_MAX_ZOOM,
  STATION_MIN_ZOOM,
  VIEW_3D_BEARING,
  VIEW_3D_ENTRY_ZOOM,
  VIEW_3D_PITCH,
  VIEW_TILT_MS,
} from '../../../src/playback/camera.constants';
import { CameraDirector } from '../../../src/playback/camera.service';
import type { CameraSettings } from '../../../src/playback/camera.types';
import { STATION_CARD_ROOM } from '../../../src/steps/animation.constants';
import type { StepAnimation } from '../../../src/steps/animation.service';
import type { ViewMode } from '../../../src/transitMap.types';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { playbackOf } from '../../support/playback.utils';

const PADDING = { top: 10, right: 20, bottom: 30, left: 40 };

/**
 * The camera on a stand-in map, and a step of the tiny network about to play.
 *
 * @param date - A date just before the step: 1905 for red opening B–C–D, 1915 for C opening on red.
 * @returns The camera, the map, the step's animation and where each station is.
 */
const stepAfter = (date: string) => {
  const playback = playbackOf(tinyNetwork());
  playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
  playback.player.skip();
  const fake = fakeMap();
  const coordOf = (station: string) => playback.index.coordOf(stationId(station));
  // The props the camera reads: changed here as the app would change them.
  const settings: CameraSettings = { padding: PADDING, camera: 'follow', streetLevel: 'every', drift: false, viewMode: '2d', speed: 1 };
  const camera = new CameraDirector(fake.map, () => settings);
  const view = (mode: ViewMode) => {
    settings.viewMode = mode;
    camera.tilt();
  };
  return { fake, camera, settings, view, animation: playback.player.active!.animation, coordOf };
};

/**
 * A camera target at a point, facing nowhere in particular.
 *
 * @param point - Where to look from.
 * @returns The target.
 */
const targetAt = (point: [number, number]) => ({ center: point, behind: point, ahead: point });

describe('CameraDirector', () => {
  test('tilts into 3D, coming down to where the buildings stand, and lies flat facing north again', () => {
    const { fake, camera, view } = stepAfter('1905-01-01');
    expect(camera.viewMode).toBe('2d');
    view('3d');
    expect(camera.viewMode).toBe('3d');
    expect(fake.moves[0]).toMatchObject({
      kind: 'ease',
      options: { pitch: VIEW_3D_PITCH, bearing: VIEW_3D_BEARING, zoom: VIEW_3D_ENTRY_ZOOM, duration: VIEW_TILT_MS },
    });
    // Already closer: it stays as close.
    view('2d');
    fake.view.zoom = 17;
    view('3d');
    expect(fake.moves[2]?.options.zoom).toBe(17);
    view('2d');
    expect(fake.moves[3]).toMatchObject({ kind: 'ease', options: { pitch: 0, bearing: 0 } });
    // Asked again for the view it has: nothing.
    view('2d');
    expect(fake.moves).toHaveLength(4);
  });

  test('in 3D, flies to where a line starts growing, at one zoom for any stretch, then stays on its front each frame', () => {
    const { fake, camera, view, animation, coordOf } = stepAfter('1905-01-01');
    view('3d');
    expect(camera.focusStep(animation, new Set(), coordOf, 200)).toBe(MIN_MOVE_MS);
    const start = animation.startPoint()!;
    expect(fake.moves[1]).toMatchObject({ kind: 'fly', target: start, options: { pitch: VIEW_3D_PITCH, zoom: CHASE_ZOOM, duration: MIN_MOVE_MS } });
    // While it flies there, the line is left to it.
    fake.view.moving = true;
    camera.follow(targetAt(coordOf('c')), 0.1, true);
    expect(fake.moves).toHaveLength(2);
    // Then it sits where the line's path says.
    fake.view.moving = false;
    camera.follow(targetAt(coordOf('c')), 0.1, true);
    expect(fake.moves[2]).toMatchObject({ kind: 'jump', target: coordOf('c') });
    // Nothing growing, nothing to follow.
    camera.follow(null, 0.1, true);
    expect(fake.moves).toHaveLength(3);
  });

  test('turned into 3D while a line grows, eases straight into riding along it from where it has grown to, and follows on', () => {
    const { fake, camera, settings, coordOf } = stepAfter('1905-01-01');
    const growing = { center: coordOf('c'), behind: coordOf('b'), ahead: coordOf('d') };
    settings.viewMode = '3d';
    camera.tilt(growing);
    expect(fake.moves.at(-1)).toMatchObject({
      kind: 'ease',
      target: coordOf('c'),
      options: { pitch: VIEW_3D_PITCH, zoom: CHASE_ZOOM, duration: VIEW_TILT_MS },
    });
    camera.follow({ ...growing, center: coordOf('d') }, 0.1, true);
    expect(fake.moves.at(-1)).toMatchObject({ kind: 'jump', target: coordOf('d') });
    // Back flat, it lies flat; into 3D with nothing growing, it only tilts.
    settings.viewMode = '2d';
    camera.tilt(growing);
    expect(fake.moves.at(-1)).toMatchObject({ kind: 'ease', options: { pitch: 0, bearing: 0 } });
    settings.viewMode = '3d';
    camera.tilt(null);
    expect(fake.moves.at(-1)).toMatchObject({ kind: 'ease', options: { bearing: VIEW_3D_BEARING, zoom: VIEW_3D_ENTRY_ZOOM } });
  });

  test('in 3D, flies over the city to where a line starts growing from across it, the farther the longer, never cutting there', () => {
    const { fake, camera, view, animation, coordOf } = stepAfter('1905-01-01');
    view('3d');
    const start = animation.startPoint()!;
    // About 1 km of longitude is 0.0144° here: 10 km off, then farther than the longest flight crosses.
    fake.view.center = [start[0] + 10 * 0.0144, start[1]];
    const flightMs = camera.focusStep(animation, new Set(), coordOf, 200);
    expect(flightMs).toBeCloseTo(10 * CHASE_FLIGHT_MS_PER_KM, -2);
    expect(fake.moves[1]).toMatchObject({ kind: 'fly', target: start, options: { pitch: VIEW_3D_PITCH, zoom: CHASE_ZOOM, duration: flightMs } });
    fake.view.center = [start[0] + 100 * 0.0144, start[1]];
    expect(camera.focusStep(animation, new Set(), coordOf, 200)).toBe(CHASE_FLIGHT_MAX_MS);
    expect(fake.moves.map(move => move.kind)).not.toContain('jump');
  });

  test('in 3D, flies high over the city facing as it did, and turns to face the line only as it grows', () => {
    const { fake, camera, view, animation, coordOf } = stepAfter('1905-01-01');
    view('3d');
    const facing = fake.view.bearing;
    camera.focusStep(animation, new Set(), coordOf, 200);
    const flight = fake.moves.at(-1)!;
    expect(flight).toMatchObject({ kind: 'fly', options: { minZoom: CHASE_FLIGHT_PEAK_ZOOM } });
    expect(flight.options).not.toHaveProperty('bearing');
    // Landed, it faces as it did; the line growing on from b towards d turns it, a little a frame.
    camera.follow({ center: coordOf('c'), behind: coordOf('b'), ahead: coordOf('d') }, 0.1, true);
    const turned = fake.view.bearing;
    expect(turned).not.toBe(facing);
    camera.follow({ center: coordOf('c'), behind: coordOf('b'), ahead: coordOf('d') }, 0.1, true);
    expect(Math.abs(fake.view.bearing - facing)).toBeGreaterThan(Math.abs(turned - facing));
  });

  test('in 3D, comes down to street level only for a stretch when told so, framing any other change from above, still tilted', () => {
    const lone = stepAfter('1915-01-01');
    lone.view('3d');
    lone.settings.streetLevel = 'stretches';
    lone.camera.focusStep(lone.animation, new Set(), lone.coordOf, 1000);
    // From the whole city, in as close as a lone station is framed on the flat map, no closer.
    expect(lone.fake.moves.at(-1)).toMatchObject({ kind: 'fit', options: { pitch: VIEW_3D_PITCH, maxZoom: STATION_MIN_ZOOM } });
    // Every change, as by default: down to it.
    lone.settings.streetLevel = 'every';
    lone.camera.focusStep(lone.animation, new Set(), lone.coordOf, 1000);
    expect(lone.fake.moves.at(-1)).toMatchObject({ kind: 'fly', options: { zoom: CHASE_ZOOM } });
    // A stretch is ridden along either way.
    const stretch = stepAfter('1905-01-01');
    stretch.view('3d');
    stretch.settings.streetLevel = 'stretches';
    stretch.camera.focusStep(stretch.animation, new Set(), stretch.coordOf, 1000);
    expect(stretch.fake.moves.at(-1)).toMatchObject({ kind: 'fly', options: { zoom: CHASE_ZOOM } });
    // A stretch suspended for a spell is swept at once, never ridden: framed from above, still tilted.
    const suspended = stepAfter('1939-01-01');
    suspended.view('3d');
    suspended.settings.streetLevel = 'stretches';
    suspended.camera.focusStep(suspended.animation, new Set(), suspended.coordOf, 1000);
    expect(suspended.fake.moves.at(-1)).toMatchObject({ kind: 'fit', options: { pitch: VIEW_3D_PITCH } });
  });

  test('in 3D, flies across the city the quicker the faster playback goes, never quicker than a calm move', () => {
    const { fake, camera, view, settings, animation, coordOf } = stepAfter('1905-01-01');
    view('3d');
    const start = animation.startPoint()!;
    fake.view.center = [start[0] + 10 * 0.0144, start[1]];
    settings.speed = 2;
    expect(camera.focusStep(animation, new Set(), coordOf, 200)).toBeCloseTo((10 * CHASE_FLIGHT_MS_PER_KM) / 2, -2);
    settings.speed = 8;
    expect(camera.focusStep(animation, new Set(), coordOf, 200)).toBe(MIN_MOVE_MS);
  });

  test('in 3D, drifts round what it looks at while playback plays and the line stands still, easing in, and follows the line again as it grows', () => {
    const { fake, camera, view, settings, animation, coordOf } = stepAfter('1905-01-01');
    view('3d');
    settings.drift = true;
    camera.focusStep(animation, new Set(), coordOf, 1000);
    const held = targetAt(coordOf('c'));
    camera.follow(held, 0.1, true);
    // Held: it turns, a little more each frame as it eases in.
    const bearings = [0, 1, 2].map(() => {
      camera.follow(held, 0.1, true);
      return fake.view.bearing;
    });
    expect(bearings[0]).toBeGreaterThan(0);
    expect(bearings[2]! - bearings[1]!).toBeGreaterThan(bearings[1]! - bearings[0]!);
    // Paused, it stays as it is.
    const moves = fake.moves.length;
    camera.follow(held, 0.1, false);
    expect(fake.view.bearing).toBe(bearings[2]);
    // Nothing growing, it drifts on.
    camera.follow(null, 0.1, true);
    expect(fake.view.bearing).toBeGreaterThan(bearings[2]!);
    // The line grows again: it sits on it once more.
    camera.follow(targetAt(coordOf('d')), 0.1, true);
    expect(fake.moves.slice(moves).at(-1)).toMatchObject({ kind: 'jump', target: coordOf('d') });
  });

  test('never drifts unless the settings say so, nor on the flat map', () => {
    const { fake, camera, view, settings, animation, coordOf } = stepAfter('1905-01-01');
    view('3d');
    camera.focusStep(animation, new Set(), coordOf, 1000);
    camera.follow(null, 0.1, true);
    expect(fake.view.bearing).toBe(0);
    settings.drift = true;
    view('2d');
    camera.follow(null, 0.1, true);
    expect(fake.view.bearing).toBe(0);
  });

  test('follows nothing on the flat map, or when not following', () => {
    const { fake, camera, view, settings, animation, coordOf } = stepAfter('1905-01-01');
    camera.focusStep(animation, new Set(), coordOf, 1000);
    camera.follow(targetAt(coordOf('c')), 0.1, true);
    expect(fake.moves.map(move => move.kind)).toEqual(['fit']);
    view('3d');
    settings.camera = 'overview';
    camera.focusStep(animation, new Set([stationId('a')]), coordOf, 1000);
    camera.follow(targetAt(coordOf('c')), 0.1, true);
    expect(fake.moves.map(move => move.kind)).toEqual(['fit', 'ease', 'fit']);
  });

  test('closes in on a stretch, at least as slowly as a calm move, and stays once it frames it', () => {
    const { fake, camera, animation, coordOf } = stepAfter('1905-01-01');
    expect(camera.focusStep(animation, new Set(), coordOf, 200)).toBe(MIN_MOVE_MS);
    expect(fake.moves[0]).toMatchObject({ kind: 'fit', options: { padding: PADDING, maxZoom: FOLLOW_MAX_ZOOM, duration: MIN_MOVE_MS } });
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    expect(fake.moves).toHaveLength(1);
  });

  test('keeps room beside renamed stations for their cards, written to their right, and pans to make it where it is short', () => {
    const { fake, camera, animation, coordOf } = stepAfter('1924-01-01');
    expect(animation.step.kind).toBe('rename');
    camera.focusStep(animation, new Set(), coordOf, 1000);
    expect(fake.moves[0]?.options.padding).toEqual({
      top: PADDING.top + STATION_CARD_ROOM.top!,
      right: PADDING.right + STATION_CARD_ROOM.right!,
      bottom: PADDING.bottom + STATION_CARD_ROOM.bottom!,
      left: PADDING.left,
    });
    // Close and in view, but too near the right edge for its card: a pan. About 260 pixels right of the
    // middle, in a 1000-pixel view, it would do but for its card.
    fake.view.zoom = 13;
    fake.view.center = coordOf('d');
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    fake.view.center = [coordOf('d')[0] - 0.0225, coordOf('d')[1]];
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
  });

  test('pans to a lone station without diving in, and leaves the camera be where it is already in view', () => {
    const { fake, camera, animation, coordOf } = stepAfter('1915-01-01');
    // From the whole city: in close enough to see it, no closer.
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    expect(fake.moves[0]?.options.maxZoom).toBe(STATION_MIN_ZOOM);
    // Already close and in view: nothing to do.
    fake.view.zoom = 13;
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    // Close, but under a panel over the map's left: a pan.
    fake.view.cover.left = 600;
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    fake.view.cover.left = 0;
    fake.view.center = coordOf('c');
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    // Close but looking elsewhere: a pan, at the same zoom.
    fake.view.center = [1, 51.5];
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    expect(fake.moves[2]?.options.maxZoom).toBe(13);
  });

  test('frames a step with the network around it in overview, and leaves the camera to the user when free', () => {
    const { fake, camera, settings, animation, coordOf } = stepAfter('1905-01-01');
    settings.camera = 'overview';
    camera.focusStep(animation, new Set([stationId('a'), stationId('b')]), coordOf, 1000);
    expect(fake.moves[0]?.options.maxZoom).toBe(OVERVIEW_MAX_ZOOM);
    // A, west of the step, is in the frame.
    expect((fake.moves[0]!.target as [[number, number]])[0][0]).toBe(coordOf('a')[0]);
    settings.camera = 'free';
    fake.view.zoom = 5;
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    expect(fake.moves).toHaveLength(1);
  });

  test('fits a box whatever the mode, keeping room beside it beyond the panels', () => {
    const { fake, camera, settings } = stepAfter('1905-01-01');
    settings.camera = 'free';
    settings.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    camera.fit(
      [
        [0, 0],
        [1, 1],
      ],
      13,
      800,
      { right: 110 },
    );
    expect(fake.moves).toEqual([
      {
        kind: 'fit',
        target: [
          [0, 0],
          [1, 1],
        ],
        options: { padding: { top: 0, right: 110, bottom: 0, left: 0 }, maxZoom: 13, pitch: 0, bearing: 0, duration: 800 },
      },
    ]);
  });

  test('fits a box at the tilt the view is changing to: laid flat from 3D, a fit cut short ends flat, not where the tilt had got', () => {
    const { fake, camera, view } = stepAfter('1905-01-01');
    const box: [[number, number], [number, number]] = [
      [0, 0],
      [1, 1],
    ];
    view('3d');
    camera.fit(box, 13, 800);
    expect(fake.moves.at(-1)?.options).toMatchObject({ pitch: VIEW_3D_PITCH });
    view('2d');
    camera.fit(box, 13, 800);
    expect(fake.moves.at(-1)?.options).toMatchObject({ pitch: 0, bearing: 0 });
  });

  test("fits a box with the room asked for added to the app's own on every side", () => {
    const { fake, camera } = stepAfter('1905-01-01');
    camera.fit(
      [
        [0, 0],
        [1, 1],
      ],
      13,
      800,
      { top: 1, right: 2, bottom: 3, left: 4 },
    );
    expect(fake.moves[0]?.options.padding).toEqual({ top: 11, right: 22, bottom: 33, left: 44 });
  });

  test('frames only the change in follow, not the network already on the map', () => {
    const { fake, camera, animation, coordOf } = stepAfter('1905-01-01');
    camera.focusStep(animation, new Set([stationId('a')]), coordOf, 1000);
    // B, the stretch's west end, not A.
    expect((fake.moves[0]!.target as [[number, number]])[0][0]).toBe(coordOf('b')[0]);
  });

  test('leaves the camera be for a step with nothing to frame', () => {
    const { fake, camera } = stepAfter('1905-01-01');
    const nothing = { cameraPoints: () => [] } as unknown as StepAnimation;
    expect(camera.focusStep(nothing, new Set(), () => [0, 0], 1000)).toBe(0);
    expect(fake.moves).toEqual([]);
  });

  test("moves for a lone station inside the app's padding, and its card's room, on any side, though no panel covers it", () => {
    const { fake, camera, animation, coordOf } = stepAfter('1915-01-01');
    expect(animation.cameraRoom).toBe(STATION_CARD_ROOM);
    fake.view.zoom = 13;
    const [longitude, latitude] = coordOf('c');
    const scale = (512 / 360) * 2 ** 13;
    // The view's centre that draws C at a pixel: the stand-in's projection, 1.6× taller in latitude.
    const centreFor = (x: number, y: number): [number, number] => [longitude - (x - 500) / scale, latitude + (y - 300) / (scale * 1.6)];
    // The edges the station keeps inside, in the 1000 × 600 view: the padding, and its card's room to its right, above and below.
    const left = PADDING.left;
    const right = 1000 - PADDING.right - STATION_CARD_ROOM.right!;
    const top = PADDING.top + STATION_CARD_ROOM.top!;
    const bottom = 600 - PADDING.bottom - STATION_CARD_ROOM.bottom!;
    // Just past each edge, then just inside it.
    for (const [x, y] of [
      [left - 10, 300],
      [right + 10, 300],
      [500, top - 10],
      [500, bottom + 10],
    ] as const) {
      fake.view.center = centreFor(x, y);
      expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    }
    for (const [x, y] of [
      [left + 10, 300],
      [right - 10, 300],
      [500, top + 10],
      [500, bottom - 10],
    ] as const) {
      fake.view.center = centreFor(x, y);
      expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    }
  });
});
