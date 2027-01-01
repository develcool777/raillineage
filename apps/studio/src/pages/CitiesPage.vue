<template>
  <!-- The studio's first page: every city listed, under its country, each opening its video's setup. -->
  <div class="bg-default flex min-h-dvh flex-col">
    <StudioHeader />
    <UMain class="flex-1 pb-16">
      <UContainer class="flex flex-col gap-6 pt-8">
        <h1 class="text-highlighted text-2xl font-bold">Record a city's video</h1>
        <section v-for="group in countries" :key="group.country" class="flex flex-col gap-2" :aria-label="group.country">
          <h2 class="text-muted text-sm font-medium">{{ group.country }}</h2>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="listed in group.cities"
              :key="listed.id"
              :to="videoSetupAddressOf(listed.id, videoAskedOf({}))"
              :label="listed.name"
              color="neutral"
              variant="outline"
              size="sm" />
          </div>
        </section>
      </UContainer>
    </UMain>
  </div>
</template>

<script setup lang="ts">
  import UButton from '@nuxt/ui/components/Button.vue';
  import UContainer from '@nuxt/ui/components/Container.vue';
  import UMain from '@nuxt/ui/components/Main.vue';
  import { citiesByCountry } from '@raillineage/core/cities.utils';
  import { LISTED_CITIES } from '@raillineage/core/listed.constants';
  import StudioHeader from '~/components/StudioHeader.vue';
  import { videoAskedOf, videoSetupAddressOf } from '~/features/video/video.utils';

  const countries = citiesByCountry(LISTED_CITIES);
</script>
