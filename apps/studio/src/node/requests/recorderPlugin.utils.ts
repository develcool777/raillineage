import type { IncomingMessage, ServerResponse } from 'node:http';
import { toNodeHandler } from 'srvx/node';
import type { Plugin } from 'vite';
import type { DataFolders, RecorderRoutes, RecorderServed } from './requests.types.ts';
import { projectsAnswerOf, recorderAnswerOf, voiceAnswerOf } from './requests.utils.ts';

/**
 * Whether a request is for a route or a path under it, as a handler is mounted at its route: the
 * answer at the route says what is not its own.
 *
 * @param url - The request's path and query, as Node has it.
 * @param route - The route.
 * @returns Whether it is.
 */
const isUnder = (url: string, route: string): boolean => {
  const { pathname } = new URL(url, 'http://localhost');
  return pathname === route || pathname.startsWith(`${route}/`);
};

/**
 * The video's pages' recorder, voice and videos on a Vite dev server, the studio's: at `routes.record`, `GET`
 * how it goes, `POST` a video to record, its page served where the request was sent, and `DELETE` to stop it
 * (`recorderAnswerOf`); at `routes.voice`, `POST` a sentence, for it said (`voiceAnswerOf`); at
 * `routes.projects`, `GET` a city's videos, then its id, read from the data through the parser
 * (`projectsAnswerOf`); every other path the server's own. It only carries requests to them, each a web
 * request in and a web response out (srvx's `toNodeHandler`): to `RecordingJobs`, which runs the
 * recordings, each a process of its own, so a restart of the dev server stops none; to `Voice`, which
 * says each sentence once and keeps it, so the recording finds it said; and to the parser, which reads each
 * project as it is asked for.
 *
 * @param routes - Where the pages ask for each.
 * @param served - The recordings and the voice it carries the requests to.
 * @param folders - Where the data is kept, a city's videos read from: the data's own, unless given.
 * @returns The plugin, for the dev server only.
 */
export const recorderPlugin = (routes: RecorderRoutes, { jobs, voice }: RecorderServed, folders: DataFolders = {}): Plugin => ({
  name: 'raillineage-recorder',
  apply: 'serve',
  configureServer: server => {
    const answers = [
      { route: routes.record, answer: toNodeHandler(request => recorderAnswerOf(jobs, request, routes.record)) },
      { route: routes.voice, answer: toNodeHandler(request => voiceAnswerOf(voice, request, routes.voice)) },
      { route: routes.projects, answer: toNodeHandler(request => projectsAnswerOf(request, routes.projects, folders)) },
    ];
    server.middlewares.use((request: IncomingMessage, response: ServerResponse, next: () => void) => {
      const found = answers.find(({ route }) => isUnder(request.url ?? '/', route));
      if (found) void found.answer(request, response);
      else next();
    });
  },
});
