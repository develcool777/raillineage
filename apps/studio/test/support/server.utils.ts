import { vi } from 'vitest';

/** A request the page sent one of the dev server's routes, as the server reads it: how, and what it sent. */
export type ServedRequest = { method: string; body?: unknown };

/** What the dev server answers a request: a body, sent as JSON, or bytes, sent as they are (a sentence said); and its status. */
export type ServedAnswer = { status?: number } & ({ body: unknown } | { bytes: Uint8Array<ArrayBuffer> });

/**
 * The studio's dev server, stood in for on the browser's `fetch`: each of its routes answered as told, at once or
 * later, and the requests it was sent kept, as the page's (`ofetch`, `fetchCity`) reach it, each by its address
 * written out; any other address fetched as the browser fetches it (a network's outline, by its `data:` address).
 *
 * @param routes - What each route answers a request.
 * @returns The requests sent the routes, in order, each by its route.
 */
export const serveRoutes = (
  routes: Readonly<Record<string, (request: ServedRequest) => ServedAnswer | Promise<ServedAnswer>>>,
): { route: string; request: ServedRequest }[] => {
  const asked: { route: string; request: ServedRequest }[] = [];
  const browser = fetch;
  vi.stubGlobal('fetch', async (route: string, init: RequestInit = {}): Promise<Response> => {
    const answer = routes[route];
    if (!answer) return browser(route, init);
    const request: ServedRequest = { method: init.method ?? 'GET', ...(typeof init.body === 'string' && { body: JSON.parse(init.body) as unknown }) };
    asked.push({ route, request });
    const answered = await answer(request);
    const status = answered.status ?? 200;
    if (!('bytes' in answered)) return Response.json(answered.body, { status });
    return new Response(answered.bytes, { status, headers: { 'content-type': 'application/octet-stream' } });
  });
  return asked;
};
