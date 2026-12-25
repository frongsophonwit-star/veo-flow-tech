import { describe, expect, it } from "vitest";
import {
  BUILTIN_SOUND_CATALOG,
  filterSoundCatalog,
} from "@/lib/audio/sound-catalog";
import {
  applySeamlessLoopCrossfade,
  getOrSynthesizeSoundBlob,
} from "@/lib/audio/sound-synthesizer";

describe("Phase 1.7 — 24 Built-in Copyright-Free Sound Catalog & Synthesizer", () => {
  it("contains exactly 24 built-in sounds across 4 Thai categories with CC0 license", () => {
    expect(BUILTIN_SOUND_CATALOG).toHaveLength(24);

    const byCat = {
      nature: BUILTIN_SOUND_CATALOG.filter((i) => i.category === "nature"),
      cinematic: BUILTIN_SOUND_CATALOG.filter((i) => i.category === "cinematic"),
      creator: BUILTIN_SOUND_CATALOG.filter((i) => i.category === "creator"),
      bgm: BUILTIN_SOUND_CATALOG.filter((i) => i.category === "bgm"),
    };

    expect(byCat.nature).toHaveLength(8);
    expect(byCat.cinematic).toHaveLength(7);
    expect(byCat.creator).toHaveLength(5);
    expect(byCat.bgm).toHaveLength(4);

    for (const item of BUILTIN_SOUND_CATALOG) {
      expect(item.license).toContain("CC0");
      expect(item.tags.length).toBeGreaterThan(0);
    }

    expect(byCat.nature.every((i) => i.loopable && i.defaultTrack === "bgm")).toBe(true);
    expect(byCat.bgm.every((i) => i.loopable && i.defaultTrack === "bgm")).toBe(true);
    expect(byCat.cinematic.every((i) => !i.loopable && i.defaultTrack === "sfx")).toBe(true);
    expect(byCat.creator.every((i) => !i.loopable && i.defaultTrack === "sfx")).toBe(true);
  });

  it("supports instant Thai and English keyword search", () => {
    const rainResults = filterSoundCatalog(BUILTIN_SOUND_CATALOG, "all", "ฝน");
    expect(rainResults.some((i) => i.id === "nature-light-rain")).toBe(true);

    const oceanResults = filterSoundCatalog(BUILTIN_SOUND_CATALOG, "nature", "ทะเล");
    expect(oceanResults).toHaveLength(1);
    expect(oceanResults[0].id).toBe("nature-ocean-waves");

    const scifiResults = filterSoundCatalog(BUILTIN_SOUND_CATALOG, "all", "scifi");
    expect(scifiResults.length).toBeGreaterThanOrEqual(3);
  });

  it("synthesizes valid 44100 Hz 16-bit PCM WAV Blobs and caches per session", async () => {
    const sampleIds = [
      "nature-light-rain",
      "cine-impact-boom",
      "creator-pop",
      "bgm-lofi-loop",
    ];

    for (const id of sampleIds) {
      const item = BUILTIN_SOUND_CATALOG.find((i) => i.id === id)!;
      const blob1 = getOrSynthesizeSoundBlob(item.id, item.durationSec);
      const blob2 = getOrSynthesizeSoundBlob(item.id, item.durationSec);

      // Session cache returns the exact same Blob instance
      expect(blob1).toBe(blob2);
      expect(blob1.type).toBe("audio/wav");
      expect(blob1.size).toBeGreaterThan(44);

      const view = new DataView(await blob1.slice(0, 44).arrayBuffer());
      const riff = String.fromCharCode(
        view.getUint8(0),
        view.getUint8(1),
        view.getUint8(2),
        view.getUint8(3)
      );
      const wave = String.fromCharCode(
        view.getUint8(8),
        view.getUint8(9),
        view.getUint8(10),
        view.getUint8(11)
      );
      const sampleRate = view.getUint32(24, true);
      const bitsPerSample = view.getUint16(34, true);

      expect(riff).toBe("RIFF");
      expect(wave).toBe("WAVE");
      expect(sampleRate).toBe(44100);
      expect(bitsPerSample).toBe(16);
    }
  });

  it("applies seamless loop crossfade cleanly without NaN or clipping", () => {
    const raw = new Float32Array(44100 * 2).fill(0.5);
    const looped = applySeamlessLoopCrossfade(raw, 44100, 0.4);
    expect(looped.length).toBe(44100);
    expect(Number.isFinite(looped[0])).toBe(true);
    expect(Math.abs(looped[0])).toBeLessThanOrEqual(1);
  });
});
