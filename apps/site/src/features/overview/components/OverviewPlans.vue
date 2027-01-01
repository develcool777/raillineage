<template>
  <!-- One plan under another, the column a long read's: two side by side would be narrow, and uneven. -->
  <div class="flex flex-col gap-3">
    <!-- Each plan a card, the whole card a link to it built on the map. -->
    <UPageCard v-for="plan in plans" :key="plan.id" :to="mapLinkOf(city, { plan: plan.id })" :description="plan.description" variant="outline">
      <template #title>
        <NameLabel :names="plan" />
      </template>
      <template #footer>
        <span class="flex flex-wrap items-center gap-2">
          <UBadge :color="PLAN_STATUS_COLORS[plan.status]" :label="planStatusSaid(plan.status)" />
          <span v-if="plan.facts.lines.length > 0" class="flex flex-wrap gap-1">
            <span
              v-for="line in plan.facts.lines"
              :key="line.id"
              class="h-1.5 w-5.5 rounded-full"
              :style="{ background: lineColor(line.color) }"
              :title="lineNamesSaid(line).name" />
          </span>
          <span class="text-muted text-xs tabular-nums">{{ formatPlanFacts(plan.facts) }}</span>
        </span>
      </template>
    </UPageCard>
  </div>
</template>

<script setup lang="ts">
  import { lineNamesSaid } from '@raillineage/core/lines.utils';
  import { planStatusSaid } from '@raillineage/core/plans.utils';
  import { formatPlanFacts } from '@raillineage/core/sizes.utils';
  import { lineColor } from '@raillineage/core/theme.utils';
  import type { PlanInfo } from '@raillineage/engine/facts.types';
  import { PLAN_STATUS_COLORS } from '~/constants/plan.constants';
  import { mapLinkOf } from '~/features/overview/overview.utils';

  defineProps<{
    /** The city, by its id: where each plan's link opens. */
    city: string;
    /** Its plans, each with what it would add. */
    plans: PlanInfo[];
  }>();
</script>
