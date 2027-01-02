<template>
  <!-- One of a city's pictures, as its command draws it (pnpm data:pictures): the landing's, dark or light, or its
       social card, its network at a glance on the basemap. The window its size, as the command draws it. -->
  <div class="h-dvh">
    <PictureView v-if="shown.network" :network="shown.network" :picture="props.picture" />
    <CityLoading v-else :error="shown.error" />
  </div>
</template>

<script setup lang="ts">
  import type { CityPicture } from '@raillineage/parser/files.types';
  import CityLoading from '~/components/CityLoading.vue';
  import PictureView from '~/features/pictures/components/PictureView.vue';
  import { useRecordedPicture } from '~/features/pictures/recorded.composable';
  import { useShownCity } from '~/utils/city.composable';

  const props = defineProps<{
    /** The city, by its id. */
    city: string;
    /** Which of its pictures, as its address names it. */
    picture: CityPicture;
  }>();

  // The city shown: its network, fetched in the browser as it is shown.
  const shown = useShownCity(() => props.city);
  // The page the pictures' command takes: its handle, the picture's.
  useRecordedPicture();
</script>
