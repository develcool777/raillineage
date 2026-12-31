import type { NuxtUIOptions } from '@nuxt/ui/vite';

/** A dropdown's chosen item: its row faintly tinted, a short bar down its left edge (the row's `before` is its hover). */
const SELECTED_ITEM =
  "data-[state=checked]:before:bg-primary/5 data-[state=checked]:after:absolute data-[state=checked]:after:inset-y-1.5 data-[state=checked]:after:left-0 data-[state=checked]:after:w-1 data-[state=checked]:after:rounded-full data-[state=checked]:after:bg-primary data-[state=checked]:after:content-['']";

/**
 * The theme's type as each app fetches it for its pages (`--font-sans` in `theme.css`, Inter): the weights core's
 * components and the apps' pages are set in, regular to bold. The site's Nuxt Fonts takes it (`fonts`), where Nuxt UI
 * gave it the same, and the studio's fontless, so both serve the same faces.
 */
export const THEME_FONTS = { defaults: { weights: [400, 500, 600, 700] } };

/**
 * Nuxt UI's theme both apps share, as an app's config takes it (`ui`): the brand's colours, a choice of a
 * few side by side, and a dropdown's chosen item. An app adds the looks of its own pages to it.
 */
export const THEME: NonNullable<NuxtUIOptions['ui']> = {
  colors: {
    primary: 'brand',
    neutral: 'neutral',
  },
  // A choice of a few, side by side (Fastest | Fewer changes): small, the picked one a light pill on a muted track.
  tabs: {
    defaultVariants: { color: 'neutral', size: 'sm' },
    // The picked one stands out of its track in either theme: white on grey, lighter grey on dark.
    compoundVariants: [
      { color: 'neutral', variant: 'pill', class: { indicator: 'bg-default dark:bg-accented', trigger: 'data-[state=active]:text-highlighted' } },
    ],
  },
  // The choice made in a dropdown, as dataroom-ui marks it: a faint tint and a bar at its left edge, no tick.
  select: {
    slots: { item: SELECTED_ITEM, itemTrailingIcon: 'hidden' },
  },
  selectMenu: {
    slots: { item: SELECTED_ITEM, itemTrailingIcon: 'hidden' },
  },
};
