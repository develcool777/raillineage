<template>
  <!-- A number on reels that counts to each new value (`CountingValues`). -->
  <CountingValues v-slot="{ counts }" :values="{ value }">
    <ReelNumber :count="counts.value" :decimals :ungrouped />
  </CountingValues>
</template>

<script setup lang="ts">
  withDefaults(
    defineProps<{
      /** The number. */
      value: number;
      /** How many of its last digits follow a point. */
      decimals?: number;
      /** Leaves its thousands unparted, as a year's are. */
      ungrouped?: boolean;
    }>(),
    { decimals: 0 },
  );
</script>
