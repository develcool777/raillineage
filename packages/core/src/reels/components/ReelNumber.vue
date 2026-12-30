<template>
  <!-- A number on reels, as a title's counter in After Effects: each digit turning in its own window (`ReelParts`). Read out as the number it comes to, never its reels. -->
  <span class="inline-flex items-baseline tabular-nums" role="img" :aria-label="spoken">
    <ReelParts :parts />
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import type { Count } from '../reels.types';
  import { reelsOf, spokenCount } from '../reels.utils';
  import ReelParts from './ReelParts.vue';

  const props = withDefaults(
    defineProps<{
      /** The number, as it counts. */
      count: Count;
      /** How many of its last digits follow a point. */
      decimals?: number;
      /** Leaves its thousands unparted, as a year's are. */
      ungrouped?: boolean;
    }>(),
    { decimals: 0 },
  );

  const shape = computed(() => ({ decimals: props.decimals, grouped: !props.ungrouped }));
  const spoken = computed(() => spokenCount(props.count, shape.value));
  const parts = computed(() => reelsOf(props.count, shape.value));
</script>
