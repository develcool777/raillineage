import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test } from 'vitest';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';
import { Voice } from '~/node/voice/voice.service';
import type { Speaker } from '~/node/voice/voice.types';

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

  test('says sentences one at a time, each once, each by its words', async () => {
    const { speaker, asked } = speakerHeard();
    const voice = new Voice({ speaker, folder: folderApart() });
    const clips = await voice.clipsOf(['Hello', 'Goodbye']);
    expect([...clips.keys()]).toEqual(['Hello', 'Goodbye']);
    expect(clips.get('Goodbye')).toHaveLength(SAMPLE_RATE / 10);
    await expect(voice.clipsOf(['Goodbye', 'Hello'])).resolves.toHaveProperty('size', 2);
    expect(asked).toEqual(['Hello', 'Goodbye']);
  });

  test('says one sentence at a time, whoever asks: one asked while another is said waits for it, and one said meanwhile is given as kept', async () => {
    const asked: string[] = [];
    const finishes: (() => void)[] = [];
    const speaker: Speaker = text => {
      asked.push(text);
      return new Promise(resolve => {
        finishes.push(() => resolve({ samples: new Float32Array(2400), sampleRate: 24_000 }));
      });
    };
    const voice = new Voice({ speaker, folder: folderApart() });
    const all = Promise.all([voice.clipOf('Hello'), voice.clipOf('Goodbye'), voice.clipOf('Hello')]);
    await expect.poll(() => asked).toEqual(['Hello']);
    finishes[0]?.();
    await expect.poll(() => asked).toEqual(['Hello', 'Goodbye']);
    finishes[1]?.();
    await expect(all).resolves.toHaveLength(3);
    expect(asked).toEqual(['Hello', 'Goodbye']);
  });

  test('gives a sentence already kept at once, while another is being said', async () => {
    const finishes: (() => void)[] = [];
    const speaker: Speaker = text => {
      if (text === 'Hello') return Promise.resolve({ samples: new Float32Array(2400), sampleRate: 24_000 });
      return new Promise(resolve => {
        finishes.push(() => resolve({ samples: new Float32Array(2400), sampleRate: 24_000 }));
      });
    };
    const voice = new Voice({ speaker, folder: folderApart() });
    await voice.clipOf('Hello');
    const goodbye = voice.clipOf('Goodbye');
    await expect.poll(() => finishes.length).toBe(1);
    /**
     * How long the kept sentence is, asked again now.
     *
     * @returns Its samples' count.
     */
    const keptLength = async () => {
      const kept = await voice.clipOf('Hello');
      return kept.length;
    };
    const waited = new Promise<string>(resolve => {
      setTimeout(() => resolve('waited for the other'), 200);
    });
    await expect(Promise.race([keptLength(), waited])).resolves.toBe(SAMPLE_RATE / 10);
    finishes[0]?.();
    await expect(goodbye).resolves.toHaveLength(SAMPLE_RATE / 10);
  });

  test('says the next sentence after one its speaker failed to say', async () => {
    const asked: string[] = [];
    const speaker: Speaker = text => {
      asked.push(text);
      return text === 'Hello' ? Promise.reject(new Error('no model')) : Promise.resolve({ samples: new Float32Array(2400), sampleRate: 24_000 });
    };
    const voice = new Voice({ speaker, folder: folderApart() });
    const [failed, said] = await Promise.allSettled([voice.clipOf('Hello'), voice.clipOf('Goodbye')]);
    expect([failed.status, said.status]).toEqual(['rejected', 'fulfilled']);
    expect(asked).toEqual(['Hello', 'Goodbye']);
  });

  test('keeps nothing of a sentence its speaker failed to say', async () => {
    const folder = folderApart();
    const failing: Speaker = () => Promise.reject(new Error('no model'));
    await expect(new Voice({ speaker: failing, folder }).clipOf('Hello')).rejects.toThrow('no model');
    expect(readdirSync(folder)).toEqual([]);
  });
});
