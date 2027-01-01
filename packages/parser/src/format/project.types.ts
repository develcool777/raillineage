import type { IsoDate } from '@raillineage/utils/date.types';
import type { LineId } from './network.types';
import type { VideoPart } from './video.types';

/**
 * A chapter of a video on YouTube, as its project writes it: its title, and the point it starts at, by one key
 * beside it: a part of the video, from the part's start; a day, the first of its history's changes on it or after
 * it; or a line, the first of its plan's changes on it, a line the plan builds on.
 */
export type ProjectChapter = { title: string; part: VideoPart } | { title: string; day: IsoDate } | { title: string; line: LineId };

/**
 * A paragraph of a video's description on YouTube, as its project writes it: its text, or its lines, one under
 * another; or the video's chapters, listed where they stand, each at the time the video comes to it.
 */
export type ProjectBlock = string | string[] | { chapters: ProjectChapter[] };

/**
 * A video of a city's, as its project is written by hand (`data/videos/<city>/<video>.json`, its file's name its
 * id): the plan it plays after its history, what it says over the plan and over the plan's end card, the words
 * over its thumbnail, and its page on YouTube. What it leaves out it has none of: a video of the history alone
 * plays no plan and says nothing, and a thumbnail's words left out are the city's own (`ThumbnailWords`).
 */
export type Project = {
  /** The plan it plays after its history, by its id among its city's plans; none for its history alone. */
  plan?: string;
  /**
   * What it says over its plan as it plays, in English, sentence by sentence, one after another from the plan's
   * start: the plan as a whole, who drew it up and how far it got, where its lines run and what for; the city's
   * plan as it was planned, a concept's as we draw it, never the one for the other.
   */
  narration?: string[];
  /**
   * What it says as it ends on its plan, over the plan's end card, in English, sentence by sentence, one after
   * another as the card comes in: what building it would take and what it would reach. The card's figures roll in
   * one after another as it is said, the last as its last word does, so it says them in the card's order: its
   * lines, stations and track, then how much of the city it reaches.
   */
  closing?: string[];
  /** The words over its thumbnail, top to bottom, each given in place of the city's own. */
  thumbnail?: { title?: string; year?: string; hook?: string };
  /**
   * Its page on YouTube: its titles, the first its own, the others tested against it; its description, paragraph
   * by paragraph, its chapters listed once at most, where they stand; and its tags.
   */
  youtube?: { titles: string[]; description?: ProjectBlock[]; tags?: string[] };
};
