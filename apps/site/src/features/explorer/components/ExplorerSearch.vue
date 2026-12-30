<template>
  <UDashboardSearch
    v-model:open="open"
    v-model:searchTerm="query"
    :groups
    :colorMode="false"
    :fuse="{ fuseOptions: { keys: ['label', 'otherNames'] }, resultLimit: 8 }"
    placeholder="Stations, lines and cities"
    title="Search"
    description="Find a station, a line or a city">
    <template #item-leading="{ item }">
      <span v-if="'colors' in item" class="flex w-5.5 flex-none items-center gap-0.5">
        <span v-for="color in item.colors" :key="color" class="h-1.5 flex-1 rounded-full" :style="{ background: color }" />
      </span>
      <UIcon v-else name="i-lucide-map-pin" class="text-dimmed size-4" />
    </template>
    <template #item-label="{ item }">
      <NameLabel :names="{ name: item.label ?? '', otherNames: item.otherNames }" inline />
    </template>
    <template #item-trailing="{ item }">
      <span class="text-muted text-xs">{{ item.meta }}</span>
    </template>
  </UDashboardSearch>
</template>

<script setup lang="ts">
  import { counted } from '@raillineage/core/counts.utils';
  import { LISTED_CITIES } from '@raillineage/core/listed.constants';
  import { lineColor } from '@raillineage/core/theme.utils';
  import type { LineInfo } from '@raillineage/engine/facts.types';
  import type { LineId, StationId } from '@raillineage/parser/network.types';
  import { computed, ref } from 'vue';
  import type { NamedSummary } from '~/utils/stationNames.types';

  const props = defineProps<{
    /** The stations on the map on the date shown. */
    stations: NamedSummary[];
    /** The network's lines. */
    lines: LineInfo[];
    /** The city shown, left out of the cities. */
    city: string;
  }>();
  const emit = defineEmits<{ station: [station: StationId]; line: [line: LineId]; city: [city: string] }>();
  /** Whether it is open: from the header's button, ⌘K or /. */
  const open = defineModel<boolean>('open', { required: true });

  const query = ref('');

  const groups = computed(() => [
    {
      id: 'stations',
      label: 'Stations',
      // Only once something is typed: a city has hundreds.
      items: query.value.trim()
        ? props.stations.map(station => ({
            label: station.name,
            otherNames: station.otherNames,
            colors: station.colors.map(lineColor),
            meta: counted(station.lines, 'line'),
            onSelect: () => emit('station', station.id),
          }))
        : [],
    },
    {
      id: 'lines',
      label: 'Lines',
      items: props.lines.map(line => ({
        label: line.name,
        otherNames: line.otherNames,
        colors: [lineColor(line.color)],
        meta: line.networkName,
        onSelect: () => emit('line', line.id),
      })),
    },
    {
      id: 'cities',
      label: 'Cities',
      items: LISTED_CITIES.filter(listed => listed.id !== props.city).map(listed => ({
        label: listed.name,
        otherNames: [],
        meta: listed.country,
        onSelect: () => emit('city', listed.id),
      })),
    },
  ]);
</script>
