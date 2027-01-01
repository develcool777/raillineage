import { readVideos, storedCity } from '@raillineage/parser/stored.utils';
import { cityApart } from '@raillineage/parser/testing/folders';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, onTestFinished, test } from 'vitest';
import { RecordingJobs } from '~/node/jobs/jobs.service';
import { argsOf, requestOf } from '~/node/jobs/jobs.utils';
import { projectsAnswerOf, recorderAnswerOf, voiceAnswerOf } from '~/node/requests/requests.utils';
import { Voice } from '~/node/voice/voice.service';

/** Where the recorder is answered, in a test. */
const RECORD_ROUTE = '/record';

/** Where the voice is answered, in a test. */
const VOICE_ROUTE = '/voice';

/** Where a city's videos are answered, in a test. */
const PROJECTS_ROUTE = '/projects';

/** A stand-in for the recorder's command: it keeps the arguments it was given, and ends. */
const STAND_IN = "import { writeFileSync } from 'node:fs'; writeFileSync(new URL('./args.json', import.meta.url), JSON.stringify(process.argv.slice(2)));";

/**
 * A folder of its own for a test, gone after it.
 *
 * @returns Its path.
 */
const folderApart = (): string => {
  const folder = mkdtempSync(join(tmpdir(), 'requests-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};

/**
 * A request to the dev server, as a browser sends it.
 *
 * @param path - Its path.
 * @param method - Its method.
 * @param body - What it sends, as JSON, if anything.
 * @returns The request.
 */
const requestTo = (path: string, method = 'GET', body?: unknown): Request =>
  new Request(`http://localhost${path}`, body === undefined ? { method } : { method, body: JSON.stringify(body) });

/**
 * What an answer says, and its status.
 *
 * @param response - The answer.
 * @returns Its status and its body.
 */
const said = async (response: Response): Promise<{ status: number; body: unknown }> => ({ status: response.status, body: await response.json() });

/**
 * What an answer says in words, and its status.
 *
 * @param response - The answer.
 * @returns Its status, its type and its words.
 */
const saidInWords = async (response: Response): Promise<{ status: number; type: string | null; words: string }> => ({
  status: response.status,
  type: response.headers.get('content-type'),
  words: await response.text(),
});

describe('RequestsUtils', () => {
  describe('recorderAnswerOf', () => {
    test('answers how the recording goes, and refuses a video it cannot record, a path under its route and a method it has none for, saying why', async () => {
      const folder = folderApart();
      const jobs = new RecordingJobs({ statusFile: join(folder, 'recording.json'), logFile: join(folder, 'recording.log'), videosFolder: folder });
      /**
       * The recorder's answer to a request.
       *
       * @param request - The request.
       * @returns What it says.
       */
      const answered = async (request: Request): Promise<{ status: number; body: unknown }> => said(await recorderAnswerOf(jobs, request, RECORD_ROUTE));
      await expect(answered(requestTo(RECORD_ROUTE))).resolves.toEqual({ status: 200, body: { status: null } });
      await expect(answered(requestTo(`${RECORD_ROUTE}/`, 'DELETE'))).resolves.toEqual({ status: 200, body: { status: null } });
      await expect(answered(requestTo(RECORD_ROUTE, 'POST', {}))).resolves.toEqual({ status: 400, body: { error: expect.any(String) } });
      await expect(answered(requestTo(RECORD_ROUTE, 'POST'))).resolves.toEqual({ status: 400, body: { error: expect.any(String) } });
      await expect(answered(requestTo(`${RECORD_ROUTE}/other`))).resolves.toEqual({ status: 404, body: { error: 'nothing here' } });
      await expect(answered(requestTo(RECORD_ROUTE, 'PUT'))).resolves.toEqual({ status: 405, body: { error: 'GET, POST or DELETE' } });
    });

    test('records a video asked for, its page served where the request was sent', async () => {
      const folder = folderApart();
      const command = join(folder, 'recorder.mjs');
      writeFileSync(command, STAND_IN);
      const jobs = new RecordingJobs({ command, statusFile: join(folder, 'recording.json'), logFile: join(folder, 'recording.log'), videosFolder: folder });
      const asked = { city: 'kyiv', query: '', fps: 30, width: 540, height: 960, scale: 1, seconds: 60, rehearse: false, name: 'kyiv.mp4' };
      const request = new Request(`http://127.0.0.1:5300${RECORD_ROUTE}`, { method: 'POST', body: JSON.stringify(asked) });
      await expect(said(await recorderAnswerOf(jobs, request, RECORD_ROUTE))).resolves.toMatchObject({ status: 200, body: { status: { city: 'kyiv' } } });
      await expect.poll(() => existsSync(join(folder, 'args.json'))).toBe(true);
      expect(JSON.parse(readFileSync(join(folder, 'args.json'), 'utf8'))).toEqual(
        argsOf(requestOf(asked), 'http://127.0.0.1:5300', { out: join(folder, 'kyiv.mp4'), status: join(folder, 'recording.json') }),
      );
    });
  });

  describe('projectsAnswerOf', () => {
    test("answers a city's videos as the parser reads them from the data, each project checked against its network", async () => {
      const answered = projectsAnswerOf(requestTo(`${PROJECTS_ROUTE}/warsaw`), PROJECTS_ROUTE);
      await expect(said(answered)).resolves.toEqual({ status: 200, body: readVideos(storedCity('warsaw')) });
    });

    test('reads a project as it is when asked, and refuses one the parser refuses, a city not kept, a path naming none and a method it has none for, saying why in words', async () => {
      const city = cityApart('kyiv');
      const videos = folderApart();
      const project = join(videos, 'kyiv', 'kyiv-2070.json');
      mkdirSync(dirname(project), { recursive: true });
      writeFileSync(project, JSON.stringify({ plan: 'kyiv-2070' }));
      const answered = (path: string, method = 'GET') => projectsAnswerOf(requestTo(path, method), PROJECTS_ROUTE, { cities: city.root, videos });
      await expect(said(answered(`${PROJECTS_ROUTE}/kyiv`))).resolves.toMatchObject({
        status: 200,
        body: { videos: [{ id: 'kyiv-2070', plan: 'kyiv-2070' }] },
      });
      writeFileSync(project, JSON.stringify({ plan: 'elsewhere' }));
      await expect(saidInWords(answered(`${PROJECTS_ROUTE}/kyiv`))).resolves.toEqual({
        status: 500,
        type: 'text/plain; charset=utf-8',
        words: expect.stringMatching(/^kyiv\/kyiv-2070\.json: .*plan elsewhere: the city has no such plan/s),
      });
      await expect(saidInWords(answered(`${PROJECTS_ROUTE}/lisbon`))).resolves.toMatchObject({ status: 404, words: 'no city lisbon' });
      const nowhere = [PROJECTS_ROUTE, `${PROJECTS_ROUTE}/`, `${PROJECTS_ROUTE}/kyiv/more`, `${PROJECTS_ROUTE}kyiv`].map(path => saidInWords(answered(path)));
      await expect(Promise.all(nowhere)).resolves.toEqual(
        Array.from({ length: 4 }, () => expect.objectContaining({ status: 404, words: 'nothing here: ask for a city, by its id' })),
      );
      await expect(saidInWords(answered(`${PROJECTS_ROUTE}/kyiv`, 'POST'))).resolves.toMatchObject({ status: 405, words: 'GET' });
    });
  });

  describe('voiceAnswerOf', () => {
    /**
     * A voice whose model says each sentence in a tenth of a second at 24 kHz, rising through it, or fails.
     *
     * @param fails - Whether the model fails.
     * @returns The voice.
     */
    const voiceApart = (fails = false): Voice => {
      const samples = Float32Array.from({ length: 2400 }, (_, index) => index / 4800);
      return new Voice({
        speaker: () => (fails ? Promise.reject(new Error('no model')) : Promise.resolve({ samples, sampleRate: 24_000 })),
        folder: folderApart(),
      });
    };

    test("answers a sentence said, its samples as the voice keeps them, at the soundtrack's rate", async () => {
      const voice = voiceApart();
      const answer = await voiceAnswerOf(voice, requestTo(VOICE_ROUTE, 'POST', { sentence: 'Red runs on.' }), VOICE_ROUTE);
      expect([answer.status, answer.headers.get('content-type')]).toEqual([200, 'application/octet-stream']);
      expect(new Float32Array(await answer.arrayBuffer())).toEqual(await voice.clipOf('Red runs on.'));
    });

    test('refuses a sentence not so, another method, a path under its route and a voice that cannot say it, saying why', async () => {
      /**
       * The voice's answer to a request.
       *
       * @param request - The request.
       * @param fails - Whether its model fails.
       * @returns What it says.
       */
      const answered = async (request: Request, fails = false): Promise<{ status: number; body: unknown }> =>
        said(await voiceAnswerOf(voiceApart(fails), request, VOICE_ROUTE));
      const asked = { sentence: 'Red runs on.' };
      await expect(answered(requestTo(VOICE_ROUTE, 'POST', { sentence: '' }))).resolves.toEqual({ status: 400, body: { error: expect.any(String) } });
      await expect(answered(requestTo(VOICE_ROUTE, 'POST', { sentences: ['Red runs on.'] }))).resolves.toEqual({
        status: 400,
        body: { error: expect.any(String) },
      });
      await expect(answered(requestTo(VOICE_ROUTE))).resolves.toEqual({ status: 405, body: { error: 'POST' } });
      await expect(answered(requestTo(`${VOICE_ROUTE}/other`, 'POST', asked))).resolves.toEqual({ status: 404, body: { error: 'nothing here' } });
      await expect(answered(requestTo(VOICE_ROUTE, 'POST', asked), true)).resolves.toEqual({
        status: 500,
        body: { error: 'the voice could not say it: no model' },
      });
    });
  });
});
