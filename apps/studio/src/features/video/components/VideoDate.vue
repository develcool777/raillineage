<template>
  <!-- The date the history is at, its year counting, or how far a plan has got, each on one line, and the network's size then, under it; each number counting to where the history is, and a soft dark behind them, so what the map draws never runs through them. -->
  <div v-if="shown > 0" class="relative isolate flex flex-col items-end" :style="{ opacity: shown }">
    <div class="absolute inset-[-5cqmin] -z-10 bg-[radial-gradient(closest-side,#0b0d10e6_50%,transparent)]" />
    <p v-if="plan" class="text-[7cqmin] leading-none font-extrabold tracking-tight">{{ planStatusSaid(plan.status) }}</p>
    <p v-else class="text-[7cqmin] leading-none font-extrabold tracking-tight"><CountingDate :value="time.time" /></p>
    <p class="mt-[1cqmin] text-[2.8cqmin] font-medium text-white/75" :style="{ opacity: totals }">
      <CountingNumber :value="time.stats.stations" /> {{ pluralOf(time.stats.stations, 'station') }} · <CountingNumber :value="time.stats.km" /> km
    </p>
  </div>
</template>

<script setup lang="ts">
  import type { TimeState } from '@raillineage/core/clock.types';
  import CountingDate from '@raillineage/core/CountingDate.vue';
  import CountingNumber from '@raillineage/core/CountingNumber.vue';
  import { pluralOf } from '@raillineage/core/counts.utils';
  import { planStatusSaid } from '@raillineage/core/plans.utils';
  import type { PlanInfo } from '@raillineage/engine/facts.types';

  defineProps<{
    /** Where the history is, and the network's size there. */
    time: TimeState;
    /** The plan laid on the network; `null` for none. */
    plan: PlanInfo | null;
    /** How much of it shows, 0 to 1. */
    shown: number;
    /** How much of the network's size shows in it, 0 to 1. */
    totals: number;
  }>();
</script>
