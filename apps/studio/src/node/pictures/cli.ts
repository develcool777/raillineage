import { listedCities } from '@raillineage/parser/stored.utils';
import { STUDIO_ORIGIN } from '../chrome/chrome.constants.ts';
import { PictureTaker } from './pictures.service.ts';
import { picturesAskedOf } from './pictures.utils.ts';

/** How the command is called. */
const USAGE = `usage: pnpm data:pictures [city] [--origin ${STUDIO_ORIGIN}]`;

try {
  await new PictureTaker({ report: console.log }).draw(picturesAskedOf(process.argv.slice(2), listedCities()));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(USAGE);
  console.error(`Its pages are served by pnpm studio (${STUDIO_ORIGIN}).`);
  process.exitCode = 1;
}
