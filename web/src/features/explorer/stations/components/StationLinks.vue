<template>
  <ul class="-mx-2 flex flex-col" role="list">
    <li v-for="station in stations" :key="station.id">
      <ListRow @click="emit('station', station.id)">
        <span class="flex flex-none gap-0.5">
          <span v-for="line in station.lines" :key="line.id" class="h-1.5 w-3 rounded-full" :style="{ background: lineColor(line.color) }" :title="line.name" />
        </span>
        <NameLabel :names="station" inline class="text-highlighted flex-1 text-sm font-medium" />
      </ListRow>
    </li>
  </ul>
</template>

<script setup lang="ts">
  import type { TransferInfo } from '@raillineage/network/facts.types';
  import type { StationId } from '@raillineage/schema/network.types';
  import { lineColor } from '~/utils/format.utils';

  defineProps<{
    /** Each station with the lines' colours to show beside it. */
    stations: TransferInfo[];
  }>();
  const emit = defineEmits<{ station: [station: StationId] }>();
</script>
