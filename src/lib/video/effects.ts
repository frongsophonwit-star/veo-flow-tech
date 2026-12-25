import type {
  EditorShot,
  ShotFilterPreset,
  ShotSpeed,
  ShotTextOverlay,
  ShotTransitionType,
} from "@/types/studio";

export interface FilterPresetDefinition {
  id: ShotFilterPreset;
  labelTh: string;
  swatchClass: string;
  cssFilter: string;
  ffmpegFilters: string[];
}

export const FILTER_PRESETS: FilterPresetDefinition[] = [
  {
    id: "none",
    labelTh: "ปกติ",
    swatchClass: "from-slate-600 to-slate-800",
    cssFilter: "",
    ffmpegFilters: [],
  },
  {
    id: "scifi",
    labelTh: "ไซไฟ",
    swatchClass: "from-cyan-500 to-blue-700",
    cssFilter: "contrast(1.12) saturate(1.25) hue-rotate(15deg)",
    ffmpegFilters: [
      "eq=contrast=1.12:saturation=1.25",
      "hue=h=15",
      "colorchannelmixer=rr=0.92:gg=1.02:bb=1.12",
    ],
  },
  {
    id: "cinema",
    labelTh: "ภาพยนตร์",
    swatchClass: "from-amber-600 to-teal-900",
    cssFilter: "contrast(1.15) saturate(0.92) sepia(0.12)",
    ffmpegFilters: [
      "eq=contrast=1.15:saturation=0.92",
      "colorchannelmixer=rr=1.06:gg=1.00:bb=0.93",
    ],
  },
  {
    id: "vintage",
    labelTh: "วินเทจ",
    swatchClass: "from-amber-700 to-stone-700",
    cssFilter: "sepia(0.45) contrast(0.95) saturate(0.85)",
    ffmpegFilters: [
      "colorchannelmixer=rr=0.76:rg=0.34:rb=0.08:gr=0.16:gg=0.84:gb=0.08:br=0.12:bg=0.24:bb=0.60",
      "eq=contrast=0.95:saturation=0.85",
    ],
  },
  {
    id: "noir",
    labelTh: "ขาวดำ",
    swatchClass: "from-zinc-300 to-zinc-900",
    cssFilter: "grayscale(1) contrast(1.25)",
    ffmpegFilters: ["hue=s=0", "eq=contrast=1.25"],
  },
  {
    id: "vivid",
    labelTh: "สดใส",
    swatchClass: "from-pink-500 to-amber-400",
    cssFilter: "saturate(1.45) contrast(1.08)",
    ffmpegFilters: ["eq=saturation=1.45:contrast=1.08"],
  },
  {
    id: "night",
    labelTh: "กลางคืน",
    swatchClass: "from-indigo-700 to-slate-950",
    cssFilter: "brightness(0.82) contrast(1.15) saturate(0.85) hue-rotate(-15deg)",
    ffmpegFilters: [
      "eq=brightness=-0.12:contrast=1.15:saturation=0.85",
      "hue=h=-15",
      "colorchannelmixer=rr=0.88:gg=0.95:bb=1.14",
    ],
  },
];

export const SPEED_OPTIONS: ShotSpeed[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

export interface TransitionOptionDefinition {
  id: ShotTransitionType;
  labelTh: string;
}

export const TRANSITION_OPTIONS: TransitionOptionDefinition[] = [
  { id: "none", labelTh: "ไม่มี" },
  { id: "fade-black", labelTh: "เฟดดำ" },
  { id: "dissolve", labelTh: "ซ้อนภาพ" },
  { id: "slide-left", labelTh: "สไลด์ซ้าย" },
];

export const DEFAULT_TEXT_OVERLAY: ShotTextOverlay = {
  text: "",
  position: "bottom",
  fontSize: "md",
  color: "#ffffff",
  bgOpacity: 0.6,
};

export function getShotFilterPreset(shot: EditorShot): ShotFilterPreset {
  return shot.filterPreset ?? "none";
}

export function getShotBrightness(shot: EditorShot): number {
  const val = shot.brightness;
  if (typeof val !== "number" || !Number.isFinite(val)) return 0;
  return Math.min(0.5, Math.max(-0.5, val));
}

export function getShotContrast(shot: EditorShot): number {
  const val = shot.contrast;
  if (typeof val !== "number" || !Number.isFinite(val)) return 1;
  return Math.min(1.5, Math.max(0.5, val));
}

export function getShotSaturation(shot: EditorShot): number {
  const val = shot.saturation;
  if (typeof val !== "number" || !Number.isFinite(val)) return 1;
  return Math.min(2, Math.max(0, val));
}

export function getShotTransitionOut(shot: EditorShot): ShotTransitionType {
  return shot.transitionOut ?? "none";
}

export function getShotTransitionDuration(shot: EditorShot): number {
  const val = shot.transitionDurationSec;
  if (typeof val !== "number" || !Number.isFinite(val)) return 0.5;
  return Math.min(1.0, Math.max(0.3, val));
}

export function getShotAudioFadeIn(shot: EditorShot): number {
  const val = shot.audioFadeInSec;
  if (typeof val !== "number" || !Number.isFinite(val)) return 0;
  return Math.min(2, Math.max(0, val));
}

export function getShotAudioFadeOut(shot: EditorShot): number {
  const val = shot.audioFadeOutSec;
  if (typeof val !== "number" || !Number.isFinite(val)) return 0;
  return Math.min(2, Math.max(0, val));
}

export function buildCssFilter(shot: EditorShot): string {
  const presetId = getShotFilterPreset(shot);
  const preset = FILTER_PRESETS.find((p) => p.id === presetId);
  const parts: string[] = [];

  if (preset && preset.cssFilter) {
    parts.push(preset.cssFilter);
  }

  const brightness = getShotBrightness(shot);
  const contrast = getShotContrast(shot);
  const saturation = getShotSaturation(shot);

  if (Math.abs(brightness) > 0.001) {
    parts.push(`brightness(${(1 + brightness).toFixed(2)})`);
  }
  if (Math.abs(contrast - 1) > 0.001) {
    parts.push(`contrast(${contrast.toFixed(2)})`);
  }
  if (Math.abs(saturation - 1) > 0.001) {
    parts.push(`saturate(${saturation.toFixed(2)})`);
  }

  return parts.length > 0 ? parts.join(" ") : "none";
}

export function buildFfmpegColorFilters(shot: EditorShot): string[] {
  const presetId = getShotFilterPreset(shot);
  const preset = FILTER_PRESETS.find((p) => p.id === presetId);
  const filters: string[] = [];

  if (preset && preset.ffmpegFilters.length > 0) {
    filters.push(...preset.ffmpegFilters);
  }

  const brightness = getShotBrightness(shot);
  const contrast = getShotContrast(shot);
  const saturation = getShotSaturation(shot);

  if (
    Math.abs(brightness) > 0.001 ||
    Math.abs(contrast - 1) > 0.001 ||
    Math.abs(saturation - 1) > 0.001
  ) {
    // FFmpeg eq brightness range is [-1, 1] (roughly 0.5x visual gain compared to CSS brightness)
    const ffBrightness = Math.max(-0.5, Math.min(0.5, brightness * 0.6));
    filters.push(
      `eq=brightness=${ffBrightness.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`
    );
  }

  return filters;
}
