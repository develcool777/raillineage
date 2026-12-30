<template>
  <!-- At least the window's height, the list (UMain, but only as tall as the rest leaves) filling it: the footer stays at the foot with few cities shown. -->
  <div class="bg-page flex min-h-dvh flex-col">
    <SiteHeader />

    <UPageHero
      headline="Metro networks on the real map"
      title="A city's metro, on any day since it opened."
      description="See the network today, drag back to any date, or open a plan for what it could become. Then play it, one opening at a time."
      class="hero border-default border-b" />

    <UMain class="min-h-0 flex-1 pb-12">
      <UContainer class="pt-8">
        <CityFilterBar v-model:filter="filter" :shown="shownCount" :total="LISTED_CITIES.length" />
      </UContainer>
      <!-- A country to a section, a line between each and the next. -->
      <UPageSection v-for="({ country, cities }, position) in sections" :key="country" :class="{ 'border-default border-t': position > 0 }">
        <template #title>
          <span class="flex items-center gap-2">
            {{ country }}
            <UBadge color="neutral" :label="counted(cities.length, 'city', 'cities')" />
          </span>
        </template>
        <UPageGrid>
          <CityCard v-for="city in cities" :key="city.id" :city :preload="PRELOADED_CITIES.has(city.id)" />
        </UPageGrid>
      </UPageSection>
      <UEmpty
        v-if="sections.length === 0"
        icon="i-lucide-search-x"
        title="No city matches"
        description="Try another name, or clear the filters."
        :actions="[{ label: 'Clear all', color: 'neutral', variant: 'outline', onClick: () => (filter = { ...NO_FILTER }) }]"
        size="md"
        class="py-16" />
    </UMain>

    <SiteFooter />
  </div>
</template>

<script setup lang="ts">
  import { citiesByCountry } from '@raillineage/core/cities.utils';
  import { counted } from '@raillineage/core/counts.utils';
  import { LISTED_CITIES } from '@raillineage/core/listed.constants';
  import { isCity } from '@raillineage/core/listed.utils';
  import { computed, ref } from 'vue';
  import { navigateTo, useRoute } from '#imports';
  import type { CityFilter } from '~/features/landing/cityFilter.types';
  import { NO_FILTER, matchesFilter } from '~/features/landing/cityFilter.utils';
  import { usePageSeo } from '~/features/seo/pageSeo.composable';
  import { landingSeo } from '~/features/seo/seo.utils';

  usePageSeo(landingSeo(LISTED_CITIES.length));

  // Links from before city pages (`/?city=tyne-and-wear`) still land on the city.
  const route = useRoute();
  if (isCity(route.query.city)) await navigateTo(`/${route.query.city}/`, { replace: true });

  /** The first row's cards: their pictures fetched at once, the rest as they are scrolled to. */
  const PRELOADED_CITIES = new Set(LISTED_CITIES.slice(0, 4).map(city => city.id));

  const filter = ref<CityFilter>({ ...NO_FILTER });

  /** Each country's cities that pass the filters; countries left with none are dropped. */
  const sections = computed(() =>
    citiesByCountry(LISTED_CITIES)
      .map(({ country, cities }) => ({ country, cities: cities.filter(city => matchesFilter(city, filter.value)) }))
      .filter(section => section.cities.length > 0),
  );
  const shownCount = computed(() => sections.value.reduce((total, section) => total + section.cities.length, 0));
</script>

<style scoped>
  .hero {
    background: var(--rt-hero-bg);
  }
</style>
