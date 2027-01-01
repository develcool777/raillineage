<template>
  <!-- A video's thumbnail, as its command takes it (pnpm video:thumbnail): the city's whole network at rest, today's, or
       with the plan one of its videos ends on built, with ?video=<id>; in its words, or the map alone with ?words=0. The
       window its frame, 512 × 288 as the command draws it. -->
  <div class="h-dvh">
    <ThumbnailView v-if="shown.network && shown.videos" :network="shown.network" :videos="shown.videos" :asked />
    <CityLoading v-else :error="shown.error" />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { useRoute } from 'vue-router';
  import { useShownCity } from '~/features/video/city.composable';
  import CityLoading from '~/features/video/components/CityLoading.vue';
  import ThumbnailView from '~/features/video/thumbnail/components/ThumbnailView.vue';
  import { useRecordedThumbnail } from '~/features/video/thumbnail/recorded.composable';
  import { thumbnailAskedOf } from '~/node/thumbnail/thumbnailPage.utils';

  const props = defineProps<{
    /** The city, by its id. */
    city: string;
  }>();

  // The city shown: its network and its videos, fetched in the browser as it is shown.
  const shown = useShownCity(() => props.city);
  // What it draws is its address (`thumbnailAskedOf`).
  const route = useRoute();
  const asked = computed(() => thumbnailAskedOf(route.query));
  // The page the thumbnail's command takes: its handle, the thumbnail's.
  useRecordedThumbnail();
</script>
