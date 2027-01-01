import { lineId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { BUILT, composedOf, PLAN, projectOf } from '@test/support/composition.utils';
import type { PlacedClip } from '~/features/video/composition/composition.types';
import { INSIGHTS_START_MS, INSIGHTS_STAGGER_MS } from '~/features/video/insights/insights.constants';
import { LINE_INSTRUMENTS, LOUDNESS, MELODY, MUSIC_LEVELS, SECOND_NOTE_MS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import type { VideoScore } from '~/features/video/sound/sound.types';
import { emptyScore, heardIn, instrumentOf, musicIn, saidIn, scoreOf, stationsSound, stepSoundsOf, toneOf } from '~/features/video/sound/sound.utils';
import { narrationOf, spokenSpanOf } from '~/features/video/voice/voice.utils';

/** Every kind of change, in the order the tests list what each sounds. */
const KINDS = ['open', 'resume', 'infill', 'stationResume', 'close', 'suspend', 'stationClose', 'stationSuspend', 'rename', 'identity'] as const;

/** The city's lines: red plays the first instrument, blue the second. */
const LINES = [lineId('red'), lineId('blue')];

/** The first instrument, as a line not among the city's plays. */
const FIRST = LINE_INSTRUMENTS[0]!;

describe('SoundUtils', () => {
  describe('stepSoundsOf', () => {
    test('sounds a change by its kind: an opening, a closure for good or for a spell, a return in two notes rising, renames in two, a colour changed; a station added only by its station', () => {
      expect(KINDS.map(kind => stepSoundsOf(kind).map(({ sound, afterMs }) => `${sound}@${afterMs}`))).toEqual([
        ['opens@0'],
        ['returnFrom@0', `returnTo@${SECOND_NOTE_MS}`],
        [],
        ['returnFrom@0', `returnTo@${SECOND_NOTE_MS}`],
        ['closes@0'],
        ['suspends@0'],
        ['closes@0'],
        ['suspends@0'],
        ['renameFrom@0', `renameTo@${SECOND_NOTE_MS}`],
        ['changes@0'],
      ]);
    });
  });

  describe('scoreOf', () => {
    const lines = BUILT.lines().map(line => line.id);
    const heard = (sound: keyof typeof SOUND_VOICES) => LOUDNESS[SOUND_VOICES[sound].role];
    const toned = (cues: VideoScore['cues'], sound: keyof typeof SOUND_VOICES) => cues.filter(cue => 'tone' in cue && cue.tone === SOUND_VOICES[sound].tone);
    const startMsOf = (clips: readonly PlacedClip[], label: string) =>
      required(
        clips.find(clip => clip.label === label),
        `the clip ${label}`,
      ).start * 1000;

    test('scores a video whole from its film, each cue at its time: its title swelling as the music comes in, a tick as each year goes by, each change as it starts to draw on its line, and each of its stations as it comes, a note of the melody each', () => {
      const { clips, film } = composedOf(projectOf('full'));
      const { cues } = scoreOf(clips, film, lines);
      expect(cues.slice(0, 2)).toEqual([
        { atMs: 0, tone: SOUND_VOICES.swell.tone, loudness: heard('swell') },
        { atMs: 0, music: MUSIC_LEVELS.history },
      ]);
      expect(cues.map(cue => cue.atMs)).toEqual(cues.map(cue => cue.atMs).toSorted((one, other) => one - other));
      expect(cues.every(cue => cue.atMs >= 0 && cue.atMs <= film.length * 1000)).toBe(true);
      // A year as it goes by, as the film has them, none heard too lately.
      const yearsMs = film.years.map(year => year * 1000);
      const ticks = toned(cues, 'year');
      expect(ticks[0]?.atMs).toBe(yearsMs[0]);
      expect(ticks.every(cue => yearsMs.includes(cue.atMs))).toBe(true);
      expect(ticks.length).toBeLessThan(yearsMs.length);
      // The red line opening, the city's first: as it starts to draw, then each of its stations as it comes, on its instrument.
      const first = required(film.steps[0], 'the first change');
      const red = instrumentOf(lineId('red'), lines);
      const drawing = cues.filter(
        cue => 'tone' in cue && cue.tone !== SOUND_VOICES.year.tone && cue.atMs >= first.drawStart * 1000 && cue.atMs < first.end * 1000,
      );
      expect(first.arrivals).toHaveLength(2);
      expect(drawing).toEqual([
        { atMs: first.drawStart * 1000, tone: toneOf('opens', 0, red), loudness: heard('opens') },
        ...first.arrivals.map((arrival, place) => ({ atMs: arrival * 1000, tone: toneOf('station', place + 1, red), loudness: heard('station') })),
      ]);
      expect(first.arrivals[0]).toBe(first.drawStart);
      // Blue back from its spell: two notes rising as it starts to draw.
      const changes = BUILT.changes();
      const back = required(
        film.steps.find(step => changes[step.index]?.kind === 'resume'),
        "blue's return",
      );
      expect([...toned(cues, 'returnFrom'), ...toned(cues, 'returnTo')]).toEqual([
        { atMs: back.drawStart * 1000, tone: SOUND_VOICES.returnFrom.tone, loudness: heard('returnFrom') },
        { atMs: back.drawStart * 1000 + SECOND_NOTE_MS, tone: SOUND_VOICES.returnTo.tone, loudness: heard('returnTo') },
      ]);
    });

    test('pops each panel in as it comes, one after another, rings the end card out as it comes, and leaves the music as the title set it', () => {
      const { clips, film } = composedOf(projectOf('full'));
      const { cues } = scoreOf(clips, film, lines);
      const [numbersAt, endAt] = [startMsOf(clips, 'Numbers'), startMsOf(clips, 'End card')];
      expect(toned(cues, 'panel').map(cue => cue.atMs)).toEqual([0, 1, 2, 3].map(place => numbersAt + INSIGHTS_START_MS + place * INSIGHTS_STAGGER_MS));
      expect(toned(cues, 'end')).toEqual([{ atMs: endAt, tone: SOUND_VOICES.end.tone, loudness: heard('end') }]);
      expect(cues.filter(cue => 'music' in cue)).toEqual([{ atMs: 0, music: MUSIC_LEVELS.history }]);
      expect([toned(cues, 'planSwell'), cues.filter(cue => 'says' in cue)]).toEqual([[], []]);
    });

    test("says a plan's narration from its start and its closing over its end card, the music lower from the plan, the card's chord after the words", () => {
      const spoken = { 'Red runs on.': 4, 'It reaches E.': 3, 'Red gains a station.': 6 };
      const [narration, closing] = [['Red runs on.', 'It reaches E.'], ['Red gains a station.']];
      const { clips, film } = composedOf(projectOf('full', { plan: PLAN, narration, closing }), spoken);
      const { cues } = scoreOf(clips, film, lines);
      const [planAt, endAt] = [startMsOf(clips, 'Plan'), startMsOf(clips, 'End card')];
      const [told, closed] = [narrationOf(narration, spoken), narrationOf(closing, spoken)];
      const saidFrom = (atMs: number, words: typeof told) =>
        words.said.map(({ says, atSeconds }) => ({ atMs: atMs + atSeconds * 1000, says, loudness: LOUDNESS.voice }));
      expect(cues.filter(cue => 'says' in cue)).toEqual([...saidFrom(planAt, told), ...saidFrom(endAt, closed)]);
      expect(cues.filter(cue => 'music' in cue)).toEqual([
        { atMs: 0, music: MUSIC_LEVELS.history },
        { atMs: planAt, music: MUSIC_LEVELS.plan },
      ]);
      expect(MUSIC_LEVELS.plan).toBeLessThan(MUSIC_LEVELS.history);
      expect(toned(cues, 'end')).toEqual([{ atMs: endAt + (spokenSpanOf(closed)?.toMs ?? 0), tone: SOUND_VOICES.end.tone, loudness: LOUDNESS.close }]);
      expect(toned(cues, 'planSwell').map(cue => cue.atMs)).toEqual([planAt]);
    });

    test("rings the end card's chord softer than the chords the title and a plan rise on", () => {
      expect(heard('end')).toBeLessThan(heard('swell'));
      expect(heard('end')).toBeLessThan(heard('planSwell'));
    });

    test("scores a Short's title swelling, its history's changes and its end card ringing out: no panels, no plan", () => {
      const { clips, film } = composedOf(projectOf('short'));
      const { cues } = scoreOf(clips, film, lines);
      expect(toned(cues, 'swell').map(cue => cue.atMs)).toEqual([0]);
      expect(toned(cues, 'end').map(cue => cue.atMs)).toEqual([startMsOf(clips, 'End card')]);
      const first = required(film.steps[0], 'the first change');
      expect(cues).toContainEqual({ atMs: first.drawStart * 1000, tone: toneOf('opens', 0, instrumentOf(lineId('red'), lines)), loudness: heard('opens') });
      expect([toned(cues, 'panel'), toned(cues, 'planSwell')]).toEqual([[], []]);
    });
  });

  describe('stationsSound', () => {
    test("sounds the stations of a line opening or back, or a station added, as they appear, and no other change's", () => {
      expect(KINDS.map(stationsSound)).toEqual([true, true, true, false, false, false, false, false, false, false]);
    });
  });

  describe('instrumentOf', () => {
    test("gives each line the instrument in its place among the city's, round again after the last, and the first to one not among them", () => {
      expect(instrumentOf(lineId('red'), LINES)).toBe(FIRST);
      expect(instrumentOf(lineId('blue'), LINES)).toBe(LINE_INSTRUMENTS[1]);
      const many = Array.from({ length: LINE_INSTRUMENTS.length + 1 }, (_, place) => lineId(`line-${place}`));
      expect(instrumentOf(many.at(-1)!, many)).toBe(FIRST);
      expect(instrumentOf(lineId('gone'), LINES)).toBe(FIRST);
      expect(instrumentOf(null, LINES)).toBe(FIRST);
    });

    test('gives lines instruments that sound apart', () => {
      expect(new Set(LINE_INSTRUMENTS.map(instrument => JSON.stringify(instrument))).size).toBe(LINE_INSTRUMENTS.length);
    });
  });

  describe('toneOf', () => {
    test("plays a station on its line's instrument, on the melody's next note in the instrument's octave, round again after its last", () => {
      const harp = LINE_INSTRUMENTS[2]!;
      expect(toneOf('station', 0, FIRST).partials[0]?.hz).toBe(MELODY[0]);
      expect(toneOf('station', 1, FIRST).partials[0]?.hz).toBe(MELODY[1]);
      expect(toneOf('station', MELODY.length, FIRST).partials[0]?.hz).toBe(MELODY[0]);
      expect(toneOf('station', 2, harp)).toMatchObject({
        partials: harp.partials.map(partial => ({ hz: partial.hz * (MELODY[2] ?? 0) * harp.octave })),
        releaseMs: harp.releaseMs,
      });
    });

    test("plays a line opening an octave under the melody's note, whatever its instrument, and any other sound as it is", () => {
      expect(toneOf('opens', 2, LINE_INSTRUMENTS[3]!).partials[0]?.hz).toBe((MELODY[2] ?? 0) / 2);
      expect(toneOf('closes', 5, FIRST)).toBe(SOUND_VOICES.closes.tone);
    });
  });

  describe('saidIn', () => {
    test('asks the recorder for a sentence at a time, as loud as a voice is heard, the rest of the score as it was', () => {
      const score = emptyScore([lineId('red')]);
      const said = saidIn(score, 'Red runs on.', 1200);
      expect(said.cues).toEqual([{ atMs: 1200, says: 'Red runs on.', loudness: LOUDNESS.voice }]);
      expect({ ...said, cues: [] }).toEqual(score);
    });
  });

  describe('musicIn', () => {
    test('asks the recorder for the music at a level from a time, the rest of the score as it was', () => {
      const score = emptyScore([lineId('red')]);
      const set = musicIn(score, MUSIC_LEVELS.plan, 1200);
      expect(set.cues).toEqual([{ atMs: 1200, music: MUSIC_LEVELS.plan }]);
      expect({ ...set, cues: [] }).toEqual(score);
    });
  });

  describe('heardIn', () => {
    test('asks for a sound as loud as its role, from its time, its line playing it, and moves the melody on by a note of it', () => {
      const score = heardIn(heardIn(emptyScore(LINES), 'station', 100, lineId('blue')), 'closes', 200, lineId('blue'));
      expect(score.cues).toEqual([
        { atMs: 100, tone: toneOf('station', 0, LINE_INSTRUMENTS[1]!), loudness: LOUDNESS[SOUND_VOICES.station.role] },
        { atMs: 200, tone: SOUND_VOICES.closes.tone, loudness: LOUDNESS[SOUND_VOICES.closes.role] },
      ]);
      expect(score.notesPlayed).toBe(1);
    });

    test("asks every change, station and panel alike, whatever its kind, note or line, a year's tick under them, heard", () => {
      const loudnessOf = (sound: Parameters<typeof heardIn>[1], line = lineId('red'), played = 0) => {
        const heard = heardIn({ ...emptyScore(LINES), notesPlayed: played }, sound, 0, line).cues[0];
        return heard && 'loudness' in heard ? heard.loudness : undefined;
      };
      const changes = KINDS.flatMap(kind => stepSoundsOf(kind)).map(({ sound }) => loudnessOf(sound));
      const stations = LINES.flatMap(line => MELODY.map((_, played) => loudnessOf('station', line, played)));
      expect(new Set([...changes, ...stations, loudnessOf('panel')])).toEqual(new Set([LOUDNESS.event]));
      expect(loudnessOf('year')).toBeLessThan(LOUDNESS.event);
      expect(loudnessOf('year')).toBeGreaterThanOrEqual(LOUDNESS.event - 10);
    });

    test('hears a sound again only after its gap, so a fast run of years never blurs into a roar', () => {
      const gap = SOUND_VOICES.year.gapMs;
      let score = emptyScore(LINES);
      for (const atMs of [500, 500 + gap - 1, 500 + gap]) score = heardIn(score, 'year', atMs, null);
      expect(score.cues.map(cue => cue.atMs)).toEqual([500, 500 + gap]);
    });
  });
});
