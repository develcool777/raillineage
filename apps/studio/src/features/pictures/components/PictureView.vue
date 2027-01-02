<template>
  <!-- One of a city's pictures: its network at a glance on the basemap, filling the page, which is laid out at the
       picture's size; or why there is nothing to draw. -->
  <div class="relative size-full">
    <div ref="container" class="size-full" />
    <div v-if="store.nothingToDraw" class="absolute inset-0 grid place-items-center bg-black text-sm text-white/60">
      Nothing to draw: the network has no track.
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useBasemapStill } from '@raillineage/core/still.composable';
  import type { City } from '@raillineage/parser/city.types';
  import type { CityPicture } from '@raillineage/parser/files.types';
  import { useTemplateRef } from 'vue';
  import { usePictureStore } from '~/features/pictures/pictures.store';

  const props = defineProps<{
    /** The city's network. */
    network: City;
    /** Which of its pictures. */
    picture: CityPicture;
  }>();

  const store = usePictureStore();
  const container = useTemplateRef<HTMLElement>('container');
  useBasemapStill(container, {
    // The store opens on the network as the still's element is laid out, before the still is made with what it shows.
    open: () => store.OPEN(props.network, props.picture),
    shown: () => store.shown,
    attach: still => store.ATTACH(still),
    detach: () => store.DETACH(),
  });
</script>
