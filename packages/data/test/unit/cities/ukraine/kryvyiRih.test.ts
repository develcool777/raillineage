import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Kryvyi Rih', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    // 10 January 2024: a missile had broken the track at Vechirnii Bulvar; the north ran its own shuttle, the south its own.
    expect(lineSplits(cityNetwork('kryvyi-rih'))).toEqual(['2m 2024-01-10: 2 pieces']);
  });

  test.each([
    // The pandemic: every metro in the country shut, and this one with them.
    ['2020-03-19', ['1m Maidan Pratsi – Kiltseva 2020-03-18 → 2020-03-20, whole line', '2m Zarichna – Kiltseva 2020-03-18 → 2020-03-20, whole line']],
    // The blackout after the attack of 23 November 2022, then every substation switched off to keep the boilers running.
    ['2022-11-24', ['1m Maidan Pratsi – Kiltseva 2022-11-24 → 2022-11-25, whole line', '2m Zarichna – Kiltseva 2022-11-24 → 2022-11-25, whole line']],
    ['2022-11-28', ['1m Maidan Pratsi – Kiltseva 2022-11-26 → 2022-11-30, whole line', '2m Zarichna – Kiltseva 2022-11-26 → 2022-11-30, whole line']],
    ['2022-12-17', ['1m Maidan Pratsi – Kiltseva 2022-12-17 → 2022-12-18, whole line', '2m Zarichna – Kiltseva 2022-12-17 → 2022-12-18, whole line']],
    // A missile on the track at Vechirnii Bulvar: the south kept its shuttles, the north had one car from the next day.
    [
      '2024-01-09',
      [
        '1m Maidan Pratsi – Vechirnii Bulvar 2024-01-09 → 2024-01-11',
        '2m Zarichna – Industrialna 2024-01-09 → 2024-01-10',
        '2m Industrialna – Vechirnii Bulvar 2024-01-09 → 2024-01-12',
      ],
    ],
    // Route 1M back on the mended track a day before 2M.
    ['2024-01-11', ['2m Industrialna – Vechirnii Bulvar 2024-01-09 → 2024-01-12']],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('kryvyi-rih'), date)).toEqual(closed);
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
