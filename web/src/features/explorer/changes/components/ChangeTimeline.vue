<template>
  <!-- A run of changes as a timeline: those the map has passed done, the current one active. -->
  <ul role="list">
    <li v-for="(change, position) in changes" :key="change.index">
      <ChangeTimelineItem
        :change
        :state="changeState(change.index, current ?? null)"
        :last="position === changes.length - 1"
        :heading="headingOf?.(change)"
        @pick="emit('pick', change.index)" />
    </li>
  </ul>
</template>

<script setup lang="ts">
  import type { NamedChange } from '@raillineage/core/changes.types';
  import { changeState } from '~/features/explorer/changes/changes.utils';

  defineProps<{
    /** The run of changes, in order. */
    changes: NamedChange[];
    /** The change the map is at, by its position in the whole timeline; none before the first. */
    current?: number | null;
    /** A shorter heading for each, where the context says the rest (a line's own view). */
    headingOf?: (change: NamedChange) => string;
  }>();
  const emit = defineEmits<{ pick: [index: number] }>();
</script>
