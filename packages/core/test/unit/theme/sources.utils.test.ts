import { IconUsageScanner } from '@nuxt/icon/utils';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import { ICON_SCAN, SOURCE_FOLDER } from '../../../src/theme/sources.constants';
import { coreIconsOf } from '../../../src/theme/sources.utils';

/** Core's folder, where the collection its components' icons are of is installed, as an app has it in its own. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

describe('SourcesUtils', () => {
  describe('coreIconsOf', () => {
    test("names each icon core's components show, of the collection installed, and none of what the scan reads as one in a class", async () => {
      const scanned = await new IconUsageScanner(ICON_SCAN).scanFiles(SOURCE_FOLDER);
      const icons = await coreIconsOf(ROOT);
      expect(new Set(icons)).toEqual(new Set([...scanned].filter(icon => icon.startsWith('lucide:'))));
    });

    test('names none for an app with no collection of icons installed', async () => {
      const app = mkdtempSync(join(tmpdir(), 'icons-'));
      onTestFinished(() => rmSync(app, { recursive: true, force: true }));
      await expect(coreIconsOf(app)).resolves.toEqual([]);
    });
  });
});
