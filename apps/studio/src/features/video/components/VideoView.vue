<template>
  <!-- A video's frame: the map edge to edge, and over it the scene shown, each piece as much as `layers` says. -->
  <div class="relative h-dvh w-full overflow-hidden bg-[#0b0d10] text-white">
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
      class="absolute left-[5vmin] w-[36vmin] overflow-hidden rounded-[1.4vmin] ring-1 ring-white/20"
      :style="{ top: `${MINIMAP_TOP_VMIN}vmin`, height: `${MINIMAP_HEIGHT_VMIN}vmin`, opacity: store.layers.minimap }">
      <div ref="minimapContainer" class="size-full" aria-label="Overview of the whole city" />
    </div>
    <VideoTitle :name="cityName" :networks="summary.networks" :span="store.span" :plan="store.plan?.name ?? null" :shown="store.layers.title" />
    <VideoPlanIntro v-if="store.plan" :plan="store.plan" :shown="store.layers.planIntro" />
    <!-- Down the right: the date, and the panels that side filling what it leaves, wherever it ends. -->
    <div class="pointer-events-none absolute top-[4vmin] right-[2.5vmin] bottom-[4vmin] flex flex-col items-end">
      <VideoDate v-if="store.time" :time="store.time" :plan="store.plan" :shown="store.layers.date" :totals="store.layers.totals" class="mr-[2.5vmin]" />
      <VideoTodayPanels v-if="store.insights" :insights="store.insights" :motion="store.insightsMotion" class="min-h-0 flex-1" />
    </div>
    <VideoCaption
      v-if="store.caption"
      :step="store.caption"
      :shown="store.layers.caption"
      :planName="store.plan?.name ?? 'Plan'"
      :size="store.cut === 'short' ? 'short' : 'video'" />
    <VideoHistoryPanels v-if="store.insights" :insights="store.insights" :motion="store.insightsMotion" />
    <VideoPlanEnd v-if="store.plan && store.planGain" :plan="store.plan" :figures="store.planFigures" :address :shown="store.layers.end" />
    <VideoEnd
      v-else
      :name="cityName"
      :stats="store.time?.stats ?? null"
      :counted="store.endCounted"
      :clear="END_CLEAR_VW[store.cut]"
      :address
      :shown="store.layers.end" />
    <MapCredits :credits="store.credits" plain class="absolute right-[2vmin] bottom-[1.2vmin] opacity-70" />
  </div>
</template>

<script setup lang="ts">
  import { SITE_URL } from '@raillineage/core/brand.constants';
  import { cityNameOf, citySummaryOf } from '@raillineage/core/listed.utils';
  import { useTransitMap } from '@raillineage/core/map.composable';
  import MapCredits from '@raillineage/core/MapCredits.vue';
  import type { City } from '@raillineage/parser/city.types';
  import { servedAddressOf } from '@raillineage/parser/served.utils';
  import type { RecordedWindow } from '@raillineage/video/videoPage.types';
  import { computed, useTemplateRef, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import VideoCaption from '~/features/video/components/VideoCaption.vue';
  import VideoDate from '~/features/video/components/VideoDate.vue';
  import VideoEnd from '~/features/video/components/VideoEnd.vue';
  import VideoPlanEnd from '~/features/video/components/VideoPlanEnd.vue';
  import VideoPlanIntro from '~/features/video/components/VideoPlanIntro.vue';
  import VideoTitle from '~/features/video/components/VideoTitle.vue';
  import VideoHistoryPanels from '~/features/video/insights/components/VideoHistoryPanels.vue';
  import VideoTodayPanels from '~/features/video/insights/components/VideoTodayPanels.vue';
  import { useRecordedVideo } from '~/features/video/recorded.composable';
  import { END_CLEAR_VW, MINIMAP_HEIGHT_VMIN, MINIMAP_TOP_VMIN, OUTRO_DIM } from '~/features/video/video.constants';
  import { useVideoStore } from '~/features/video/video.store';
  import { spokenAddress, videoAskedOf } from '~/features/video/video.utils';

  const props = defineProps<{
    /** The city's network. */
    network: City;
    /** The city, by its id. */
    city: string;
  }>();

  const store = useVideoStore();
  const container = useTemplateRef<HTMLElement>('container');
  const minimapContainer = useTemplateRef<HTMLElement>('minimapContainer');
  // The video opens on the city's network, as its address asks (`videoAskedOf`): in 3D, or flat
  // (`?view=2d`); at its own speed, or another (`?speed=`); on past today to a plan, if it names one (`?plan=<id>`).
  // A tall frame plays the city's Short (`videoCutOf`).
  const route = useRoute();
  const asked = computed(() => videoAskedOf(route.query));
  useTransitMap(
    { container, minimapContainer },
    {
      // The store opens on the network at the frame's size, which the camera keeps its room in.
      open: size =>
        store.OPEN({
          network: props.network,
          viewMode: asked.value.view,
          speed: asked.value.speed,
          outline: `${import.meta.env.BASE_URL}${servedAddressOf(props.city, 'boundary')}`,
          plan: asked.value.plan,
          size,
        }),
      // A beat's props the store gives the map itself, before the command that follows them (`ADVANCE`);
      // what changes between commands (its outline coming) comes this way, and a beat's again, which does nothing.
      props: () => store.mapProps,
      on: { status: () => store.MAP_READY(), stepProgress: shown => store.SET_STATIONS_SHOWN(shown) },
      attach: map => store.ATTACH(map),
      detach: () => store.DETACH(),
      // The page's clock, which a recorder moves itself: the video's moves on by it, and the map draws it.
      frame: now => store.TICK(now),
    },
  );
  useRecordedVideo();

  // Recorded, the recorder starts it; watched (opened by hand, or framed by its setup page,
  // `/<city>/`), it plays as soon as it is ready, once: opened afresh, it plays again.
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
