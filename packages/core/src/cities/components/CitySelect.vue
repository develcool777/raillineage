<template>
  <USelectMenu
    v-model:open="open"
    :modelValue="city"
    :items="menu"
    valueKey="value"
    variant="ghost"
    color="neutral"
    icon="i-lucide-map-pin"
    trailingIcon="i-lucide-chevrons-up-down"
    size="sm"
    class="text-highlighted hover:bg-elevated h-8 w-auto min-w-0 rounded-lg text-sm font-semibold"
    :ui="{
      content: 'max-h-[min(26rem,var(--reka-combobox-content-available-height,26rem))] w-72 rounded-lg shadow-[0_8px_30px_rgba(21,32,48,0.12)]',
      // Each city set in under its country's name.
      label: 'text-muted pt-2 text-xs font-medium',
      item: 'ps-4',
      leadingIcon: 'text-muted size-4',
      trailingIcon: 'text-dimmed size-4',
    }"
    :content="{ align: 'start' }"
    :searchInput="{ placeholder: 'Find a city' }"
    aria-label="City"
    @update:modelValue="emit('city', String($event))">
    <template #item-trailing="{ item }">
      <span v-if="'lines' in item" class="text-dimmed text-xs tabular-nums">{{ item.lines }}</span>
    </template>
  </USelectMenu>
</template>

<script setup lang="ts">
  import USelectMenu from '@nuxt/ui/components/SelectMenu.vue';
  import { computed } from 'vue';
  import type { ListedCity } from '../cities.types';
  import { cityMenuOf } from '../cities.utils';

  const props = defineProps<{
    /** The city shown, by its id. */
    city: string;
    /** The cities to pick from, in their order. */
    cities: readonly ListedCity[];
  }>();
  const emit = defineEmits<{ city: [city: string] }>();
  /** Whether its menu is open: Esc closes it before anything else on the page. */
  const open = defineModel<boolean>('open', { required: true });

  /** Each city under its country: what its lines run as below its name, how many on the right. */
  const menu = computed(() => cityMenuOf(props.cities));
</script>
