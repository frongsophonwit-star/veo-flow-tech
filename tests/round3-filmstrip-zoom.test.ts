import { describe, it, expect } from "vitest";
import {
  computeFilmstripTimestamps,
  computeFitPixelsPerSecond,
} from "@/lib/video/filmstrip";

describe("Round 3 — V1 Filmstrip Timestamps & Fit-to-Screen Zoom", () => {
  it("computes evenly spaced timestamps clamped within [0, durationSec] and never exceeds maxFrames", () => {
    const shortClip = computeFilmstripTimestamps(1.0, 12);
    expect(shortClip.length).toBe(1);
    expect(shortClip[0]).toBeGreaterThanOrEqual(0);
    expect(shortClip[0]).toBeLessThanOrEqual(1.0);

    const mediumClip = computeFilmstripTimestamps(20, 12);
    expect(mediumClip.length).toBeGreaterThanOrEqual(2);
    expect(mediumClip.length).toBeLessThanOrEqual(12);
    for (let i = 0; i < mediumClip.length; i += 1) {
      expect(mediumClip[i]).toBeGreaterThanOrEqual(0);
      expect(mediumClip[i]).toBeLessThanOrEqual(20);
      if (i > 0) {
        expect(mediumClip[i]).toBeGreaterThan(mediumClip[i - 1]);
      }
    }

    const longClip = computeFilmstripTimestamps(300, 12);
    expect(longClip.length).toBe(12);
    expect(longClip[0]).toBe(0);
    expect(longClip[longClip.length - 1]).toBeLessThanOrEqual(300);
  });

  it("fits a 44.2s timeline inside a 360px mobile viewport without overflow and clamps to [minPx, maxPx]", () => {
    const fitMobile = computeFitPixelsPerSecond(44.2, 360, 5, 76);
    // (360 - 32) / 44.2 = 7.42 px/sec -> 44.2 * 7.42 = 327.96px <= 360px
    expect(fitMobile).toBeGreaterThanOrEqual(5);
    expect(fitMobile).toBeLessThanOrEqual(76);
    expect(fitMobile * 44.2).toBeLessThanOrEqual(360);

    // Extremely long timeline clamps safely to minPx
    expect(computeFitPixelsPerSecond(600, 360, 4, 140)).toBe(4);

    // Very short timeline clamps safely to maxPx
    expect(computeFitPixelsPerSecond(1, 1200, 4, 140)).toBe(140);
  });
});
