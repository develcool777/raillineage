import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { entriesOf, fromEntriesOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { composedOf, PLAN, projectOf, WIDE } from '@test/support/composition.utils';
import { videoClipsOf } from '~/features/video/composition/clips.utils';
import { clipIndexAt, compositionOf } from '~/features/video/composition/composition.utils';
import { LINE_INSTRUMENTS } from '~/features/video/sound/sound.constants';
import { instrumentOf, scoreOf } from '~/features/video/sound/sound.utils';
import { narrationOf } from '~/features/video/voice/voice.utils';

describe('CompositionUtils', () => {
  const plain = composedOf(projectOf('full'));
  const closing = ['It ends here.'];
  const planned = composedOf(projectOf('full', { plan: PLAN, closing }), { 'It ends here.': 3 });
  const short = composedOf(projectOf('short'));

  describe('compositionOf', () => {
    test('places its clips end to end where the film plays their shots, from the start to its length, each with its words as said', () => {
      for (const composition of [plain, planned, short]) {
        const { clips, film, length } = composition;
        expect(clips.map(clip => clip.start)).toEqual(clips.map(clip => film.startOf(clip.firstShot)));
        expect(clips.map(clip => clip.firstShot)).toEqual(clips.map((_, place) => clips.slice(0, place).reduce((shots, clip) => shots + clip.shots.length, 0)));
        for (const [place, clip] of clips.entries()) expect(clips[place + 1]?.start ?? length).toBeCloseTo(clip.start + clip.seconds);
        expect([clips[0]?.start, film.length]).toEqual([0, length]);
      }
      expect(planned.clips.map(clip => clip.said)).toEqual(
        videoClipsOf(projectOf('full', { plan: PLAN, closing })).map(clip => narrationOf(clip.says, { 'It ends here.': 3 })),
      );
      expect(planned.clips.find(clip => clip.label === 'End card')?.said.seconds).toBeGreaterThan(3);
    });

    test('captions the changes its history and its plan play, and none of a Short, which plays them faster than one is read', () => {
      const playedIn = (composition: typeof plain, seconds: number) => composition.clips[clipIndexAt(composition, seconds)]?.label;
      expect(plain.captioned.length).toBeGreaterThan(0);
      expect(new Set(plain.captioned.map(step => playedIn(plain, step.start)))).toEqual(new Set(['History']));
      expect(new Set(planned.captioned.map(step => playedIn(planned, step.start)))).toEqual(new Set(['History', 'Plan']));
      expect(short.captioned).toEqual([]);
      expect(short.film.steps.length).toBeGreaterThan(0);
    });

    test("scores its clips where its film places them, each line's stations on the instrument of the line's place among the network's", () => {
      // The tiny network with its lines listed the other way round: red, whose stations ring, the last.
      const listed = tinyNetwork();
      const network = NetworkFacts.create(asCity({ ...listed, lines: fromEntriesOf(entriesOf(listed.lines).toReversed()) }));
      const lines = network.lines().map(line => line.id);
      const { clips, film, score } = compositionOf(
        videoClipsOf(projectOf('full')),
        { built: network, planned: null },
        { view: '3d', speed: 2, size: WIDE },
        {},
      );
      expect(lines.at(-1)).toBe(lineId('red'));
      expect(instrumentOf(lineId('red'), lines)).not.toBe(LINE_INSTRUMENTS[0]);
      expect(score).toEqual(scoreOf(clips, film, lines));
    });
  });

  describe('clipIndexAt', () => {
    test('finds the clip whose shots play at a time, the title from the start, and the last at the end', () => {
      const [history, numbers] = [required(plain.clips[1], 'the history').start, required(plain.clips[3], 'the numbers').start];
      expect([0, history - 0.1, history, numbers + 0.1, plain.length].map(seconds => clipIndexAt(plain, seconds))).toEqual([
        0,
        0,
        1,
        3,
        plain.clips.length - 1,
      ]);
      expect(clipIndexAt(short, short.length)).toBe(2);
    });
  });
});
