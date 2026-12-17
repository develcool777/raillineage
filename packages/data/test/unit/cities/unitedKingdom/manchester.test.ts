import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Manchester', () => {
  test('keeps each line in one piece through its whole history', () => {
    expect(lineSplits(cityNetwork('manchester'))).toEqual([]);
  });

  test.each([
    // The summer its oldest track was relaid: the whole Bury line, and most of the Altrincham line.
    ['2007-08-01', ['bury Bury – Victoria 2007-05-26 → 2007-09-13, whole line', 'altrincham Altrincham – Cornbrook 2007-07-02 → 2007-08-28']],
    // The city centre relaid, its last August with no trams to Altrincham or Eccles either.
    [
      '2009-08-15',
      [
        'altrincham Timperley – G-Mex 2009-08-01 → 2009-09-01, whole line',
        'altrincham Altrincham – Timperley 2009-08-01 → 2009-09-07, whole line',
        "city G-Mex – St Peter's Square 2009-08-01 → 2009-09-01, whole line",
        'city Piccadilly – Victoria 2009-04-06 → 2009-11-02, whole line',
        'eccles Cornbrook – Eccles 2009-08-01 → 2009-09-01, whole line',
      ],
    ],
    // Nine days for the trams to move from the old railway to the streets of Oldham.
    [
      '2014-01-20',
      ['oldham-rochdale Central Park – Freehold 2014-01-18 → 2014-01-27', 'oldham-rochdale Derker – Rochdale Railway Station 2014-01-18 → 2014-01-27'],
    ],
    // Victoria rebuilt, trams running through it: open again as a terminus, then for trams into the city.
    ['2014-06-01', ['bury Victoria 2014-02-24 → 2015-02-18', 'city Victoria 2014-02-24 → 2015-02-21', 'oldham-rochdale Victoria 2014-02-24 → 2015-02-18']],
    ['2015-02-19', ['city Victoria 2014-02-24 → 2015-02-21', "city Piccadilly Gardens – St Peter's Square – Victoria 2015-02-14 → 2015-02-21"]],
    // St Peter's Square rebuilt for the second crossing: its track shut two summers, its stop all the year between.
    ['2015-07-10', ['city Deansgate-Castlefield – Piccadilly Gardens – Market Street 2015-06-28 → 2015-08-28']],
    ['2015-10-01', ["city St Peter's Square 2015-08-28 → 2016-08-28"]],
    // Ground slipping beside the line beyond Oldham, while the first crossing's points were renewed.
    [
      '2024-07-30',
      [
        "city St Peter's Square – Victoria – Piccadilly Gardens 2024-07-24 → 2024-08-20",
        'oldham-rochdale Rochdale Town Centre – Oldham Mumps 2024-07-10 → 2024-08-19',
      ],
    ],
    // Cornbrook, where the lines from the south and west meet: every one of them cut from the city.
    [
      '2026-07-20',
      [
        'altrincham Altrincham – Deansgate-Castlefield 2026-07-13 → 2026-08-03, whole line',
        'city Deansgate-Castlefield – Exchange Square – Market Street – Piccadilly Gardens 2026-07-13 → 2026-08-03',
        'eccles MediaCityUK – Eccles – Cornbrook 2026-07-13 → 2026-08-03, whole line',
        'south-manchester Trafford Bar – Firswood 2026-07-13 → 2026-08-03',
        'trafford-park Pomona – The Trafford Centre 2026-07-13 → 2026-08-03, whole line',
      ],
    ],
    ['2026-12-16', []],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('manchester'), date)).toEqual(closed);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('manchester'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
    expect(played.mostHighlighted).toBeGreaterThan(5);
  });

  test.each(['picc-vic', 'bee-network-2040'])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('manchester'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
