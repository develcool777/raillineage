import type { RecordingJobs } from '../jobs/jobs.service.ts';
import { requestOf } from '../jobs/jobs.utils.ts';

/**
 * An answer, as JSON.
 *
 * @param body - What it says.
 * @param status - Its HTTP status.
 * @returns The answer.
 */
const answer = (body: unknown, status = 200): Response => Response.json(body, { status });

/**
 * Answers a request that cannot be done, saying why.
 *
 * @param status - The HTTP status.
 * @param error - Why.
 * @returns The answer.
 */
const refuse = (status: number, error: string): Response => answer({ error }, status);

/**
 * What an error says.
 *
 * @param error - What was thrown.
 * @returns Its message.
 */
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Whether a request is for a route itself, not for a path under it, which a handler mounted at the
 * route is given too.
 *
 * @param request - The request.
 * @param route - The route.
 * @returns Whether its path is the route's, with or without a slash after it.
 */
const isAt = (request: Request, route: string): boolean => new URL(request.url).pathname.replace(/\/$/u, '') === route;

/**
 * The recorder's answer at its route: `GET` how it goes, `POST` a video to record (`requestOf`), `DELETE`
 * to stop it, each answered with its state (`RecorderState`), or refused saying why.
 *
 * @param jobs - The recordings.
 * @param request - The request, a web one, whichever server it came through.
 * @param route - Where the recorder is answered.
 * @returns The answer.
 */
export const recorderAnswerOf = async (jobs: RecordingJobs, request: Request, route: string): Promise<Response> => {
  if (!isAt(request, route)) return refuse(404, 'nothing here');
  try {
    if (request.method === 'GET') return answer(jobs.state());
    if (request.method === 'POST') return answer(jobs.start(requestOf(await request.json())));
    if (request.method === 'DELETE') return answer(jobs.cancel());
    return refuse(405, 'GET, POST or DELETE');
  } catch (error) {
    return refuse(400, messageOf(error));
  }
};
