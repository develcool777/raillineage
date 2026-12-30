<template>
  <YearChart :points :label="METRIC_LABELS[metric]" :format="formatNumber" :height :summary @pick="emit('pick', $event)" />
</template>

<script setup lang="ts">
  import type { NetworkStats } from '@raillineage/engine/facts.types';
  import { computed } from 'vue';
  import { formatNumber } from '../../wording/counts.utils';
  import { formatStat } from '../../wording/sizes.utils';
  import YearChart from './YearChart.vue';

  const props = defineProps<{
    /** One measure of the network, year by year. */
    points: { year: number; value: number }[];
    /** Which measure it is: stations, kilometres or lines, for its label and numbers. */
    metric: keyof NetworkStats;
    /** How tall it is, pixels. */
    height: number;
  }>();

  const emit = defineEmits<{ pick: [year: number] }>();

  /** What each measure is called in the readout. */
  const METRIC_LABELS: Record<keyof NetworkStats, string> = { stations: 'Stations', km: 'Track', lines: 'Lines' };

  const summary = computed(() => {
    const first = props.points[0];
    const last = props.points.at(-1);
    return first && last ? `From ${formatStat(first.value, props.metric)} in ${first.year} to ${formatStat(last.value, props.metric)} in ${last.year}` : '';
  });
</script>
