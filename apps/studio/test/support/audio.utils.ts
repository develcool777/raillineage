import type { SoundAudio } from '~/features/video/sound/sound.types';

/**
 * A stretch put on the stand-in's clock: when it starts there, its channels, whether it was connected to what
 * is heard as it started, and when it was taken off, if it was.
 */
type PutOn = { at: number; channels: Float32Array[]; connected: boolean; stoppedAt: number | null };

/** The page's audio, stood in for: its clock, moved by the test, and what was put on it. */
type StandInAudio = {
  /** The audio, as its player asks of it. */
  audio: SoundAudio;
  /** Every stretch put on its clock, in order. */
  putOn: PutOn[];
  /** Moves its clock to a time, seconds. */
  moveTo: (seconds: number) => void;
  /** Starts it, as a browser does once its page is touched. */
  run: () => void;
  /**
   * What is heard over a stretch of its clock, channel by channel: each stretch put on it and connected to
   * what is heard, each sample at its time, but for what was taken off before its time came.
   */
  heard: (from: number, to: number, sampleRate: number) => Float32Array[];
};

/**
 * The page's audio, stood in for, as a browser's own cannot run in Node: a clock the test moves, from a time
 * and with its two latencies between what is put on its clock and what is heard, running or not; each buffer
 * kept as given and each source as connected, started and stopped, so what it plays can be heard back (`heard`).
 *
 * @param options - Its clock's time, its latencies, seconds, and whether it runs.
 * @param options.currentTime - Its clock's time to start from.
 * @param options.baseLatency - How long its own processing holds a sample back.
 * @param options.outputLatency - How long the output holds it back after that, to be heard.
 * @param options.state - Whether it runs, as a browser says.
 * @returns It.
 */
export const standInAudio = ({
  currentTime = 0,
  baseLatency = 0,
  outputLatency = 0,
  state = 'running',
}: { currentTime?: number; baseLatency?: number; outputLatency?: number; state?: AudioContextState } = {}): StandInAudio => {
  const putOn: PutOn[] = [];
  const audio = {
    state,
    currentTime,
    baseLatency,
    outputLatency,
    destination: {},
    createBuffer: (channels: number, length: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { data, copyToChannel: (source: Float32Array, channel: number) => data[channel]?.set(source) };
    },
    createBufferSource: () => {
      const source = {
        buffer: null as { data: Float32Array[] } | null,
        put: null as PutOn | null,
        connectedTo: null as unknown,
        connect: (node: unknown) => {
          source.connectedTo = node;
        },
        start: (when = 0) => {
          source.put = { at: when, channels: source.buffer?.data ?? [], connected: source.connectedTo === audio.destination, stoppedAt: null };
          putOn.push(source.put);
        },
        stop: () => {
          if (source.put) source.put.stoppedAt = audio.currentTime;
        },
      };
      return source;
    },
  };
  const heard = (from: number, to: number, sampleRate: number): Float32Array[] => {
    const channels = [0, 1].map(() => new Float32Array(Math.round((to - from) * sampleRate)));
    for (const { at, channels: played, connected, stoppedAt } of putOn) {
      if (!connected) continue;
      for (const [channel, samples] of played.entries()) {
        const into = channels[channel] ?? new Float32Array(0);
        for (const [index, sample] of samples.entries()) {
          const time = at + index / sampleRate;
          const place = Math.round((time - from) * sampleRate);
          if ((stoppedAt === null || time < stoppedAt) && place >= 0 && place < into.length) into[place] = (into[place] ?? 0) + sample;
        }
      }
    }
    return channels;
  };
  return {
    audio: audio as unknown as SoundAudio,
    putOn,
    moveTo: seconds => {
      audio.currentTime = seconds;
    },
    run: () => {
      audio.state = 'running';
    },
    heard,
  };
};
