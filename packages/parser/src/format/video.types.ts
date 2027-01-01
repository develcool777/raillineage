import type { PlanId } from './network.types';

/**
 * The words over a video's thumbnail, top to bottom, each `null` where its project gives none: what the network is
 * (the network's own name, in capitals, where none is given), the year in big yellow (the year in its plan's name,
 * or the year the network opened, where none is given), and a short hook (none where none is given).
 */
export type ThumbnailWords = { title: string | null; year: string | null; hook: string | null };

/**
 * A video of a city's, as everything past the parser reads its project (`readVideos`): its id, its project's
 * file's name, which its address names it by; the plan it plays after its history, `null` for none; what it says
 * over the plan as it plays and over the plan's end card, sentence by sentence, none where it says nothing; and the
 * words over its thumbnail.
 */
export type CityVideo = {
  id: string;
  plan: PlanId | null;
  narration: string[];
  closing: string[];
  thumbnail: ThumbnailWords;
};

/**
 * How the videos' voice says the names a city's videos say, shared by them all, by the name as written in their
 * words: in the voice's own phonemes, an English speaker's sounds for the city's own word. A name not here is read
 * as English reads it.
 */
export type Pronunciations = Record<string, string>;

/** A city's videos, in their ids' order, and how the voice says the names they say, which they share. */
export type CityVideos = { videos: CityVideo[]; pronunciations: Pronunciations };
