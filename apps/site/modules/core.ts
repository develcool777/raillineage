import { RESOLVED_ONCE, SOURCE_FOLDER } from '@raillineage/core/sources.constants';
import { coreIconsOf } from '@raillineage/core/sources.utils';
import { addComponentsDir, defineNuxtModule } from 'nuxt/kit';

/**
 * The Vue the site takes from core, as it takes its own: core's components by tag, from each of its
 * `components/` folders; the icons they name, in the site's bundle of icons, found as the site's own are
 * (`coreIconsOf`, as the site's scan, `icon.clientBundle.scan`, reads only the site's folders); and one Nuxt UI under both, the site's
 * (`RESOLVED_ONCE`).
 */
export default defineNuxtModule({
  meta: { name: 'core' },
  setup: async (_options, nuxt) => {
    addComponentsDir({ path: SOURCE_FOLDER, pattern: '**/components/**', pathPrefix: false });
    nuxt.options.vite.resolve = { ...nuxt.options.vite.resolve, dedupe: [...(nuxt.options.vite.resolve?.dedupe ?? []), ...RESOLVED_ONCE] };
    const icons = await coreIconsOf(nuxt.options.rootDir);
    nuxt.hook('icon:clientBundleIcons', bundled => {
      for (const icon of icons) bundled.add(icon);
    });
  },
});
