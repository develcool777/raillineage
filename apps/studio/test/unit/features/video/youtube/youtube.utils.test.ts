import { lineId } from '@raillineage/parser/testing/ids';
import type { VideoChapter, VideoPart, YoutubeWords } from '@raillineage/parser/video.types';
import { describe, expect, test } from 'vitest';
import { clipAt, composedOf, PLAN, projectOf } from '@test/support/composition.utils';
import type { VideoComposition } from '~/features/video/composition/composition.types';
import { chapterTimeOf, youtubePageOf } from '~/features/video/youtube/youtube.utils';

/** The tiny network's video of its history alone, and the one that ends on its plan. */
const PLAIN = composedOf(projectOf('full'));
const PLANNED = composedOf(projectOf('full', { plan: PLAN }));

/**
 * A page on YouTube that lists some chapters, under a paragraph and over another, its title and tags as YouTube takes them.
 *
 * @param chapters - The chapters.
 * @returns The page's words.
 */
const listing = (chapters: VideoChapter[]): YoutubeWords => ({
  titles: ['Test Metro 2070'],
  description: ['What if?', { chapters }, '#test'],
  tags: ['test metro', 'metro 2070'],
});

/**
 * The video of the history alone with a clip of it moved, the rest as composed.
 *
 * @param part - The clip's part.
 * @param start - Where it now starts, seconds into the video.
 * @returns The video, the clip moved.
 */
const movedIn = (part: VideoPart, start: number): VideoComposition => ({
  ...PLAIN,
  clips: PLAIN.clips.map(clip => (clip.part === part ? { ...clip, start } : clip)),
});

describe('YoutubeUtils', () => {
  describe('chapterTimeOf', () => {
    test("writes a time as YouTube reads a chapter's: minutes and seconds, and the hours before them past an hour", () => {
      expect([0, 6, 75, 599, 3600, 3723].map(seconds => chapterTimeOf(seconds))).toEqual(['0:00', '0:06', '1:15', '9:59', '1:00:00', '1:02:03']);
    });
  });

  describe('youtubePageOf', () => {
    test("times each chapter where the video comes to its point, a part's start, or the step of the first change on a day or after it, or of its plan's on a line, and writes it in its description", () => {
      const stepOn = (time: number | null) => PLANNED.film.steps.find(step => step.change.time === time)?.start ?? NaN;
      const page = youtubePageOf(
        listing([
          { title: 'Intro', part: 'title' },
          { title: 'Red on to D', day: Date.UTC(1905, 0, 1) },
          { title: 'Blue opens', day: Date.UTC(1930, 0, 1) },
          { title: 'Today', part: 'today' },
          { title: 'Red to E', line: lineId('red') },
          { title: 'Its end screen', part: 'outro' },
        ]),
        PLANNED,
      );
      const starts = [
        0,
        stepOn(Date.UTC(1910, 0, 1)),
        stepOn(Date.UTC(1930, 0, 1)),
        clipAt(PLANNED.clips, 'today').start,
        stepOn(null),
        clipAt(PLANNED.clips, 'outro').start,
      ];
      expect(page.chapters.map(chapter => chapter.start)).toEqual(starts.map(start => Math.floor(start)));
      expect(page.chapters.map(chapter => `${chapter.written} ${chapter.title}`)).toEqual([
        '0:00 Intro',
        '0:11 Red on to D',
        '0:22 Blue opens',
        '0:53 Today',
        '1:08 Red to E',
        '1:25 Its end screen',
      ]);
      expect(page).toMatchObject({
        titles: ['Test Metro 2070'],
        description: 'What if?\n\nChapters\n0:00 Intro\n0:11 Red on to D\n0:22 Blue opens\n0:53 Today\n1:08 Red to E\n1:25 Its end screen\n\n#test',
        tags: 'test metro, metro 2070',
        problems: [],
      });
    });

    test("writes a chapter at a time a float's hair under a second at it, and one past an hour with its hours", () => {
      const chapters = listing([
        { title: 'Intro', part: 'title' },
        { title: 'Today', part: 'today' },
        { title: 'Its end screen', part: 'outro' },
      ]);
      expect(youtubePageOf(chapters, movedIn('today', 60 - 1e-9)).chapters.map(chapter => chapter.written)).toEqual(['0:00', '1:00', '1:16']);
      expect(youtubePageOf(chapters, { ...movedIn('outro', 3723.5), length: 3800 }).chapters.map(chapter => chapter.written)).toEqual([
        '0:00',
        '0:53',
        '1:02:03',
      ]);
    });

    test('lists no chapters in a description that lists none, and has no problem with none', () => {
      const page = youtubePageOf({ titles: ['Test Metro'], description: ['What if?', 'Play it: https://example.com/'], tags: [] }, PLAIN);
      expect(page).toEqual({ titles: ['Test Metro'], description: 'What if?\n\nPlay it: https://example.com/', chapters: [], tags: '', problems: [] });
    });

    test('leaves out a chapter the video never comes to, and says so: a part it has not, a day after its last change, a line of a plan it plays not', () => {
      const page = youtubePageOf(
        listing([
          { title: 'Intro', part: 'title' },
          { title: 'The plan', part: 'plan' },
          { title: 'Later', day: Date.UTC(2030, 0, 1) },
          { title: 'Red on', line: lineId('red') },
          { title: 'Its end card', part: 'end' },
        ]),
        PLAIN,
      );
      expect(page.chapters.map(chapter => chapter.title)).toEqual(['Intro', 'Its end card']);
      expect(page.problems).toEqual([
        'Chapter "The plan": the video never comes to its plan',
        'Chapter "Later": the video never comes to a change on 2030-01-01 or after it',
        'Chapter "Red on": the video never comes to a change of its plan\'s on line red',
        'Only 2 chapters: YouTube shows them from 3',
      ]);
    });

    test('leaves out a chapter on a line its plan changes nothing on, though the history changes it', () => {
      const page = youtubePageOf(
        listing([
          { title: 'Intro', part: 'title' },
          { title: 'Blue on', line: lineId('blue') },
          { title: 'Today', part: 'today' },
          { title: 'The plan', part: 'plan' },
          { title: 'Its end screen', part: 'outro' },
        ]),
        PLANNED,
      );
      expect(page.chapters.map(chapter => chapter.title)).toEqual(['Intro', 'Today', 'The plan', 'Its end screen']);
      expect(page.problems).toEqual(['Chapter "Blue on": the video never comes to a change of its plan\'s on line blue']);
    });

    test("says each chapter YouTube would refuse: the first not at the video's start, one not after the one before, one too short, the last until the video ends", () => {
      const page = youtubePageOf(
        listing([
          { title: 'Blue opens', day: Date.UTC(1930, 0, 1) },
          { title: 'Intro', part: 'title' },
          { title: 'Today', part: 'today' },
          { title: 'Its numbers', part: 'numbers' },
          { title: 'Its numbers again', part: 'numbers' },
          { title: 'Its end screen', part: 'outro' },
        ]),
        { ...PLANNED, length: PLANNED.length - 1.2 },
      );
      expect(page.problems).toEqual([
        'Chapter "Blue opens" starts at 0:22: YouTube\'s first starts at 0:00',
        'Chapter "Intro" starts at 0:00, not after "Blue opens" at 0:22',
        'Chapter "Today" lasts 5 seconds: YouTube\'s last 10 at least',
        'Chapter "Its numbers again" starts at 0:58, not after "Its numbers" at 0:58',
        'Chapter "Its end screen" lasts 8 seconds: YouTube\'s last 10 at least',
      ]);
      expect(youtubePageOf(listing([{ title: 'Intro', part: 'title' }]), PLANNED).problems).toEqual(['Only 1 chapter: YouTube shows them from 3']);
    });

    test("refuses nothing at YouTube's limits: three chapters, one ten seconds long, three titles, and tags of 500 characters as YouTube counts them", () => {
      const hundred = 'x'.repeat(100);
      const words: YoutubeWords = {
        titles: ['Test A', 'Test B', 'Test C'],
        description: [
          {
            chapters: [
              { title: 'Intro', part: 'title' },
              { title: 'Its numbers', part: 'numbers' },
              { title: 'Its end card', part: 'end' },
            ],
          },
        ],
        tags: [hundred, hundred, hundred, hundred, `${'y'.repeat(92)} z`],
      };
      const page = youtubePageOf(words, PLAIN);
      expect(page.chapters.map(chapter => chapter.start)).toEqual([0, 58, 68]);
      expect(page.problems).toEqual([]);
    });

    test('says what YouTube would refuse of its titles and its description, each as long as a string is, an emoji two', () => {
      const words: YoutubeWords = { titles: ['Test', `${'x'.repeat(98)}🔴`, `${'x'.repeat(99)}🔴`, 'Test <2070>'], description: ['x'.repeat(5000)], tags: [] };
      expect(youtubePageOf(words, PLAIN).problems).toEqual([
        '4 titles: YouTube tests 3 at most',
        "Title 3: 101 characters, over YouTube's 100",
        'Title 4: YouTube takes no < or > in it',
      ]);
      expect(youtubePageOf({ ...words, titles: ['Test'], description: ['x'.repeat(4998), '<'] }, PLAIN).problems).toEqual([
        "Description: 5,001 characters, over YouTube's 5,000",
        'Description: YouTube takes no < or > in it',
      ]);
    });

    test('says tags too long in all, counted as YouTube counts them, a space between each two and one with a space in it quoted, and a tag it drops', () => {
      const hundred = 'x'.repeat(100);
      const tags = [hundred, hundred, hundred, hundred, `${'y'.repeat(93)} z`];
      expect(youtubePageOf({ titles: ['Test'], description: [], tags }, PLAIN).problems).toEqual(['Tags: 501 characters as YouTube counts them, over its 500']);
      expect(youtubePageOf({ titles: ['Test'], description: [], tags: tags.slice(0, 4) }, PLAIN).problems).toEqual([]);
      expect(youtubePageOf({ titles: ['Test'], description: [], tags: [`${hundred}x`] }, PLAIN).problems).toEqual([
        `Tag "${hundred}x": over 100 characters, so YouTube drops it`,
      ]);
    });
  });
});
