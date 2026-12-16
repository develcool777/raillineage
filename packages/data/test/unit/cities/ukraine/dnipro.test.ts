import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Dnipro', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('dnipro'))).toEqual([]);
  });

  test("closes its line through the pandemic's first wave", () => {
    expect(closuresOn(cityNetwork('dnipro'), '2020-04-01')).toEqual(['tsentralno-zavodska Vokzalna – Pokrovska 2020-03-18 → 2020-05-25, whole line']);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('dnipro'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
    expect(played.mostHighlighted).toBeGreaterThan(5);
  });

  test.each(['under-construction', 'long-term'])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('dnipro'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
