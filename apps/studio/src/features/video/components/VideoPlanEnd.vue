<template>
  <!-- Down one side, the network given the rest: the plan, what it changes, each figure rolling on from the network's as the plan is laid on it as the closing says it, and where to see it for yourself. -->
  <section
    v-if="shown > 0"
    class="absolute top-1/2 left-[5cqmin] flex flex-col gap-[2.4cqmin] rounded-[1.4cqmin] bg-[#0b0d10]/92 p-[3cqmin] ring-1 ring-white/10"
    :style="{ width: `${PLAN_END_CQW}cqw`, opacity: shown, transform: `translate(${(shown - 1) * 4}cqmin, -50%)` }">
    <div>
      <p class="text-[2cqmin] font-semibold tracking-[0.2em] text-white/70 uppercase">{{ planStatusSaid(plan.status) }}</p>
      <NameLabel :names="plan" tag="h2" :localScale="0.4" class="mt-[0.6cqmin] gap-[1cqmin] text-[7cqmin] leading-none font-extrabold tracking-tight" />
    </div>
    <dl class="flex flex-col gap-[1.8cqmin]">
      <div v-for="{ gain, count } in figures" :key="gain.label">
        <dt class="text-[1.8cqmin] font-semibold tracking-[0.14em] text-white/60 uppercase">{{ gain.label }}</dt>
        <dd class="flex items-baseline gap-[1cqmin] text-[4.4cqmin] leading-tight font-extrabold tracking-tight">
          <span class="text-[2.8cqmin] font-medium text-white/60">{{ gain.before }} →</span>
          <span><ReelNumber :count :decimals="gain.decimals" />{{ gain.unit }}</span>
        </dd>
      </div>
    </dl>
    <p class="text-[2.2cqmin] text-white/65">
      Play any city's history yourself:<br />
      <span class="font-semibold text-white">{{ address }}</span>
    </p>
  </section>
</template>

<script setup lang="ts">
  import NameLabel from '@raillineage/core/NameLabel.vue';
  import { planStatusSaid } from '@raillineage/core/plans.utils';
  import ReelNumber from '@raillineage/core/ReelNumber.vue';
  import type { PlanInfo } from '@raillineage/engine/facts.types';
  import type { PlanFigure } from '~/features/video/insights/insights.types';
  import { PLAN_END_CQW } from '~/features/video/video.constants';

  defineProps<{
    /** The plan the video ends on. */
    plan: PlanInfo;
    /** What it changes, each figure as it counts this frame. */
    figures: PlanFigure[];
    /** Where the site is, as said (`example.org`). */
    address: string;
    /** How much of it shows, 0 to 1. */
    shown: number;
  }>();
</script>
