<template>
  <!-- A click on a decade shows the map at its end. The busiest stands out: a series of its own, stacked in its place. -->
  <UChart
    type="bar"
    :data="bars"
    index="label"
    :categories="[
      { key: 'stations', label: 'Stations opened', color: QUIET_BAR },
      { key: 'busiest', label: 'Stations opened', color: 'primary' },
    ]"
    stacked
    :legend="false"
    :format="formatNumber"
    :height
    :ariaLabel="summary"
    class="cursor-pointer"
    @select="point => point && pick(String(point.datum.x))" />
</template>

<script setup lang="ts">
  import UChart from '@nuxt/ui/components/Chart.vue';
  import type { DecadeOpenings } from '@raillineage/engine/facts.types';
  import { computed } from 'vue';
  import { formatNumber } from '../../wording/counts.utils';
  import { decadeSaid } from '../../wording/dates.utils';

  const props = defineProps<{
    /** How many stations first opened in each decade. */
    decades: DecadeOpenings[];
    /** The decade most did. */
    busiest: DecadeOpenings | null;
    /** How tall it is, pixels. */
    height: number;
  }>();
  const emit = defineEmits<{ pick: [year: number] }>();

  /** Every decade's bar but the busiest's. */
  const QUIET_BAR = 'color-mix(in oklab, var(--ui-primary) 45%, transparent)';

  const bars = computed(() =>
    props.decades.map(entry => ({
      label: decadeSaid(entry.decade),
      decade: entry.decade,
      [entry.decade === props.busiest?.decade ? 'busiest' : 'stations']: entry.stations,
    })),
  );

  const summary = computed(() =>
    props.busiest ? `Stations opened by decade; the most, ${formatNumber(props.busiest.stations)}, in the ${decadeSaid(props.busiest.decade)}` : '',
  );

  /**
   * Shows the map at the end of the decade picked.
   *
   * @param label - The decade's bar, by its label.
   */
  const pick = (label: string) => {
    const decade = bars.value.find(bar => bar.label === label)?.decade;
    if (decade !== undefined) emit('pick', decade + 9);
  };
</script>
