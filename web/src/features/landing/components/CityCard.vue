<template>
  <!-- The card opens the city's map, all of it a link; its overview a link of its own, over that one.
       Picked out on hover by its edge and shadow, its picture coming forward a little. -->
  <UPageCard
    :to="`/${city.id}/`"
    :title="city.name"
    :description="city.networks.join(' · ')"
    variant="outline"
    class="group hover:ring-accented duration-200 hover:shadow-lg"
    :ui="{ header: 'overflow-hidden', footer: 'px-0 pb-0' }">
    <!-- The city's picture in each theme, drawn ahead by `pnpm data:previews`. Each loads lazily, as it comes into view:
         an image hidden by the theme then never loads, where one loaded eagerly would, the browser fetching it from the
         page's HTML before any style says it is hidden. -->
    <template #header>
      <UColorModeImage
        :light="servedAddressOf(city.id, 'light')"
        :dark="servedAddressOf(city.id, 'dark')"
        :alt="`Map of the ${city.name} network`"
        class="h-42.5 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        :width="LANDING_PICTURE_SIZE.width"
        :height="LANDING_PICTURE_SIZE.height"
        loading="lazy"
        :fetchpriority="preload ? 'high' : 'auto'"
        decoding="async" />
    </template>
    <template #footer>
      <div class="flex flex-col gap-3">
        <span class="flex flex-wrap items-center gap-1.5 px-4.5">
          <UBadge v-if="city.planOnly" key="planOnly" color="warning" label="Never built" />
          <UBadge v-else key="history" color="success" label="History to play" />
          <UBadge v-if="city.plans > 0" key="plans" color="info" :label="counted(city.plans, 'plan')" />
          <span class="text-muted text-[11px] tabular-nums">
            <template v-if="!city.planOnly">{{ city.openedYear }} → today · </template>{{ counted(city.lines, 'line') }} ·
            {{ counted(city.stations, 'station') }}
          </span>
        </span>
        <!-- Its two ways in: the map, the card's own link, said here; and its overview, to read. -->
        <div class="border-default flex items-center justify-between gap-3 border-t px-4.5 py-2.5 text-sm">
          <span class="text-highlighted flex items-center gap-1 font-medium" aria-hidden="true">
            {{ city.planOnly ? 'Open its plans' : 'Open the map' }}
            <UIcon name="i-lucide-arrow-right" class="group-hover:text-primary size-4 transition group-hover:translate-x-0.5" />
          </span>
          <ULink
            :to="overviewPathOf(city.id)"
            raw
            :aria-label="`${city.name} metro overview: history, lines and plans`"
            class="text-muted hover:text-primary focus-visible:outline-primary relative z-10 flex items-center gap-1.5 rounded-sm transition-colors focus-visible:outline-2">
            <UIcon name="i-lucide-book-open-text" class="size-4 flex-none" />
            <!-- Its words name the city too, for a search engine reading the link. -->
            <span
              ><span class="sr-only">{{ city.name }} metro </span>Overview</span
            >
          </ULink>
        </div>
      </div>
    </template>
  </UPageCard>
</template>

<script setup lang="ts">
  import type { ListedCity } from '@raillineage/core/cities.types';
  import { counted } from '@raillineage/core/counts.utils';
  import { LANDING_PICTURE_SIZE, LANDING_PICTURES } from '@raillineage/parser/files.constants';
  import { servedAddressOf } from '@raillineage/parser/served.utils';
  import { useHead } from '#imports';
  import { overviewPathOf } from '~/utils/city.utils';

  const props = defineProps<{
    /** The city, summed up as the site was built: its id, its name and its network's numbers. */
    city: ListedCity;
    /** Among the first cards on the page: its picture fetched at once, not when scrolled to. */
    preload?: boolean;
  }>();
  // A first card's picture is fetched with the page, in the theme the system prefers, which the site shows
  // unless the visitor picked the other: a preload says which by its media query, where an eager image cannot.
  useHead(() => ({
    link: props.preload
      ? LANDING_PICTURES.map(theme => ({
          key: `preview-${props.city.id}-${theme}`,
          rel: 'preload',
          as: 'image',
          href: servedAddressOf(props.city.id, theme),
          media: `(prefers-color-scheme: ${theme})`,
          fetchpriority: 'high',
        }))
      : [],
  }));
</script>
