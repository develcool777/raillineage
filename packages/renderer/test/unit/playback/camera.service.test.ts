import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import {
  CHASE_FLIGHT_MAX_MS,
  CHASE_FLIGHT_MS_PER_KM,
  CHASE_FLIGHT_PEAK_ZOOM,
  CLOSE_UP_ZOOM,
  MIN_MOVE_MS,
  OVERVIEW_MAX_ZOOM,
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
  const playback = playbackOf(asCity(tinyNetwork()));
  playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
  playback.player.skip();
  const fake = fakeMap();
  const coordOf = (station: string) => playback.facts.coordinateOf(stationId(station));
  // The props the camera reads: changed here as the app would change them.
  const settings: CameraSettings = { padding: PADDING, camera: 'follow', drift: false, viewMode: '2d', speed: 1 };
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
    expect(fake.moves[1]).toMatchObject({ kind: 'fly', target: start, options: { pitch: VIEW_3D_PITCH, zoom: CLOSE_UP_ZOOM, duration: MIN_MOVE_MS } });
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
      options: { pitch: VIEW_3D_PITCH, zoom: CLOSE_UP_ZOOM, duration: VIEW_TILT_MS },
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
    expect(fake.moves[1]).toMatchObject({ kind: 'fly', target: start, options: { pitch: VIEW_3D_PITCH, zoom: CLOSE_UP_ZOOM, duration: flightMs } });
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

  test('in 3D, rides along a stretch opening, and frames any other change still tilted, down to street level', () => {
    // A stretch is ridden along.
    const stretch = stepAfter('1905-01-01');
    stretch.view('3d');
    stretch.camera.focusStep(stretch.animation, new Set(), stretch.coordOf, 1000);
    expect(stretch.fake.moves.at(-1)).toMatchObject({ kind: 'fly', options: { zoom: CLOSE_UP_ZOOM } });
    // A lone station, and a stretch suspended for a spell, swept at once, never ridden: framed, still tilted, as close as a street.
    for (const date of ['1915-01-01', '1939-01-01']) {
      const framed = stepAfter(date);
      framed.view('3d');
      framed.camera.focusStep(framed.animation, new Set(), framed.coordOf, 1000);
      expect(framed.fake.moves.at(-1)).toMatchObject({ kind: 'fit', options: { pitch: VIEW_3D_PITCH, maxZoom: CLOSE_UP_ZOOM } });
    }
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
    expect(fake.moves[0]).toMatchObject({ kind: 'fit', options: { padding: PADDING, maxZoom: CLOSE_UP_ZOOM, duration: MIN_MOVE_MS } });
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    expect(fake.moves).toHaveLength(1);
  });

  test('keeps room beside a renamed station for its label, written to its right, and pans to make it where it is short', () => {
    const { fake, camera, animation, coordOf } = stepAfter('1924-01-01');
    expect(animation.change.kind).toBe('rename');
    camera.focusStep(animation, new Set(), coordOf, 1000);
    expect(fake.moves[0]?.options.padding).toEqual({
      top: PADDING.top + STATION_CARD_ROOM.top!,
      right: PADDING.right + STATION_CARD_ROOM.right!,
      bottom: PADDING.bottom + STATION_CARD_ROOM.bottom!,
      left: PADDING.left,
    });
    // Framed so, it stays; centred on it, its label short of room, it pans to make it.
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    fake.view.center = coordOf('d');
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
  });

  test('comes down to a lone station, as close as a street, and goes to it wherever else it is in view: it stays only where it frames it', () => {
    const { fake, camera, animation, coordOf } = stepAfter('1915-01-01');
    // From the whole city: down to street level.
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    expect(fake.moves[0]?.options.maxZoom).toBe(CLOSE_UP_ZOOM);
    // Framed: nothing to do.
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    const framed = fake.view.center;
    const scale = (512 / 360) * 2 ** CLOSE_UP_ZOOM;
    // In view, a hundred pixels off, as a wide frame or a drift leaves it: to it, so every change has the camera on it.
    fake.view.center = [framed[0] + 100 / scale, framed[1]];
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    // Seen from the city, centred, it is still too far: down to it.
    fake.view.zoom = 13;
    fake.view.center = coordOf('c');
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    // Framed, then a panel over the map's left: a pan, to frame it in the rest.
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(0);
    fake.view.cover.left = 600;
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    // Close but looking elsewhere: there, as close.
    fake.view.center = [1, 51.5];
    expect(camera.focusStep(animation, new Set(), coordOf, 1000)).toBe(1000);
    expect(fake.moves.at(-1)?.options.maxZoom).toBe(CLOSE_UP_ZOOM);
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

  test("in overview, leaves the camera be while a lone station is in view, and moves for one inside the app's padding, and its card's room, on any side", () => {
    // D renamed: its card stands to its right.
    const { fake, camera, settings, animation, coordOf } = stepAfter('1924-01-01');
    expect(animation.cameraRoom).toBe(STATION_CARD_ROOM);
    settings.camera = 'overview';
    fake.view.zoom = OVERVIEW_MAX_ZOOM;
    const [longitude, latitude] = coordOf('d');
    const scale = (512 / 360) * 2 ** OVERVIEW_MAX_ZOOM;
    // The view's centre that draws D at a pixel: the stand-in's projection, 1.6× taller in latitude.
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
