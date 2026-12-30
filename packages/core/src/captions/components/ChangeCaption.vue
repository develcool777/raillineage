<template>
  <!-- A change as the site's time card and the video say it: its line's badge, where its name is a code; the status sample and
       what happened; what it happened to; when, and for how long. Sized by the surface, in its design
       pixels (`CAPTION_PX`). -->
  <div class="flex min-w-0 items-start gap-[calc(var(--caption-px)*12)]" :style="{ '--caption-px': CAPTION_PX[size] }">
    <!-- The line's code, filled in its colour in the ink that reads on it; outlined for a plan's. A line whose
         name is a word has none: the kicker names it, beside its glyph in its colour. -->
    <span
      v-if="step.badge !== null"
      role="img"
      :aria-label="step.lineName"
      class="mt-[calc(var(--caption-px)*2)] flex size-[calc(var(--caption-px)*36)] flex-none items-center justify-center rounded-[calc(var(--caption-px)*8)] border-[calc(var(--caption-px)*2)] text-[calc(var(--caption-px)*15)] leading-none font-bold"
      :style="badgeStyle">
      {{ step.badge }}
    </span>
    <div class="flex min-w-0 flex-col gap-[calc(var(--caption-px)*2)]">
      <p class="text-highlighted flex min-w-0 items-center gap-[calc(var(--caption-px)*8)] text-[calc(var(--caption-px)*13)] leading-tight font-semibold">
        <ChangeGlyph :glyph="changeGlyphOf(step)" :line="step.color" />
        <span class="truncate">{{ captionKickerOf(step) }}</span>
      </p>
      <p class="text-highlighted truncate text-[calc(var(--caption-px)*21)] leading-tight font-bold">{{ step.title }}</p>
      <p class="text-muted truncate text-[calc(var(--caption-px)*14)] leading-snug tabular-nums">{{ captionMetaOf(step, planName) }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { lineColor, lineInk } from '../../theme/theme.utils';
  import type { NamedChange } from '../../wording/changes.types';
  import { captionKickerOf, captionMetaOf } from '../../wording/changes.utils';
  import { CAPTION_PX } from '../captions.constants';
  import type { CaptionSize } from '../captions.types';
  import { changeGlyphOf } from '../captions.utils';
  import ChangeGlyph from './ChangeGlyph.vue';

  const props = defineProps<{
    /** The change. */
    step: NamedChange;
    /** The plan's name, said for a change it plans in place of a date. */
    planName: string;
    /** Where it is shown, which sets its size. */
    size: CaptionSize;
  }>();

  const badgeStyle = computed(() => {
    const color = lineColor(props.step.color);
    if (props.step.time === null) return { borderColor: color, color };
    return { borderColor: color, background: color, color: lineInk(props.step.color) };
  });
</script>
