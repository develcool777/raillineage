import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { basename } from 'node:path';

/** How a tool is run: where, and what it was asked to do, for the error. */
type ToolRun = {
  /** The folder it runs in, which its files are named from; this process's own for none. */
  cwd?: string;
  /** What it was asked to do, for the error: `give the video its sound`. */
  doing?: string;
};

/**
 * Runs a tool (ffmpeg, ffprobe) to its end, the one way the package does: what it writes kept, what it
 * says kept for the error.
 *
 * @param tool - Where it is.
 * @param args - Its arguments.
 * @param run - Where it runs, and what it was asked to do.
 * @returns What it wrote out.
 * @throws {Error} For it failing: `ffmpeg failed to <doing> (<code>): <what it said>`; or not starting.
 */
export const runToEnd = async (tool: string, args: string[], run: ToolRun = {}): Promise<string> => {
  const child = spawn(tool, args, { cwd: run.cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  const wrote: string[] = [];
  const said: string[] = [];
  child.stdout.on('data', (chunk: Buffer) => {
    wrote.push(chunk.toString());
  });
  child.stderr.on('data', (chunk: Buffer) => {
    said.push(chunk.toString());
  });
  const [ended] = (await once(child, 'close')) as [number | null];
  const failed = run.doing === undefined ? 'failed' : `failed to ${run.doing}`;
  if (ended !== 0) throw new Error(`${basename(tool)} ${failed} (${ended}): ${said.join('').trim()}`);
  return wrote.join('');
};
