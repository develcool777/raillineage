<template>
  <div class="flex flex-col gap-6 px-4 pt-3 pb-6">
    <!-- A network never built has only plans: no years, no records worth reading. -->
    <UEmpty
      v-if="!growth"
      icon="i-lucide-chart-no-axes-column"
      title="Never built"
      description="This metro exists only on paper, so it has no history to chart yet. See what was planned under Plans." />
    <template v-else>
      <section class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="eyebrow text-muted">Growth</h3>
          <UTabs v-model="metric" :items="METRICS" :content="false" aria-label="What the chart measures" />
        </div>
        <GrowthChart :points :metric :height="150" @pick="emit('year', $event)" />
        <p class="text-dimmed text-xs">Pick a year on the chart to see the map then.</p>
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="eyebrow text-muted">Stations opened, by decade</h3>
        <DecadeChart :decades="growth.decades" :busiest="growth.busiest" :height="120" @pick="emit('year', $event)" />
      </section>

      <template v-if="records">
        <section class="flex flex-col gap-1">
          <h3 class="eyebrow text-muted px-2 pb-1">Open longest{{ year === null ? '' : `, in ${year}` }}</h3>
          <ListRow v-for="station in records.oldest" :key="station.id" @click="emit('station', station.id)">
            <NameLabel :names="names(station.id)" inline class="text-highlighted flex-1 text-sm" />
            <span class="text-muted flex-none text-xs tabular-nums">since {{ station.year }}</span>
          </ListRow>
        </section>

        <section class="flex flex-col gap-1">
          <h3 class="eyebrow text-muted px-2 pb-1">Most lines</h3>
          <ListRow v-for="station in records.busiest" :key="station.id" @click="emit('station', station.id)">
            <NameLabel :names="names(station.id)" inline class="text-highlighted flex-1 text-sm" />
            <span class="flex flex-none items-center gap-0.5">
              <span
                v-for="line in station.lines"
                :key="line.id"
                class="size-2 rounded-full"
                :style="{ background: lineColor(line.color) }"
                :title="lineNamesSaid(line).name" />
            </span>
            <span class="text-muted w-4 flex-none text-right text-xs tabular-nums">{{ station.lines.length }}</span>
          </ListRow>
        </section>

        <section class="flex flex-col gap-1">
          <h3 class="eyebrow text-muted px-2 pb-1">Longest lines</h3>
          <ListRow v-for="line in records.longest" :key="line.id" @click="emit('line', line.id)">
            <span class="h-1.5 w-5.5 flex-none rounded-full" :style="{ background: lineColor(line.color) }" />
            <NameLabel :names="lineNamesSaid(line)" inline class="text-highlighted flex-1 text-sm" />
            <span class="text-muted flex-none text-xs tabular-nums">{{ formatKm(line.km) }}</span>
          </ListRow>
        </section>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { growthSeries } from '@raillineage/core/growth.utils';
  import { lineNamesSaid } from '@raillineage/core/lines.utils';
  import { formatKm } from '@raillineage/core/sizes.utils';
  import { lineColor } from '@raillineage/core/theme.utils';
  import type { NetworkGrowth, NetworkRecords, NetworkStats } from '@raillineage/engine/facts.types';
  import type { LineId, StationId } from '@raillineage/parser/network.types';
  import { computed, ref } from 'vue';
  import type { StationNamer } from '~/utils/stationNames.types';

  const props = defineProps<{
    /** The network year by year; `null` for one never built, which has only its plans, and until the map is mounted. */
    growth: NetworkGrowth | null;
    /** Its records on the date shown. */
    records: NetworkRecords | null;
    /** How stations are named. */
    names: StationNamer;
    /** The year shown on the map; `null` in a plan. */
    year: number | null;
  }>();

  const emit = defineEmits<{ year: [year: number]; station: [station: StationId]; line: [line: LineId] }>();

  const METRICS: { label: string; value: keyof NetworkStats }[] = [
    { label: 'Stations', value: 'stations' },
    { label: 'Km', value: 'km' },
    { label: 'Lines', value: 'lines' },
  ];

  const metric = ref<keyof NetworkStats>('stations');
  const points = computed(() => (props.growth ? growthSeries(props.growth.years, metric.value) : []));
</script>
