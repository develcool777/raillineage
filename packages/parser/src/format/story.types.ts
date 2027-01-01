/** A chapter of a city's story. */
export type StorySection = {
  /** Its own in the story, as a link to it says: "flood". */
  id: string;
  /** Its name in a list of what the page holds: "The 2002 flood". */
  label: string;
  /** Its heading. */
  title: string;
  /** Its text, in plain paragraphs. */
  paragraphs: string[];
  /** How what it says was counted, where a reader should know. */
  note?: string;
};

/** A question people ask of a city's network, and its answer. */
export type StoryQuestion = { question: string; answer: string };

/** Where a story's facts come from. */
export type StorySource = { title: string; url: string };

/**
 * A city's story: why its network is as it is, written by hand for its overview. Kept beside its
 * dataset, `<city>.story.json`, where a city has one.
 */
export type CityStory = {
  /** Its chapters, in the order they are read. */
  sections: StorySection[];
  questions: StoryQuestion[];
  sources: StorySource[];
};
