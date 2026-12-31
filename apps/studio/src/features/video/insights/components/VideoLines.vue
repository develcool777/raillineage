<template>
  <!-- The longest lines, each in its own colour: the map's key as well as a chart, each named as the video names it, its other names under it. To a tenth, so they add up to the panel's total as written. -->
  <ul class="flex flex-col gap-[1.2cqmin]">
    <li v-for="(line, place) in lines" :key="line.id">
      <div class="flex items-start justify-between gap-[1cqmin] text-[1.9cqmin] leading-tight font-medium">
        <NameLabel :names="line" />
        <span class="flex-none text-white/60"><ReelNumber :count="countUp(line.km * 10, motion)" :decimals="1" /> km</span>
      </div>
      <div class="mt-[0.3cqmin] h-[0.7cqmin] rounded-full" :style="{ width: `${(shares[place] ?? 0) * 100}%`, background: lineColor(line.color) }" />
    </li>
  </ul>
</template>

<script setup lang="ts">
  import NameLabel from '@raillineage/core/NameLabel.vue';
  import ReelNumber from '@raillineage/core/ReelNumber.vue';
  import { lineColor } from '@raillineage/core/theme.utils';
  import { computed } from 'vue';
  import type { PanelMotion, VideoInsights } from '~/features/video/insights/insights.types';
  import { countUp, sharesOf } from '~/features/video/insights/insights.utils';

  const props = defineProps<{
    /** The longest lines, longest first. */
    lines: VideoInsights['lines'];
    /** How far its panel has come. */
    motion: PanelMotion;
  }>();

  const shares = computed(() => sharesOf(props.lines.map(line => line.km)));
</script>
