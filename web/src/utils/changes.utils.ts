import type { ChangeInfo, StepKind } from '@raillineage/network/facts.types';
import type { ChangeGroup, ChangeMark } from '~/utils/changes.types';
import { decadeHeading } from '~/utils/format.utils';

/**
 * The changes under a heading for each decade, in order; a plan's last, under "Plan".
 *
 * @param changes - The timeline's changes, in order.
 * @returns Each decade with its changes.
 */
export const changesByDecade = (changes: ChangeInfo[]): ChangeGroup[] => {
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
 * How a change is marked, by its kind: a closure, for good or for a spell; a rename; an opening for the rest.
 *
 * @param kind - The change's kind.
 * @returns Its mark.
 */
export const changeMarkOf = (kind: StepKind): ChangeMark => {
  switch (kind) {
    case 'close':
    case 'suspend':
    case 'stationClose':
    case 'stationSuspend': {
      return 'closure';
    }
    case 'rename': {
      return 'rename';
    }
    case 'open':
    case 'resume':
    case 'infill':
    case 'stationResume':
    case 'identity': {
      return 'opening';
    }
  }
};
