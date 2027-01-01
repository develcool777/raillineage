import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test } from 'vitest';
import { RecordingJobs } from '../../../src/jobs/jobs.service.ts';
import { argsOf, requestOf } from '../../../src/jobs/jobs.utils.ts';
import { recorderAnswerOf, voiceAnswerOf } from '../../../src/requests/requests.utils.ts';
import { Voice } from '../../../src/voice/voice.service.ts';

/** Where the recorder is answered, in a test. */
const RECORD_ROUTE = '/record';

/** Where the voice is answered, in a test. */
const VOICE_ROUTE = '/voice';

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

  describe('voiceAnswerOf', () => {
    test('answers how long each sentence takes to say, and refuses sentences not so, another method and a voice that cannot say them, saying why', async () => {
      /**
       * The answer of a voice whose model says each sentence in a tenth of a second at 24 kHz, or fails.
       *
       * @param request - The request.
       * @param fails - Whether the model fails.
       * @returns What it says.
       */
      const answered = async (request: Request, fails = false): Promise<{ status: number; body: unknown }> => {
        const speaker = () => (fails ? Promise.reject(new Error('no model')) : Promise.resolve({ samples: new Float32Array(2400), sampleRate: 24_000 }));
        return said(await voiceAnswerOf(new Voice({ speaker, folder: folderApart() }), request, VOICE_ROUTE));
      };
      const asked = { sentences: ['Red runs on.'] };
      await expect(answered(requestTo(VOICE_ROUTE, 'POST', asked))).resolves.toEqual({ status: 200, body: { seconds: { 'Red runs on.': 0.1 } } });
      await expect(answered(requestTo(VOICE_ROUTE, 'POST', { sentences: [''] }))).resolves.toEqual({ status: 400, body: { error: expect.any(String) } });
      await expect(answered(requestTo(VOICE_ROUTE))).resolves.toEqual({ status: 405, body: { error: 'POST' } });
      await expect(answered(requestTo(`${VOICE_ROUTE}/other`, 'POST', asked))).resolves.toEqual({ status: 404, body: { error: 'nothing here' } });
      await expect(answered(requestTo(VOICE_ROUTE, 'POST', asked), true)).resolves.toEqual({
        status: 500,
        body: { error: 'the voice could not say it: no model' },
      });
    });
  });
});
