import type { SoundCue, Tone } from '@raillineage/core/videoPage.types';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { standInAudio } from '@test/support/audio.utils';
import { SoundPlayer } from '~/features/video/sound/player.service';
import { SOUND_PLAYED } from '~/features/video/sound/sound.constants';
import type { VideoSoundState } from '~/features/video/sound/sound.types';
import type { VideoPlayback } from '~/features/video/video.types';
import { SAMPLE_RATE, STEREO_SHARE } from '~/node/recorder/soundtrack.constants';
import { soundtrackOf } from '~/node/recorder/soundtrack.utils';

/** A note struck: two partials, dying away over 0.6 s. */
const TONE: Tone = {
  partials: [
    { hz: 440, level: 1 },
    { hz: 880, level: 0.3 },
  ],
  attackMs: 5,
  releaseMs: 600,
};

/** A sentence, as said: 0.4 s of a steady hum. */
const HELLO = Float32Array.from({ length: 0.4 * SAMPLE_RATE }, (_, index) => 0.3 * Math.sin(index / 7));

/** A video's sounds over its 4 s: notes, one gliding down, and a sentence said over one. */
const CUES: SoundCue[] = [
  { atMs: 200, tone: TONE, loudness: -12 },
  { atMs: 1250, tone: { ...TONE, partials: [{ hz: 660, toHz: 440, level: 1 }] }, loudness: -10 },
  { atMs: 1600, says: 'Hello', loudness: -16 },
  { atMs: 1700, tone: TONE, loudness: -12 },
  { atMs: 2700, tone: TONE, loudness: -12 },
  { atMs: 0, music: 0.5 },
];

/** How long the video lasts, seconds. */
const SECONDS = 4;

/**
 * The video's sound, as its page has it, played so.
 *
 * @param playback - How it plays; `null` before it starts.
 * @returns What its player is given.
 */
const soundOf = (playback: VideoPlayback | null): VideoSoundState => ({
  cues: CUES,
  clips: new Map([['Hello', HELLO]]),
  seconds: SECONDS,
  playback,
  muted: false,
});

/**
 * The soundtrack the recorder mixes from the same cues, over a stretch of the video, laid into a channel as the MP4 is.
 *
 * @param from - From when, seconds into the video.
 * @param to - To when.
 * @returns Its samples.
 */
const mixedOver = (from: number, to: number): Float32Array =>
  soundtrackOf(CUES, new Map([['Hello', HELLO]]), { from: from * SAMPLE_RATE, to: to * SAMPLE_RATE, sampleRate: SAMPLE_RATE }).map(
    sample => sample * STEREO_SHARE,
  );

/**
 * Plays the audio's clock on as the page's frames would, a sixtieth of a second at a time, the player topped up at each.
 *
 * @param moveTo - Moves the audio's clock.
 * @param player - The player.
 * @param from - The audio's time to start from, seconds.
 * @param to - To end at.
 */
const framesOver = (moveTo: (seconds: number) => void, player: SoundPlayer, from: number, to: number) => {
  for (let frame = 0; from + frame / 60 <= to; frame++) {
    moveTo(from + frame / 60);
    player.topUp();
  }
};

/**
 * Silence over a stretch, in both channels.
 *
 * @param seconds - How long.
 * @returns Its samples.
 */
const silence = (seconds: number): Float32Array[] => [0, 1].map(() => new Float32Array(Math.round(seconds * SAMPLE_RATE)));

describe('SoundPlayer', () => {
  test('plays the soundtrack the recorder mixes from where the video stands, each sample heard as the picture shows its time, in both channels at its share, and nothing past its end', () => {
    const { audio, moveTo, heard, putOn } = standInAudio({ currentTime: 10, baseLatency: 0.01, outputLatency: 0.02 });
    const player = new SoundPlayer(audio);
    // Playing on from 1 s in since the page's 5000 ms, asked at its 5040: the video 1.04 s in.
    player.follow(soundOf({ since: 5000, seconds: 1, playing: true }), 5040);
    framesOver(moveTo, player, 10, 15);
    // Its clock at 10 s heard 30 ms late, as the picture shows 1.04 s: its start heard at 8.93 s.
    const start = 10 - 0.03 - 1.04;
    expect(heard(start + 1.25, start + 3.5, SAMPLE_RATE)).toEqual([mixedOver(1.25, 3.5), mixedOver(1.25, 3.5)]);
    expect(heard(start + SECONDS, start + SECONDS + 1, SAMPLE_RATE)).toEqual(silence(1));
    // Made a stretch at a time, each put on its clock before it is due, the first from as soon as it can be.
    expect(required(putOn[0], 'the first stretch').at).toBeCloseTo(10 + SOUND_PLAYED.leadSeconds, 4);
    expect(putOn.every(({ channels }) => (channels[0]?.length ?? 0) <= SOUND_PLAYED.stretchSeconds * SAMPLE_RATE)).toBe(true);
  });

  test('takes off all it put on as the video stands still, and plays from where it is sought', () => {
    const { audio, moveTo, heard } = standInAudio({ currentTime: 10 });
    const player = new SoundPlayer(audio);
    player.follow(soundOf({ since: 0, seconds: 0, playing: true }), 0);
    framesOver(moveTo, player, 10, 10.6);
    // Stood still at 0.6 s, on the page's 600 ms and the audio's 10.6 s: nothing heard after.
    player.follow(soundOf({ since: 600, seconds: 0.6, playing: false }), 600);
    framesOver(moveTo, player, 10.6, 12);
    expect(heard(10.6, 12, SAMPLE_RATE)).toEqual(silence(1.4));
    // Sought to 2.5 s on the page's 2000 ms, playing on: heard from there.
    player.follow(soundOf({ since: 2000, seconds: 2.5, playing: true }), 2000);
    framesOver(moveTo, player, 12, 14);
    const start = 12 - 2.5;
    expect(heard(start + 2.6, start + 3.4, SAMPLE_RATE)).toEqual([mixedOver(2.6, 3.4), mixedOver(2.6, 3.4)]);
  });

  test('plays nothing before the video starts, stood still, muted, or while the audio is not running, and plays once it runs', () => {
    const { audio, moveTo, putOn, run } = standInAudio({ state: 'suspended' });
    const player = new SoundPlayer(audio);
    const playing = soundOf({ since: 0, seconds: 0, playing: true });
    player.follow(playing, 0);
    framesOver(moveTo, player, 0, 0.5);
    run();
    player.follow(soundOf(null), 500);
    player.follow(soundOf({ since: 500, seconds: 0.5, playing: false }), 500);
    player.follow({ ...playing, muted: true }, 500);
    framesOver(moveTo, player, 0.5, 1);
    expect(putOn).toEqual([]);
    player.follow(playing, 1000);
    expect(putOn.length).toBeGreaterThan(0);
  });

  test('lets go of each stretch once it is heard, so standing still takes off only what is still to be heard', () => {
    const { audio, moveTo, putOn } = standInAudio({});
    const player = new SoundPlayer(audio);
    player.follow(soundOf({ since: 0, seconds: 0, playing: true }), 0);
    framesOver(moveTo, player, 0, 3);
    player.follow(soundOf({ since: 3000, seconds: 3, playing: false }), 3000);
    const takenOff = putOn.filter(({ stoppedAt }) => stoppedAt !== null);
    // A second's worth ahead of what is heard, half a second a stretch: two or three still to come.
    expect(takenOff.length).toBeGreaterThanOrEqual(2);
    expect(takenOff.every(({ at, channels }) => at + (channels[0]?.length ?? 0) / SAMPLE_RATE > 3)).toBe(true);
  });

  test('lets go of what it can no longer put on the clock in time: after a stall, it is heard again from where the picture is, never late', () => {
    const { audio, moveTo, putOn } = standInAudio({});
    const player = new SoundPlayer(audio);
    player.follow(soundOf({ since: 0, seconds: 0, playing: true }), 0);
    framesOver(moveTo, player, 0, 0.3);
    const before = putOn.length;
    // No frame for 2.2 s: what was due over it is gone, and it goes on from what can still be heard in time.
    moveTo(2.5);
    player.topUp();
    expect(required(putOn[before], 'the stretch after').at).toBeCloseTo(2.5 + SOUND_PLAYED.leadSeconds, 4);
  });
});
