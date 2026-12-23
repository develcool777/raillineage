<template>
  <!-- A date as people write it, its day and month as they are and its year counting to each new one, as the history's clock moves on (`CountingNumber`). -->
  <span class="inline-flex items-baseline gap-[0.25em] whitespace-nowrap">
    <span>{{ dayMonthOf(value) }}</span>
    <CountingNumber :value="yearOf(value)" ungrouped />
  </span>
</template>

<script setup lang="ts">
  import { dayMonthOf, yearOf } from '@raillineage/core/date.utils';

  defineProps<{
    /** The day, a UTC timestamp. */
    value: number;
  }>();
</script>
