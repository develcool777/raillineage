import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { StoredCity } from '../../src/files/files.types';
import { fileOf } from '../../src/files/files.utils';
import { storedCity } from '../../src/files/stored.utils';

/**
 * A folder of the test's own, removed once it has finished: what a test writes goes there, never into
 * the data.
 *
 * @returns Its path.
 */
export const folderApart = (): string => {
  const folder = mkdtempSync(join(tmpdir(), 'raillineage-'));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  return folder;
};

/**
 * A city moved into a data folder of the test's own: its network copied to its place there and nothing
 * else, so what is written of the city goes there, never into its own files.
 *
 * @param id - The city's id.
 * @returns The city, as kept in its folder apart.
 */
export const cityApart = (id: string): StoredCity => {
  const city = storedCity(id);
  const apart = { ...city, root: folderApart() };
  const network = join(apart.root, fileOf(apart, 'network'));
  mkdirSync(dirname(network), { recursive: true });
  copyFileSync(join(city.root, fileOf(city, 'network')), network);
  return apart;
};
