import { YouTubeChecker } from './check.service.ts';
import { youTubeCheckOf } from './check.utils.ts';

/** How the command is called. */
const USAGE = 'usage: pnpm video:youtube-check <video.mp4> [--from <seconds>] [--seconds <n>] [--out folder]';

try {
  // pnpm runs the command in the package's folder: a path given is read from where it was typed.
  await new YouTubeChecker({ report: console.log }).check(youTubeCheckOf(process.argv.slice(2), process.env.INIT_CWD ?? process.cwd()));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(USAGE);
  process.exitCode = 1;
}
