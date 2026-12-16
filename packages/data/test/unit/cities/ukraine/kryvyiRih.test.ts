import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Kryvyi Rih', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('kryvyi-rih'))).toEqual([]);
  });

  test("closes both routes for two days of the pandemic's first week", () => {
    expect(closuresOn(cityNetwork('kryvyi-rih'), '2020-03-19')).toEqual([
      '1m Maidan Pratsi – Kiltseva 2020-03-18 → 2020-03-20, whole line',
      '2m Zarichna – Kiltseva 2020-03-18 → 2020-03-20, whole line',
    ]);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('kryvyi-rih'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });

  test.each(['vovnopriadylna', 'rokuvata-2021', 'project-1972'])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('kryvyi-rih'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
