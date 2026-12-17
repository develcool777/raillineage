import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Dnipro', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('dnipro'))).toEqual([]);
  });

  test.each([
    // The pandemic: every metro in the country shut.
    ['2020-04-01', ['tsentralno-zavodska Vokzalna – Pokrovska 2020-03-18 → 2020-05-25, whole line']],
    // The power shortage of the first autumn of attacks on the grid: one station shut to save it, trains running through.
    ['2022-11-01', ['tsentralno-zavodska Zavodska 2022-10-21 → no date']],
    // Blackouts after attacks, each a whole day or more without a train; Zavodska shut before, during and after.
    ['2022-12-18', ['tsentralno-zavodska Vokzalna – Pokrovska 2022-12-17 → 2022-12-19, whole line', 'tsentralno-zavodska Zavodska 2022-10-21 → no date']],
    ['2026-01-08', ['tsentralno-zavodska Vokzalna – Pokrovska 2026-01-08 → 2026-01-09, whole line', 'tsentralno-zavodska Zavodska 2022-10-21 → no date']],
    [
      '2026-11-01',
      [
        'tsentralno-zavodska Vokzalna – Pokrovska 2026-10-31 → 2026-11-02, whole line',
        'tsentralno-zavodska Zavodska 2022-10-21 → no date',
        'tsentralno-zavodska Metalurhiv 2026-10-05 → no date',
      ],
    ],
    [
      '2026-11-08',
      [
        'tsentralno-zavodska Vokzalna – Pokrovska 2026-11-08 → 2026-11-09, whole line',
        'tsentralno-zavodska Zavodska 2022-10-21 → no date',
        'tsentralno-zavodska Metalurhiv 2026-10-05 → no date',
      ],
    ],
    // Two stations of the six still shut, Metalurhiv for urgent works.
    ['2026-12-16', ['tsentralno-zavodska Zavodska 2022-10-21 → no date', 'tsentralno-zavodska Metalurhiv 2026-10-05 → no date']],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('dnipro'), date)).toEqual(closed);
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
