import { IconUsageScanner } from '@nuxt/icon/utils';
import { SOURCE_FOLDER } from '@raillineage/core/sources.constants';
import { addComponentsDir, defineNuxtModule } from 'nuxt/kit';

/**
 * The Vue the site takes from core, as it takes its own: core's components by tag, from each of its
 * `components/` folders; the icons they name, in the site's bundle of icons, found as the site's own are
 * (`icon.clientBundle.scan`, which reads only the site's folders); and one Nuxt UI under both, the site's,
 * so what core's components import of it by its path is the copy the site's own components use, never a second.
 */
export default defineNuxtModule({
  meta: { name: 'core' },
  setup: async (_options, nuxt) => {
    addComponentsDir({ path: SOURCE_FOLDER, pattern: '**/components/**', pathPrefix: false });
    nuxt.options.vite.resolve = { ...nuxt.options.vite.resolve, dedupe: [...(nuxt.options.vite.resolve?.dedupe ?? []), '@nuxt/ui'] };
    const scan = nuxt.options.icon === false ? false : (nuxt.options.icon.clientBundle?.scan ?? false);
    if (scan === false) return;
    const icons = await new IconUsageScanner(scan).scanFiles(SOURCE_FOLDER);
    nuxt.hook('icon:clientBundleIcons', bundled => {
      for (const icon of icons) bundled.add(icon);
    });
  },
});
