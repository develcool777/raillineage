<template>
  <!-- Along the foot, under the network: what it is, its size, and where to see it for yourself. -->
  <div
    v-if="shown > 0"
    class="absolute bottom-[3cqmin] flex flex-col items-center gap-[0.8cqmin] text-center"
    :style="{ insetInline: `${clear}cqw`, opacity: shown, transform: `translateY(${(1 - shown) * 2}cqmin)` }">
    <h2 class="text-[6cqmin] leading-none font-extrabold tracking-tight">{{ name }} today</h2>
    <p v-if="stats" class="text-[2.6cqmin] font-medium text-white/85">
      <ReelNumber :count="countOf(0, stats.lines, counted)" /> {{ pluralOf(stats.lines, 'line') }} · <ReelNumber :count="countOf(0, stats.stations, counted)" />
      {{ pluralOf(stats.stations, 'station') }} · <ReelNumber :count="countOf(0, stats.km, counted)" /> km
    </p>
    <p class="text-[2.2cqmin] text-white/65">
      Play any city's history yourself: <span class="font-semibold text-white">{{ address }}</span>
    </p>
  </div>
</template>

<script setup lang="ts">
  import { pluralOf } from '@raillineage/core/counts.utils';
  import ReelNumber from '@raillineage/core/ReelNumber.vue';
  import { countOf } from '@raillineage/core/reels.utils';
  import type { NetworkStats } from '@raillineage/engine/facts.types';

  defineProps<{
    /** The city's name. */
    name: string;
    /** The network's size where the video ends, once it has played. */
    stats: NetworkStats | null;
    /** How long its numbers have counted, ms. */
    counted: number;
    /** How far it keeps from each side, in `cqw` (`END_CLEAR_CQW`). */
    clear: number;
    /** Where the site is, as said (`example.org`). */
    address: string;
    /** How much of it shows, 0 to 1. */
    shown: number;
  }>();
</script>
