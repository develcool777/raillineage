import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test } from 'vitest';
import { SAMPLE_RATE } from '../../../src/recorder/recorder.constants.ts';
import { Voice } from '../../../src/voice/voice.service.ts';
import type { Speaker } from '../../../src/voice/voice.types.ts';

/**
 * A folder of its own for a test's sentences, gone after it.
 *
 * @returns Its path.
 */
const folderApart = (): string => {
  const folder = mkdtempSync(join(tmpdir(), 'voice-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};

/**
 * A stand-in for the voice's model: each sentence a tenth of a second at 24 kHz, a sample to a letter's
 * worth of level, and the sentences it was asked.
 *
 * @returns It, and what it was asked.
 */
const speakerHeard = (): { speaker: Speaker; asked: string[] } => {
  const asked: string[] = [];
  const speaker: Speaker = text => {
    asked.push(text);
    return Promise.resolve({ samples: new Float32Array(2400).fill(text.length / 100), sampleRate: 24_000 });
  };
  return { speaker, asked };
};

describe('Voice', () => {
  test("says a sentence at the soundtrack's rate, as long a time", async () => {
    const { speaker } = speakerHeard();
    const clip = await new Voice({ speaker, folder: folderApart() }).clipOf('Hello');
    expect(clip).toHaveLength(SAMPLE_RATE / 10);
    expect(clip[SAMPLE_RATE / 20]).toBeCloseTo(0.05, 3);
  });

  test('says a sentence once, then gives it as kept, to another voice of the same folder too', async () => {
    const folder = folderApart();
    const { speaker, asked } = speakerHeard();
    const first = await new Voice({ speaker, folder }).clipOf('Hello');
    const again = await new Voice({ speaker, folder }).clipOf('Hello');
    await new Voice({ speaker, folder }).clipOf('Goodbye');
    expect(asked).toEqual(['Hello', 'Goodbye']);
    expect(again).toEqual(first);
    expect(readdirSync(folder)).toHaveLength(2);
    expect(readdirSync(folder).every(file => file.endsWith('.f32'))).toBe(true);
  });

  test('says how long each sentence takes to say, saying each once, one at a time', async () => {
    const { speaker, asked } = speakerHeard();
    const voice = new Voice({ speaker, folder: folderApart() });
    const seconds = await voice.secondsOf(['Hello', 'Goodbye']);
    expect(Object.keys(seconds)).toEqual(['Hello', 'Goodbye']);
    expect(seconds.Hello).toBeCloseTo(0.1, 5);
    await expect(voice.clipsOf(['Goodbye', 'Hello'])).resolves.toHaveProperty('size', 2);
    expect(asked).toEqual(['Hello', 'Goodbye']);
  });

  test('keeps nothing of a sentence its speaker failed to say', async () => {
    const folder = folderApart();
    const failing: Speaker = () => Promise.reject(new Error('no model'));
    await expect(new Voice({ speaker: failing, folder }).clipOf('Hello')).rejects.toThrow('no model');
    expect(readdirSync(folder)).toEqual([]);
  });
});
