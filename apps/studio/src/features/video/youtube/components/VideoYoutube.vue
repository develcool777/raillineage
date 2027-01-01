<template>
  <!-- The video's page on YouTube, as it is set up and as it is pasted in: each title, the one YouTube tests
       against the others lettered; the description, its chapters at the times the video comes to them; and the
       tags, each copied at a click; above them, what YouTube would refuse of it or drop. Its chapters are timed
       once the video's words are said, which time its plan. -->
  <UCard :ui="{ header: 'px-4 py-3 sm:px-4', body: 'flex flex-col gap-4 p-4 sm:p-4' }">
    <template #header>
      <h2 class="text-highlighted text-sm font-semibold">YouTube</h2>
    </template>
    <p v-if="store.project?.youtube === null" class="text-muted text-sm">
      {{
        store.cut === 'short' ? "A Short takes none of its project's page, which is the whole video's." : "No page: a video's page on YouTube is its project's."
      }}
    </p>
    <p v-else-if="page === null" class="text-muted text-sm">Timing its chapters as its words are said…</p>
    <template v-else>
      <UAlert v-if="page.problems.length > 0" color="warning" variant="subtle" icon="i-lucide-circle-alert" title="YouTube would refuse or drop">
        <template #description>
          <ul class="list-disc ps-4">
            <li v-for="problem in page.problems" :key="problem">{{ problem }}</li>
          </ul>
        </template>
      </UAlert>
      <VideoYoutubeText v-for="(title, place) in page.titles" :key="place" :label="titleLabelOf(place)" :text="title" />
      <VideoYoutubeText label="Description" :text="page.description" />
      <VideoYoutubeText v-if="page.tags !== ''" label="Tags" :text="page.tags" />
    </template>
  </UCard>
</template>

<script setup lang="ts">
  import UAlert from '@nuxt/ui/components/Alert.vue';
  import UCard from '@nuxt/ui/components/Card.vue';
  import { computed } from 'vue';
  import { useVideoStore } from '~/features/video/video.store';
  import VideoYoutubeText from '~/features/video/youtube/components/VideoYoutubeText.vue';
  import { youtubePageOf } from '~/features/video/youtube/youtube.utils';

  const store = useVideoStore();
  /** The page, once the video's words are said and its chapters can be timed; `null` until then, or for none. */
  const page = computed(() => {
    const youtube = store.project?.youtube;
    return youtube && store.composition && store.voiceSettled ? youtubePageOf(youtube, store.composition) : null;
  });
  /**
   * What a title is called: the title, or, where YouTube tests some against each other, each by its letter.
   *
   * @param place - Its place among the titles.
   * @returns Its name.
   */
  const titleLabelOf = (place: number): string => (page.value && page.value.titles.length > 1 ? `Title ${String.fromCodePoint(65 + place)}` : 'Title');
</script>
