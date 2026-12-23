import { engineOf } from '@raillineage/network/engine.utils';
import { NetworkFacts } from '@raillineage/network/facts.service';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import { describe, expect, test } from 'vitest';
import { FREE_CAMERA_PRE_SECONDS } from '../../../src/playback/player.constants';
import { leadInSeconds, playerOf } from '../../../src/playback/player.utils';
import { StepAnimation } from '../../../src/steps/animation.service';
import type { MapProps } from '../../../src/transitMap.types';

describe('PlayerUtils', () => {
  describe('playerOf', () => {
    test('draws each change at the pace of the view the props say as it starts, at the speed they say', () => {
      const facts = NetworkFacts.create(tinyNetwork());
      const engine = engineOf(facts);
      const props: Pick<MapProps, 'speed' | 'leastStepSeconds' | 'viewMode'> = { speed: 2, leastStepSeconds: {}, viewMode: '3d' };
      const player = playerOf(engine, () => props);
      expect(player.speed).toBe(2);
      player.play(facts.playheads.start());
      while (!player.active) player.tick(0.05);
      const { step, drawSeconds } = player.active.animation;
      const context = { index: engine.index, timeline: engine.timeline };
      expect(drawSeconds).toBe(new StepAnimation(step, { ...context, view: '3d' }).drawSeconds);
      props.viewMode = '2d';
      player.rebuild();
      expect(player.active.animation.drawSeconds).toBe(new StepAnimation(step, { ...context, view: '2d' }).drawSeconds);
    });
  });

  describe('leadInSeconds', () => {
    test("waits as long as the camera's move, at 1×, or just a beat for a camera that does not move", () => {
      expect(leadInSeconds(2000, 1.5)).toBe(3);
      expect(leadInSeconds(0, 1.5)).toBe(FREE_CAMERA_PRE_SECONDS);
    });
  });
});
