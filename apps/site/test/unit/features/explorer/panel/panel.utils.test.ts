import type { NamedChange } from '@raillineage/core/changes.types';
import { changeAt } from '@raillineage/core/testing/change';
import type { LineDetails, LineInfo, PlanInfo, StationInfo } from '@raillineage/engine/facts.types';
import { lineId, networkId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { timeAt } from '@test/support/factories/timeState.utils';
import type { SectionTopInput } from '~/features/explorer/panel/panel.types';
import { lineTop, marksOf, planLegendOf, planSummaryOf, sectionLabelOf, sectionTop, sectionsOf, stationTop } from '~/features/explorer/panel/panel.utils';

/**
 * A line, for the Lines section.
 *
 * @param id - Its id and name.
 * @param year - The year it opened; `null` for a plan's.
 * @returns The line.
 */
const line = (id: string, year: number | null): LineInfo => ({
  id: lineId(id),
  name: id,
  fullName: null,
  otherNames: [],
  network: networkId('metro'),
  networkName: 'Metro',
  color: { light: '#ff0000', dark: '#ff0000' },
  opened: year === null ? null : Date.UTC(year, 0, 1),
});

const change = (index: number, year: number | null): NamedChange => changeAt(index, year);

/**
 * A section's top, as the explorer asks for it: Lines, three lines on the map and one hidden, nothing playing.
 *
 * @param overrides - What differs.
 * @returns The input.
 */
const sectionInput = (overrides: Partial<SectionTopInput>): SectionTopInput => ({
  section: 'lines',
  label: 'Lines',
  playing: false,
  hasPlan: false,
  lines: [line('red', 1900), line('blue', 1950), line('green', null)],
  hidden: 1,
  changes: [change(0, 1900), change(1, 1950), change(2, null)],
  opened: Date.UTC(1900, 0, 1),
  currentChange: null,
  time: timeAt({}),
  planCount: 2,
  stationCount: 3,
  ...overrides,
});

const STATION: StationInfo = {
  id: stationId('centre'),
  opened: toTimestamp('1900-06-01'),
  lines: [
    {
      id: lineId('blue'),
      name: 'Blue',
      fullName: null,
      otherNames: [],
      color: { light: '#0000ff', dark: '#0000ff' },
      opened: toTimestamp('1950-03-01'),
      calls: true,
    },
    {
      id: lineId('red'),
      name: 'Red',
      fullName: null,
      otherNames: [],
      color: { light: '#ff0000', dark: '#ff0000' },
      opened: toTimestamp('1900-06-01'),
      calls: true,
    },
  ],
  formerNames: [],
  transfers: [],
};

describe('PanelUtils', () => {
  describe('stationTop', () => {
    test('says when it opened, the day its first line called there, and its lines’ colours', () => {
      expect(stationTop(STATION, { name: 'Centre', otherNames: [] }, 'Lines')).toEqual({
        title: { name: 'Centre', otherNames: [] },
        context: 'opened 1900',
        dots: ['light-dark(#0000ff, #0000ff)', 'light-dark(#ff0000, #ff0000)'],
        backLabel: 'Lines',
      });
    });

    test('titles it with its names as shown, in other languages too, the context its own', () => {
      const top = stationTop(STATION, { name: 'Centre', otherNames: ['Центр'] }, 'Lines');
      expect(top.title).toEqual({ name: 'Centre', otherNames: ['Центр'] });
      expect(top.context).toBe('opened 1900');
    });

    test('is planned when no line has called there yet', () => {
      const planned = {
        ...STATION,
        opened: null,
        lines: [
          { id: lineId('green'), name: 'Green', fullName: null, otherNames: [], color: { light: '#00ff00', dark: '#00ff00' }, opened: null, calls: false },
        ],
      };
      expect(stationTop(planned, { name: 'Centre', otherNames: [] }, 'Plans').context).toBe('planned');
    });
  });

  describe('lineTop', () => {
    const details: LineDetails = {
      ...line('red', 1900),
      status: { kind: 'open' },
      stations: 12,
      km: 9.6,
      branches: [[stationId('a')]],
      interchanges: {},
      changes: [],
    };

    test('gives its size while it is open', () => {
      expect(lineTop(details, 'Lines')).toEqual({
        title: { name: 'red', otherNames: [] },
        context: 'opened 1900 · 12 stations · 10 km',
        dots: ['light-dark(#ff0000, #ff0000)'],
        backLabel: 'Lines',
      });
    });

    test('leaves the size out when it is not open, and a plan’s line is planned', () => {
      expect(lineTop({ ...details, status: { kind: 'gone', since: Date.UTC(1975, 9, 4) }, branches: [] }, 'Lines').context).toBe('opened 1900');
      expect(lineTop({ ...details, status: { kind: 'closed', until: Infinity }, branches: [] }, 'Lines').context).toBe('opened 1900');
      expect(lineTop({ ...details, opened: null, status: { kind: 'notYet' }, branches: [] }, 'Lines').context).toBe('planned');
    });

    test('titles it with its names in other languages too, the context its own', () => {
      const top = lineTop({ ...details, otherNames: ['Linka Red'] }, 'Lines');
      expect(top.title).toEqual({ name: 'red', otherNames: ['Linka Red'] });
      expect(top.context).toBe('opened 1900 · 12 stations · 10 km');
    });
  });

  describe('sectionTop', () => {
    test('counts the lines, and those hidden while any are', () => {
      expect(sectionTop(sectionInput({}))).toEqual({ title: { name: 'Lines', otherNames: [] }, context: '3 lines · 1 hidden' });
      expect(sectionTop(sectionInput({ hidden: 0 }))).toEqual({ title: { name: 'Lines', otherNames: [] }, context: '3 lines' });
    });

    test('counts the changes since the network opened', () => {
      expect(sectionTop(sectionInput({ section: 'changes', label: 'Changes' }))).toEqual({
        title: { name: 'Changes', otherNames: [] },
        context: '3 changes since 1900',
      });
    });

    test('while playing, Changes says what plays and where it is', () => {
      const top = sectionTop(
        sectionInput({ section: 'changes', label: 'Changes', playing: true, currentChange: 1, time: timeAt({ time: Date.UTC(1950, 5, 1) }) }),
      );
      expect(top.title.name).toBe('Playing history');
      expect(top.context).toMatch(/^2 of 3 · .*1950$/);
      expect(sectionTop(sectionInput({ section: 'changes', label: 'Changes', playing: true, hasPlan: true })).title.name).toBe('Playing the plan');
    });

    test('counts the changes alone for a network never built, and while playing between changes', () => {
      expect(sectionTop(sectionInput({ section: 'changes', label: 'Changes', changes: [change(0, null)], opened: null })).context).toBe('1 change');
      expect(sectionTop(sectionInput({ section: 'changes', label: 'Changes', playing: true, currentChange: null }))).toEqual({
        title: { name: 'Playing history', otherNames: [] },
        context: '3 changes since 1900',
      });
    });

    test('while playing a plan, Changes says Plan, not a date', () => {
      const top = sectionTop(
        sectionInput({ section: 'changes', label: 'Changes', playing: true, hasPlan: true, currentChange: 2, time: timeAt({ inPlan: true }) }),
      );
      expect(top).toEqual({ title: { name: 'Playing the plan', otherNames: [] }, context: '3 of 3 · Plan' });
    });

    test('while playing with no time yet, Changes counts them', () => {
      expect(sectionTop(sectionInput({ section: 'changes', label: 'Changes', playing: true, currentChange: 1, time: null })).context).toBe(
        '3 changes since 1900',
      );
    });

    test('counts the stations on the map', () => {
      expect(sectionTop(sectionInput({ section: 'stations', label: 'Stations' }))).toEqual({
        title: { name: 'Stations', otherNames: [] },
        context: '3 stations on the map',
      });
    });

    test('says what each tool section is for', () => {
      expect((['route', 'insights', 'reach', 'coverage'] as const).map(section => sectionTop(sectionInput({ section, label: section })).context)).toEqual([
        'Between any two stations, on the date shown',
        'How the network grew, and its records',
        'How far you get from a station',
        'How much of the city is near a station',
      ]);
      expect(sectionTop(sectionInput({ section: 'route', label: 'Route' })).title).toEqual({ name: 'Route', otherNames: [] });
    });

    test('counts the plans, one in the singular', () => {
      expect(sectionTop(sectionInput({ section: 'plans', label: 'Plans' })).context).toBe('2 plans drawn up');
      expect(sectionTop(sectionInput({ section: 'plans', label: 'Plans', planCount: 1 })).context).toBe('1 plan drawn up');
    });
  });

  describe('sectionsOf, sectionLabelOf', () => {
    test('lists Plans only for a city with plans, and names each section as the rail does', () => {
      expect(sectionsOf(0).map(entry => entry.id)).not.toContain('plans');
      expect(sectionsOf(2).map(entry => entry.id)).toContain('plans');
      expect(sectionLabelOf('stations')).toBe('Stations');
    });
  });

  describe('marksOf', () => {
    const bank = { id: stationId('bank'), name: 'Bank', otherNames: [] };
    const oval = { id: stationId('oval'), name: 'Oval', otherNames: [] };

    test('marks a plan shown, a route with both ends, and a reach with its start', () => {
      expect(marksOf({ planShown: true, routeEnds: { from: bank, to: oval }, reachFrom: oval })).toEqual({
        plans: 'A plan is shown',
        route: 'A route from Bank to Oval is set',
        reach: 'How far one gets from Oval is set',
      });
    });

    test('marks nothing for a route with one end, or nothing set', () => {
      expect(marksOf({ planShown: false, routeEnds: { from: bank, to: null }, reachFrom: null })).toEqual({});
    });
  });

  describe('planSummaryOf, planLegendOf', () => {
    const plan: PlanInfo = {
      id: planId('extension'),
      name: 'Extension',
      otherNames: [],
      status: 'planned',
      narration: [],
      closing: [],
      facts: {
        stations: 2,
        km: 1.6,
        lines: [{ id: lineId('red'), name: 'Red', fullName: null, otherNames: [], color: { light: '#ff0000', dark: '#ff6666' } }],
      },
    };

    test('sums the plan shown up for the time control: its name, its status, what it adds', () => {
      expect(planSummaryOf(plan)).toEqual({ name: 'Extension', status: 'Planned', facts: 'adds 2 stations · 2 km' });
      expect(planSummaryOf(undefined)).toBeUndefined();
    });

    test("keys the plan's track in its first line's colour while the map shows it, paused", () => {
      expect(planLegendOf(plan, true)).toEqual({ name: 'Extension', color: 'light-dark(#ff0000, #ff6666)' });
      expect(planLegendOf(plan, false)).toBeNull();
      expect(planLegendOf({ ...plan, facts: { ...plan.facts, lines: [] } }, true)?.color).toBe('var(--ui-text-highlighted)');
    });
  });
});
