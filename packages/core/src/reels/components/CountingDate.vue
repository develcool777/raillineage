<template>
  <!-- A date as people write it, on reels: its day, its month and its year each counting to the new one on one clock (`CountingValues`), so a day goes by on the day's reel alone, and a jump turns all three as one movement, landing together. -->
  <CountingValues v-slot="{ counts }" :values="datePartsOf(value)">
    <ReelDate v-bind="counts" />
  </CountingValues>
</template>

<script setup lang="ts">
  import { datePartsOf } from '../reels.utils';
  import CountingValues from './CountingValues.vue';
  import ReelDate from './ReelDate.vue';

  defineProps<{
    /** The day, a UTC timestamp. */
    value: number;
  }>();
</script>
