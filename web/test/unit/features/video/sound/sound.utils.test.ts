import { lineId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { INSIGHTS_START_MS, INSIGHTS_STAGGER_MS } from '~/features/video/insights/insights.constants';
import { LINE_INSTRUMENTS, LOUDNESS, MELODY, SECOND_NOTE_MS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import {
  emptyScore,
  heardIn,
  instrumentOf,
  rideAtStation,
  rideEnded,
  rideStarted,
  saidIn,
  sceneSoundsOf,
  stationsSound,
  stepSoundsOf,
  toneOf,
} from '~/features/video/sound/sound.utils';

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

  describe('stationsSound', () => {
    test("sounds the stations of a line opening or back, or a station added, as they appear, and no other change's", () => {
      expect(KINDS.map(stationsSound)).toEqual([true, true, true, false, false, false, false, false, false, false]);
    });
  });

  describe('sceneSoundsOf', () => {
    test('swells as the title rises and as a plan starts, rings out on the end card, and leaves the history to its changes', () => {
      expect(sceneSoundsOf('title')).toEqual([{ sound: 'swell', afterMs: 0 }]);
      expect(sceneSoundsOf('plan')).toEqual([{ sound: 'planSwell', afterMs: 0 }]);
      expect(sceneSoundsOf('end')).toEqual([{ sound: 'end', afterMs: 0 }]);
      for (const scene of ['loading', 'ready', 'history', 'overview', 'done'] as const) expect(sceneSoundsOf(scene)).toEqual([]);
    });

    test('pops each panel in as it comes, one after another', () => {
      expect(sceneSoundsOf('insights').map(({ afterMs }) => afterMs)).toEqual([0, 1, 2, 3].map(place => INSIGHTS_START_MS + place * INSIGHTS_STAGGER_MS));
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
      const loudnessOf = (sound: Parameters<typeof heardIn>[1], line = lineId('red'), played = 0) =>
        heardIn({ ...emptyScore(LINES), notesPlayed: played }, sound, 0, line).cues[0]?.loudness;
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

  describe('rideStarted, rideAtStation and rideEnded', () => {
    const { tone } = SOUND_VOICES.ride;
    const loudness = LOUDNESS.hum;

    test('hums under a line growing, a leg from station to station held until the next, so it dips at each', () => {
      const legs = rideEnded(rideAtStation(rideAtStation(rideStarted(emptyScore(LINES), 1000), 1500), 2300), 3000);
      expect(legs.cues).toEqual([
        { atMs: 1000, tone: { ...tone, holdMs: 500 - tone.attackMs }, loudness },
        { atMs: 1500, tone: { ...tone, holdMs: 800 - tone.attackMs }, loudness },
        { atMs: 2300, tone: { ...tone, holdMs: 700 - tone.attackMs }, loudness },
      ]);
      expect(legs.ride).toBeNull();
    });

    test('hums nothing where no line grows, and holds a leg shorter than its rise not at all', () => {
      expect(rideEnded(rideAtStation(emptyScore(LINES), 500), 600)).toEqual(emptyScore(LINES));
      expect(rideEnded(rideStarted(emptyScore(LINES), 500), 510).cues).toEqual([{ atMs: 500, tone: { ...tone, holdMs: 0 }, loudness }]);
    });

    test('stops one humming as another starts', () => {
      const score = rideStarted(rideStarted(emptyScore(LINES), 0), 900);
      expect([score.cues.length, score.ride]).toEqual([1, { fromMs: 900 }]);
    });
  });
});
