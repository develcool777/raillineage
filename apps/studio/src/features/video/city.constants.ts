/**
 * Where the video's pages ask the studio's dev server for a city's videos (`GET`, then `/<city>`, answered with
 * its videos' projects and their pronunciations, as JSON; a refusal as its reason, in words), which the studio's
 * Node side's `recorderPlugin` answers there (`vite.config.ts`, `projectsAnswerOf`): it reads each project from
 * the data through the parser, checked against the city's network, as it is asked.
 */
export const PROJECTS_ROUTE = '/_video/projects';
