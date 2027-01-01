<template>
  <div class="flex flex-col gap-4 px-4 pt-3 pb-6">
    <!-- One list at a time: its stops, or the changes that made it. -->
    <UTabs v-if="changes.length > 0" v-model="shown" :items="TABS" :content="false" class="w-full" :ui="{ trigger: 'grow' }" aria-label="Show" />

    <template v-if="shown === 'stops'">
      <UEmpty
        v-if="line.status.kind !== 'open'"
        icon="i-lucide-calendar-x"
        :title="lineStatusSaid(line.status)"
        description="The line is not open on the date shown." />
      <!-- Its stops as its diagram draws them, each row opening its station. -->
      <LineDiagram v-else :runs :color="lineColor(line.color)" :isInterchange="station => otherLines(station).length > 0" :label="`${line.name} stops`">
        <template #stop="{ stop, terminus, rejoins }">
          <ListRow class="-ms-2 gap-3" @click="emit('station', stop.id)">
            <NameLabel
              :names="stop"
              inline
              class="text-highlighted flex-1 text-sm"
              :class="terminus || otherLines(stop.id).length > 0 ? 'font-semibold' : 'font-medium'" />
            <span v-if="rejoins" class="text-dimmed flex-none text-xs">rejoins the line</span>
            <span class="flex flex-none gap-0.5">
              <span v-for="other in otherLines(stop.id)" :key="other.id" class="h-1 w-2.5 rounded-full" :style="{ background: lineColor(other.color) }" />
            </span>
          </ListRow>
        </template>
      </LineDiagram>
    </template>

    <ChangeTimeline v-else :changes :headingOf="change => change.kicker" @pick="emit('pickChange', $event)" />
  </div>
</template>

<script setup lang="ts">
  import type { NamedChange } from '@raillineage/core/changes.types';
  import { lineStatusSaid } from '@raillineage/core/lines.utils';
  import { lineColor } from '@raillineage/core/theme.utils';
  import type { LineDetails, NamedLine } from '@raillineage/engine/facts.types';
  import type { StationId } from '@raillineage/parser/network.types';
  import { computed, ref } from 'vue';
  import type { StationNamer } from '~/utils/stationNames.types';
  import { namedStation } from '~/utils/stationNames.utils';

  const props = defineProps<{
    /** The line: its name, colour, what it is on the date shown, its stops and the lines to change for at each. */
    line: LineDetails;
    /** How stations are named. */
    names: StationNamer;
    /** The changes that made the line. */
    changes: NamedChange[];
  }>();
  const emit = defineEmits<{ station: [station: StationId]; pickChange: [index: number] }>();

  const shown = ref<'stops' | 'history'>('stops');
  /** Its runs of stops, named. */
  const runs = computed(() => props.line.branches.map(run => run.map(station => namedStation(props.names, station))));
  /** The line's two lists. */
  const TABS = [
    { label: 'Stops', value: 'stops' as const },
    { label: 'History', value: 'history' as const },
  ];

  /**
   * The other lines to be had at a stop, there or a transfer away (`LineDetails.interchanges`): none for a stop on this line alone.
   *
   * @param station - The stop.
   * @returns The others.
   */
  const otherLines = (station: StationId): NamedLine[] => props.line.interchanges[station] ?? [];
</script>
