import { mulberry32 } from '../../shared/math.ts';

/**
 * The machine under the street, as a real simulation: a queue with leases, workers that die, retries,
 * a tray for jobs that always fail, and a ledger that takes every job once.
 * Pure numbers. The picture reads them, it never changes them.
 */
export const WORKERS = 4;
export const LEASE = 3;
export const MAX_ATTEMPTS = 3;
const TICK = 0.05;

/** free = not in use, queued = on the belt, leased = a worker has it, done = in the ledger, tray = given up. */
export type JobState = 'free' | 'queued' | 'leased' | 'done' | 'tray';
export interface Job {
  /** Counts up over all jobs that ever came. */
  id: number;
  state: JobState;
  /** 1 the first time. */
  attempt: number;
  worker: number;
  /** When the lease ends and the job becomes visible again. */
  until: number;
  /** When the state last changed, for the picture. */
  since: number;
  /** Position in the ledger, or in the tray. */
  link: number;
  /** Every worker that touches it dies. One in seventy. */
  poison: boolean;
}
export interface MachineWorker {
  job: number;
  /** Time when the job is finished. */
  ready: number;
  /** Above the clock while the worker is dark. */
  downUntil: number;
  /** When it last crashed, for the blinking lamp. */
  crashedAt: number;
}

export class Machine {
  readonly jobs: readonly Job[];
  readonly workers: readonly MachineWorker[];
  /** Slots of queued jobs, first in line at index 0. */
  readonly queue: Int16Array;
  queued = 0;
  /** Links in the ledger so far. */
  ledger = 0;
  tray = 0;
  created = 0;
  crashes = 0;
  retries = 0;
  time = 0;
  /** Called when a job reaches the ledger or the tray. For the tests. */
  onEnd: ((job: Readonly<Job>) => void) | null = null;
  private readonly random: () => number;
  private readonly belt: number;
  private nextJob = 0;
  private nextCrash: number;
  private rest = 0;

  /** size = jobs drawn at the same time, belt = how many may wait. */
  constructor(size: number, seed = 5) {
    this.random = mulberry32(seed);
    this.jobs = Array.from({ length: size }, () => ({
      id: -1,
      state: 'free' as JobState,
      attempt: 0,
      worker: -1,
      until: 0,
      since: 0,
      link: -1,
      poison: false,
    }));
    this.workers = Array.from({ length: WORKERS }, () => ({ job: -1, ready: 0, downUntil: 0, crashedAt: -100 }));
    this.queue = new Int16Array(size);
    this.belt = Math.max(4, Math.min(12, size - WORKERS - 4));
    this.nextCrash = 5;
  }

  step(dt: number): void {
    this.rest += dt;
    while (this.rest >= TICK - 1e-9) {
      this.rest -= TICK;
      this.time += TICK;
      this.tick();
    }
  }

  /** The belt never overflows: one place is always kept for a job that comes back. */
  get beltSize(): number {
    return this.belt;
  }

  private push(slot: number, front: boolean): void {
    if (front) {
      this.queue.copyWithin(1, 0, this.queued);
      this.queue[0] = slot;
    } else this.queue[this.queued] = slot;
    this.queued++;
  }

  private tick(): void {
    const now = this.time;
    // New work arrives, but only while there is room for everything that might come back
    if (now >= this.nextJob && this.queued < this.belt - WORKERS) {
      const slot = this.freeSlot();
      if (slot >= 0) {
        const job = this.jobs[slot] as Job;
        job.id = this.created++;
        job.state = 'queued';
        job.attempt = 1;
        job.worker = -1;
        job.since = now;
        job.link = -1;
        job.poison = this.random() < 1 / 70;
        this.push(slot, false);
      }
      this.nextJob = now + 0.34 + this.random() * 0.3;
    }
    // Leases that ran out: the job is visible again, whoever had it
    for (let i = 0; i < this.jobs.length; i++) {
      const job = this.jobs[i] as Job;
      if (job.state !== 'leased' || now < job.until) continue;
      const owner = this.workers[job.worker] as MachineWorker;
      if (owner.job === i) owner.job = -1;
      job.worker = -1;
      job.since = now;
      if (job.attempt >= MAX_ATTEMPTS) {
        job.state = 'tray';
        job.link = this.tray++;
        this.onEnd?.(job);
      } else {
        job.attempt++;
        job.state = 'queued';
        this.retries++;
        this.push(i, true);
      }
    }
    for (let w = 0; w < WORKERS; w++) {
      const worker = this.workers[w] as MachineWorker;
      if (now < worker.downUntil) continue;
      if (worker.job >= 0) {
        const job = this.jobs[worker.job] as Job;
        if (job.poison && now - job.since > 1.1) this.crash(w);
        else if (now >= worker.ready) {
          job.state = 'done';
          job.link = this.ledger++;
          job.worker = -1;
          job.since = now;
          worker.job = -1;
          this.onEnd?.(job);
        }
        continue;
      }
      if (this.queued === 0) continue;
      const slot = this.queue[0] as number;
      const job = this.jobs[slot] as Job;
      // Give the job time to arrive on the belt before somebody takes it
      if (now - job.since < 0.5) continue;
      this.queue.copyWithin(0, 1, this.queued);
      this.queued--;
      job.state = 'leased';
      job.worker = w;
      job.since = now;
      job.until = now + LEASE;
      worker.job = slot;
      worker.ready = now + 1.6 + this.random() * 1.0;
    }
    // One at a time, or the street would worry
    if (now >= this.nextCrash && !this.anyDown()) {
      const from = Math.floor(this.random() * WORKERS);
      for (let k = 0; k < WORKERS; k++) {
        const w = (from + k) % WORKERS;
        const worker = this.workers[w] as MachineWorker;
        if (worker.job < 0 || now < worker.downUntil || now - (this.jobs[worker.job] as Job).since < 0.7) continue;
        this.crash(w);
        this.nextCrash = now + 6 + this.random() * 6;
        break;
      }
    }
  }

  private anyDown(): boolean {
    for (const w of this.workers) if (this.time < w.downUntil) return true;
    return false;
  }

  /** The worker goes dark. It tells nobody. Only the lease knows. */
  private crash(w: number): void {
    const worker = this.workers[w] as MachineWorker;
    worker.crashedAt = this.time;
    worker.downUntil = this.time + 4 + this.random() * 2;
    worker.job = -1;
    this.crashes++;
  }

  /** The oldest finished job makes room when nothing else is free. */
  private freeSlot(): number {
    let oldest = -1;
    for (let i = 0; i < this.jobs.length; i++) {
      const job = this.jobs[i] as Job;
      if (job.state === 'free') return i;
      if (
        (job.state === 'done' || job.state === 'tray') &&
        this.time - job.since > 4 &&
        (oldest < 0 || job.since < (this.jobs[oldest] as Job).since)
      )
        oldest = i;
    }
    return oldest;
  }
}
