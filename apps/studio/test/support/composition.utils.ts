import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { PlanInfo } from '@raillineage/engine/facts.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import type { VideoPart } from '@raillineage/parser/video.types';
import { required } from '@raillineage/utils/required.utils';
import { videoClipsOf } from '~/features/video/composition/clips.utils';
import type { PlacedClip, VideoComposition, VideoProject } from '~/features/video/composition/composition.types';
import { compositionOf } from '~/features/video/composition/composition.utils';
import type { VideoCut, VideoSize } from '~/features/video/video.types';

/** The tiny network as built. */
export const BUILT = NetworkFacts.create(asCity(tinyNetwork()));

/** The tiny network with its plan laid on it. */
export const PLANNED = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') });

/** The tiny network's plan. */
export const PLAN: PlanInfo = required(BUILT.plans()[0], "the tiny network's plan");

/** A wide frame, the whole video's. */
export const WIDE: VideoSize = { width: 1920, height: 1080 };

/** A tall frame, a Short's. */
export const TALL: VideoSize = { width: 1080, height: 1920 };

/**
 * A video's project on the tiny network, in 3D at twice the speed, with no plan, unless asked otherwise.
 *
 * @param cut - The whole video, or a Short.
 * @param asked - Anything else asked of it: the plan it plays after its history, its words, its view, its speed.
 * @returns The project.
 */
export const projectOf = (cut: VideoCut, asked: Partial<VideoProject> = {}): VideoProject => ({
  cut,
  plan: null,
  view: '3d',
  speed: 2,
  narration: [],
  closing: [],
  youtube: null,
  ...asked,
});

/**
 * A composed video's clip that is a part of it.
 *
 * @param clips - Its clips, where its film places them.
 * @param part - The part.
 * @returns The clip.
 */
export const clipAt = (clips: readonly PlacedClip[], part: VideoPart): PlacedClip =>
  required(
    clips.find(clip => clip.part === part),
    `the clip ${part}`,
  );

/**
 * A video composed on the tiny network as its project makes it (`videoClipsOf`, `compositionOf`): with its
 * plan laid on it where it plays one, in a frame as wide or tall as its cut.
 *
 * @param project - Its project.
 * @param spoken - How long each sentence it says takes to say, seconds by its words.
 * @returns The composition.
 */
export const composedOf = (project: VideoProject, spoken: Readonly<Record<string, number>> = {}): VideoComposition =>
  compositionOf(
    videoClipsOf(project),
    { built: BUILT, planned: project.plan ? PLANNED : null },
    { view: project.view, speed: project.speed, size: project.cut === 'short' ? TALL : WIDE },
    spoken,
  );
