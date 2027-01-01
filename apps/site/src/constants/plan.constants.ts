import type { BadgeProps } from '@nuxt/ui';
import type { PlanStatus } from '@raillineage/parser/network.types';

/** The colour of the badge a plan's card names its status in (`planStatusSaid`). */
export const PLAN_STATUS_COLORS: Record<PlanStatus, BadgeProps['color']> = {
  'under-construction': 'warning',
  planned: 'success',
  proposed: 'info',
  concept: 'neutral',
  abandoned: 'neutral',
};
