import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Kharkiv', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('kharkiv'))).toEqual([]);
  });

  test("closes every line through the pandemic's first wave", () => {
    expect(closuresOn(cityNetwork('kharkiv'), '2020-04-01')).toEqual([
      'kholodnohirsko-zavodska Industrialna – Kholodna Hora 2020-03-18 → 2020-05-25, whole line',
      'saltivska Istorychnyi Muzei – Heroiv Pratsi 2020-03-18 → 2020-05-25, whole line',
      'oleksiivska Metrobudivnykiv – Peremoha 2020-03-18 → 2020-05-25, whole line',
    ]);
  });

  test('closes Tsentralnyi Rynok for its new columns, trains passing', () => {
    expect(closuresOn(cityNetwork('kharkiv'), '1996-07-01')).toEqual(['kholodnohirsko-zavodska Tsentralnyi Rynok 1996-06-28 → 1996-07-10']);
  });

  test('closes every line as the full-scale invasion begins, its stations shelters', () => {
    expect(closuresOn(cityNetwork('kharkiv'), '2022-04-01')).toEqual([
      'kholodnohirsko-zavodska Industrialna – Kholodna Hora 2022-02-25 → 2022-05-24, whole line',
      'saltivska Istorychnyi Muzei – Akademika Barabashova 2022-02-25 → 2022-05-24, whole line',
      'saltivska Akademika Barabashova – Heroiv Pratsi 2022-02-25 → 2022-05-27, whole line',
      'oleksiivska Metrobudivnykiv – Peremoha 2022-02-25 → 2022-05-24, whole line',
    ]);
  });

  test.each([
    ['2022-05-25', ['saltivska Akademika Barabashova – Heroiv Pratsi 2022-02-25 → 2022-05-27']],
    ['2022-06-01', []],
    ['2022-06-14', ['saltivska Akademika Barabashova – Heroiv Pratsi 2022-06-13 → 2022-06-17']],
    ['2022-06-18', []],
    ['2022-07-01', ['saltivska Akademika Barabashova – Heroiv Pratsi 2022-06-21 → 2022-09-29']],
    ['2022-09-29', []],
  ])('closes the end of the Saltivska line, under the heaviest shelling, until autumn: %s', (date, closures) => {
    expect(closuresOn(cityNetwork('kharkiv'), date)).toEqual(closures);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('kharkiv'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
    expect(played.mostHighlighted).toBeGreaterThan(5);
  });

  test.each(['under-construction', 'long-term', 'concept-2025'])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('kharkiv'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
