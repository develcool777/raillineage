import { FREE_CAMERA_PRE_SECONDS } from './player.constants';

/**
 * How long a change waits before it draws, at 1×, from when the camera sets off to it, once the camera
 * has said how long its move takes: as long as the move, or, for a camera that does not move, just a beat.
 *
 * @param moveMs - The camera's move, ms: 0 for none.
 * @param speed - The playback's speed.
 * @returns The wait, seconds at 1× (`Player.retimeLeadIn`).
 */
export const leadInSeconds = (moveMs: number, speed: number): number => (moveMs === 0 ? FREE_CAMERA_PRE_SECONDS : (moveMs / 1000) * speed);
