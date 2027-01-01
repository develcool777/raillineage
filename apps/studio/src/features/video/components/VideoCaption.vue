<template>
  <!-- The change playing, as the site's time card says it; rising in as it shows. -->
  <div
    v-if="shown > 0"
    class="absolute bottom-[6cqmin] left-[5cqmin] flex max-w-[70cqw] rounded-[2cqmin] bg-black/65 px-[3cqmin] py-[2.2cqmin] backdrop-blur-sm"
    :style="{ opacity: shown, transform: `translateY(${(1 - shown) * 3}cqmin)` }">
    <ChangeCaption :step :planName :size />
  </div>
</template>

<script setup lang="ts">
  import type { CaptionSize } from '@raillineage/core/captions.types';
  import ChangeCaption from '@raillineage/core/ChangeCaption.vue';
  import type { NamedChange } from '@raillineage/core/changes.types';

  defineProps<{
    /** The change. */
    step: NamedChange;
    /** How much of it shows, 0 to 1. */
    shown: number;
    /** The plan's name, said for a change it plans in place of a date. */
    planName: string;
    /** The video's, or its Short's. */
    size: CaptionSize;
  }>();
</script>
