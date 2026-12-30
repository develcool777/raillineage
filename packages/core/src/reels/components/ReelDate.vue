<template>
  <!-- A date on reels, as people write it: its day and its month each a word on a reel, its year a number's reels, each turning as it counts (`CountingDate`); a reel of words as wide as its word, and between two words' widths as it turns, the months' measured where they are written. Read out as the date it comes to, never its reels. -->
  <span class="relative inline-flex items-baseline gap-[0.25em] whitespace-nowrap tabular-nums" role="img" :aria-label="spoken">
    <ReelWindow
      v-bind="dayReel"
      :width="
        cssWidthOf(
          wordWidthOf(dayReel, word => word.length),
          'ch',
        )
      " />
    <ReelWindow
      v-bind="monthReel"
      :width="
        cssWidthOf(
          wordWidthOf(monthReel, word => monthWidths?.get(word)),
          'em',
        )
      " />
    <span class="inline-flex items-baseline"><ReelParts :parts="yearParts" /></span>
    <span aria-hidden="true" class="invisible absolute top-0 left-0 flex">
      <span v-for="name in MONTH_NAMES" ref="months" :key="name">{{ name }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
  import { DAY_MS } from '@raillineage/utils/date.utils';
  import { computed, onMounted, ref, useTemplateRef } from 'vue';
  import { MONTH_NAMES } from '../../wording/dates.constants';
  import { formatDay } from '../../wording/dates.utils';
  import type { Count } from '../reels.types';
  import { dayReelOf, monthReelOf, reelsOf, wordWidthOf } from '../reels.utils';
  import ReelParts from './ReelParts.vue';
  import ReelWindow from './ReelWindow.vue';

  const props = defineProps<{
    /** Its days since the epoch, as they count. */
    day: Count;
    /** Its months since the year nought began, as they count. */
    month: Count;
    /** Its year, as it counts. */
    year: Count;
  }>();

  const dayReel = computed(() => dayReelOf(props.day));
  const monthReel = computed(() => monthReelOf(props.month));
  const yearParts = computed(() => reelsOf(props.year, { grouped: false }));
  const spoken = computed(() => formatDay(Math.round(props.day.now) * DAY_MS));

  const months = useTemplateRef<HTMLElement[]>('months');
  /** Each month's name's width, `em`, as written here; `null` until measured, the month's reel then as wide as its word. */
  const monthWidths = ref<ReadonlyMap<string, number> | null>(null);

  /** The months' names measured, in `em` of the date's own size, so they hold whatever size it is drawn at. */
  const measure = () => {
    const names = months.value ?? [];
    const [first] = names;
    if (!first) return;
    const fontSize = Number.parseFloat(getComputedStyle(first).fontSize);
    monthWidths.value = new Map(names.map(name => [name.textContent, name.offsetWidth / fontSize]));
  };

  /**
   * A width as CSS, or none for a reel at rest, as wide as its word.
   *
   * @param width - The width; `null` for none.
   * @param unit - Its unit.
   * @returns It, as CSS.
   */
  const cssWidthOf = (width: number | null, unit: 'ch' | 'em'): string | undefined => (width === null ? undefined : `${width}${unit}`);

  onMounted(() => {
    measure();
    // Measured again once the site's fonts are in: until then, the names are in a fallback's widths.
    void document.fonts.ready.then(measure);
  });
</script>
