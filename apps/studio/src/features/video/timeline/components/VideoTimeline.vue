<template>
  <!-- The video's time, under its preview: played or stood still, stepped a frame of its recording at a time,
       its scenes along it, each as long as it plays, and where it stands, set anywhere along it. Nothing
       until it starts. Its sound heard, or muted. -->
  <section class="flex flex-col gap-2" aria-label="Timeline">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div class="flex items-center">
        <UButton icon="i-lucide-skip-back" aria-label="To the start" color="neutral" variant="ghost" size="sm" :disabled @click="store.SEEK(0)" />
        <UButton icon="i-lucide-step-back" aria-label="A frame back" color="neutral" variant="ghost" size="sm" :disabled @click="store.STEP(-1, props.fps)" />
        <UButton v-if="store.playing" key="pause" icon="i-lucide-pause" aria-label="Pause" color="neutral" variant="ghost" size="sm" @click="store.PAUSE()" />
        <UButton v-else key="play" icon="i-lucide-play" aria-label="Play" color="neutral" variant="ghost" size="sm" :disabled @click="store.PLAY()" />
        <UButton icon="i-lucide-step-forward" aria-label="A frame on" color="neutral" variant="ghost" size="sm" :disabled @click="store.STEP(1, props.fps)" />
      </div>
      <p class="text-highlighted font-mono text-sm tabular-nums">
        {{ timecodeOf(store.seconds) }} <span class="text-muted">/ {{ timecodeOf(store.length) }}</span>
      </p>
      <p class="text-muted text-xs tabular-nums">Frame {{ frameAt(store.seconds, props.fps) }} / {{ frameAt(store.length, props.fps) }}</p>
      <UButton
        v-if="store.muted"
        key="muted"
        icon="i-lucide-volume-x"
        aria-label="Unmute"
        color="neutral"
        variant="ghost"
        size="sm"
        class="ms-auto"
        @click="store.UNMUTE()" />
      <UButton v-else key="heard" icon="i-lucide-volume-2" aria-label="Mute" color="neutral" variant="ghost" size="sm" class="ms-auto" @click="store.MUTE()" />
    </div>
    <!-- Along the bar, each where it plays, as long as it lasts; one picked stands the video at its start. A short
         one's name, cut to its width, is whole in its tip. -->
    <div class="relative h-6">
      <UTooltip v-for="span in spans" :key="span.place" :text="`${SCENE_LABELS[span.scene]} · ${timecodeOf(span.start)}`" :content="{ side: 'top' }" :disabled>
        <UButton
          :label="SCENE_LABELS[span.scene]"
          :color="span.place === store.beatIndex ? 'primary' : 'neutral'"
          variant="soft"
          size="xs"
          class="absolute inset-y-0 min-w-0 justify-center px-1"
          :style="{ left: `${span.from * 100}%`, width: `calc(${span.share * 100}% - 2px)` }"
          :disabled
          @click="store.SEEK(span.start)" />
      </UTooltip>
    </div>
    <USlider
      :modelValue="store.seconds"
      :max="store.length"
      :step="1 / props.fps"
      size="sm"
      :disabled
      aria-label="Where the video stands"
      :aria-valuetext="timecodeOf(store.seconds)"
      @update:modelValue="standAt" />
  </section>
</template>

<script setup lang="ts">
  import UButton from '@nuxt/ui/components/Button.vue';
  import USlider from '@nuxt/ui/components/Slider.vue';
  import UTooltip from '@nuxt/ui/components/Tooltip.vue';
  import { computed } from 'vue';
  import { SCENE_LABELS } from '~/features/video/timeline/timeline.constants';
  import { timecodeOf, timelineSpansOf } from '~/features/video/timeline/timeline.utils';
  import { useVideoStore } from '~/features/video/video.store';
  import { frameAt } from '~/features/video/video.utils';

  const props = defineProps<{
    /** The recording's frames a second: the frames it steps through, frame n at n / fps. */
    fps: number;
  }>();

  const store = useVideoStore();
  /** Until the video starts, there is nothing to play or stand anywhere. */
  const disabled = computed(() => store.playback === null);
  const spans = computed(() => (store.film ? timelineSpansOf(store.film, store.script) : []));
  /**
   * Stands the video where the bar is set.
   *
   * @param seconds - Seconds into it, as the bar has them; none while it is cleared.
   */
  const standAt = (seconds: number | undefined) => {
    if (seconds !== undefined) store.SEEK(seconds);
  };
</script>
