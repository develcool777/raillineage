import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { NetworkIndex } from '../../../src/engine/index.service';
import {
  awayForSpell,
  closedForGood,
  closesForGood,
  closesForSpell,
  goneForGood,
  hasReturned,
  inLineSpell,
  spellStretches,
} from '../../../src/engine/spells.utils';
import { Timeline } from '../../../src/engine/timeline.service';
import { awayWithNoReturn, tinyNetwork } from '../../support/factories/tinyNetwork.utils';

/**
 * The tiny network's history, and blue's first period on B – C, before its spell away (1940–1945), and red's there, which has none.
 *
 * @returns The timeline, the cursor at the end of each year asked, and the two line segments.
 */
const spellOnBlue = () => {
  const index = new NetworkIndex(asCity(tinyNetwork()));
  const timeline = new Timeline(index);
  const onBC = index.lineSegments.filter(lineSegment => lineSegment.segment.stationA === 'b' && lineSegment.segment.stationB === 'c');
  return {
    index,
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

  test('a period ends in a spell when the line comes back after it', () => {
    const { blue, red } = spellOnBlue();
    expect([closesForSpell(blue), closesForSpell(red)]).toEqual([true, false]);
  });

  test('a line has left track for good once its last period there has closed, never while it is away for a spell', () => {
    const { index, timeline, cursorIn, blue } = spellOnBlue();
    const back = required(blue.next ?? undefined, "blue's period after its spell");
    expect(
      [1935, 1942, 1955].map(year => [closedForGood(index, timeline, blue, cursorIn(year)), closedForGood(index, timeline, back, cursorIn(year))]),
    ).toEqual([
      [false, false],
      [false, false],
      [false, true],
    ]);
    expect(index.lineSegments.filter(lineSegment => closedForGood(index, timeline, lineSegment, cursorIn(1955))).map(lineSegment => lineSegment.line)).toEqual([
      'blue',
    ]);
  });

  test('track is away for a spell while its line is, and as the change playing takes it for one; gone for good once closed for good, or as the change takes it so', () => {
    const { index, timeline, cursorIn, blue } = spellOnBlue();
    const back = required(blue.next ?? undefined, "blue's period after its spell");
    expect([false, true].map(taken => awayForSpell(timeline, blue, cursorIn(1935), taken))).toEqual([false, true]);
    expect(awayForSpell(timeline, blue, cursorIn(1942), false)).toBe(true);
    // Blue's track after its spell closes for good in 1950; before it, for a spell only.
    expect([false, true].map(taken => goneForGood(index, timeline, back, cursorIn(1947), taken))).toEqual([false, true]);
    expect([goneForGood(index, timeline, back, cursorIn(1955), false), goneForGood(index, timeline, blue, cursorIn(1935), true)]).toEqual([true, false]);
  });

  test('a line going out in a gap, drawn as a line hidden, has not closed for good', () => {
    const index = new NetworkIndex(asCity(tinyNetwork()), {
      gaps: new Map([[lineId('red'), [{ from: toTimestamp('1950-01-01'), until: toTimestamp('1960-01-01') }]]]),
    });
    const timeline = new Timeline(index);
    const red = index.lineSegments.filter(lineSegment => lineSegment.line === 'red');
    expect(red.filter(lineSegment => lineSegment.closes !== null).map(lineSegment => closesForGood(index, lineSegment))).toEqual([false, false, false]);
    expect(red.some(lineSegment => closedForGood(index, timeline, lineSegment, timeline.cursorAt(toTimestamp('1955-01-01'))))).toBe(false);
  });

  test('track away for a spell is one stretch for its line and the day it is back, from the first day without its trains', () => {
    const { index, timeline, cursorIn, blue } = spellOnBlue();
    const cursor = cursorIn(1942);
    const away = index.lineSegments.filter(lineSegment => inLineSpell(timeline, lineSegment, cursor));
    expect(spellStretches(index, timeline, away, cursor)).toEqual([
      { line: 'blue', lineSegments: [blue], since: toTimestamp('1940-01-01'), until: toTimestamp('1945-01-01') },
    ]);
  });

  test('track away with no return dated is away for a spell, not for good, its return never dated', () => {
    const index = new NetworkIndex(asCity(awayWithNoReturn()));
    const timeline = new Timeline(index);
    const cursor = timeline.cursorAt(toTimestamp('2025-01-01'));
    const away = index.lineSegments.filter(lineSegment => inLineSpell(timeline, lineSegment, cursor));
    expect(away.map(lineSegment => [lineSegment.line, closesForGood(index, lineSegment)])).toEqual([
      ['red', false],
      ['red', false],
    ]);
    expect(spellStretches(index, timeline, away, cursor)).toEqual([{ line: 'red', lineSegments: away, since: toTimestamp('2020-01-01'), until: Infinity }]);
  });
});
