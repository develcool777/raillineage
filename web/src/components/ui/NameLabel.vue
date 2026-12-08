<template>
  <!-- A name, then the same name in the network's other languages, written apart as the map writes them: smaller, in italic and softer, so they read as the same name in another language rather than more of it; a screen reader hears them apart too. Under the name, or beside it in a row too tight for two lines. -->
  <component :is="tag" :class="inline ? 'inline-flex max-w-full min-w-0 items-baseline gap-x-1.5' : 'flex min-w-0 flex-col'">
    <!-- Beside, the name keeps its room: the other names take what is left of the row. -->
    <span :class="{ 'max-w-full shrink-0 truncate': inline }">{{ names.name }}</span>
    <span
      v-for="other in names.otherNames"
      :key="other"
      class="font-normal text-current/70 italic"
      :class="{ truncate: inline }"
      :style="{ fontSize: `${localScale}em` }">
      <span class="sr-only">, </span>{{ other }}
    </span>
  </component>
</template>

<script setup lang="ts">
  import type { Names } from '@raillineage/network/facts.types';

  withDefaults(
    defineProps<{
      /** A station's, a line's or a plan's names. */
      names: Names;
      /** Beside the name rather than under it, each cut short where the row ends. */
      inline?: boolean;
      /** The other names' size, to the name's: smaller under a title set large. */
      localScale?: number;
      /** The element it is: a heading, where it names what follows. */
      tag?: 'span' | 'h2';
    }>(),
    { localScale: 0.85, tag: 'span' },
  );
</script>
