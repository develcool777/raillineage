import type { CityLine, CitySegmentLine, CityStation, CitySuspension } from '@raillineage/parser/city.types';
import type { LineId } from '@raillineage/parser/network.types';
import { entriesOf, fromEntriesOf } from '@raillineage/utils/collection.utils';
import type { LineGap } from '../engine/engine.types';
import { outsideGaps } from '../engine/gaps.utils.ts';

/**
 * The years each line still shown was drawn as a line hidden (an alias): that line's history, which
 * goes with it. An alias runs from the one before it ends, or from the start, to its own end.
 *
 * @param lines - The city's lines.
 * @param hidden - The lines hidden.
 * @returns Each line shown with any, its gaps in order.
 */
export const gapsOf = (lines: Record<LineId, CityLine>, hidden: Set<LineId>): Map<LineId, LineGap[]> =>
  new Map(
    entriesOf(lines).flatMap(([id, line]) => {
      if (hidden.has(id)) return [];
      const gaps = line.aliases.flatMap((alias, position) => {
        if (!hidden.has(alias.as)) return [];
        const before = line.aliases[position - 1];
        return [{ from: before?.until ?? -Infinity, until: alias.until }];
      });
      return gaps.length > 0 ? [[id, gaps] as const] : [];
    }),
  );

/**
 * A line without its aliases to lines hidden: the years they ran are its gaps.
 *
 * @param line - The line.
 * @param hidden - The lines hidden.
 * @returns The line, its aliases trimmed.
 */
export const lineWithout = (line: CityLine, hidden: Set<LineId>): CityLine => {
  const aliases = line.aliases.filter(alias => !hidden.has(alias.as));
  return aliases.length === line.aliases.length ? line : { ...line, aliases };
};

/**
 * Whether anything is left of a line's run over a segment outside its gaps: the engine cuts what is.
 *
 * @param run - The run.
 * @param gaps - The line's gaps.
 * @returns True if some of it is outside them.
 */
export const runsOutside = (run: CitySegmentLine, gaps: readonly LineGap[]): boolean => outsideGaps(run.open, run.close, gaps).length > 0;

/**
 * Spells closed for a while outside a line's gaps: cut at each, one with no return dated left with none.
 *
 * @param spells - The spells.
 * @param gaps - The line's gaps.
 * @returns The spells left, in order.
 */
const spellsOutside = (spells: CitySuspension[], gaps: readonly LineGap[]): CitySuspension[] =>
  // A piece of a spell ends where a gap does, or where the spell does.
  spells.flatMap(spell => outsideGaps(spell.from, spell.until, gaps).map(({ opens, closes }) => ({ from: opens, until: closes })));

/**
 * The gap a day falls in, if any.
 *
 * @param time - The day's timestamp.
 * @param gaps - A line's gaps.
 * @returns The gap.
 */
const gapAt = (time: number, gaps: readonly LineGap[]): LineGap | undefined => gaps.find(gap => gap.from <= time && time < gap.until);

/**
 * A station with what it says of lines with gaps outside them: a line opening there in one opens there
 * as it is back; one closing there in one closes as it goes, or, gone from the start, never calls
 * there; its spells closed are cut at each.
 *
 * @param station - The station.
 * @param gaps - Each line's gaps.
 * @returns The station.
 */
export const stationOutside = (station: CityStation, gaps: ReadonlyMap<LineId, readonly LineGap[]>): CityStation => {
  const lines = [...gaps.keys()].filter(line => [station.infill, station.closed, station.suspended].some(byLine => Object.hasOwn(byLine, line)));
  if (lines.length === 0) return station;
  const gapsOfLine = (line: LineId) => gaps.get(line) ?? [];
  const infill = entriesOf(station.infill).map(([line, time]): [LineId, number] => [line, gapAt(time, gapsOfLine(line))?.until ?? time]);
  const closings = entriesOf(station.closed).map(([line, time]) => [line, time, gapAt(time, gapsOfLine(line))] as const);
  const closed = closings.flatMap(([line, time, gap]): [LineId, number][] => {
    if (!gap) return [[line, time]];
    return Number.isFinite(gap.from) ? [[line, gap.from]] : [];
  });
  const passing = closings.flatMap(([line, , gap]) => (gap && !Number.isFinite(gap.from) ? [line] : []));
  const suspended = entriesOf(station.suspended).flatMap(([line, spells]) => {
    const left = spellsOutside(spells, gapsOfLine(line));
    return left.length > 0 ? [[line, left] as const] : [];
  });
  return {
    ...station,
    infill: fromEntriesOf(infill),
    closed: fromEntriesOf(closed),
    suspended: fromEntriesOf(suspended),
    passes: [...new Set([...station.passes, ...passing])],
  };
};
