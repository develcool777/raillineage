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
        <VideoRecordSetup :city="props.city" :network="shown.network" :videos="shown.videos" />
      </UContainer>
    </UMain>
  </div>
</template>

<script setup lang="ts">
  import UContainer from '@nuxt/ui/components/Container.vue';
  import UMain from '@nuxt/ui/components/Main.vue';
  import CitySelect from '@raillineage/core/CitySelect.vue';
  import { LISTED_CITIES } from '@raillineage/core/listed.constants';
  import { cityNameOf } from '@raillineage/core/listed.utils';
  import { computed, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import StudioHeader from '~/components/StudioHeader.vue';
  import { useCityStore } from '~/features/video/city.store';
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
  // The city shown: its network, which its video plays, and its videos, to pick one, fetched in the browser as it is shown.
  const shown = useCityStore();
  watch(
    () => props.city,
    city => {
      void shown.LOAD(city);
    },
    { immediate: true },
  );

  /** Whether the city menu is open. */
  const pickingCity = ref(false);
  /**
   * Sets up another city's video, seen and paced as this one is, as none of its videos: its videos are its own.
   *
   * @param next - The city, by its id.
   */
  const openCity = async (next: string) => {
    await router.push(videoSetupAddressOf(next, { ...videoAskedOf(route.query), video: null }));
  };

  // The page the video is watched on: its sound, heard as it plays.
  useVideoSound();
</script>
