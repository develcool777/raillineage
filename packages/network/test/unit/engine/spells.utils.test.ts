import { toTimestamp } from '@raillineage/core/date.utils';
import { required } from '@raillineage/core/required.utils';
import { describe, expect, test } from 'vitest';
import { NetworkIndex } from '../../../src/engine/index.service';
import { hasReturned, inLineSpell } from '../../../src/engine/spells.utils';
import { Timeline } from '../../../src/engine/timeline.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

/**
 * The tiny network's history, and blue's first period on B – C, before its spell away (1940–1945), and red's there, which has none.
 *
 * @returns The timeline, the cursor at the end of each year asked, and the two line segments.
 */
const spellOnBlue = () => {
  const index = new NetworkIndex(tinyNetwork());
  const timeline = new Timeline(index);
  const onBC = index.lineSegments.filter(lineSegment => lineSegment.segment.stationA === 'b' && lineSegment.segment.stationB === 'c');
  return {
    timeline,
    cursorIn: (year: number) => timeline.cursorAt(toTimestamp(`${year}-06-01`)),
    blue: required(
      onBC.find(lineSegment => lineSegment.line === 'blue' && lineSegment.next !== null),
      "blue's period before its spell",
    ),
    red: required(
      onBC.find(lineSegment => lineSegment.line === 'red'),
      "red's track on B – C",
    ),
  };
};

describe('spells.utils', () => {
  test('a line is away for its spell from once its suspension plays until its return does', () => {
    const { timeline, cursorIn, blue } = spellOnBlue();
    expect([1935, 1940, 1944, 1945, 1955].map(year => inLineSpell(timeline, blue, cursorIn(year)))).toEqual([false, true, true, false, false]);
  });

  test('a line is back once its next period opens, and stays back once that closes for good', () => {
    const { timeline, cursorIn, blue } = spellOnBlue();
    expect([1935, 1940, 1945, 1955].map(year => hasReturned(timeline, blue, cursorIn(year)))).toEqual([false, false, true, true]);
  });

  test('track with no spell is never away, nor back', () => {
    const { timeline, cursorIn, red } = spellOnBlue();
    expect([1935, 1942, 1955].flatMap(year => [inLineSpell(timeline, red, cursorIn(year)), hasReturned(timeline, red, cursorIn(year))])).toEqual(
      Array.from({ length: 6 }, () => false),
    );
  });
});
