import { describe, it, expect } from "vitest";
import {
  clampTtsRate,
  splitTtsTextIntoChunks,
  TTS_MAX_CHARS,
  validateTtsRequest,
} from "@/lib/audio/tts-validator";
import { sanitizeVirtualFilename } from "@/lib/audio/extract-audio";

describe("Round 2 — Thai TTS Request Validator & Chunk Splitter", () => {
  it("rejects empty or whitespace-only text", () => {
    expect(validateTtsRequest({ text: "" }).ok).toBe(false);
    expect(validateTtsRequest({ text: "    \n\t  " }).ok).toBe(false);
    expect(validateTtsRequest(null).ok).toBe(false);
  });

  it("trims whitespace and rejects text exceeding 600 characters", () => {
    const valid = validateTtsRequest({
      text: "   สวัสดีครับ   วันนี้เราจะมาดูวิธีตัดต่อ   ",
      voice: "male",
      rate: 1.15,
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.text).toBe("สวัสดีครับ วันนี้เราจะมาดูวิธีตัดต่อ");
      expect(valid.data.voice).toBe("male");
      expect(valid.data.rate).toBe(1.15);
    }

    const tooLong = validateTtsRequest({
      text: "ก".repeat(TTS_MAX_CHARS + 1),
    });
    expect(tooLong.ok).toBe(false);
  });

  it("clamps rate strictly to [0.75, 1.5] and defaults invalid values to 1.0", () => {
    expect(clampTtsRate(0.2)).toBe(0.75);
    expect(clampTtsRate(2.8)).toBe(1.5);
    expect(clampTtsRate(1.25)).toBe(1.25);
    expect(clampTtsRate(undefined)).toBe(1.0);
    expect(clampTtsRate(Number.NaN)).toBe(1.0);
  });

  it("splits long Thai scripts into safe chunks <= 170 chars", () => {
    const longScript = Array.from({ length: 12 }, (_, i) => `ประโยคทดสอบที่ ${i + 1} สำหรับการพากย์เสียงไทย`).join(" ");
    const chunks = splitTtsTextIntoChunks(longScript, 170);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(170);
    }
  });
});

describe("Round 2 — FFmpeg.wasm Virtual Filename Sanitizer", () => {
  it("strips Thai characters, spaces, emojis, and special symbols safely", () => {
    expect(sanitizeVirtualFilename("วิดีโอ ทดสอบ (1) 🎬.MOV")).toBe("1.mov");
    expect(sanitizeVirtualFilename("คลิปเที่ยวทะเล.mp4")).toBe("input_video.mp4");
    expect(sanitizeVirtualFilename("IMG_2026_12_27 (Final)!.MP4")).toBe(
      "IMG_2026_12_27_Final.mp4"
    );
    expect(sanitizeVirtualFilename("screen-recording.webm")).toBe(
      "screen-recording.webm"
    );
    expect(sanitizeVirtualFilename("weird file.exe")).toBe("weird_file.mp4");
  });
});
