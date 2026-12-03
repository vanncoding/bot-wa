export class JobQueue {
  constructor({ max = 15, perUser = 3 } = {}) {
    this.max = max;
    this.perUser = perUser;
    this.jobs = [];
    this.running = null;
    this.counts = new Map();
  }

  get length() {
    return this.jobs.length + (this.running ? 1 : 0);
  }

  add(key, run) {
    if (this.length >= this.max) return { ok: false, reason: "full" };
    if ((this.counts.get(key) || 0) >= this.perUser) {
      return { ok: false, reason: "user" };
    }
    const position = this.length;
    this.counts.set(key, (this.counts.get(key) || 0) + 1);
    this.jobs.push({ key, run });
    this.drain();
    return { ok: true, position };
  }

  async drain() {
    if (this.running) return;
    while (this.jobs.length) {
      const job = this.jobs.shift();
      this.running = job;
      try {
        await job.run();
      } catch (err) {
        console.error("[queue]", err);
      }
      this.counts.set(job.key, Math.max(0, (this.counts.get(job.key) || 1) - 1));
      this.running = null;
    }
  }
}
