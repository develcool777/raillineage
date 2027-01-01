import type { Film } from '@raillineage/map/film.service';
import { required } from '@raillineage/utils/required.utils';
import type { PlacedClip, VideoClip, VideoComposition, VideoNetworks, VideoSeen } from '~/features/video/composition/composition.types';
import { videoFilmOf } from '~/features/video/composition/film.utils';
import { runsOf } from '~/features/video/composition/pieces.utils';
import { scoreOf } from '~/features/video/sound/sound.utils';
import type { Narration } from '~/features/video/voice/voice.types';
import { narrationOf } from '~/features/video/voice/voice.utils';

/**
 * A video's clips where its film places them: each where its first shot starts, as long as its shots last.
 *
 * @param clips - The video's clips.
 * @param film - Its film, their shots in turn.
 * @param said - Each clip's words as it says them, in the clips' order.
 * @returns The clips, placed.
 */
const placedClipsOf = (clips: readonly VideoClip[], film: Film, said: readonly Narration[]): PlacedClip[] => {
  const placed: PlacedClip[] = [];
  let firstShot = 0;
  for (const [place, clip] of clips.entries()) {
    const seconds = clip.shots.reduce((sum, _, shot) => sum + film.secondsOf(firstShot + shot), 0);
    placed.push({ ...clip, place, firstShot, start: film.startOf(firstShot), seconds, said: required(said[place], `the words of clip ${place}`) });
    firstShot += clip.shots.length;
  }
  return placed;
};

/**
 * A video composed of its clips: each clip's words as it says them from its start, a breath between
 * (`narrationOf`), by how long each sentence takes to say; its film, the clips' shots in turn, each play as
 * fast as fits it (`videoFilmOf`); the clips where it places them; each piece over the map run over the
 * clips that show it (`runsOf`); the changes captioned, those the shots that caption theirs play; and its
 * score, each clip's sounds, music and words and each play's from the film (`scoreOf`).
 *
 * @param clips - The video's clips, in order (`videoClipsOf`).
 * @param networks - The network as built, and with the video's plan laid on it.
 * @param seen - How the video was asked to be seen and how fast, and its size.
 * @param spoken - How long each sentence takes to say, seconds by its words.
 * @returns The composition.
 */
export const compositionOf = (
  clips: readonly VideoClip[],
  networks: VideoNetworks,
  seen: VideoSeen,
  spoken: Readonly<Record<string, number>>,
): VideoComposition => {
  const said = clips.map(clip => narrationOf(clip.says, spoken));
  const film = videoFilmOf(clips, networks, seen, said);
  const placed = placedClipsOf(clips, film, said);
  const captions = clips.flatMap(clip => clip.shots.map(({ shows }) => 'plays' in shows && shows.captions));
  return {
    clips: placed,
    film,
    runs: runsOf(placed),
    captioned: film.steps.filter(step => captions[film.indexAt(step.start)] === true),
    score: scoreOf(
      placed,
      film,
      networks.built.lines().map(line => line.id),
    ),
    length: film.length,
  };
};

/**
 * The clip a video is at, by its place: the one whose shots the film plays then, the last at its end.
 *
 * @param composition - The video composed.
 * @param seconds - Seconds into it.
 * @returns The clip's place.
 */
export const clipIndexAt = ({ clips, film }: Pick<VideoComposition, 'clips' | 'film'>, seconds: number): number => {
  const shot = film.indexAt(seconds);
  return clips.findLastIndex(clip => clip.firstShot <= shot);
};
