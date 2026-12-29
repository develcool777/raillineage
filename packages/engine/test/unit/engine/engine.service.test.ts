import { buildPlan } from '@raillineage/parser/plan.utils';
import { asCity, planId, stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { NetworkEngine } from '../../../src/engine/engine.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

describe('NetworkEngine', () => {
  test('indexes the network and plays its history, its dated changes alone', () => {
    const engine = new NetworkEngine(asCity(tinyNetwork()), null);
    expect(engine.timeline.steps.length).toBeGreaterThan(0);
    expect(engine.timeline.steps.every(step => !step.planned)).toBe(true);
    expect(engine.index.coordOf(stationId('a'))).toEqual([0, 51.5]);
  });

  test('indexes a plan built on the network, its stations among them, and plays its sections last', () => {
    const city = asCity(tinyNetwork());
    const engine = new NetworkEngine(city, buildPlan(city, planId('extension')));
    expect(engine.timeline.steps.at(-1)?.planned).toBe(true);
    expect(() => engine.index.coordOf(stationId('e'))).not.toThrow();
    expect(() => new NetworkEngine(city, null).index.coordOf(stationId('e'))).toThrow('Missing station e');
  });
});
