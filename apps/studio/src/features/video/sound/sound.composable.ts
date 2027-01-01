import { useEventListener } from '@vueuse/core';
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { SoundPlayer } from '~/features/video/sound/player.service';
import { useVideoStore } from '~/features/video/video.store';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';

/**
 * The video's sound, heard where it is watched as it plays: the page's audio made on mount, at the
 * soundtrack's rate, and the video's sound played on it (`SoundPlayer`), given what it plays at each change
 * of it (its cues, its sentences said, its length, its playback, whether it is muted) and topped up each frame;
 * all of it let go on unmount. A browser starts no sound before its page is touched: its audio is started
 * then, and played from where the video is. An effect, and nothing else. Client only: call it from the page
 * the video is watched on, its setup page (`SetupPage`); the page a recorder records has none, as the
 * recorder mixes the same sound itself.
 */
export const useVideoSound = (): void => {
  const store = useVideoStore();
  let audio: AudioContext | null = null;
  let player: SoundPlayer | null = null;

  /** What the video plays, as it now plays, to its player. */
  const follow = () => {
    player?.follow({ cues: store.score.cues, clips: store.voiceClips, seconds: store.length, playback: store.playback, muted: store.muted }, performance.now());
  };

  onMounted(() => {
    audio = new AudioContext({ sampleRate: SAMPLE_RATE });
    player = new SoundPlayer(audio);
    // Started once the page is touched, or stopped by the browser: played from where the video is then.
    audio.addEventListener('statechange', follow);
    follow();
  });
  watch([() => store.score, () => store.voiceClips, () => store.length, () => store.playback, () => store.muted], follow);
  // Each frame, what is due of it put on the audio's clock.
  watch(
    () => store.now,
    () => player?.topUp(),
  );
  useEventListener(document, ['pointerdown', 'keydown'], () => void audio?.resume());

  onBeforeUnmount(() => {
    player?.stop();
    player = null;
    void audio?.close();
    audio = null;
  });
};
