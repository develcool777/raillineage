<template>
  <!-- A thumbnail's words, laid out at YouTube's 1280 × 720, as the thumbnails were designed (`WORDS_LAYOUT`), and scaled
       onto the picture: down its left, clear of the network, the network's name, the year and the hook, each as large as
       its line fits (`fittingSizeOf`), in RailLineage's wordmark's type; and its mark, bottom left, as it is drawn on the
       dark, its hollow stations the navy of the ground under them. -->
  <div
    class="dark pointer-events-none absolute top-0 left-0 origin-top-left font-thumbnail text-white [--ui-bg:#152030]"
    :style="{ width: `${WORDS_LAYOUT.width}px`, height: `${WORDS_LAYOUT.height}px`, transform: `scale(${width / WORDS_LAYOUT.width})` }">
    <div
      class="absolute top-0 left-20 flex h-157.5 flex-col justify-center gap-5.5 font-extrabold text-shadow-[0_4px_24px_rgb(4_10_22/0.7)]"
      :style="{ maxWidth: `${WORDS_WIDTH}px` }">
      <p v-if="words.title" class="leading-none tracking-[1px]" :style="{ fontSize: `${fittingSizeOf(words.title, WORDS_SIZES.title)}px` }">
        {{ words.title }}
      </p>
      <p v-if="words.year" class="-mt-2.5 -mb-1.5 leading-[0.9] tracking-[-6px] text-[#ffd400]" :style="{ fontSize: `${WORDS_SIZES.year}px` }">
        {{ words.year }}
      </p>
      <p v-if="words.hook" class="leading-[1.02]" :style="{ fontSize: `${fittingSizeOf(words.hook, WORDS_SIZES.hook)}px` }">
        {{ words.hook }}
      </p>
    </div>
    <div class="absolute bottom-11 left-20 flex items-center gap-3">
      <LogoMark class="size-8.5" />
      <!-- The name as high as its letters were written at 25 px. -->
      <LogoWordmark class="h-[24.75px]" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import LogoMark from '@raillineage/core/LogoMark.vue';
  import LogoWordmark from '@raillineage/core/LogoWordmark.vue';
  import type { ThumbnailWords } from '@raillineage/parser/video.types';
  import { WORDS_LAYOUT, WORDS_SIZES, WORDS_WIDTH } from '~/features/video/thumbnail/thumbnail.constants';
  import { fittingSizeOf } from '~/features/video/thumbnail/thumbnail.utils';

  defineProps<{
    /** The words: the network's name, the year and the hook, each drawn if there is one. */
    words: ThumbnailWords;
    /** The picture's width, px, which the words' layout is scaled to. */
    width: number;
  }>();
</script>
