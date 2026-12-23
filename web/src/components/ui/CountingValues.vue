<template>
  <!-- Numbers that count to each new value on one clock, the page's (`performance.now`, `requestAnimationFrame`), which a recorder moves a frame at a time, as it does the rest of a video: one number, or a date's parts, which turn together and land together. Its slot draws them. -->
  <slot :counts />
</template>

<script setup lang="ts" generic="Part extends string">
  import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
  import type { Count, Counting } from '~/utils/count.types';
  import { allRestingOn, countingsOnTo, countsOf, stillCounting } from '~/utils/count.utils';

  const props = defineProps<{
    /** Each number, by its part. */
    values: Readonly<Record<Part, number>>;
  }>();

  defineSlots<{
    /** The numbers as they count this frame. */
    default: (props: { counts: Readonly<Record<Part, Count>> }) => unknown;
  }>();

  /** How they count, once told new values (`countingsOnTo`); `null` until then, or for whoever asks for less motion: they stand on their values. */
  const countings = shallowRef<Readonly<Record<Part, Counting>> | null>(null);
  /** The page's clock, ms, as of the last frame. */
  const now = ref(0);
  const counts = computed(() => countsOf(countings.value ?? allRestingOn(props.values), now.value));

  /** The frame asked for, while they count. */
  let frame: number | null = null;

  /**
   * A frame: the clock moved on, and another asked for until the last number has landed.
   *
   * @param time - The page's clock, ms.
   */
  const tick = (time: number) => {
    now.value = time;
    frame = countings.value && stillCounting(countings.value, time) ? requestAnimationFrame(tick) : null;
  };

  watch(
    () => props.values,
    (values, previous) => {
      // Whoever asks for less motion gets the numbers, straight away. A recording rolls: the Chrome a
      // recorder drives reports no preference, whatever the machine's is set to.
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        countings.value = null;
        return;
      }
      const time = performance.now();
      const next = countingsOnTo(countings.value ?? allRestingOn(previous), values, time);
      if (next === countings.value) return;
      now.value = time;
      countings.value = next;
      frame ??= requestAnimationFrame(tick);
    },
  );

  onBeforeUnmount(() => {
    if (frame !== null) cancelAnimationFrame(frame);
  });
</script>
