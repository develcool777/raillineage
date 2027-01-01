<template>
  <!-- What the map owes, as its licences ask an app that leaves MapLibre's own credits off to show them (`useTransitMap` does). -->
  <p class="text-muted text-[11px] leading-snug">
    <template v-for="(credit, position) in credits" :key="credit.text">
      <span v-if="position > 0"> · </span>
      <a v-if="credit.url" :href="credit.url" target="_blank" rel="noopener" :class="plain ? undefined : 'text-primary hover:underline'">{{ credit.text }}</a>
      <template v-else>{{ credit.text }}</template>
    </template>
    <template v-if="$slots.default">
      <span> · </span>
      <slot />
    </template>
  </p>
</template>

<script setup lang="ts">
  import type { Credit } from '@raillineage/map/transitMap.types';

  defineProps<{
    /** What the map shows owes, each linked to its source where it has one. */
    credits: Credit[];
    /** Leaves its links the colour of its text, for a frame nothing is clicked on. */
    plain?: boolean;
  }>();

  defineSlots<{
    /** What the app adds after them: the site, a link to the page where it credits the rest. */
    default?: () => unknown;
  }>();
</script>
