import { DurableObject } from 'cloudflare:workers';
import { LIE_IDS } from '../src/shared/ids.ts';
import { allow, apply, newVisitor, RULES, readMessage, snapshot, type Visitor } from './room.ts';

export interface Stats {
  visits: number;
  room: number;
  found: Record<string, number>;
}

/** One street for everybody. A thin shell: all rules are in room.ts. It stores counters, and nothing about anyone. */
export class Town extends DurableObject {
  private timer: ReturnType<typeof setInterval> | null = null;
  private dirty = false;
  private lastMove = 0;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, n INTEGER NOT NULL)');
  }

  override async fetch(): Promise<Response> {
    if (this.ctx.getWebSockets().length >= RULES.visitors) return new Response('The street is full', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    // A random number, forgotten when the visitor leaves.
    const me = newVisitor(crypto.getRandomValues(new Uint32Array(1))[0] as number, Date.now());
    server.serializeAttachment(me);
    server.send(JSON.stringify(['w', me.id]));
    const others = snapshot(this.everyone(), me.id);
    if (others) server.send(others);
    this.count('visits');
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): void {
    const me = ws.deserializeAttachment() as Visitor;
    const now = Date.now();
    if (allow(me, now)) {
      const message = readMessage(raw);
      if (message) {
        const { moved, counter } = apply(me, message);
        if (counter) this.count(counter);
        if (moved) this.wake(now);
      }
    } else if (me.ignored > RULES.patience) {
      ws.close(1008, 'Too many messages');
      return;
    }
    ws.serializeAttachment(me);
  }

  override webSocketClose(ws: WebSocket): void {
    this.gone(ws);
  }
  override webSocketError(ws: WebSocket): void {
    this.gone(ws);
  }

  stats(): Stats {
    const rows = this.ctx.storage.sql.exec<{ name: string; n: number }>('SELECT name, n FROM counters').toArray();
    const n = new Map(rows.map((r) => [r.name, r.n]));
    return {
      visits: n.get('visits') ?? 0,
      room: n.get('room') ?? 0,
      found: Object.fromEntries(LIE_IDS.map((id, i) => [id, n.get(`f${i}`) ?? 0])),
    };
  }

  private count(name: string): void {
    this.ctx.storage.sql.exec('INSERT INTO counters VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET n = n + 1', name);
  }

  private everyone(): Visitor[] {
    return this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment() as Visitor);
  }

  private gone(ws: WebSocket): void {
    const me = ws.deserializeAttachment() as Visitor | null;
    if (!me) return;
    this.send((v) => (v.id === me.id ? null : JSON.stringify(['l', me.id])));
  }

  private send(text: (reader: Visitor) => string | null): void {
    for (const ws of this.ctx.getWebSockets()) {
      const t = text(ws.deserializeAttachment() as Visitor);
      if (!t) continue;
      try {
        ws.send(t);
      } catch {
        // Already closing. Its own close event follows.
      }
    }
  }

  /** Movement starts the timer, five quiet seconds stop it. Then the object may sleep. */
  private wake(now: number): void {
    this.dirty = true;
    this.lastMove = now;
    this.timer ??= setInterval(() => this.tick(), RULES.tickMs);
  }

  private tick(): void {
    if (this.dirty) {
      this.dirty = false;
      const all = this.everyone();
      if (all.length > 1) this.send((v) => snapshot(all, v.id));
    }
    if (Date.now() - this.lastMove < RULES.sleepMs || this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }
}
