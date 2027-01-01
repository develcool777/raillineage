import type { LineId, PlanId } from './network.types';

/**
 * The words over a video's thumbnail, top to bottom, each `null` where its project gives none: what the network is
 * (the network's own name, in capitals, where none is given), the year in big yellow (the year in its plan's name,
 * or the year the network opened, where none is given), and a short hook (none where none is given).
 */
export type ThumbnailWords = { title: string | null; year: string | null; hook: string | null };

/**
 * A part of a video, in the order a video plays them: its title, its history played, the network today, its
 * numbers, its plan played and the plan built (a video that plays a plan), its end card and its outro.
 */
export type VideoPart = 'title' | 'history' | 'today' | 'numbers' | 'plan' | 'finale' | 'end' | 'outro';

/**
 * A point in a video, as its project names it: a part of it, from the part's start; the first of its history's
 * changes on a day or after it, the day's UTC midnight; or the first of its plan's changes on one of the plan's
 * lines.
 */
export type VideoPoint = { part: VideoPart } | { day: number } | { line: LineId };

/** A chapter of a video on YouTube: its title, and the point it starts at. */
export type VideoChapter = { title: string } & VideoPoint;

/**
 * The words a video is published with on YouTube: its titles, the first its own, the others tested against it;
 * its description, paragraph by paragraph, each line of one after a line break, with its chapters where it lists
 * them; and its tags.
 */
export type YoutubeWords = {
  titles: string[];
  description: (string | { chapters: VideoChapter[] })[];
  tags: string[];
};

/**
 * A video of a city's, as everything past the parser reads its project (`readVideos`): its id, its project's
 * file's name, which its address names it by; the plan it plays after its history, `null` for none; what it says
 * over the plan as it plays and over the plan's end card, sentence by sentence, none where it says nothing; the
 * words over its thumbnail; and its YouTube page's, `null` for none.
 */
export type CityVideo = {
  id: string;
  plan: PlanId | null;
  narration: string[];
  closing: string[];
  thumbnail: ThumbnailWords;
  youtube: YoutubeWords | null;
};

/**
 * How the videos' voice says the names a city's videos say, shared by them all, by the name as written in their
 * words: in the voice's own phonemes, an English speaker's sounds for the city's own word. A name not here is read
 * as English reads it.
 */
export type Pronunciations = Record<string, string>;

/** A city's videos, in their ids' order, and how the voice says the names they say, which they share. */
export type CityVideos = { videos: CityVideo[]; pronunciations: Pronunciations };
