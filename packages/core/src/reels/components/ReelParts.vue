<template>
  <!-- A number's reels and marks, left to right (`reelsOf`): each digit in its own window, a comma or a point as wide as it has slid in. -->
  <template v-for="part in parts" :key="part.key">
    <span v-if="part.mark !== null" class="overflow-hidden" :style="{ width: `${part.width * MARK_WIDTH_EM}em` }">{{ part.mark }}</span>
    <ReelWindow v-else :shown="part.digit" :next="part.next" :offset="part.offset" :blur="part.blur" :width="`${part.width}ch`" />
  </template>
</template>

<script setup lang="ts">
  import { MARK_WIDTH_EM } from '../reels.constants';
  import type { Reel, ReelMark } from '../reels.types';
  import ReelWindow from './ReelWindow.vue';

  defineProps<{
    /** The reels and marks. */
    parts: (Reel | ReelMark)[];
  }>();
</script>
