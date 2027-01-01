/**
 * A video of a city's, as its project is written by hand (`data/videos/<city>/<video>.json`, its file's name its
 * id): the plan it plays after its history, what it says over the plan and over the plan's end card, and the words
 * over its thumbnail. What it leaves out it has none of: a video of the history alone plays no plan and says
 * nothing, and a thumbnail's words left out are the city's own (`ThumbnailWords`).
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
};
