<template>
  <!-- A city's video, set up, previewed and recorded on one page: on the left, the video as it is recorded,
       laid out at the size it records at and scaled to fit, its timeline under it, and under them its page on
       YouTube, timed as it is set up; on the right, kept in view, every setting, and Record. -->
  <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
    <div class="flex min-w-0 flex-col gap-8">
      <section class="flex min-w-0 flex-col gap-3" aria-label="Preview">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-highlighted text-sm font-semibold">
            Preview <span class="text-muted font-normal">· laid out at {{ size.width }} × {{ size.height }}, as it records, scaled to fit</span>
          </p>
          <UButton :to="previewAddress" target="_blank" label="Open on its own" icon="i-lucide-external-link" color="neutral" variant="ghost" size="sm" />
        </div>
        <div ref="frameBox" class="flex justify-center">
          <!-- Watched, never handled, as it is recorded: the camera is its film's. -->
          <div
            class="pointer-events-none relative overflow-hidden rounded-lg bg-black"
            :style="{ width: `${size.width * shrink}px`, height: `${size.height * shrink}px` }">
            <div class="absolute top-0 left-0 origin-top-left" :style="{ width: `${size.width}px`, height: `${size.height}px`, transform: `scale(${shrink})` }">
              <!-- `key`: set up otherwise, or laid out at another size, the video opens anew. -->
              <VideoView
                v-if="props.network && props.videos"
                :key="`${previewAddress}-${size.width}x${size.height}`"
                :network="props.network"
                :videos="props.videos"
                :city="props.city"
                :asked />
            </div>
          </div>
        </div>
        <VideoTimeline :fps />
      </section>
      <VideoYoutube />
    </div>

    <!-- Every setting, a row each, in the order a video is made: what it shows, then how it is recorded; what each does on its mark. -->
    <aside class="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--ui-header-height)+1rem)]">
      <UCard :ui="{ header: 'px-4 py-3 sm:px-4', body: 'flex flex-col gap-4 p-4 sm:p-4' }">
        <template #header>
          <h2 class="text-highlighted text-sm font-semibold">What it shows</h2>
        </template>
        <VideoSetting label="Video" :tip="TIPS.video">
          <USelect
            :modelValue="asked.video ?? NO_VIDEO"
            :items="videoItems"
            :disabled="cut === 'short' || props.videos === null"
            class="w-full"
            @update:modelValue="pickVideo" />
        </VideoSetting>
        <VideoSetting label="View" :tip="TIPS.view">
          <UTabs :modelValue="asked.view" :items="VIEWS" :content="false" class="w-full" aria-label="View" @update:modelValue="pickView" />
        </VideoSetting>
        <VideoSetting label="Speed" :tip="TIPS.speed">
          <USelect :modelValue="asked.speed" :items="SPEED_ITEMS" :disabled="cut === 'short'" class="w-full" @update:modelValue="pickSpeed" />
        </VideoSetting>
      </UCard>

      <UCard :ui="{ header: 'px-4 py-3 sm:px-4', body: 'flex flex-col gap-4 p-4 sm:p-4' }">
        <template #header>
          <h2 class="text-highlighted text-sm font-semibold">Output</h2>
        </template>
        <VideoSetting label="Size" :tip="TIPS.size">
          <USelect v-model="sizeIndex" :items="SIZE_ITEMS" class="w-full" />
        </VideoSetting>
        <template v-if="sizeIndex === CUSTOM_SIZE">
          <VideoSetting label="Width, px" :tip="TIPS.custom">
            <UInputNumber v-model="customWidth" :min="SMALLEST_SIDE" :max="LARGEST_SIDE" :step="2" class="w-full" />
          </VideoSetting>
          <VideoSetting label="Height, px" :tip="TIPS.custom">
            <UInputNumber v-model="customHeight" :min="SMALLEST_SIDE" :max="LARGEST_SIDE" :step="2" class="w-full" />
          </VideoSetting>
        </template>
        <VideoSetting label="Frame rate" :tip="TIPS.fps">
          <USelect v-model="fps" :items="FPS_ITEMS" class="w-full" />
        </VideoSetting>
        <VideoSetting label="Rehearse first" :tip="TIPS.rehearse">
          <USwitch v-model="rehearse" :label="rehearse ? 'On' : 'Off'" />
        </VideoSetting>
        <VideoSetting label="File" :tip="TIPS.file" :error="nameValid ? undefined : 'Letters, digits, - and _, ending .mp4'">
          <UInput v-model="name" class="w-full" />
        </VideoSetting>
      </UCard>

      <VideoRecordStatus :state="record.recorder" :error="record.error" :recording="record.recording" @cancel="record.CANCEL()" />
      <UButton
        :label="record.recording ? 'Recording…' : 'Record'"
        icon="i-lucide-circle-dot"
        size="lg"
        block
        :loading="record.recording"
        :disabled="record.recording || !nameValid"
        @click="startRecording" />
    </aside>
  </div>
</template>

<script setup lang="ts">
  import UButton from '@nuxt/ui/components/Button.vue';
  import UCard from '@nuxt/ui/components/Card.vue';
  import UInput from '@nuxt/ui/components/Input.vue';
  import UInputNumber from '@nuxt/ui/components/InputNumber.vue';
  import USelect from '@nuxt/ui/components/Select.vue';
  import USwitch from '@nuxt/ui/components/Switch.vue';
  import UTabs from '@nuxt/ui/components/Tabs.vue';
  import type { City } from '@raillineage/parser/city.types';
  import type { CityVideos } from '@raillineage/parser/video.types';
  import { useElementSize, useWindowSize } from '@vueuse/core';
  import { computed, ref, useTemplateRef, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import VideoView from '~/features/video/components/VideoView.vue';
  import { SHORT_HISTORY_SECONDS } from '~/features/video/composition/composition.constants';
  import VideoRecordStatus from '~/features/video/record/components/VideoRecordStatus.vue';
  import VideoSetting from '~/features/video/record/components/VideoSetting.vue';
  import { useRecorderPolling } from '~/features/video/record/record.composable';
  import { RECORD_FPS, RECORD_SIZES } from '~/features/video/record/record.constants';
  import { useRecordStore } from '~/features/video/record/record.store';
  import { videoNameOf } from '~/features/video/record/record.utils';
  import VideoTimeline from '~/features/video/timeline/components/VideoTimeline.vue';
  import { VIDEO_SPEED, VIDEO_SPEEDS } from '~/features/video/video.constants';
  import type { VideoAsked } from '~/features/video/video.types';
  import { videoAddressOf, videoAskedOf, videoCutOf, videoNamedOf, videoQueryOf, videoSetupAddressOf } from '~/features/video/video.utils';
  import VideoYoutube from '~/features/video/youtube/components/VideoYoutube.vue';
  import { isVideoName } from '~/node/jobs/jobs.utils';
  import { LARGEST_SIDE, RECORDING_DEFAULTS } from '~/node/recorder/recording.constants';
  import { evenSideOf } from '~/node/recorder/recording.utils';

  const props = defineProps<{
    /** The city, by its id. */
    city: string;
    /** Its network, which its video shows; `null` while it loads. */
    network: City | null;
    /** Its videos, one of which it can be set up as; `null` while they load. */
    videos: CityVideos | null;
  }>();

  /** The video menu's "none", as a menu takes no `null`. */
  const NO_VIDEO = '-';
  const VIEWS = [
    { label: '3D', value: '3d' },
    { label: 'Flat', value: '2d' },
  ];
  /** The size menu's "of one's own", its width and height then typed in. */
  const CUSTOM_SIZE = -1;
  /** The smallest side of a size of one's own, px; the largest is the recorder's (`LARGEST_SIDE`). */
  const SMALLEST_SIDE = 320;
  const SIZE_ITEMS = [...RECORD_SIZES.map((entry, index) => ({ label: entry.label, value: index })), { label: 'Custom…', value: CUSTOM_SIZE }];
  const FPS_ITEMS = RECORD_FPS.map(rate => ({ label: `${rate} fps`, value: rate }));
  const SPEED_ITEMS = VIDEO_SPEEDS.map(offered => ({ label: offered === VIDEO_SPEED ? `${offered}× (its own)` : `${offered}×`, value: offered }));
  /** What each setting does, on the mark beside its name. */
  const TIPS = {
    video:
      "One of the city's videos, as its project sets it: the plan it plays after the history reaches today, the video then ending on the network with it built, what it says over the plan, and its page on YouTube, under the preview. None plays the history alone, ending on today. A city never built plays its first plan as its history. A Short plays its history alone.",
    view: 'While it plays: 3D tilts the camera over the buildings; flat looks straight down. What comes between, the whole network and its numbers, is flat either way.',
    speed: `How fast the history plays: ${VIDEO_SPEED}× is the video's own, each change given time to be read. Faster makes a shorter video. A Short plays it as fast as fits it in ${SHORT_HISTORY_SECONDS} seconds.`,
    size: "The video's size. 4K lays the page out as 1080p and draws it twice as sharp, as a Retina screen; the others draw it a pixel to a pixel, which records faster. Custom takes any size. A tall size records the city's Short: its history in under a minute, the whole network in view.",
    custom: "The video's size, drawn a pixel to a pixel: even, as it is encoded, an odd one taken down to the next.",
    fps: 'Frames a second in the video: 60 is smoother, 30 a smaller file and a faster recording.',
    rehearse:
      'Plays the video through once first, unrecorded, fetching every map tile the camera will see, so no frame of the take waits on one. Twice as long, every frame sharp.',
    file: 'Saved in apps/studio/videos/, replacing one of the same name. Named for the video shown, until renamed.',
  };
  /** The most of the window's height the preview takes, so a vertical video fits with its timeline. */
  const FRAME_HEIGHT_SHARE = 0.7;

  const record = useRecordStore();
  useRecorderPolling();

  // What it shows is the page's address, as the video's own is: a link to it opens it set up so.
  const route = useRoute();
  const router = useRouter();
  /**
   * What the video is asked to show: the page's address says it, its video the one of the city's it names
   * (`videoNamedOf`), as asked until the city's videos have come.
   */
  const asked = computed((): VideoAsked => {
    const address = videoAskedOf(route.query);
    const video = props.videos === null ? address.video : (videoNamedOf(props.videos, address.video)?.id ?? null);
    return { ...address, video };
  });
  const videoItems = computed(() => [
    { label: 'None: its history alone', value: NO_VIDEO },
    ...(props.videos?.videos ?? []).map(entry => ({ label: entry.id, value: entry.id })),
  ]);
  const previewAddress = computed(() => videoAddressOf(props.city, asked.value));

  /**
   * Sets the video up as asked: the page's address, in place, which the preview follows.
   *
   * @param changed - What changes of the video, the view and the speed.
   */
  const setUp = async (changed: Partial<VideoAsked>) => {
    await router.replace(videoSetupAddressOf(props.city, { ...asked.value, ...changed }));
  };
  /**
   * Sets it up as another of the city's videos, or none.
   *
   * @param picked - The video, or `NO_VIDEO`.
   */
  const pickVideo = async (picked: string) => {
    await setUp({ video: picked === NO_VIDEO ? null : picked });
  };
  /**
   * Sets it in 3D, or flat.
   *
   * @param picked - As the switch says it.
   */
  const pickView = async (picked: string | number) => {
    await setUp({ view: picked === '2d' ? '2d' : '3d' });
  };
  /**
   * Sets how fast the history plays.
   *
   * @param picked - The speed.
   */
  const pickSpeed = async (picked: number) => {
    await setUp({ speed: picked });
  };

  // How it is recorded: the recorder's own defaults, as the command takes them.
  const sizeIndex = ref(
    Math.max(
      0,
      RECORD_SIZES.findIndex(
        entry => entry.width === RECORDING_DEFAULTS.width && entry.height === RECORDING_DEFAULTS.height && entry.scale === RECORDING_DEFAULTS.scale,
      ),
    ),
  );
  // A field cleared is `null` until typed in again: its size is the default's meanwhile.
  const customWidth = ref<number | null>(RECORDING_DEFAULTS.width);
  const customHeight = ref<number | null>(RECORDING_DEFAULTS.height);
  /** The page's size as it lays out, and how sharp it is drawn: a preset's, or one's own, made even (`evenSideOf`), a pixel to a pixel. */
  const size = computed(() => {
    const preset = RECORD_SIZES[sizeIndex.value];
    if (preset) return preset;
    return { width: evenSideOf(customWidth.value ?? RECORDING_DEFAULTS.width), height: evenSideOf(customHeight.value ?? RECORDING_DEFAULTS.height), scale: 1 };
  });
  /** The whole video, or a Short, its frame tall (`videoCutOf`): at its own speed, its history alone. */
  const cut = computed(() => videoCutOf(size.value));
  const fps = ref(RECORDING_DEFAULTS.fps);
  const rehearse = ref(RECORDING_DEFAULTS.rehearse);
  // Named for the video shown, until renamed.
  const name = ref('');
  watch(
    () => videoNameOf(props.city, asked.value.video, asked.value.view, cut.value),
    named => {
      name.value = named;
    },
    { immediate: true },
  );
  const nameValid = computed(() => isVideoName(name.value));

  // The frame: the video at the size it is recorded at, shrunk to the room it has.
  const frameBox = useTemplateRef<HTMLElement>('frameBox');
  const { width: roomWide } = useElementSize(frameBox);
  const { height: windowHigh } = useWindowSize();
  const shrink = computed(() => Math.min(roomWide.value / size.value.width, (windowHigh.value * FRAME_HEIGHT_SHARE) / size.value.height));
  /** Records the video as set up. */
  const startRecording = async () => {
    await record.START({
      city: props.city,
      query: videoQueryOf(asked.value),
      fps: fps.value,
      width: size.value.width,
      height: size.value.height,
      scale: size.value.scale,
      // As long as it plays: the recorder's longest is only a runaway's stop.
      seconds: RECORDING_DEFAULTS.seconds,
      rehearse: rehearse.value,
      name: name.value,
    });
  };
</script>
