import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn } from '../../support/cities.utils';

describe('Warsaw', () => {
  test.each([
    // The passage between the two lines' stations, dug beside the first line's platform, then joined to it.
    ['2012-04-01', ['m1 Centre – Town Hall Arsenal 2012-03-21 → 2012-04-06']],
    ['2013-07-15', ['m1 Polytechnic – Town Hall Arsenal 2013-06-29 → 2013-08-23']],
    // The second line's end shut each time the next stretch was joined on to it.
    ['2019-05-01', ['m2 National Stadium – Wileński Station 2019-04-27 → 2019-05-06']],
    ['2020-03-10', ['m2 Daszyński Roundabout – UN Roundabout 2020-03-08 → 2020-03-16']],
    ['2021-11-10', ['m2 Wileński Station – Trocka 2021-11-06 → 2021-11-14']],
    ['2022-05-04', ['m2 Prince Janusz – Daszyński Roundabout 2022-05-01 → 2022-05-09']],
    ['2022-08-18', ['m2 Wileński Station – Trocka 2022-08-14 → 2022-08-22']],
    ['2026-10-20', ['m2 Bemowo – Prince Janusz 2026-10-17 → 2026-10-26']],
    // A cable fire under Racławicka: the whole south, then its middle; that station alone stayed shut until 17 July.
    ['2025-07-01', ['m1 Kabaty – Wilanowska 2025-07-01 → 2025-07-02', 'm1 Wilanowska – Centre 2025-07-01 → 2025-07-03']],
    ['2025-07-02', ['m1 Wilanowska – Centre 2025-07-01 → 2025-07-03']],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('warsaw'), date)).toEqual(closed);
  });
});
