<template>
  <!-- The city, its network, the years its history spans and the plan it ends on, over the network as the video leaves it. -->
  <div v-if="shown > 0" class="absolute inset-0 grid place-items-center bg-black/55" :style="{ opacity: shown }">
    <div class="flex flex-col items-center gap-[2cqmin] text-center" :style="{ transform: `translateY(${(1 - shown) * 2}cqmin)` }">
      <h1 class="text-[12cqmin] leading-none font-extrabold tracking-tight">{{ name }}</h1>
      <p class="text-[3.6cqmin] font-medium text-white/75">{{ subtitle }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  const props = defineProps<{
    /** The city's name. */
    name: string;
    /** The brands its lines run under. */
    networks: string[];
    /** The years its history spans: "1960 – 2023". */
    span: string;
    /** The plan the video plays after its history, by its name; `null` for none. */
    plan: string | null;
    /** How much of it shows, 0 to 1. */
    shown: number;
  }>();

  /** Its networks, the years and the plan, those it has, in a line. */
  const subtitle = computed(() => [...props.networks, props.span, props.plan ?? ''].filter(Boolean).join(' · '));
</script>
