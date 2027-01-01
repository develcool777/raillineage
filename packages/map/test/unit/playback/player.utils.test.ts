import { describe, expect, test } from 'vitest';
import { FREE_CAMERA_PRE_SECONDS } from '../../../src/playback/player.constants';
import { leadInSeconds } from '../../../src/playback/player.utils';

describe('PlayerUtils', () => {
  describe('leadInSeconds', () => {
    test("waits as long as the camera's move, at 1×, or just a beat for a camera that does not move", () => {
      expect(leadInSeconds(2000, 1.5)).toBe(3);
      expect(leadInSeconds(0, 1.5)).toBe(FREE_CAMERA_PRE_SECONDS);
    });
  });
});
