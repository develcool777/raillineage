import { vi } from 'vitest';

/** A request the page sent one of the dev server's routes, as the server reads it: how, and what it sent. */
export type ServedRequest = { method: string; body?: unknown };

/** What the dev server answers a request: a body, sent as JSON, and its status. */
export type ServedAnswer = { status?: number; body: unknown };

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
    const { status = 200, body } = await answer(request);
    return Response.json(body, { status });
  });
  return asked;
};
