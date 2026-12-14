<template>
  <!-- One card, the same shape playing or not: the date and what it says; under them play between the steps back and on, where it always is, and the timeline, whose ends go back to today and to the plan built. -->
  <div class="map-card flex w-full flex-col p-3" :class="phone ? 'gap-1' : 'gap-2'">
    <!-- As tall as a caption, playing or not, so the card keeps its shape. -->
    <div class="flex items-center" :class="phone ? 'min-h-13 gap-2' : 'min-h-16 gap-3'">
      <p class="text-highlighted flex-none font-extrabold tracking-[-0.02em] tabular-nums" :class="phone ? 'text-xl leading-6' : 'text-[28px] leading-8'">
        <CountingNumber v-if="shownYear !== null" :value="shownYear" ungrouped />
        <template v-else>{{ yearWord }}</template>
      </p>
      <ChangeCaption v-if="step && mode === 'playing'" class="flex-1" :step :planName="plan?.name ?? 'Plan'" :size="phone ? 'phone' : 'site'" />
      <div v-else class="min-w-0 flex-1">
        <p v-if="sizes && phone" class="text-muted truncate text-sm">
          <CountingNumber :value="sizes.stations" /> st. · <CountingNumber :value="sizes.km" /> km
        </p>
        <p v-else-if="sizes" class="text-muted truncate text-sm">
          <CountingNumber :value="sizes.stations" /> {{ pluralOf(sizes.stations, 'station') }} · <CountingNumber :value="sizes.km" /> km ·
          <CountingNumber :value="sizes.lines" /> {{ pluralOf(sizes.lines, 'line') }}
        </p>
        <p v-else-if="planBuilt" class="text-highlighted truncate text-sm font-bold">{{ planBuilt.text }}</p>
        <p v-if="planBuilt && !phone" class="text-muted truncate text-xs tabular-nums">{{ planBuilt.detail }}</p>
      </div>
      <PlayerSettings :settings :phone @settings="emit('settings', $event)" />
    </div>
    <div class="flex items-center" :class="phone ? 'gap-2' : 'gap-3'">
      <div class="flex flex-none items-center gap-1">
        <UTooltip text="Previous change" :kbds="playing ? ['←'] : undefined">
          <UButton
            icon="i-lucide-skip-back"
            color="neutral"
            variant="ghost"
            square
            class="size-7 justify-center rounded-full"
            aria-label="Previous change"
            @click="emit('previous')" />
        </UTooltip>
        <UTooltip :text="playing ? 'Pause' : playLabel" :kbds="['space']">
          <UButton
            :icon="playing ? 'i-lucide-pause' : 'i-lucide-play'"
            class="flex-none justify-center rounded-full"
            :class="phone ? 'size-9' : 'size-10'"
            :aria-label="playing ? 'Pause' : playLabel"
            @click="emit('togglePlay')" />
        </UTooltip>
        <UTooltip text="Next change" :kbds="playing ? ['→'] : undefined">
          <UButton
            icon="i-lucide-skip-forward"
            color="neutral"
            variant="ghost"
            square
            class="size-7 justify-center rounded-full"
            aria-label="Next change"
            @click="emit('skip')" />
        </UTooltip>
      </div>
      <TimelineBar
        v-if="hasTimeline"
        class="min-w-0 flex-1"
        :changes
        :range
        :time
        label="Show the network on a date"
        :playing="mode === 'playing'"
        :planName="plan?.name"
        @pick="emit('pick', $event)"
        @leave="emit('leave', $event)" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { yearOf } from '@raillineage/core/date.utils';
  import type { ChangeInfo, StepInfo } from '@raillineage/network/facts.types';
  import type { TimeState } from '@raillineage/renderer/transitMap.types';
  import { computed } from 'vue';
  import type { PlayerSettings, TimeMode } from '~/features/explorer/explorer.types';
  import type { TimelineTarget } from '~/features/explorer/time/timeline.types';
  import { pluralOf } from '~/utils/format.utils';

  const props = defineProps<{
    /** The timeline, or the player playing the history. */
    mode: TimeMode;
    /** On a phone: smaller, the change's title without its details. */
    phone: boolean;
    /** Where the map is in its history, as it tells it; `null` until it does. */
    time: TimeState | null;
    /** The network's changes, in order: the steps back and on, and the timeline's marks. */
    changes: ChangeInfo[];
    /** The timeline's first date, its end and today, as timestamps. */
    range: { start: number; end: number; today: number };
    /** The change playing now, for the caption. */
    step: StepInfo | null;
    /** How playback is set: its speed, camera and minimap. */
    settings: PlayerSettings;
    /** The plan shown, if any: its name, what became of it, and what it adds. */
    plan?: { name: string; status: string; facts: string };
    /** A network never built: no history, only its plan to play. */
    planOnly: boolean;
  }>();
  const emit = defineEmits<{
    togglePlay: [];
    previous: [];
    skip: [];
    leave: [place: 'today' | 'end'];
    pick: [target: TimelineTarget];
    settings: [change: Partial<PlayerSettings>];
  }>();

  const playing = computed(() => props.mode === 'playing' && (props.time?.playing ?? false));
  const inPlan = computed(() => props.time?.inPlan === true);
  const atToday = computed(() => !props.time || props.time.atToday);
  // A network never built has no dates to slide through: it plays its plan, and steps through it.
  const hasTimeline = computed(() => !props.planOnly);

  const playLabel = computed(() => {
    return props.planOnly || (props.plan && (atToday.value || inPlan.value)) ? 'Play the plan' : 'Play';
  });

  /** The year on the card, while it is one. */
  const shownYear = computed(() => (props.time && !inPlan.value && !atToday.value ? yearOf(props.time.time) : null));
  const yearWord = computed(() => (inPlan.value ? 'Plan' : 'Today'));

  /** What the card says of a plan built, while it shows and no change is captioned. */
  const planBuilt = computed(() =>
    props.plan && inPlan.value ? { text: `${props.plan.name} built`, detail: `${props.plan.status} · ${props.plan.facts}` } : null,
  );
  /** What the map shows, counted, where the card says nothing else. */
  const sizes = computed(() => (planBuilt.value ? null : (props.time?.stats ?? null)));
</script>
