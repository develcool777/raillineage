import { asCity, planId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { NetworkEngine } from '../../../src/engine/engine.service';
import { engineOf } from '../../../src/engine/engine.utils';
import { NetworkFacts } from '../../../src/facts/facts.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

describe('EngineUtils', () => {
  describe('engineOf', () => {
    test("hands the renderer the raw network behind a network's facts, the one its city shows that way, whoever asked", () => {
      const city = asCity(tinyNetwork());
      const facts = NetworkFacts.create(city);
      const engine = engineOf(facts);
      expect(engine).toBeInstanceOf(NetworkEngine);
      expect(engineOf(facts)).toBe(engine);
      expect(engineOf(NetworkFacts.create(city))).toBe(engine);
      expect(engineOf(NetworkFacts.create(city, { plan: planId('extension') }))).not.toBe(engine);
    });
  });
});
