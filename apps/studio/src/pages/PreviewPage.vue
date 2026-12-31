<template>
  <!-- A city's history as a video, as it is recorded (pnpm video:record, or Record on its setup page, /<city>/), and played there in a frame. 3D, or flat with ?view=2d; at another speed with ?speed=1|1.25|1.5|2; on past today to a plan with ?plan=<id>. -->
  <VideoView v-if="network.network" :network="network.network" :city="props.city" />
  <div v-else class="grid h-dvh place-items-center bg-black text-sm text-white/60">
    {{ network.error ? `Could not load the network: ${network.error}` : 'Loading…' }}
  </div>
</template>

<script setup lang="ts">
  import { watch } from 'vue';
  import VideoView from '~/features/video/components/VideoView.vue';
  import { useNetworkStore } from '~/features/video/network.store';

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
</script>
