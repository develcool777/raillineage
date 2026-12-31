<template>
  <!-- A city's history as a video, as it is recorded (pnpm video:record, or Record on its setup page, /<city>/), the
       window its frame. 3D, or flat with ?view=2d; at another speed with ?speed=1|1.25|1.5|2; on past today to a
       plan with ?plan=<id>. -->
  <div class="h-dvh">
    <VideoView v-if="network.network" :network="network.network" :city="props.city" :asked />
    <div v-else class="grid size-full place-items-center bg-black text-sm text-white/60">
      {{ network.error ? `Could not load the network: ${network.error}` : 'Loading…' }}
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import VideoView from '~/features/video/components/VideoView.vue';
  import { useNetworkStore } from '~/features/video/network.store';
  import { useRecordedVideo } from '~/features/video/recorded.composable';
  import { videoAskedOf } from '~/features/video/video.utils';

  const props = defineProps<{
    /** The city, by its id. */
    city: string;
  }>();

  // Its network, fetched in the browser as its city is shown.
  const network = useNetworkStore();
  watch(
    () => props.city,
    city => {
      void network.LOAD(city);
    },
    { immediate: true },
  );
  // What it shows is its address (`videoAskedOf`).
  const route = useRoute();
  const asked = computed(() => videoAskedOf(route.query));
  // The page a recorder records: its handle, the video's.
  useRecordedVideo();
</script>
