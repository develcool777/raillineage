import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { SAMPLE_RATE } from '../recorder/soundtrack.constants.ts';
import { wavOf } from '../recorder/soundtrack.utils.ts';
import { Voice } from './voice.service.ts';
import { sayingOf } from './voice.utils.ts';

/** How the command is called. */
const USAGE = 'usage: pnpm video:say "<sentence>" [--out file.wav]';

try {
  // pnpm runs the command in the package's folder: a path given is read from where it was typed.
  const saying = sayingOf(process.argv.slice(2), process.env.INIT_CWD ?? process.cwd());
  const clip = await new Voice().clipOf(saying.text);
  mkdirSync(dirname(saying.out), { recursive: true });
  writeFileSync(saying.out, wavOf(clip, SAMPLE_RATE));
  console.log(`${saying.out}: ${(clip.length / SAMPLE_RATE).toFixed(1)} s`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(USAGE);
  process.exitCode = 1;
}
