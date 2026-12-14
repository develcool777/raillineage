import { lineId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { addInfillSteps, addStationSteps } from '../../../src/engine/stationSteps.utils';
import { StationStops } from '../../../src/engine/stops.service';
import type { DayChanges, StepDraft } from '../../../src/engine/timeline.types';

const [RED, BLUE] = [lineId('red'), lineId('blue')];
const [FIRST, SECOND, THIRD] = [stationId('a'), stationId('b'), stationId('c')];

/**
 * A timeline's steps as they are appended, numbered from 10.
 *
 * @returns What was appended, and the appending.
 */
const appended = () => {
  const drafts: StepDraft[] = [];
  const add = (draft: StepDraft): number => {
    drafts.push(draft);
    return drafts.length + 9;
  };
  return { drafts, add };
};

/** A day with nothing on it. */
const EMPTY_DAY: DayChanges = { opens: [], closes: [], infills: [], stationResumes: [], stationCloses: [], stationSuspends: [], renames: [], identities: [] };

describe('stationSteps', () => {
  test('makes a step per station opening on existing track, covering its lines, and marks when each calls there from', () => {
    const { drafts, add } = appended();
    const stops = new StationStops();
    addInfillSteps(add, stops, 0, [
      { station: FIRST, line: RED },
      { station: SECOND, line: RED },
      { station: FIRST, line: BLUE },
    ]);
    expect(drafts).toEqual([
      { kind: 'infill', time: 0, station: FIRST, lines: [RED, BLUE] },
      { kind: 'infill', time: 0, station: SECOND, lines: [RED] },
    ]);
    expect([stops.stopOf(FIRST, BLUE).opens, stops.stopOf(SECOND, RED).opens]).toEqual([10, 11]);
  });

  test("plays a day's stations opening before those closing, a spell's ends marked on its line there", () => {
    const { drafts, add } = appended();
    const stops = new StationStops();
    addStationSteps(add, stops, 0, { ...EMPTY_DAY, stationSuspends: [{ station: SECOND, line: RED, until: 5 }] });
    addStationSteps(add, stops, 5, {
      ...EMPTY_DAY,
      infills: [{ station: FIRST, line: RED }],
      stationResumes: [{ station: SECOND, line: RED, since: 0 }],
      stationCloses: [{ station: THIRD, line: RED }],
    });
    expect(drafts.map(draft => [draft.kind, draft.time])).toEqual([
      ['stationSuspend', 0],
      ['infill', 5],
      ['stationResume', 5],
      ['stationClose', 5],
    ]);
    expect(stops.stopOf(SECOND, RED).spells).toEqual([{ closes: 10, reopens: 12 }]);
    expect(stops.stopOf(THIRD, RED).closes).toBe(13);
  });
});
