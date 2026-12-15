<template>
  <!-- In the reading face of the page's opening, as the same article going on. -->
  <div class="text-highlighted flex flex-col gap-5 font-serif text-lg leading-relaxed">
    <p v-for="paragraph in chapter.paragraphs" :key="paragraph">{{ paragraph }}</p>
  </div>
  <p v-if="chapter.note" class="text-muted text-sm">{{ chapter.note }}</p>
</template>

<script setup lang="ts">
  import type { StorySection } from '@raillineage/schema/story.types';

  defineProps<{
    /** The chapter of the city's story: what it says, and how it was counted. */
    chapter: StorySection;
  }>();
</script>
