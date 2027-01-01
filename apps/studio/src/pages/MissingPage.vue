<template>
  <!-- An address the studio has no page at, or a city's page for a city it does not have. -->
  <div class="bg-default flex min-h-dvh flex-col">
    <StudioHeader />
    <UMain class="flex-1">
      <UContainer class="flex flex-col items-start gap-4 pt-8">
        <div>
          <h1 class="text-highlighted text-2xl font-bold">Nothing here</h1>
          <p class="text-muted text-sm">The studio has no page at {{ route.path }}: its videos are of the cities listed.</p>
        </div>
        <UButton to="/" label="Every city" icon="i-lucide-arrow-left" color="neutral" variant="outline" size="sm" />
      </UContainer>
    </UMain>
  </div>
</template>

<script setup lang="ts">
  import UButton from '@nuxt/ui/components/Button.vue';
  import UContainer from '@nuxt/ui/components/Container.vue';
  import UMain from '@nuxt/ui/components/Main.vue';
  import { useRoute } from 'vue-router';
  import StudioHeader from '~/components/StudioHeader.vue';

  const route = useRoute();
</script>
