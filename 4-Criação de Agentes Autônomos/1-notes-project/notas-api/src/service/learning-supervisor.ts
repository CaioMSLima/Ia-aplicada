import type { MemoryStore } from "../memory-store.js";
import { LearningReflector } from "./learning-reflector.js";

export interface LearningSupervisorOptions { capacity?: number; timeoutMs?: number }
interface Job { userId: string; message: string; generation: number }

export class LearningSupervisor {
  private readonly queue: Job[] = [];
  private readonly generations = new Map<string, number>();
  private readonly pending = new Set<Promise<void>>();
  private running = false;
  private closed = false;
  private active?: AbortController;
  private readonly capacity: number;
  private readonly timeoutMs: number;
  constructor(private readonly reflector: LearningReflector, private readonly memories: MemoryStore,
    options: LearningSupervisorOptions = {}) {
    this.capacity = options.capacity ?? 32; this.timeoutMs = options.timeoutMs ?? 30_000;
  }
  schedule(input: { userId: string; message: string }): boolean {
    if (this.closed || this.queue.length + (this.running ? 1 : 0) >= this.capacity) return false;
    this.queue.push({ ...input, generation: this.generations.get(input.userId) ?? 0 });
    this.pump(); return true;
  }
  invalidate(userId: string): void { this.generations.set(userId, (this.generations.get(userId) ?? 0) + 1); }
  private pump(): void {
    if (this.running || this.closed) return;
    const job = this.queue.shift(); if (!job) return;
    this.running = true;
    const promise = this.run(job).catch(() => {}).finally(() => {
      this.running = false; this.active = undefined; this.pending.delete(promise); this.pump();
    });
    this.pending.add(promise);
  }
  private async run(job: Job): Promise<void> {
    const controller = new AbortController(); this.active = controller;
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const learned = await this.reflector.extract(job.message, controller.signal);
      if (!learned.hasLearning || this.closed || job.generation !== (this.generations.get(job.userId) ?? 0)) return;
      const current = this.memories.list(job.userId);
      if (current.length < 10) { await this.memories.remember(job.userId, learned.fact, { signal: controller.signal }); return; }
      const merged = await this.reflector.consolidate(current, learned.fact, controller.signal);
      if (!merged.canMerge || this.closed || job.generation !== (this.generations.get(job.userId) ?? 0)) return;
      await this.memories.consolidate(job.userId, merged.sourceIds, merged.summary, { signal: controller.signal });
    } finally { clearTimeout(timer); }
  }
  async drain(): Promise<void> {
    while (this.queue.length || this.pending.size) await Promise.allSettled([...this.pending]);
  }
  async close(): Promise<void> {
    if (this.closed) return; this.closed = true; this.queue.length = 0; this.active?.abort();
    await Promise.allSettled([...this.pending]);
  }
}
