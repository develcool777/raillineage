import type { ClientBundleScanOptions } from '@nuxt/icon/utils';
import { fileURLToPath } from 'node:url';

/**
 * Where core's own code is, for an app's build to take its components by tag, as the app's own are, and
 * bundle the icons they name; its classes are made from it by its theme (`theme.css`). For Node only.
 */
export const SOURCE_FOLDER = fileURLToPath(new URL('../', import.meta.url));

/**
 * What an app's build resolves from the app's own folder alone (`resolve.dedupe`): Nuxt UI, so core's components, which
 * import it by its path, run on the copy the app's own do, the one its plugin serves. pnpm installs a copy of a package for
 * each set of peers it resolves for it, and core's set may differ from an app's.
 */
export const RESOLVED_ONCE: readonly string[] = ['@nuxt/ui'];

/**
 * How code is read for the icons it names (`icon.clientBundle.scan`): its scripts too, as well as its templates, where a
 * panel's sections or a setting name theirs; an icon the scan missed would show blank, as none is fetched. Each app's
 * scan of its own code, and core's of its components', for an app's bundle (`coreIconsOf`) and its own specs'.
 */
export const ICON_SCAN: ClientBundleScanOptions = { globInclude: ['**/*.{vue,ts}'] };
