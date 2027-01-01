<template>
  <!-- A city's history as a video, as it is recorded (pnpm video:record, or Record on its setup page, /<city>/), the
       window its frame. 3D, or flat with ?view=2d; at another speed with ?speed=1|1.25|1.5|2; as one of the city's
       videos, on past today to the plan its project plays, saying what it says, with ?video=<id>. -->
  <div class="h-dvh">
    <VideoView v-if="shown.network && shown.videos" :network="shown.network" :videos="shown.videos" :city="props.city" :asked />
    <CityLoading v-else :error="shown.error" />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { useRoute } from 'vue-router';
  import { useShownCity } from '~/features/video/city.composable';
  import CityLoading from '~/features/video/components/CityLoading.vue';
  import VideoView from '~/features/video/components/VideoView.vue';
  import { useRecordedVideo } from '~/features/video/recorded.composable';
  import { videoAskedOf } from '~/features/video/video.utils';

  const props = defineProps<{
    /** The city, by its id. */
    city: string;
  }>();

  // The city shown: its network and its videos, fetched in the browser as it is shown.
  const shown = useShownCity(() => props.city);
  // What it shows is its address (`videoAskedOf`).
  const route = useRoute();
  const asked = computed(() => videoAskedOf(route.query));
  // The page a recorder records: its handle, the video's.
  useRecordedVideo();
</script>
