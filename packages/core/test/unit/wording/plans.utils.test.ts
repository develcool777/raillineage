import { describe, expect, test } from 'vitest';
import { planStatusSaid } from '../../../src/wording/plans.utils';

describe('PlansUtils', () => {
  describe('planStatusSaid', () => {
    test('says how far each kind of plan got', () => {
      expect((['under-construction', 'planned', 'proposed', 'concept', 'abandoned'] as const).map(planStatusSaid)).toEqual([
        'Under construction',
        'Planned',
        'Proposed',
        'Concept',
        'Abandoned',
      ]);
    });
  });
});
