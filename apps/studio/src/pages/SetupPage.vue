<template>
  <!-- A city's video, set up, previewed and recorded. What it records is its preview, /<city>/preview. -->
  <div class="bg-default flex min-h-dvh flex-col">
    <StudioHeader>
      <!-- The city, after the logo, as the site's explorer has it: its menu sets up another's video. -->
      <CitySelect v-model:open="pickingCity" :city="props.city" :cities="LISTED_CITIES" @city="openCity" />
    </StudioHeader>
    <UMain class="flex-1 pb-16">
      <UContainer class="flex flex-col gap-6 pt-8">
        <div>
          <h1 class="text-highlighted text-2xl font-bold">Record a video of {{ cityName }}</h1>
          <p class="text-muted text-sm">Set it up beside its preview, then record it into apps/studio/videos/.</p>
        </div>
        <VideoRecordSetup :city="props.city" :network="network.network" :plans :planOnly="entry.planOnly" />
      </UContainer>
    </UMain>
  </div>
</template>

<script setup lang="ts">
  import UContainer from '@nuxt/ui/components/Container.vue';
  import UMain from '@nuxt/ui/components/Main.vue';
  import CitySelect from '@raillineage/core/CitySelect.vue';
  import { LISTED_CITIES } from '@raillineage/core/listed.constants';
  import { cityNameOf, citySummaryOf } from '@raillineage/core/listed.utils';
  import { NetworkFacts } from '@raillineage/engine/facts.service';
  import { computed, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import StudioHeader from '~/components/StudioHeader.vue';
  import { useNetworkStore } from '~/features/video/network.store';
  import VideoRecordSetup from '~/features/video/record/components/VideoRecordSetup.vue';
  import { useVideoSound } from '~/features/video/sound/sound.composable';
  import { videoAskedOf, videoSetupAddressOf } from '~/features/video/video.utils';

  const props = defineProps<{
    /** The city, by its id. */
    city: string;
  }>();

  const route = useRoute();
  const router = useRouter();
  const cityName = computed(() => cityNameOf(props.city));
  const entry = computed(() => citySummaryOf(props.city));
  // Its plans, to pick one to play after its history: asked of its network, fetched in the browser as its city is shown.
  const network = useNetworkStore();
  watch(
    () => props.city,
    city => {
      void network.LOAD(city);
    },
    { immediate: true },
  );
  const plans = computed(() => (network.network ? NetworkFacts.create(network.network).plans() : null));

  /** Whether the city menu is open. */
  const pickingCity = ref(false);
  /**
   * Sets up another city's video, seen and paced as this one is, with no plan: its plans are its own.
   *
   * @param next - The city, by its id.
   */
  const openCity = async (next: string) => {
    await router.push(videoSetupAddressOf(next, { ...videoAskedOf(route.query), plan: null }));
  };

  // The page the video is watched on: its sound, heard as it plays.
  useVideoSound();
</script>
