import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { CityVideos } from '@raillineage/parser/video.types';
import {
  END_HOLD_MS,
  END_MS,
  FRAMINGS,
  NUMBERS_MS,
  OUTRO_MS,
  PLAN_INTRO_MS,
  SHORT_HISTORY_SECONDS,
  TITLE_MS,
  VIDEO_PLAN_PACE,
  WHOLE_MS,
} from '~/features/video/composition/composition.constants';
import type { ClipHold, ClipSound, VideoClip, VideoProject } from '~/features/video/composition/composition.types';
import { INSIGHTS_PLACES, INSIGHTS_STAGGER_MS, INSIGHTS_START_MS } from '~/features/video/insights/insights.constants';
import { MUSIC_LEVELS } from '~/features/video/sound/sound.constants';
import type { VideoAsked, VideoCut } from '~/features/video/video.types';
import { videoNamedOf, videoPlanOf } from '~/features/video/video.utils';
import { markedOf } from '~/node/voice/marks.utils';

/**
 * A video's project, as it opens on a network: the one of the city's videos its address names (`videoNamedOf`),
 * none for an id none of them has, the history alone; as its address asks it to be seen and how fast; the plan its project
 * names played after the history (`videoPlanOf`), but in a Short, which plays its history alone; what its
 * project says over the plan and over the plan's end card, said only as a plan plays, each name the city gives the
 * sounds of marked with them, for the voice to say as given (`markedOf`); and its page on YouTube, but a Short's,
 * which is none of its project's.
 *
 * @param asked - What its address asks it to show (`videoAskedOf`).
 * @param videos - The city's videos, and how the voice says their names.
 * @param facts - The city's network.
 * @param cut - The whole video, or a Short.
 * @returns The project.
 */
export const videoProjectOf = (asked: VideoAsked, videos: CityVideos, facts: NetworkFacts, cut: VideoCut): VideoProject => {
  const video = videoNamedOf(videos, asked.video);
  const plan = cut === 'short' ? null : videoPlanOf(facts.plans(), facts.planOnly, video?.plan ?? null);
  const said = plan && video ? video : { narration: [], closing: [] };
  const marked = (sentences: readonly string[]) => sentences.map(sentence => markedOf(sentence, videos.pronunciations));
  const youtube = cut === 'short' ? null : (video?.youtube ?? null);
  return { cut, plan, view: asked.view, speed: asked.speed, narration: marked(said.narration), closing: marked(said.closing), youtube };
};

/**
 * A shot that holds the network for a while, its clip's words never waited for.
 *
 * @param holdsMs - How long, ms.
 * @returns The hold.
 */
const held = (holdsMs: number): ClipHold => ({ holdsMs, afterWordsMs: null });

/** What a clip that makes no sound of its own has: no sounds, the music as it was, nothing said. */
const SILENT = { sounds: [], music: null, says: [] } as const satisfies Pick<VideoClip, 'sounds' | 'music' | 'says'>;

/**
 * The opening: the network as the video leaves it, the plan it plays built, close in at its heart, seen as
 * asked, where the video opens; then, as the title shows, the camera rises to look down on the whole of it,
 * flat, filling the frame, a Short's tall frame its own. A chord swells as it rises, and the music comes in,
 * at the history's level. The date card's totals stand ready, whole, for the card to come in with the history.
 *
 * @param project - The video's project.
 * @returns The clip.
 */
const openingOf = ({ plan, cut }: VideoProject): VideoClip => ({
  part: 'title',
  network: plan ? 'planned' : 'built',
  shots: [
    { framing: FRAMINGS.closeUp, shows: held(0) },
    { framing: cut === 'short' ? FRAMINGS.timelapse : FRAMINGS.opening, shows: held(TITLE_MS) },
  ],
  pieces: { shows: ['totals'], own: [{ piece: 'title', forMs: TITLE_MS }] },
  sounds: [{ sound: 'swell', afterMs: 0, after: 'start' }],
  music: MUSIC_LEVELS.history,
  says: [],
});

/**
 * The history, played from its first change, as built, seen as asked and the camera going to each change,
 * each captioned, the minimap and the date over it; a Short's flat, the whole network held still in its
 * tall frame, as fast as fits it in `SHORT_HISTORY_SECONDS`, uncaptioned, its changes come and gone
 * faster than one is read, and with no minimap, its whole network in view.
 *
 * @param project - The video's project.
 * @returns The clip.
 */
const historyOf = ({ cut }: VideoProject): VideoClip =>
  cut === 'short'
    ? {
        part: 'history',
        network: 'built',
        shots: [{ framing: FRAMINGS.timelapse, shows: { plays: 1, fits: { within: SHORT_HISTORY_SECONDS }, captions: false } }],
        pieces: { shows: ['date', 'totals'], own: [] },
        ...SILENT,
      }
    : {
        part: 'history',
        network: 'built',
        shots: [{ framing: FRAMINGS.playing, shows: { plays: 1, fits: null, captions: true } }],
        pieces: { shows: ['minimap', 'date', 'totals'], own: [] },
        ...SILENT,
      };

/** The whole network after its history: the camera lying flat and drawing back to it, the date over it, its minimap going. */
const WHOLE: VideoClip = {
  part: 'today',
  network: 'built',
  shots: [{ framing: FRAMINGS.whole, shows: held(WHOLE_MS) }],
  pieces: { shows: ['date', 'totals'], own: [] },
  ...SILENT,
};

/**
 * The network's numbers: the camera drawing back to the panels' room, the city's coverage drawn, the panels
 * coming in round it one after another, each with a pop, and the date card's totals going, as the panels say them.
 */
const NUMBERS: VideoClip = {
  part: 'numbers',
  network: 'built',
  shots: [{ framing: FRAMINGS.insights, shows: held(NUMBERS_MS) }],
  pieces: { shows: ['date', 'panels'], own: [] },
  sounds: Object.values(INSIGHTS_PLACES).map((place): ClipSound => ({
    sound: 'panel',
    afterMs: INSIGHTS_START_MS + place * INSIGHTS_STAGGER_MS,
    after: 'start',
  })),
  music: null,
  says: [],
};

/**
 * The network's end card, ringing out as it comes: over its numbers, which stay round it and go with it,
 * the date above; a Short's in its tall frame, the date above, its totals going, as the card says them.
 *
 * @param project - The video's project.
 * @returns The clip.
 */
const endOf = ({ cut }: VideoProject): VideoClip => ({
  part: 'end',
  network: 'built',
  shots: [{ framing: cut === 'short' ? FRAMINGS.timelapse : FRAMINGS.insights, shows: held(END_MS) }],
  pieces: { shows: cut === 'short' ? ['date', 'end'] : ['date', 'panels', 'end'], own: [] },
  sounds: [{ sound: 'end', afterMs: 0, after: 'start' }],
  music: null,
  says: [],
});

/**
 * The plan, played from today with it laid on the network, faster than the history (`VIDEO_PLAN_PACE`),
 * or slowed evenly until its narration is said over it; seen as asked, the camera going to each change,
 * each captioned; its name over the map as it starts, a chord swelling, the music lowered under the voice
 * that tells it, and held there; the minimap and the date over it, the date's totals back.
 *
 * @param project - The video's project.
 * @returns The clip.
 */
const planOf = ({ narration }: VideoProject): VideoClip => ({
  part: 'plan',
  network: 'planned',
  shots: [{ framing: FRAMINGS.playing, shows: { plays: VIDEO_PLAN_PACE, fits: 'words', captions: true } }],
  pieces: { shows: ['minimap', 'date', 'totals'], own: [{ piece: 'planIntro', forMs: PLAN_INTRO_MS }] },
  sounds: [{ sound: 'planSwell', afterMs: 0, after: 'start' }],
  music: MUSIC_LEVELS.plan,
  says: narration,
});

/** The plan's finale: without a cut, the camera rising from its last change to the whole network with it built, lying flat as it goes. */
const FINALE: VideoClip = {
  part: 'finale',
  network: 'planned',
  shots: [{ framing: FRAMINGS.finale, shows: held(WHOLE_MS) }],
  pieces: { shows: ['date', 'totals'], own: [] },
  ...SILENT,
};

/**
 * The plan's end card, beside the whole network, which says all the date card does, which goes: its closing
 * said over it, and held a while after its last word (`END_HOLD_MS`), its own time at the least; its chord
 * once the words are done, never under them.
 *
 * @param project - The video's project.
 * @returns The clip.
 */
const planEndOf = ({ closing }: VideoProject): VideoClip => ({
  part: 'end',
  network: 'planned',
  shots: [{ framing: FRAMINGS.finale, shows: { holdsMs: END_MS, afterWordsMs: END_HOLD_MS } }],
  pieces: { shows: ['totals', 'planEnd'], own: [] },
  sounds: [{ sound: 'end', afterMs: 0, after: 'words' }],
  music: null,
  says: closing,
});

/**
 * The outro, where YouTube lays its end screen: the whole network alone, flat and dimmed, nothing over it,
 * the plan built if the video played one, framed as the plan's end card left it.
 *
 * @param project - The video's project.
 * @returns The clip.
 */
const outroOf = ({ plan }: VideoProject): VideoClip => ({
  part: 'outro',
  network: plan ? 'planned' : 'built',
  shots: [{ framing: plan ? FRAMINGS.finale : FRAMINGS.whole, shows: held(OUTRO_MS) }],
  pieces: { shows: ['dim'], own: [] },
  ...SILENT,
});

/**
 * A video's clips, in order, as its project makes it. The whole video opens on where it ends (`openingOf`),
 * plays its history, holds the whole network, and shows its numbers round it; then the network's end card
 * over them, or, with a plan, the plan played from today, its finale and its end card; and its outro, ten
 * seconds of the network dimmed for YouTube's end screen. A Short, which has none, opens the same, plays
 * its history in its tall frame and ends on its end card: no numbers, no plan, under a minute in all.
 *
 * @param project - The video's project.
 * @returns The clips.
 */
export const videoClipsOf = (project: VideoProject): VideoClip[] => {
  if (project.cut === 'short') return [openingOf(project), historyOf(project), endOf(project)];
  const story = [openingOf(project), historyOf(project), WHOLE, NUMBERS];
  if (!project.plan) return [...story, endOf(project), outroOf(project)];
  return [...story, planOf(project), FINALE, planEndOf(project), outroOf(project)];
};
