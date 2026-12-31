import { SOUND_PLAYED } from '~/features/video/sound/sound.constants';
import type { SoundAudio, VideoSoundState } from '~/features/video/sound/sound.types';
import { videoSecondsOf } from '~/features/video/video.utils';
import { SAMPLE_RATE, STEREO_SHARE } from '~/node/recorder/soundtrack.constants';
import { soundtrackOf } from '~/node/recorder/soundtrack.utils';

/** A stretch of the sound put on the audio's clock: its source, and the audio's time it is over at. */
type PutOn = { source: AudioBufferSourceNode; until: number };

/**
 * A video's sound, played where it is watched, in step with its picture: the soundtrack the recorder mixes
 * the MP4's from (`soundtrackOf`), from the same cues and the same sentences said, made a stretch at a time
 * as it plays, a little ahead of what is heard (`SOUND_PLAYED`), and laid into both channels as the MP4 lays
 * it (`STEREO_SHARE`); each stretch put on the audio's clock where its time is heard as the picture shows it.
 * Stood still, muted, before it starts or over, or while the audio is not running, it plays nothing.
 */
export class SoundPlayer {
  /** The page's audio. */
  private readonly audio: SoundAudio;
  /** What it plays, as last given; `null` before. */
  private sound: VideoSoundState | null = null;
  /** The audio's time the video's start is heard at, while it plays; `null` while it plays nothing. */
  private start: number | null = null;
  /** The soundtrack's next sample to put on the audio's clock. */
  private next = 0;
  /** The stretches put on the audio's clock and not yet over. */
  private putOn: PutOn[] = [];

  public constructor(audio: SoundAudio) {
    this.audio = audio;
  }

  /**
   * Plays the video's sound as it now plays: all it put on the audio's clock taken off, and, if the video
   * plays on and is heard, put on again from where it stands, its start heard where the audio's time is
   * heard now less the video's time now, on the audio's own samples, so each stretch is played as mixed.
   *
   * @param sound - What it plays.
   * @param now - The page's clock, ms, now: the one the video plays on.
   */
  public follow(sound: VideoSoundState, now: number): void {
    this.stop();
    this.sound = sound;
    const { playback } = sound;
    if (!playback?.playing || sound.muted || this.audio.state !== 'running') return;
    // The audio's time heard now: as far behind the time it plays as it takes to be heard.
    const heard = this.audio.currentTime - this.audio.baseLatency - this.audio.outputLatency;
    this.start = Math.round((heard - videoSecondsOf(now, playback, sound.seconds)) * SAMPLE_RATE) / SAMPLE_RATE;
    this.next = 0;
    this.topUp();
  }

  /**
   * Puts on the audio's clock each stretch of the sound due, each frame while it plays: from what can still
   * be put on it in time, what is past let go, so after a stall it is heard again where the picture is,
   * never late; until what is heard is `SOUND_PLAYED.aheadSeconds` before it, or the video is over.
   */
  public topUp(): void {
    const { sound, start } = this;
    if (!sound || start === null) return;
    const clock = this.audio.currentTime;
    this.putOn = this.putOn.filter(({ until }) => until > clock);
    const end = Math.round(sound.seconds * SAMPLE_RATE);
    let from = Math.max(this.next, Math.ceil((clock + SOUND_PLAYED.leadSeconds - start) * SAMPLE_RATE));
    while (from < end && start + from / SAMPLE_RATE <= clock + SOUND_PLAYED.aheadSeconds) {
      const to = Math.min(end, from + Math.round(SOUND_PLAYED.stretchSeconds * SAMPLE_RATE));
      this.put(soundtrackOf(sound.cues, sound.clips, { from, to, sampleRate: SAMPLE_RATE }), start + from / SAMPLE_RATE);
      from = to;
    }
    this.next = from;
  }

  /** Takes off the audio's clock all it put on: nothing more of it is heard. */
  public stop(): void {
    for (const { source } of this.putOn) source.stop();
    this.putOn = [];
    this.start = null;
  }

  /**
   * Puts a stretch of the soundtrack on the audio's clock, in both channels at its share.
   *
   * @param samples - Its samples.
   * @param when - The audio's time it starts at.
   */
  private put(samples: Float32Array<ArrayBuffer>, when: number): void {
    const laid = samples.map(sample => sample * STEREO_SHARE);
    const buffer = this.audio.createBuffer(2, laid.length, SAMPLE_RATE);
    buffer.copyToChannel(laid, 0);
    buffer.copyToChannel(laid, 1);
    const source = this.audio.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.destination);
    source.start(when);
    this.putOn.push({ source, until: when + laid.length / SAMPLE_RATE });
  }
}
