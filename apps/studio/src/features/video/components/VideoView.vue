<template>
  <!-- A video's frame: the map edge to edge, and over it the pieces its clips lay over it, each as much as `layers` says.
       It fills what holds it, its page, or a box at the size it records at, and lays out in its own size
       (`cqw`, `cqmin`), so it is the same wherever it is shown. -->
  <div class="@container-size relative size-full overflow-hidden bg-[#0b0d10] text-white">
    <!-- MapLibre makes the map's own element relative: it fills a frame of its own. -->
    <div class="absolute inset-0"><div ref="container" class="size-full" /></div>
    <!-- Tilted, the far city fades into a haze at the top of the frame, as distance does: depth, and a calm ground for the year. -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 h-[45%] bg-linear-to-b from-[#141c29] via-[#141c29]/60 to-transparent"
      :style="{ opacity: store.layers.haze }" />
    <!-- The outro dims the map, the network still there under YouTube's end screen. -->
    <div class="pointer-events-none absolute inset-0 bg-black" :style="{ opacity: store.layers.dim * OUTRO_DIM }" />
    <!-- MapLibre makes the minimap's element relative too. Always laid out, so it is framed before it shows. -->
    <div
      class="absolute left-[5cqmin] w-[36cqmin] overflow-hidden rounded-[1.4cqmin] ring-1 ring-white/20"
      :style="{ top: `${MINIMAP_TOP_CQMIN}cqmin`, height: `${MINIMAP_HEIGHT_CQMIN}cqmin`, opacity: store.layers.minimap }">
      <div ref="minimapContainer" class="size-full" aria-label="Overview of the whole city" />
    </div>
    <VideoTitle :name="cityName" :networks="summary.networks" :span="store.span" :plan="store.plan?.name ?? null" :shown="store.layers.title" />
    <VideoPlanIntro v-if="store.plan" :plan="store.plan" :shown="store.layers.planIntro" />
    <!-- Down the right: the date, and the panels that side filling what it leaves, wherever it ends. -->
    <div class="pointer-events-none absolute top-[4cqmin] right-[2.5cqmin] bottom-[4cqmin] flex flex-col items-end">
      <VideoDate v-if="store.time" :time="store.time" :plan="store.plan" :shown="store.layers.date" :totals="store.layers.totals" class="mr-[2.5cqmin]" />
      <VideoTodayPanels v-if="store.insights" :insights="store.insights" :motion="store.insightsMotion" class="min-h-0 flex-1" />
    </div>
    <VideoCaption
      v-if="store.caption"
      :step="store.caption"
      :shown="store.layers.caption"
      :planName="store.plan?.name ?? 'Plan'"
      :size="store.cut === 'short' ? 'short' : 'video'" />
    <VideoHistoryPanels v-if="store.insights" :insights="store.insights" :motion="store.insightsMotion" />
    <VideoPlanEnd v-if="store.plan && store.planGain" :plan="store.plan" :figures="store.planFigures" :address :shown="store.layers.planEnd" />
    <VideoEnd
      v-else
      :name="cityName"
      :stats="store.time?.stats ?? null"
      :counted="store.endCounted"
      :clear="END_CLEAR_CQW[store.cut]"
      :address
      :shown="store.layers.end" />
    <MapCredits :credits="store.credits" plain class="absolute right-[2cqmin] bottom-[1.2cqmin] opacity-70" />
  </div>
</template>

<script setup lang="ts">
  import { SITE_URL } from '@raillineage/core/brand.constants';
  import { cityNameOf, citySummaryOf } from '@raillineage/core/listed.utils';
  import { useTransitMap } from '@raillineage/core/map.composable';
  import MapCredits from '@raillineage/core/MapCredits.vue';
  import type { RecordedWindow } from '@raillineage/core/videoPage.types';
  import type { City } from '@raillineage/parser/city.types';
  import { servedAddressOf } from '@raillineage/parser/served.utils';
  import type { CityVideos } from '@raillineage/parser/video.types';
  import { computed, useTemplateRef, watch } from 'vue';
  import VideoCaption from '~/features/video/components/VideoCaption.vue';
  import VideoDate from '~/features/video/components/VideoDate.vue';
  import VideoEnd from '~/features/video/components/VideoEnd.vue';
  import VideoPlanEnd from '~/features/video/components/VideoPlanEnd.vue';
  import VideoPlanIntro from '~/features/video/components/VideoPlanIntro.vue';
  import VideoTitle from '~/features/video/components/VideoTitle.vue';
  import VideoHistoryPanels from '~/features/video/insights/components/VideoHistoryPanels.vue';
  import VideoTodayPanels from '~/features/video/insights/components/VideoTodayPanels.vue';
  import { END_CLEAR_CQW, MINIMAP_HEIGHT_CQMIN, MINIMAP_TOP_CQMIN, OUTRO_DIM } from '~/features/video/video.constants';
  import { useVideoStore } from '~/features/video/video.store';
  import type { VideoAsked } from '~/features/video/video.types';
  import { spokenAddress } from '~/features/video/video.utils';

  const props = defineProps<{
    /** The city's network. */
    network: City;
    /** Its videos, one of which it plays if its address names it, and how the voice says their names. */
    videos: CityVideos;
    /** The city, by its id. */
    city: string;
    /** What it is asked to show, as its page's address says it (`videoAskedOf`): read as it opens. */
    asked: VideoAsked;
  }>();

  const store = useVideoStore();
  const container = useTemplateRef<HTMLElement>('container');
  const minimapContainer = useTemplateRef<HTMLElement>('minimapContainer');
  // The video opens on the city's network, as asked: in 3D, or flat; at its own speed, or another; as one of the
  // city's videos, on past today to the plan its project names, if it names one. A tall frame plays the city's Short
  // (`videoCutOf`).
  useTransitMap(
    { container, minimapContainer },
    {
      // The store opens on the network at the frame's size, which the camera keeps its room in.
      open: size =>
        store.OPEN({
          network: props.network,
          videos: props.videos,
          size,
          outline: `${import.meta.env.BASE_URL}${servedAddressOf(props.city, 'boundary')}`,
          asked: props.asked,
        }),
      // The film's frame at the video's time (`Film.propsAt`), with its outline once it comes: all the map draws.
      props: () => store.mapProps,
      on: { status: () => store.MAP_READY() },
      attach: map => store.ATTACH(map),
      detach: () => store.DETACH(),
      // The page's clock, which a recorder moves itself: the video's time moves on by it, and the map draws its film there.
      frame: now => store.TICK(now),
    },
  );
  // Recorded, the recorder starts it; watched (opened by hand, or shown on its setup page, `/<city>/`),
  // it plays as soon as it is ready, once: opened afresh, it plays again.
  const recorded = Boolean((window as Window & RecordedWindow).raillineageRecorder);
  watch(
    () => store.pageState,
    state => {
      if (!recorded && state === 'ready') store.START();
    },
    { immediate: true },
  );

  const cityName = computed(() => cityNameOf(props.city));
  const summary = computed(() => citySummaryOf(props.city));
  const address = spokenAddress(SITE_URL);
</script>
