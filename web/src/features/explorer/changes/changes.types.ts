import type { NamedChange } from '@raillineage/core/changes.types';

/** How a change's row is drawn: done, the current one, or still ahead (none), as Nuxt UI's timeline marks its items. */
export type ChangeState = 'completed' | 'active' | undefined;

/** One row of the Changes list: a change, under its decade's heading if it is the decade's first, the last with no line on. */
export type ChangeRow = { key: string; change: NamedChange; decade: string; heading: boolean; last: boolean };
