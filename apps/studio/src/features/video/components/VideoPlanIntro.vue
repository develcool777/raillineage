<template>
  <!-- The plan named over the map as it starts to play, under the minimap, clear of the corner and of the middle, where the line grows, whatever its length: how far it has got, its name, and what it would add. The map plays on under it. -->
  <div
    v-if="shown > 0"
    class="absolute left-[5cqmin] flex max-w-[42cqw] flex-col gap-[1.2cqmin] rounded-[1.4cqmin] bg-[#0b0d10]/85 px-[3.5cqmin] py-[3cqmin] ring-1 ring-white/10"
    :style="{ top: `${PLAN_INTRO_TOP_CQMIN}cqmin`, opacity: shown, transform: `translateX(${(shown - 1) * 6}cqmin)` }">
    <p class="text-[2.8cqmin] font-semibold tracking-[0.2em] text-white/70 uppercase">{{ planStatusSaid(plan.status) }}</p>
    <NameLabel :names="plan" tag="h2" :localScale="0.36" class="gap-[1.2cqmin] text-[10cqmin] leading-none font-extrabold tracking-tight" />
    <p v-if="adds" class="text-[3.4cqmin] font-medium text-white/75">{{ adds }}</p>
  </div>
</template>

<script setup lang="ts">
  import NameLabel from '@raillineage/core/NameLabel.vue';
  import { planStatusSaid } from '@raillineage/core/plans.utils';
  import { formatPlanFacts } from '@raillineage/core/sizes.utils';
  import type { PlanInfo } from '@raillineage/engine/facts.types';
  import { computed } from 'vue';
  import { PLAN_INTRO_TOP_CQMIN } from '~/features/video/video.constants';

  const props = defineProps<{
    /** The plan starting to play. */
    plan: PlanInfo;
    /** How much of it shows, 0 to 1. */
    shown: number;
  }>();

  const adds = computed(() => formatPlanFacts(props.plan.facts));
</script>
