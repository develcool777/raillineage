<template>
  <!-- What the network is now, under the year: its lines take the room they need, and its coverage what they leave. -->
  <div class="flex flex-col gap-[2cqmin]" :style="{ width: `${INSIGHTS_COLUMN_CQW}cqw` }">
    <VideoPanel side="right" :title="linesTitleOf(insights)" :motion="motion.lines" class="flex-none">
      <template #headline>
        <ReelNumber :count="countUp(insights.stats.lines, motion.lines)" /> {{ pluralOf(insights.stats.lines, 'line') }} ·
        <ReelNumber :count="countUp(insights.stats.km, motion.lines)" /> km
      </template>
      <VideoLines :lines="insights.lines" :motion="motion.lines" />
    </VideoPanel>
    <VideoPanel v-if="insights.coverage" side="right" :title="coverageTitleOf(insights.coverage.info)" :motion="motion.coverage" class="flex-1">
      <template #headline><ReelNumber :count="countUp(coverage.value, motion.coverage)" :decimals="coverage.decimals" />%</template>
      <VideoPanelChart v-if="insights.coverage.years.length > 1" v-slot="{ height }">
        <CoverageChart :history="insights.coverage.years" :height />
      </VideoPanelChart>
    </VideoPanel>
  </div>
</template>

<script setup lang="ts">
  import { pluralOf, shareNumberOf } from '@raillineage/core/counts.utils';
  import CoverageChart from '@raillineage/core/CoverageChart.vue';
  import ReelNumber from '@raillineage/core/ReelNumber.vue';
  import { computed } from 'vue';
  import VideoLines from '~/features/video/insights/components/VideoLines.vue';
  import VideoPanel from '~/features/video/insights/components/VideoPanel.vue';
  import VideoPanelChart from '~/features/video/insights/components/VideoPanelChart.vue';
  import { INSIGHTS_COLUMN_CQW } from '~/features/video/insights/insights.constants';
  import type { InsightsPanel, PanelMotion, VideoInsights } from '~/features/video/insights/insights.types';
  import { countUp, coverageTitleOf, linesTitleOf } from '~/features/video/insights/insights.utils';

  const props = defineProps<{
    /** The network's numbers. */
    insights: VideoInsights;
    /** How far each panel has come. */
    motion: Record<InsightsPanel, PanelMotion>;
  }>();

  const coverage = computed(() => shareNumberOf(props.insights.coverage?.info.share ?? 0));
</script>
