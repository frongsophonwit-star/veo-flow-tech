"use client";

import * as React from "react";

export type QueuedJobStatus =
  | "running"
  | "queued"
  | "warning"
  | "done"
  | "error"
  | "cancelled";

export interface QueuedJobSnapshot {
  id: string;
  labelThai: string;
  detailThai: string;
  status: QueuedJobStatus;
  progressPct: number | null;
  startedAt: number | null;
  elapsedSec: number;
  timeoutSec: number;
  canCancel: boolean;
  errorThai?: string;
}

export interface EnqueueTaskOptions {
  id?: string;
  labelThai: string;
  detailThai?: string;
  timeoutSec?: number;
  canCancel?: boolean;
  playCompletionChime?: boolean;
  run: (ctx: {
    signal: AbortSignal;
    updateProgress: (pct: number | null, detailThai?: string) => void;
  }) => Promise<void>;
}

export interface EnqueueTaskResult {
  accepted: boolean;
  jobId?: string;
  rejectionMessageThai?: string;
}

interface InternalTask {
  snapshot: QueuedJobSnapshot;
  options: EnqueueTaskOptions;
  abortController: AbortController;
}

export const TASK_QUEUE_MAX_CAPACITY = 2;
export const TASK_QUEUE_FULL_MESSAGE_THAI =
  "คิวงานเต็มแล้ว (สูงสุด 2 งาน) กรุณารอให้งานปัจจุบันเสร็จก่อนเพื่อป้องกันเครื่องค้าง";

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function playSoftCompletionChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.close().catch(() => {});
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio context restrictions
  }
}

/**
 * Sequential 2-slot Task Queue (1 running + 1 waiting) with Screen Wake Lock,
 * elapsed timer, timeout warning detection, retry, and cancel/clear support.
 */
export class SequentialTaskQueue {
  private activeTasks: InternalTask[] = [];
  private lastCompletedNotice: { labelThai: string; at: number } | null = null;
  private listeners = new Set<() => void>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private completionClearTimer: ReturnType<typeof setTimeout> | null = null;
  private wakeLock: WakeLockSentinelLike | null = null;
  private masterMuted = false;

  public setMasterMuted(muted: boolean): void {
    this.masterMuted = muted;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getState(): {
    jobs: QueuedJobSnapshot[];
    activeCount: number;
    maxCapacity: number;
    lastCompletedNotice: { labelThai: string; at: number } | null;
  } {
    return {
      jobs: this.activeTasks.map((t) => ({ ...t.snapshot })),
      activeCount: this.activeTasks.length,
      maxCapacity: TASK_QUEUE_MAX_CAPACITY,
      lastCompletedNotice: this.lastCompletedNotice,
    };
  }

  private async acquireWakeLock(): Promise<void> {
    if (this.wakeLock || typeof navigator === "undefined") return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock && typeof nav.wakeLock.request === "function") {
        this.wakeLock = await nav.wakeLock.request("screen");
      }
    } catch {
      // Wake Lock not supported or denied — continue safely
    }
  }

  private async releaseWakeLock(): Promise<void> {
    if (!this.wakeLock) return;
    const lock = this.wakeLock;
    this.wakeLock = null;
    try {
      await lock.release();
    } catch {
      // ignore
    }
  }

  private ensureTickTimer(): void {
    if (this.tickTimer !== null) return;
    this.tickTimer = setInterval(() => {
      const running = this.activeTasks[0];
      if (!running || !running.snapshot.startedAt) {
        this.stopTickTimerIfIdle();
        return;
      }
      const elapsedSec = Math.max(
        0,
        Math.floor((Date.now() - running.snapshot.startedAt) / 1000)
      );
      running.snapshot.elapsedSec = elapsedSec;
      if (
        running.snapshot.status === "running" &&
        running.snapshot.timeoutSec > 0 &&
        elapsedSec >= running.snapshot.timeoutSec
      ) {
        running.snapshot.status = "warning";
      }
      this.emit();
    }, 1000);
  }

  private stopTickTimerIfIdle(): void {
    if (this.activeTasks.length === 0 && this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  public enqueue(options: EnqueueTaskOptions): EnqueueTaskResult {
    if (this.activeTasks.length >= TASK_QUEUE_MAX_CAPACITY) {
      return {
        accepted: false,
        rejectionMessageThai: TASK_QUEUE_FULL_MESSAGE_THAI,
      };
    }

    const id =
      options.id ??
      `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const task: InternalTask = {
      snapshot: {
        id,
        labelThai: options.labelThai,
        detailThai: options.detailThai ?? "",
        status: this.activeTasks.length === 0 ? "running" : "queued",
        progressPct: null,
        startedAt: null,
        elapsedSec: 0,
        timeoutSec: options.timeoutSec ?? 20,
        canCancel: options.canCancel ?? true,
      },
      options,
      abortController: new AbortController(),
    };

    this.activeTasks.push(task);
    this.emit();

    if (this.activeTasks.length === 1) {
      void this.runHead();
    }

    return { accepted: true, jobId: id };
  }

  public removeQueuedJob(jobId: string): boolean {
    const idx = this.activeTasks.findIndex((t) => t.snapshot.id === jobId);
    if (idx <= 0) return false; // idx 0 is running; use cancelActiveAndClear for running
    this.activeTasks[idx].abortController.abort();
    this.activeTasks.splice(idx, 1);
    this.emit();
    return true;
  }

  public retryCurrentJob(): void {
    const head = this.activeTasks[0];
    if (!head) return;
    head.abortController.abort();
    head.abortController = new AbortController();
    head.snapshot.status = "running";
    head.snapshot.progressPct = null;
    head.snapshot.startedAt = Date.now();
    head.snapshot.elapsedSec = 0;
    head.snapshot.errorThai = undefined;
    this.emit();
    void this.runHead();
  }

  public cancelAll(): void {
    for (const task of this.activeTasks) {
      task.abortController.abort();
    }
    this.activeTasks = [];
    this.stopTickTimerIfIdle();
    void this.releaseWakeLock();
    this.emit();
  }

  private async runHead(): Promise<void> {
    const head = this.activeTasks[0];
    if (!head) {
      this.stopTickTimerIfIdle();
      await this.releaseWakeLock();
      return;
    }

    const controller = head.abortController;
    head.snapshot.status = "running";
    head.snapshot.startedAt = Date.now();
    head.snapshot.elapsedSec = 0;
    this.ensureTickTimer();
    this.emit();
    await this.acquireWakeLock();

    try {
      await head.options.run({
        signal: controller.signal,
        updateProgress: (pct, detailThai) => {
          if (controller.signal.aborted) return;
          head.snapshot.progressPct = pct;
          if (detailThai !== undefined) {
            head.snapshot.detailThai = detailThai;
          }
          this.emit();
        },
      });

      if (!controller.signal.aborted) {
        const completedLabel = head.snapshot.labelThai;
        this.lastCompletedNotice = {
          labelThai: completedLabel,
          at: Date.now(),
        };
        if (this.completionClearTimer) {
          clearTimeout(this.completionClearTimer);
        }
        this.completionClearTimer = setTimeout(() => {
          this.lastCompletedNotice = null;
          this.emit();
        }, 3200);

        if (head.options.playCompletionChime !== false && !this.masterMuted) {
          playSoftCompletionChime();
        }
      }
    } catch {
      // Individual task callers handle their own Thai error toasts
    } finally {
      // Remove finished head only if it is still the same controller (not retried)
      if (this.activeTasks[0]?.abortController === controller) {
        this.activeTasks.shift();
      }
      this.emit();

      if (this.activeTasks.length > 0) {
        void this.runHead();
      } else {
        this.stopTickTimerIfIdle();
        await this.releaseWakeLock();
      }
    }
  }
}

export const editorTaskQueue = new SequentialTaskQueue();

export function useEditorTaskQueue() {
  const [state, setState] = React.useState(() => editorTaskQueue.getState());

  React.useEffect(() => {
    setState(editorTaskQueue.getState());
    return editorTaskQueue.subscribe(() => {
      setState(editorTaskQueue.getState());
    });
  }, []);

  return state;
}
