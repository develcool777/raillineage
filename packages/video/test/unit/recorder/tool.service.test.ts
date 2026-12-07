import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test } from 'vitest';
import { runToEnd } from '../../../src/recorder/tool.service.ts';

/**
 * A stand-in tool, in a folder of the test's own.
 *
 * @param script - What it does, in `sh`.
 * @returns Where it is.
 */
const toolDoing = (script: string): string => {
  const folder = mkdtempSync(join(tmpdir(), 'raillineage-tool-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  const tool = join(folder, 'ffmpeg');
  writeFileSync(tool, `#!/bin/sh\n${script}\n`);
  chmodSync(tool, 0o755);
  return tool;
};

describe('ToolService', () => {
  describe('runToEnd', () => {
    test('gives what the tool wrote, run in the folder asked', async () => {
      const tool = toolDoing('echo "$1"; pwd');
      await expect(runToEnd(tool, ['said'], { cwd: tmpdir() })).resolves.toMatch(/^said\n.+\n$/);
    });

    test('fails saying what the tool said, and what it was asked to do', async () => {
      const tool = toolDoing('echo "no codec" >&2; exit 3');
      await expect(runToEnd(tool, [])).rejects.toThrow('ffmpeg failed (3): no codec');
      await expect(runToEnd(tool, [], { doing: 'give the video its sound' })).rejects.toThrow('ffmpeg failed to give the video its sound (3): no codec');
    });

    test('fails for a tool not there', async () => {
      await expect(runToEnd(join(tmpdir(), 'no-such-tool'), [])).rejects.toThrow('ENOENT');
    });
  });
});
