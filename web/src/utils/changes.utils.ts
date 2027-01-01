import type { NamedChange } from '@raillineage/core/changes.types';
import { decadeHeading } from '@raillineage/core/dates.utils';
import type { StepInfo } from '@raillineage/engine/facts.types';
import type { ChangeGlyph, ChangeGroup, ChangeMark } from '~/utils/changes.types';

/**
 * The changes under a heading for each decade, in order; a plan's last, under "Plan".
 *
 * @param changes - The timeline's changes, in order.
 * @returns Each decade with its changes.
 */
export const changesByDecade = (changes: NamedChange[]): ChangeGroup[] => {
  const groups: ChangeGroup[] = [];
  for (const change of changes) {
    const decade = decadeHeading(change.time);
    const group = groups.at(-1);
    if (group?.decade === decade) group.changes.push(change);
    else groups.push({ decade, changes: [change] });
  }
  return groups;
};

/**
 * A change's status sample, by what it does: opens, back in service, closed for a while or for good, a
 * name changed; a plan's opening drawn as plans are.
 *
 * @param change - The change.
 * @returns Its glyph.
 */
export const changeGlyphOf = (change: StepInfo): ChangeGlyph => {
  switch (change.kind) {
    case 'open':
    case 'infill': {
      return change.time === null ? 'planned' : 'opens';
    }
    case 'resume':
    case 'stationResume':
    case 'identity': {
      return 'service';
    }
    case 'suspend':
    case 'stationSuspend': {
      return 'paused';
    }
    case 'close':
    case 'stationClose': {
      return 'gone';
    }
    case 'rename': {
      return 'renamed';
    }
  }
};

/** How a change is marked where it is listed, by its status sample: a closure, for good or for a spell; a rename; an opening for the rest. */
const MARK_OF_GLYPH: Record<ChangeGlyph, ChangeMark> = {
  opens: 'opening',
  service: 'opening',
  planned: 'opening',
  paused: 'closure',
  gone: 'closure',
  renamed: 'rename',
};

/**
 * How a change is marked wherever it is listed, as its status sample says (`changeGlyphOf`).
 *
 * @param change - The change.
 * @returns Its mark.
 */
export const changeMarkOf = (change: StepInfo): ChangeMark => MARK_OF_GLYPH[changeGlyphOf(change)];
