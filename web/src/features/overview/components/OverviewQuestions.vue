<template>
  <dl class="flex flex-col gap-5">
    <div v-for="{ question, answer } in questions" :key="question" class="flex flex-col gap-1">
      <dt class="text-highlighted font-semibold">{{ question }}</dt>
      <dd class="text-default">{{ answer }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
  import type { StoryQuestion } from '@raillineage/schema/story.types';

  defineProps<{
    /** What people ask of the city's network, each with its answer. */
    questions: StoryQuestion[];
  }>();
</script>
