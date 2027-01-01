import { IconUsageScanner, resolveBundleIcons } from '@nuxt/icon/utils';
import { ICON_SCAN, SOURCE_FOLDER } from './sources.constants.ts';

/**
 * The icons core's components name, for an app's bundle of icons: found in core's code as the app's scan finds
 * its own (`icon.clientBundle.scan`, which reads only the app's folders), so a visitor's browser never asks
 * Iconify for one of core's; and of them, as of the app's own, only those the app can bundle, of a collection it
 * has installed, so a class the scan reads as an icon (`ps-4`) is left out. For an app's build, in Node.
 *
 * @param root - The app's folder, where its collections of icons are installed.
 * @returns The icons, by name (`lucide:map-pin`), each collection's in order.
 */
export const coreIconsOf = async (root: string): Promise<string[]> => {
  const { collections } = await resolveBundleIcons({ scannedIcons: await new IconUsageScanner(ICON_SCAN).scanFiles(SOURCE_FOLDER), resolvePaths: [root] });
  return collections.flatMap(({ prefix, icons }) => Object.keys(icons).map(name => `${prefix}:${name}`));
};
