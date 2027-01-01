/** A chapter of a video on YouTube, timed: its title, and when it starts, whole seconds into the video, and as its description writes it. */
export type TimedChapter = { title: string; start: number; written: string };

/**
 * A video's page on YouTube, as it is pasted in (`youtubePageOf`): its titles; its description, its chapters
 * written in it at their times; the chapters, timed; its tags, comma after comma, as YouTube takes them typed; and
 * what YouTube would refuse of it or drop, each said.
 */
export type YoutubePage = { titles: string[]; description: string; chapters: TimedChapter[]; tags: string; problems: string[] };
