import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn } from '../../support/cities.utils';

describe('Tyne and Wear', () => {
  test.each([
    // The summer Killingworth Road's bridge was replaced, the closure widened half way through.
    ['2017-08-01', ['yellow Four Lane Ends – South Gosforth 2017-07-31 → 2017-09-03']],
    ['2017-08-20', ['yellow Shiremoor – South Gosforth 2017-07-31 → 2017-09-03']],
    // Storm Arwen: the whole system shut, then back a line at a time.
    [
      '2021-11-27',
      [
        'green Park Lane – South Gosforth 2021-11-27 → 2021-11-28, whole line',
        'green South Gosforth – Airport 2021-11-27 → 2021-11-29, whole line',
        'green South Hylton – Park Lane 2021-11-27 → 2021-11-30, whole line',
        'yellow St James – South Shields 2021-11-27 → 2021-11-28, whole line',
      ],
    ],
    // A second track laid to South Shields, while a flooded substation shut the line to South Hylton.
    ['2022-12-01', ['green South Hylton – Park Lane 2022-11-18 → 2023-01-13', 'yellow South Shields – Pelaw 2022-09-12 → 2022-12-14']],
    // Glass fallen from Whitley Bay's canopy: trains back in days, passing the stop until it was made safe.
    ['2023-02-20', ['yellow North Shields – Monkseaton 2023-02-18 → 2023-02-22', 'yellow Whitley Bay 2023-02-18 → 2023-03-27']],
    ['2023-03-01', ['yellow Whitley Bay 2023-02-18 → 2023-03-27']],
    ['2024-12-25', ['green Heworth – Monument 2024-12-20 → 2024-12-31', 'yellow Heworth – Monument 2024-12-20 → 2024-12-31']],
    // A damaged bridge found at North Shields: a day more there than on the rest of the closure.
    ['2026-11-02', ['yellow Wallsend – Tynemouth 2026-10-24 → 2026-11-03']],
    ['2026-12-16', []],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('tyne-and-wear'), date)).toEqual(closed);
  });
});
