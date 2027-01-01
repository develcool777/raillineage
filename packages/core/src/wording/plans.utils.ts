import type { PlanStatus } from '@raillineage/parser/network.types';

// A plan, said: how far it got.

/** How far each kind of plan got, said. */
const STATUS_SAID: Record<PlanStatus, string> = {
  'under-construction': 'Under construction',
  planned: 'Planned',
  proposed: 'Proposed',
  concept: 'Concept',
  abandoned: 'Abandoned',
};

/**
 * How far a plan got, as its card, a city's overview and a video's plan say it.
 *
 * @param status - The plan's status.
 * @returns "Under construction", "Planned", "Proposed", "Concept" or "Abandoned".
 */
export const planStatusSaid = (status: PlanStatus): string => STATUS_SAID[status];
