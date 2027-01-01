/**
 * What YouTube takes of a video's page (its Data API's `snippet`, its help on chapters and on testing titles): a
 * title of 100 characters at most, a description of 5,000, and tags of 500 in all, a tag over 100 dropped; three
 * titles tested against each other at most; and chapters from three on, the first at the video's start, each 10
 * seconds long at least.
 */
export const YOUTUBE_LIMITS = {
  titleCharacters: 100,
  descriptionCharacters: 5000,
  tagsCharacters: 500,
  tagCharacters: 100,
  titles: 3,
  chapters: 3,
  chapterSeconds: 10,
} as const;

/** What YouTube takes in neither a title nor a description. */
export const YOUTUBE_REFUSED = /[<>]/u;

/** The line over a description's chapters. */
export const CHAPTERS_HEADING = 'Chapters';
