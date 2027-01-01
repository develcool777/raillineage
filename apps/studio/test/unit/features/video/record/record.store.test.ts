import type { RecorderState, RecordingRequest } from '@raillineage/video/jobs.types';
import type { RecordingStatus } from '@raillineage/video/recorder.types';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test } from 'vitest';
import type { ServedAnswer } from '@test/support/server.utils';
import { serveRoutes } from '@test/support/server.utils';
import { RECORD_ROUTE } from '~/features/video/record/record.constants';
import { useRecordStore } from '~/features/video/record/record.store';

/** A recording under way, as the dev server says it. */
const RECORDING: RecordingStatus = { pid: 42, city: 'kyiv', out: '/videos/kyiv.mp4', phase: 'recording', seconds: 12, limit: 900, error: null };

/** What the page asks to record. */
const SETTINGS: RecordingRequest = { city: 'kyiv', query: '', fps: 60, width: 1920, height: 1080, scale: 2, seconds: 900, rehearse: true, name: 'kyiv.mp4' };

/**
 * The store, with a stand-in for the dev server that answers each request to the recorder as told, and keeps what it was asked.
 *
 * @param answer - What it answers: a state, or what it says went wrong, with its status.
 * @returns The store, and the requests made.
 */
const storeAnswering = (answer: ServedAnswer & { body: RecorderState | { error: string } }) => {
  setActivePinia(createPinia());
  const asked = serveRoutes({ [RECORD_ROUTE]: () => answer });
  return { store: useRecordStore(), asked };
};

describe('RecordStore', () => {
  test('keeps what the recorder says, and whether a video is being recorded', async () => {
    const { store, asked } = storeAnswering({ body: { status: RECORDING } });
    expect(store.recording).toBe(false);
    await store.REFRESH();
    expect(asked).toEqual([{ route: RECORD_ROUTE, request: { method: 'GET' } }]);
    expect(store.recorder.status).toEqual(RECORDING);
    expect(store.recording).toBe(true);
    expect(store.error).toBeNull();
  });

  test('asks it to record a video, and to stop it', async () => {
    const { store, asked } = storeAnswering({ body: { status: RECORDING } });
    await store.START(SETTINGS);
    await store.CANCEL();
    expect(asked).toEqual([
      { route: RECORD_ROUTE, request: { method: 'POST', body: SETTINGS } },
      { route: RECORD_ROUTE, request: { method: 'DELETE' } },
    ]);
  });

  test('says why the recorder did not answer, keeping what it last said', async () => {
    const { store } = storeAnswering({ status: 400, body: { error: 'a video is being recorded: cancel it first' } });
    store.HEAR({ state: { status: RECORDING } });
    await store.START(SETTINGS);
    expect(store.error).toBe('a video is being recorded: cancel it first');
    expect(store.recorder.status).toEqual(RECORDING);
    store.HEAR({ state: { status: null } });
    expect(store.error).toBeNull();
  });
});
