import type { CameraMove, CameraPose } from '../planning/camera.types';
import type { FrameSpan } from '../support/frameSpan.service';
import type { MapProps } from '../transitMap.types';

/** What the camera reads from the map's props: the room to keep clear, how it follows playback, whether it drifts in 3D, the view, and the playback's speed. */
export type CameraSettings = Pick<MapProps, 'padding' | 'camera' | 'drift' | 'viewMode' | 'speed'>;

/**
 * A move of the camera's own, in real time on the frames' clock: a command's (a fit, a station come
 * close to, a step in or out), or a turn of the view, which, the camera following playback, ends on the
 * plan as it moves on.
 */
export type Transition = {
  /** Where it set off. */
  from: CameraPose;
  /** Where it ends: where it was sent; joining the plan, where the plan last had the camera. */
  to: CameraPose;
  /** Its way there; `null` joining the plan, eased afresh each frame to where the plan has gone on to. */
  move: CameraMove | null;
  /** How long it takes, ms. */
  ms: number;
  /** How long since it set off, on the frames' clock, from its first frame. */
  span: FrameSpan;
};
