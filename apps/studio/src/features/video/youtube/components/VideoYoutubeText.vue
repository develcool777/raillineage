<template>
  <!-- A field of the page as it is pasted into YouTube: its name, its text as written, line by line, and a button
       that copies it. -->
  <section class="flex flex-col gap-1.5" :aria-label="props.label">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-highlighted text-xs font-semibold">{{ props.label }}</h3>
      <UButton
        :label="copied ? 'Copied' : 'Copy'"
        :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
        color="neutral"
        variant="ghost"
        size="xs"
        @click="copyText" />
    </div>
    <p class="bg-elevated text-default max-h-112 overflow-y-auto rounded-md px-3 py-2 text-sm wrap-break-word whitespace-pre-wrap">{{ props.text }}</p>
  </section>
</template>

<script setup lang="ts">
  import UButton from '@nuxt/ui/components/Button.vue';
  import { useClipboard } from '@vueuse/core';

  const props = defineProps<{
    /** What the field is, as YouTube's page names it. */
    label: string;
    /** Its text, as it is pasted in. */
    text: string;
  }>();

  const { copy, copied } = useClipboard();
  /** Copies the field's text, to paste into YouTube. */
  const copyText = async () => {
    await copy(props.text);
  };
</script>
