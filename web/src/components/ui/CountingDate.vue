<template>
  <!-- A date as people write it, on reels: its day, its month and its year each counting to the new one on its own (`CountingValue`), with the same easing, so a day goes by on the day's reel alone, and a jump turns all three as one movement, landing together. -->
  <CountingValue v-slot="{ count: day }" :value="parts.day">
    <CountingValue v-slot="{ count: month }" :value="parts.month">
      <CountingValue v-slot="{ count: year }" :value="parts.year">
        <ReelDate :day :month :year />
      </CountingValue>
    </CountingValue>
  </CountingValue>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { datePartsOf } from '~/utils/count.utils';

  const props = defineProps<{
    /** The day, a UTC timestamp. */
    value: number;
  }>();

  const parts = computed(() => datePartsOf(props.value));
</script>
