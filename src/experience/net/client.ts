import { Feed, Voice } from './feed.ts';

const FIRST = 2000;
const TRIES = 5;

/** The line to the live street. The town is complete without it: five tries, then it is quiet. */
export class Client {
  readonly feed = new Feed();
  private readonly voice = new Voice();
  private socket: WebSocket | null = null;
  private failed = 0;
  private started = false;
  /** Finds and the room, kept until there is a line. */
  private readonly waiting: string[] = [];

  start(): void {
    if (this.started) return;
    this.started = true;
    setTimeout(() => this.connect(), FIRST);
  }

  /** Something that counts once per visit. */
  tell(message: string | null): void {
    if (!message) return;
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(message);
    else if (this.failed < TRIES) this.waiting.push(message);
  }

  update(dt: number, x: number, z: number, yaw: number, raised: boolean): void {
    this.feed.update(dt, performance.now() / 1000);
    const s = this.socket;
    // Never let messages pile up on a slow line.
    if (s?.readyState !== WebSocket.OPEN || s.bufferedAmount > 1024) return;
    const text = this.voice.say(dt, x, z, yaw, raised);
    if (text) s.send(text);
  }

  private connect(): void {
    const { protocol, host } = location;
    let socket: WebSocket;
    try {
      socket = new WebSocket(`${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/town`);
    } catch {
      return;
    }
    socket.onopen = () => {
      this.socket = socket;
      this.voice.forget();
      for (const m of this.waiting.splice(0)) socket.send(m);
    };
    socket.onmessage = (e) => this.feed.hear(e.data, performance.now() / 1000);
    socket.onclose = () => {
      this.socket = null;
      this.feed.lose();
      this.failed++;
      if (this.failed < TRIES) setTimeout(() => this.connect(), 1000 * 2 ** this.failed);
    };
  }
}
