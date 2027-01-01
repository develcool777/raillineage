<template>
  <!-- A video's thumbnail: the city's network framed whole in the picture's right side (`NETWORK_AREA`), on a bare basemap
       tinted navy, and its words over it, or the map alone. It fills its page, the window the studio's Chrome draws it in. -->
  <div class="relative size-full overflow-hidden bg-[#0b0d10]">
    <!-- MapLibre makes the map's own element relative: it fills a frame of its own. -->
    <div class="absolute inset-0"><div ref="container" class="size-full" /></div>
    <!-- The thumbnails' deep navy, apart from YouTube's near-black dark mode: `lighten` keeps whichever is lighter, so only
         the map's darkest, its ground and water, takes it, and the lines and stations keep their colours. -->
    <div class="pointer-events-none absolute inset-0 bg-[#0c172b] mix-blend-lighten" />
    <ThumbnailWords v-if="store.words" :words="store.words" :width="store.size.width" />
  </div>
</template>

<script setup lang="ts">
  import { useTransitMap } from '@raillineage/core/map.composable';
  import type { City } from '@raillineage/parser/city.types';
  import type { CityVideos } from '@raillineage/parser/video.types';
  import { useTemplateRef } from 'vue';
  import ThumbnailWords from '~/features/video/thumbnail/components/ThumbnailWords.vue';
  import { useThumbnailStore } from '~/features/video/thumbnail/thumbnail.store';
  import type { ThumbnailAsked } from '~/node/thumbnail/thumbnail.types';

  const props = defineProps<{
    /** The city's network. */
    network: City;
    /** Its videos, one of which the thumbnail is of if its address names it. */
    videos: CityVideos;
    /** What it is asked to draw, as its page's address says it (`thumbnailAskedOf`): read as it opens. */
    asked: ThumbnailAsked;
  }>();

  const store = useThumbnailStore();
  const container = useTemplateRef<HTMLElement>('container');
  // A still: the map stands at the one time the store gives it, and asks for no frame of its own.
  useTransitMap(
    { container },
    {
      // The store opens on the network at the frame's size, which the network is framed in, and loads the words' type.
      open: size => store.OPEN({ network: props.network, videos: props.videos, asked: props.asked, size, fonts: document.fonts }),
      props: () => store.mapProps,
      // Ready, the network is framed in the room the props keep round it.
      on: { status: () => store.MAP_READY() },
      attach: map => store.ATTACH(map),
      detach: () => store.DETACH(),
    },
  );
</script>
