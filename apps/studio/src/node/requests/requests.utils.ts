import type { StoredCity } from '@raillineage/parser/files.types';
import { readVideos, storedCity } from '@raillineage/parser/stored.utils';
import type { RecordingJobs } from '../jobs/jobs.service.ts';
import { requestOf } from '../jobs/jobs.utils.ts';
import type { Voice } from '../voice/voice.service.ts';
import { sentenceOf } from '../voice/voice.utils.ts';
import type { DataFolders } from './requests.types.ts';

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
 * The recorder's answer at its route: `GET` how it goes, `POST` a video to record (`requestOf`), its page
 * served where the request was sent, `DELETE` to stop it, each answered with its state (`RecorderState`),
 * or refused saying why.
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
    if (request.method === 'POST') return answer(jobs.start(requestOf(await request.json()), new URL(request.url).origin));
    if (request.method === 'DELETE') return answer(jobs.cancel());
    return refuse(405, 'GET, POST or DELETE');
  } catch (error) {
    return refuse(400, messageOf(error));
  }
};

/**
 * Answers a request for data that cannot be done, saying why in words, as data is served: the reason as it is,
 * never wrapped.
 *
 * @param status - The HTTP status.
 * @param reason - Why.
 * @returns The answer.
 */
const refuseData = (status: number, reason: string): Response => new Response(reason, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

/**
 * A city's videos' answer at their route: `GET`, then `/<city>`, its videos, each project read from the data
 * through the parser and checked against the city's network, with the pronunciations they share (`readVideos`),
 * as JSON, read as they are asked for, so a project edited is answered as it now is; refused with its reason, in
 * words, for a city not kept, or a file of its the parser refuses.
 *
 * @param request - The request, a web one, whichever server it came through.
 * @param route - Where a city's videos are answered.
 * @param folders - Where the cities and the videos are kept: the data's own, unless given.
 * @returns The answer.
 */
export const projectsAnswerOf = (request: Request, route: string, folders: DataFolders = {}): Response => {
  const path = new URL(request.url).pathname;
  const city = path.startsWith(`${route}/`) ? decodeURIComponent(path.slice(route.length + 1)) : '';
  if (city === '' || city.includes('/')) return refuseData(404, 'nothing here: ask for a city, by its id');
  if (request.method !== 'GET') return refuseData(405, 'GET');
  let kept: StoredCity;
  try {
    kept = storedCity(city, folders.cities);
  } catch (error) {
    return refuseData(404, messageOf(error));
  }
  try {
    return answer(readVideos(kept, folders.videos));
  } catch (error) {
    return refuseData(500, messageOf(error));
  }
};

/**
 * The voice's answer at its route: `POST` a sentence (`{ sentence }`, `sentenceOf`), for it said, as the
 * voice keeps it (`Voice.clipOf`): its samples, mono, -1 to 1, at the soundtrack's rate, as 32-bit floats,
 * said now if it is not kept yet, so its page knows how long it takes and plays it; refused saying why, for
 * a request not so, or a voice that could not say it.
 *
 * @param voice - The videos' voice.
 * @param request - The request, a web one, whichever server it came through.
 * @param route - Where the voice is answered.
 * @returns The answer.
 */
export const voiceAnswerOf = async (voice: Voice, request: Request, route: string): Promise<Response> => {
  if (!isAt(request, route)) return refuse(404, 'nothing here');
  if (request.method !== 'POST') return refuse(405, 'POST');
  let sentence: string;
  try {
    sentence = sentenceOf(await request.json());
  } catch (error) {
    return refuse(400, messageOf(error));
  }
  try {
    const clip = await voice.clipOf(sentence);
    return new Response(clip.buffer, { headers: { 'content-type': 'application/octet-stream' } });
  } catch (error) {
    return refuse(500, `the voice could not say it: ${messageOf(error)}`);
  }
};
