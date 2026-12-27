import { describe, it, expect } from "vitest";
import {
  commitNumericDraft,
  computeFitAudioToVideo,
  computeSplitPoints,
  sanitizeNumericDraft,
  SPLIT_EDGE_WARNING_THAI,
} from "@/lib/video/editor-math";
import {
  SequentialTaskQueue,
  TASK_QUEUE_FULL_MESSAGE_THAI,
} from "@/lib/queue/task-queue";
import type { EditorShot } from "@/types/studio";

function makeShot(overrides: Partial<EditorShot>): EditorShot {
  return {
    id: overrides.id ?? "shot-1",
    order: overrides.order ?? 0,
    title: overrides.title ?? "ช็อต 1",
    sourceType: "upload",
    mediaType: "video",
    durationSec: overrides.durationSec ?? 10,
    trimStartSec: overrides.trimStartSec ?? 0,
    trimEndSec: overrides.trimEndSec ?? 10,
    volume: 1,
    muted: false,
    voiceOffsetSec: 0,
    voiceVolume: 1,
    speed: overrides.speed ?? 1,
    ...overrides,
  };
}

describe("Phase 4.2 — Numeric Draft, Split Math, 2-Slot Task Queue & Fit Audio", () => {
  it("1. sanitizeNumericDraft strips leading zeros, preserves valid decimals, and commitNumericDraft clamps cleanly", () => {
    expect(sanitizeNumericDraft("08")).toBe("8");
    expect(sanitizeNumericDraft("00")).toBe("0");
    expect(sanitizeNumericDraft("007.5")).toBe("7.5");
    expect(sanitizeNumericDraft("0.5")).toBe("0.5");
    expect(sanitizeNumericDraft("0.")).toBe("0.");
    expect(sanitizeNumericDraft("")).toBe("");

    expect(
      commitNumericDraft("08", { min: 0, max: 12, fallback: 0, decimals: 1 })
    ).toBe(8);
    expect(
      commitNumericDraft("25.4", { min: 0, max: 10, fallback: 0, decimals: 1 })
    ).toBe(10);
    expect(
      commitNumericDraft("", { min: 0, max: 10, fallback: 3.5, decimals: 1 })
    ).toBe(3.5);
  });

  it("2. computeSplitPoints accounts for trimStart, trimEnd, speed, and enforces >= 0.3s on both halves", () => {
    // Shot 1: 4s effective (0..4), Shot 2: trimStart=2, trimEnd=10, speed=2 => effective 4s (timeline 4..8)
    const shots = [
      makeShot({ id: "s1", order: 0, durationSec: 4, trimStartSec: 0, trimEndSec: 4, speed: 1 }),
      makeShot({ id: "s2", order: 1, durationSec: 12, trimStartSec: 2, trimEndSec: 10, speed: 2 }),
    ];

    // Playhead at 5.5s => 1.5s into Shot 2 => sourceCut = 2 + 1.5 * 2 = 5.0s
    const valid = computeSplitPoints(shots, 5.5);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.shotId).toBe("s2");
      expect(valid.firstTrimStartSec).toBe(2);
      expect(valid.firstTrimEndSec).toBe(5);
      expect(valid.secondTrimStartSec).toBe(5);
      expect(valid.secondTrimEndSec).toBe(10);
    }

    // Too close to left edge of Shot 1 (0.1s < 0.3s)
    const tooClose = computeSplitPoints(shots, 0.1);
    expect(tooClose.ok).toBe(false);
    if (!tooClose.ok) {
      expect(tooClose.messageThai).toBe(SPLIT_EDGE_WARNING_THAI);
    }

    // Outside timeline range
    const outside = computeSplitPoints(shots, 20);
    expect(outside.ok).toBe(false);
    if (!outside.ok) {
      expect(outside.reason).toBe("outside-clip");
    }
  });

  it("3. SequentialTaskQueue enforces max capacity of 2, rejects 3rd job in Thai, and runs sequentially", async () => {
    const queue = new SequentialTaskQueue();
    const order: string[] = [];

    let resolveFirst!: () => void;
    let resolveSecond!: () => void;

    const job1 = queue.enqueue({
      id: "job-1",
      labelThai: "นำเข้าภาพ 1",
      playCompletionChime: false,
      run: async () => {
        order.push("start-1");
        await new Promise<void>((r) => {
          resolveFirst = r;
        });
        order.push("end-1");
      },
    });
    expect(job1.accepted).toBe(true);

    const job2 = queue.enqueue({
      id: "job-2",
      labelThai: "นำเข้าภาพ 2",
      playCompletionChime: false,
      run: async () => {
        order.push("start-2");
        await new Promise<void>((r) => {
          resolveSecond = r;
        });
        order.push("end-2");
      },
    });
    expect(job2.accepted).toBe(true);

    // 3rd job must be rejected while 2 are active/queued
    const job3 = queue.enqueue({
      id: "job-3",
      labelThai: "นำเข้าภาพ 3",
      playCompletionChime: false,
      run: async () => {
        order.push("start-3");
      },
    });
    expect(job3.accepted).toBe(false);
    expect(job3.rejectionMessageThai).toBe(TASK_QUEUE_FULL_MESSAGE_THAI);

    // Wait a microtask so job 1 starts, job 2 stays queued
    await Promise.resolve();
    expect(order).toEqual(["start-1"]);
    expect(queue.getState().activeCount).toBe(2);

    // Finish job 1 -> job 2 automatically starts
    resolveFirst();
    await new Promise((r) => setTimeout(r, 15));
    expect(order).toEqual(["start-1", "end-1", "start-2"]);
    expect(queue.getState().activeCount).toBe(1);

    // Finish job 2 -> queue becomes idle
    resolveSecond();
    await new Promise((r) => setTimeout(r, 15));
    expect(order).toEqual(["start-1", "end-1", "start-2", "end-2"]);
    expect(queue.getState().activeCount).toBe(0);
  });

  it("4. computeFitAudioToVideo trims long audio (272.2s) to remaining video length (44.2s) with 2s fade-out (or duration/2 for short clips)", () => {
    const longFit = computeFitAudioToVideo({
      trackStartTimeSec: 0,
      trackTrimStartSec: 0,
      totalVideoDurationSec: 44.2,
    });
    expect(longFit.effectiveDurationSec).toBe(44.2);
    expect(longFit.trimEndSec).toBe(44.2);
    expect(longFit.fadeOutSec).toBe(2);

    // Short remaining clip (3.0s < 4s) => fadeOutSec = 1.5s
    const shortFit = computeFitAudioToVideo({
      trackStartTimeSec: 1.0,
      trackTrimStartSec: 0.5,
      totalVideoDurationSec: 4.0,
    });
    expect(shortFit.effectiveDurationSec).toBe(3);
    expect(shortFit.trimEndSec).toBe(3.5);
    expect(shortFit.fadeOutSec).toBe(1.5);
  });
});
