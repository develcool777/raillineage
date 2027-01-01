import type { SoundCue } from '@raillineage/core/videoPage.types';
import { type ChildProcessByStdio, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { StudioChrome } from '../chrome/chrome.service.ts';
import type { ChromeLauncher } from '../chrome/chrome.types.ts';
import { assertServed } from '../chrome/chrome.utils.ts';
import { Voice } from '../voice/voice.service.ts';
import { BROWSER_PROFILE, FRAME_QUALITY } from './recorder.constants.ts';
import type { RecorderOptions, Recording, RecordingPhase } from './recorder.types.ts';
import { ffmpegArgsOf, ffmpegPathOf, muxArgsOf, pageUrlOf, soundFilesOf, statusOf, writingOf } from './recorder.utils.ts';
import { SAMPLE_RATE } from './soundtrack.constants.ts';
import { musicOf, soundtrackOf, wavOf } from './soundtrack.utils.ts';
import { StatusFile } from './statusFile.service.ts';
import { runToEnd } from './tool.service.ts';

/**
 * Records a city's page playing its history as a video: the page, in the studio's Chrome (`StudioChrome`),
 * runs on a clock only the Chrome moves; each frame it is moved on by one frame's time, held until the page
 * says it is drawn, and taken as a picture, which ffmpeg encodes. A slow frame makes the recording slower,
 * never the video uneven. It records from the app as it is served, and knows a page only by its handle
 * (`VideoPageHandle`): from when it starts it until the page says it is over.
 *
 * Before the take it rehearses: the page plays through once, no frame taken, so every tile the
 * camera will look at is fetched. The clock moves the same way both times, so the camera takes the
 * same path, and the take finds its tiles in the browser's cache: Chrome's own profile, kept between
 * recordings (`BROWSER_PROFILE`), so a city recorded again finds them there already.
 *
 * As it goes it writes how far it has got to the recording's status file, if it names one: what started
 * it as a process of its own (the video page's Record button) reads it. The video is written beside its
 * file, hidden (`writingOf`), and takes its name only once whole: a video already there is replaced by a
 * finished one, never lost to one cancelled or failed. Cancelled, it stops at the next frame and closes
 * Chrome and ffmpeg.
 *
 * Its sound is the page's: once the take is over, the page says every sound it asked for, each a tone
 * or a sentence from a time (`SoundCue`), which the recorder makes into one soundtrack (`soundtrackOf`),
 * each sentence said in the videos' voice (`Voice`), and ffmpeg lays beside the picture, with music
 * under it if given. A page that asks for none, and no music, makes a video without sound.
 */
export class VideoRecorder {
  /** Starts the browser: the Chrome installed, unless a test gives a stand-in. */
  private readonly launch: ChromeLauncher | undefined;
  /** Finds ffmpeg, or says how to install it. */
  private readonly ffmpegPath: () => string;
  /** Says the page's sentences. */
  private readonly voice: Voice;
  /** What it says as it goes. */
  private readonly report: RecorderOptions['report'];
  /** ffmpeg, while it encodes. */
  private encoder: ChildProcessByStdio<Writable, null, Readable> | null = null;
  /** Settles when ffmpeg is done: its exit code, or what kept it from starting. */
  private encoded: Promise<number | Error | null> = Promise.resolve(null);
  /** What ffmpeg said went wrong. */
  private encoderSaid: string[] = [];
  /** Asked to stop: it does at the next frame. */
  private cancelled = false;

  public constructor(options: RecorderOptions) {
    this.report = options.report;
    this.launch = options.launch;
    this.ffmpegPath = () => options.ffmpeg ?? ffmpegPathOf(existsSync);
    this.voice = options.voice ?? new Voice();
  }

  /**
   * Records the video and writes it: rehearsed first, unless asked not to. Its status file, if it has
   * one, ends saying it is done, failed or cancelled.
   *
   * @param recording - The page, its size, the frames a second, the longest it runs, the file.
   * @throws {Error} For no app at the origin, no ffmpeg installed, a page that never plays, a video ffmpeg did not write, or cancelled; Chrome and ffmpeg are closed, and a video already at its file kept, either way.
   */
  public async record(recording: Recording): Promise<void> {
    this.tell(recording, 'starting', 0);
    try {
      const seconds = await this.take(recording);
      this.tell(recording, 'done', seconds);
    } catch (error) {
      rmSync(writingOf(recording.out), { force: true });
      this.tell(recording, this.cancelled ? 'cancelled' : 'failed', 0, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  /** Stops the recording at its next frame: `record` then throws, Chrome and ffmpeg closed, nothing written. */
  public cancel(): void {
    this.cancelled = true;
  }

  /**
   * Records the video: rehearsed first, unless asked not to.
   *
   * @param recording - The recording.
   * @returns How long the video is, seconds.
   */
  private async take(recording: Recording): Promise<number> {
    await assertServed(recording.origin);
    if (recording.music !== null && !existsSync(recording.music)) throw new Error(`no music at ${recording.music}`);
    const ffmpeg = this.ffmpegPath();
    const chrome = new StudioChrome({ pageError: message => this.report(`recorded page: ${message}`), stopped: () => this.cancelled, launch: this.launch });
    try {
      // On its own profile, which keeps the tiles it fetched, a city recorded again finding them there.
      await chrome.open({ viewport: { width: recording.width, height: recording.height, scale: recording.scale }, profile: BROWSER_PROFILE });
      if (recording.rehearse) {
        this.report('rehearsing, to fetch the tiles the camera will look at');
        this.tell(recording, 'rehearsing', 0);
        await chrome.load(pageUrlOf(recording), recording.fps);
        const rehearsed = await this.play(chrome, recording, null);
        this.report(`rehearsed ${(rehearsed / recording.fps).toFixed(0)} s; recording`);
      }
      this.tell(recording, 'recording', 0);
      await chrome.load(pageUrlOf(recording), recording.fps);
      const encoder = this.startEncoder({ ...recording, out: writingOf(recording.out) }, ffmpeg);
      const frames = await this.play(chrome, recording, async frame => {
        // ffmpeg gone (not installed, or failed) is said by `finish`.
        if (encoder.stdin.destroyed) return false;
        if (!encoder.stdin.write(frame)) await Promise.race([this.drained(encoder.stdin), this.encoded]);
        return true;
      });
      const sounds = await chrome.sounds();
      this.tell(recording, 'encoding', frames / recording.fps);
      await this.finish();
      if (sounds.length > 0 || recording.music !== null) await this.sound(recording, ffmpeg, sounds, frames / recording.fps);
      renameSync(writingOf(recording.out), recording.out);
      this.report(`${recording.out}: ${frames} frames, ${(frames / recording.fps).toFixed(1)} s`);
      return frames / recording.fps;
    } finally {
      // Whatever started is closed, or the command would never end. ffmpeg cut short is killed, never
      // asked to stop: it hears a stop only between frames, so one waiting on its open input for the next
      // would never end. What it was writing is thrown away, and it is waited for, so nothing writes once
      // that is gone.
      if (this.encoder) {
        this.encoder.stdin.destroy();
        this.encoder.kill('SIGKILL');
        await this.encoded;
      }
      this.encoder = null;
      await chrome.close();
    }
  }

  /**
   * Writes how far the recording has got to its status file, if it names one.
   *
   * @param recording - The recording.
   * @param phase - How far it has got.
   * @param seconds - How far it has played, seconds of video.
   * @param error - What went wrong, once it failed.
   */
  private tell(recording: Recording, phase: RecordingPhase, seconds: number, error: string | null = null): void {
    if (recording.status === null) return;
    new StatusFile(recording.status).write(statusOf(recording, process.pid, phase, seconds, error));
  }

  /**
   * Plays the page a frame at each step of the clock, until it says it is over, or the longest the
   * recording runs: each frame taken, or, rehearsing, only drawn. Frame n is the page at n / fps: the
   * first as it is started, each after it a frame on.
   *
   * @param chrome - Chrome, its page ready to play.
   * @param recording - The recording.
   * @param take - What is done with each frame's picture, saying whether to go on; `null` to take none.
   * @returns How many frames it played.
   */
  private async play(chrome: StudioChrome, recording: Recording, take: ((frame: Buffer) => Promise<boolean>) | null): Promise<number> {
    const frameMs = 1000 / recording.fps;
    await chrome.start();
    let played = 0;
    while (played < recording.seconds * recording.fps) {
      // The first drawn where it was started, its clock where it stood.
      await chrome.step(played === 0 ? 0 : frameMs);
      if (played > 0 && played % recording.fps === 0 && !(await this.playsOn(chrome, recording, played, take !== null))) break;
      if (take && !(await take(await chrome.frame(FRAME_QUALITY)))) break;
      played++;
    }
    return played;
  }

  /**
   * Each second of the play, before its frame is taken: says how far it has got, every ten in the log too,
   * and asks whether the page still plays.
   *
   * @param chrome - Chrome, its page playing.
   * @param recording - The recording.
   * @param played - How many frames it has played.
   * @param taking - Whether its frames are taken, or only drawn, rehearsing.
   * @returns Whether it plays on: not over.
   */
  private async playsOn(chrome: StudioChrome, recording: Recording, played: number, taking: boolean): Promise<boolean> {
    const seconds = played / recording.fps;
    this.tell(recording, taking ? 'recording' : 'rehearsing', seconds);
    if ((await chrome.state()) === 'done') return false;
    if (played % (recording.fps * 10) === 0) this.report(`${seconds.toFixed(0)} s ${taking ? 'recorded' : 'rehearsed'}`);
    return true;
  }

  /**
   * Starts ffmpeg, taking frames on its input; what it says and how it ends are kept for `finish`.
   *
   * @param recording - The recording.
   * @param ffmpeg - Where ffmpeg is.
   * @returns ffmpeg.
   */
  private startEncoder(recording: Recording, ffmpeg: string): ChildProcessByStdio<Writable, null, Readable> {
    mkdirSync(dirname(recording.out), { recursive: true });
    const encoder = spawn(ffmpeg, ffmpegArgsOf(recording), { stdio: ['pipe', 'ignore', 'pipe'] });
    this.encoder = encoder;
    this.encoderSaid = [];
    encoder.stderr.on('data', (chunk: Buffer) => {
      this.encoderSaid.push(chunk.toString());
    });
    // Its input closes under a frame being written when it stops: said by how it ended.
    encoder.stdin.on('error', () => {});
    this.encoded = new Promise(resolve => {
      encoder.on('error', resolve);
      encoder.on('close', resolve);
    });
    return encoder;
  }

  /**
   * Waits for ffmpeg to read a frame its input could not hold yet. ffmpeg gone breaks the input under
   * it (EPIPE), which ends the wait too: the next frame sees the input destroyed, and `finish` says what
   * ffmpeg said, where the error would have said only "write EPIPE".
   *
   * @param input - ffmpeg's input.
   */
  private async drained(input: Writable): Promise<void> {
    try {
      await once(input, 'drain');
    } catch {
      // ffmpeg is gone: said by how it ended.
    }
  }

  /**
   * Ends ffmpeg's input and waits for it to write the video.
   *
   * @throws {Error} For no ffmpeg, or one that failed: what it said.
   */
  private async finish(): Promise<void> {
    if (!this.encoder) return;
    this.encoder.stdin.end();
    const ended = await this.encoded;
    this.encoder = null;
    if (ended instanceof Error) throw new Error(`ffmpeg did not start: ${ended.message}`, { cause: ended });
    if (ended !== 0) throw new Error(`ffmpeg failed (${ended}): ${this.encoderSaid.join('').trim()}`);
  }

  /**
   * Gives the video written its sound: the page's sentences said, its sounds made into a soundtrack, laid
   * beside its picture with music under it if given, at the levels the page asked for (`muxArgsOf`),
   * in the written video's place: its time the page's, as its frames' are.
   *
   * @param recording - The recording.
   * @param ffmpeg - Where ffmpeg is.
   * @param sounds - The page's sounds.
   * @param seconds - How long the video is.
   * @throws {Error} For ffmpeg failing: what it said.
   */
  private async sound(recording: Recording, ffmpeg: string, sounds: SoundCue[], seconds: number): Promise<void> {
    const sentences = [...new Set(sounds.flatMap(sound => ('says' in sound ? [sound.says] : [])))];
    this.report(`sound: ${sounds.length} sounds, ${sentences.length} sentences said${recording.music === null ? '' : ', with music under them'}`);
    const clips = await this.voice.clipsOf(sentences);
    const files = soundFilesOf(recording.out);
    try {
      const length = Math.round(seconds * SAMPLE_RATE);
      writeFileSync(files.soundtrack, wavOf(soundtrackOf(sounds, clips, { from: 0, to: length, sampleRate: SAMPLE_RATE }), SAMPLE_RATE));
      const music = recording.music === null ? null : { track: recording.music, levels: files.music };
      if (music) writeFileSync(music.levels, wavOf(musicOf(sounds, length, SAMPLE_RATE), SAMPLE_RATE));
      await runToEnd(ffmpeg, muxArgsOf({ picture: writingOf(recording.out), soundtrack: files.soundtrack, music, out: files.sounded }, seconds), {
        doing: 'give the video its sound',
      });
      renameSync(files.sounded, writingOf(recording.out));
    } finally {
      for (const file of Object.values(files)) rmSync(file, { force: true });
    }
  }
}
