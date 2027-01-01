<template>
  <!-- Where a page draws its city, until it is fetched: loading, or why it could not be. -->
  <div class="grid size-full place-items-center bg-black text-sm text-white/60">
    {{ error ? `Could not load the city: ${error}` : 'Loading…' }}
  </div>
</template>

<script setup lang="ts">
  defineProps<{
    /** Why the city could not be fetched; `null` while it is. */
    error: string | null;
  }>();
</script>
