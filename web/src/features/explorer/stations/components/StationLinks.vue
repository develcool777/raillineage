<template>
  <ul class="-mx-2 flex flex-col" role="list">
    <li v-for="station in stations" :key="station.id">
      <ListRow @click="emit('station', station.id)">
        <span class="flex flex-none gap-0.5">
          <span
            v-for="line in station.lines"
            :key="line.id"
            class="h-1.5 w-3 rounded-full"
            :style="{ background: lineColor(line.color) }"
            :title="lineNamesSaid(line).name" />
        </span>
        <NameLabel :names="names(station.id)" inline class="text-highlighted flex-1 text-sm font-medium" />
      </ListRow>
    </li>
  </ul>
</template>

<script setup lang="ts">
  import { lineNamesSaid } from '@raillineage/core/lines.utils';
  import { lineColor } from '@raillineage/core/theme.utils';
  import type { TransferInfo } from '@raillineage/engine/facts.types';
  import type { StationId } from '@raillineage/parser/network.types';
  import type { StationNamer } from '~/utils/stationNames.types';

  defineProps<{
    /** Each station with the lines' colours to show beside it. */
    stations: TransferInfo[];
    /** How stations are named. */
    names: StationNamer;
  }>();
  const emit = defineEmits<{ station: [station: StationId] }>();
</script>
