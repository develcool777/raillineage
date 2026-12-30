<template>
  <!-- One reel in its window, as a title's counter in After Effects has: what it shows, a digit or a word, the next one on under it, turned by how far between them it has got and blurred by how far it moved as the shutter was open. -->
  <span
    class="block overflow-hidden mask-[linear-gradient(transparent,black_10%,black_90%,transparent)]"
    :style="{ width, height: `${REEL_HEIGHT_EM}em`, lineHeight: `${REEL_HEIGHT_EM}em`, marginBlock: `${(REEL_LINE_EM - REEL_HEIGHT_EM) / 2}em` }">
    <svg v-if="blur > 0" class="absolute size-0" aria-hidden="true">
      <filter :id x="0" y="-0.5" width="1" height="2" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
        <feGaussianBlur :stdDeviation="`0 ${blur}`" />
      </filter>
    </svg>
    <span
      class="relative block"
      :style="{ height: `${REEL_HEIGHT_EM * 2}em`, transform: `translateY(${-offset * REEL_HEIGHT_EM}em)`, filter: blur > 0 ? `url(#${id})` : undefined }">
      <span class="block">{{ shown }}</span>
      <!-- Laid out where the shown one is and moved down: a row of its own would round to its own pixel, and a reel landing would snap. -->
      <span class="absolute inset-x-0 top-0" :style="{ transform: `translateY(${REEL_HEIGHT_EM}em)` }">{{ next }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
  import { useId } from 'vue';
  import { REEL_HEIGHT_EM, REEL_LINE_EM } from '../reels.constants';

  defineProps<{
    /** What it shows. */
    shown: number | string;
    /** The next one on, under it. */
    next: number | string;
    /** How far it has turned from `shown` to `next`, 0 to 1. */
    offset: number;
    /** How blurred it is, as a share of its strip's height. */
    blur: number;
    /** How wide its window is, as CSS; its own width if not given. */
    width?: string | undefined;
  }>();

  const id = useId();
</script>
