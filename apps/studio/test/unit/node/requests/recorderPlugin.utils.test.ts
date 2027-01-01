import { readVideos, storedCity } from '@raillineage/parser/stored.utils';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type Plugin } from 'vite';
import { describe, expect, onTestFinished, test } from 'vitest';
import { RecordingJobs } from '~/node/jobs/jobs.service';
import { argsOf, requestOf } from '~/node/jobs/jobs.utils';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';
import { recorderPlugin } from '~/node/requests/recorderPlugin.utils';
import { Voice } from '~/node/voice/voice.service';

/** Where the pages ask for the recorder, the voice and a city's videos, in a test. */
const ROUTES = { record: '/_video/record', voice: '/_video/voice', projects: '/_video/projects' };

/** A stand-in for the recorder's command: it keeps the arguments it was given, and ends. */
const STAND_IN = "import { writeFileSync } from 'node:fs'; writeFileSync(new URL('./args.json', import.meta.url), JSON.stringify(process.argv.slice(2)));";

/** A video asked for as the setup page asks: a Short of a city, quickly. */
const ASKED = { city: 'kyiv', query: 'view=2d', fps: 30, width: 540, height: 960, scale: 1, seconds: 60, rehearse: false, name: 'kyiv-short-2d.mp4' };

/** What the rest of the server answers, to every path the plugin leaves to it. */
const SERVERS_OWN = 'the server’s own';

/** The rest of the dev server, after the plugin: an app's own pages, at every path. */
const THE_SERVER: Plugin = {
  name: 'the-server',
  configureServer: server => {
    server.middlewares.use((_request, response) => response.end(SERVERS_OWN));
  },
};

/**
 * A Vite dev server with the plugin and the rest of the server after it, listening where the system finds
 * room, over a folder of the test's own, with its recordings' stand-in command and a voice whose model says
 * each sentence in a tenth of a second.
 *
 * @returns Where it is served, and the folder.
 */
const servedApart = async (): Promise<{ origin: string; folder: string }> => {
  const folder = mkdtempSync(join(tmpdir(), 'recorder-plugin-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  const command = join(folder, 'recorder.mjs');
  writeFileSync(command, STAND_IN);
  const jobs = new RecordingJobs({ command, statusFile: join(folder, 'recording.json'), logFile: join(folder, 'recording.log'), videosFolder: folder });
  const voice = new Voice({ speaker: () => Promise.resolve({ samples: new Float32Array(2400), sampleRate: 24_000 }), folder });
  const vite = await createServer({
    configFile: false,
    root: folder,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, watch: null },
    plugins: [recorderPlugin(ROUTES, { jobs, voice }), THE_SERVER],
  });
  onTestFinished(() => vite.close());
  const server = createHttpServer(vite.middlewares);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('the server listens on no port');
  return { origin: `http://127.0.0.1:${address.port}`, folder };
};

/**
 * What an answer says as JSON, and its status.
 *
 * @param response - The answer.
 * @returns Its status and its body.
 */
const said = async (response: Response): Promise<{ status: number; body: unknown }> => ({ status: response.status, body: await response.json() });

describe('RecorderPluginUtils', () => {
  test('answers the recorder at its route and the paths under it, a video asked for recorded from the server the request was sent to', async () => {
    const { origin, folder } = await servedApart();
    await expect(said(await fetch(`${origin}${ROUTES.record}`))).resolves.toEqual({ status: 200, body: { status: null } });
    await expect(said(await fetch(`${origin}${ROUTES.record}/other`))).resolves.toEqual({ status: 404, body: { error: 'nothing here' } });
    const started = await fetch(`${origin}${ROUTES.record}`, { method: 'POST', body: JSON.stringify(ASKED) });
    await expect(said(started)).resolves.toMatchObject({ status: 200, body: { status: { city: 'kyiv' } } });
    await expect.poll(() => existsSync(join(folder, 'args.json'))).toBe(true);
    expect(JSON.parse(readFileSync(join(folder, 'args.json'), 'utf8'))).toEqual(
      argsOf(requestOf(ASKED), origin, { out: join(folder, ASKED.name), status: join(folder, 'recording.json') }),
    );
  });

  test('answers the voice at its route, and leaves every other path to the server', async () => {
    const { origin } = await servedApart();
    const answer = await fetch(`${origin}${ROUTES.voice}`, { method: 'POST', body: JSON.stringify({ sentence: 'Red runs on.' }) });
    // A tenth of a second said, at the soundtrack's rate.
    expect(new Float32Array(await answer.arrayBuffer())).toHaveLength(SAMPLE_RATE / 10);
    const elsewhere = await fetch(`${origin}/_video/recordings`);
    await expect(elsewhere.text()).resolves.toBe(SERVERS_OWN);
  });

  test("answers a city's videos at their route, read from the data as the parser reads them", async () => {
    const { origin } = await servedApart();
    await expect(said(await fetch(`${origin}${ROUTES.projects}/warsaw`))).resolves.toEqual({ status: 200, body: readVideos(storedCity('warsaw')) });
    const refused = await fetch(`${origin}${ROUTES.projects}/nowhere`);
    await expect(refused.text()).resolves.toBe('no city nowhere');
    expect(refused.status).toBe(404);
  });
});
