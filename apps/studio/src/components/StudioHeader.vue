<template>
  <!-- The studio's bar: its logo, which leads to every city, and after it what the page is of (a city's picker). -->
  <UHeader :toggle="false" :ui="{ root: 'bg-default/95', container: 'max-w-7xl px-8 max-sm:px-4', left: 'min-w-0 gap-3' }">
    <template #left>
      <RouterLink to="/" class="flex flex-none items-center gap-2" aria-label="RailLineage studio, every city">
        <LogoMark class="size-6 flex-none" />
        <LogoWordmark class="h-5 flex-none max-lg:hidden" />
        <UBadge label="Studio" color="neutral" variant="subtle" size="sm" />
      </RouterLink>
      <slot />
    </template>
  </UHeader>
</template>

<script setup lang="ts">
  import UBadge from '@nuxt/ui/components/Badge.vue';
  import UHeader from '@nuxt/ui/components/Header.vue';
  import LogoMark from '@raillineage/core/LogoMark.vue';
  import LogoWordmark from '@raillineage/core/LogoWordmark.vue';
  import { RouterLink } from 'vue-router';

  defineSlots<{
    /** After the logo, what the page is of: its city and the picker for another. */
    default?: () => unknown;
  }>();
</script>
