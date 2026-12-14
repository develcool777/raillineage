<template>
  <!-- A status sample a little wider than tall, in the line's colour: as the map draws the status. -->
  <svg viewBox="0 0 26 12" class="h-[0.95em] w-[2.05em] flex-none" aria-hidden="true">
    <template v-if="glyph === 'renamed'">
      <text x="13" y="9.5" text-anchor="middle" font-size="9" font-weight="700" :style="{ fill: color }">A→B</text>
    </template>
    <template v-else-if="glyph === 'paused'">
      <line x1="1.5" y1="6" x2="24.5" y2="6" stroke-width="3" stroke-linecap="round" stroke-opacity="0.35" :style="{ stroke: color }" />
      <circle cx="13" cy="6" r="5.5" :style="{ fill: color }" />
      <rect x="10.7" y="3.6" width="1.5" height="4.8" rx="0.5" :style="{ fill: ink }" />
      <rect x="13.8" y="3.6" width="1.5" height="4.8" rx="0.5" :style="{ fill: ink }" />
    </template>
    <template v-else-if="glyph === 'opens'">
      <line x1="1.5" y1="6" x2="17" y2="6" stroke-width="3" stroke-linecap="round" :style="{ stroke: color }" />
      <circle cx="20.5" cy="6" r="3.5" stroke-width="2" class="fill-(--ui-bg)" :style="{ stroke: color }" />
    </template>
    <line v-else-if="glyph === 'gone'" x1="1.5" y1="6" x2="24.5" y2="6" stroke-width="2" stroke-linecap="round" class="stroke-(--ui-text-dimmed)" />
    <line v-else-if="glyph === 'planned'" x1="1.5" y1="6" x2="24.5" y2="6" stroke-width="3" stroke-dasharray="4 3" :style="{ stroke: color }" />
    <line v-else x1="1.5" y1="6" x2="24.5" y2="6" stroke-width="3" stroke-linecap="round" :style="{ stroke: color }" />
  </svg>
</template>

<script setup lang="ts">
  import type { LineColor } from '@raillineage/network/facts.types';
  import { computed } from 'vue';
  import type { ChangeGlyph } from '~/utils/changes.types';
  import { lineColor, lineInk } from '~/utils/format.utils';

  const props = defineProps<{
    /** The status it samples. */
    glyph: ChangeGlyph;
    /** The line's colour in each theme. */
    line: LineColor;
  }>();

  const color = computed(() => lineColor(props.line));
  const ink = computed(() => lineInk(props.line));
</script>
