import { goodOrigin } from './room.ts';
import type { Town } from './town.ts';

export { Town } from './town.ts';

interface Env {
  TOWN: DurableObjectNamespace<Town>;
}

const MINUTE = 'public, max-age=60';

/** /api/town is the live street, /api/stats the counters. Everything else is a static file and never comes here. */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const town = env.TOWN.get(env.TOWN.idFromName('street'));

    if (url.pathname === '/api/town') {
      if (request.headers.get('upgrade') !== 'websocket') return new Response('This is a WebSocket', { status: 426 });
      if (!goodOrigin(request.headers.get('origin'), url.host)) return new Response('Not from here', { status: 403 });
      return town.fetch(request);
    }

    if (url.pathname === '/api/stats' && request.method === 'GET') {
      const key = new Request(`${url.origin}/api/stats`);
      const kept = await caches.default.match(key);
      if (kept) return kept;
      const fresh = Response.json(await town.stats(), { headers: { 'cache-control': MINUTE, 'x-content-type-options': 'nosniff' } });
      ctx.waitUntil(caches.default.put(key, fresh.clone()));
      return fresh;
    }
    return new Response('Not found', { status: 404 });
  },
};
