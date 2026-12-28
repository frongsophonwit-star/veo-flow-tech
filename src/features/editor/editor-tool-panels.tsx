"use client";

import * as React from "react";
import {
  Gauge,
  Maximize,
  Mic,
  Minus,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import { createAudioAsset } from "@/lib/db/database";
import {
  clampShotTrim,
  formatDurationShort,
  getShotEffectiveDuration,
  getShotSpeed,
  probeAudioDuration,
} from "@/lib/video/media-helpers";
import {
  DEFAULT_TEXT_OVERLAY,
  FILTER_PRESETS,
  getShotAudioFadeIn,
  getShotAudioFadeOut,
  getShotBrightness,
  getShotContrast,
  getShotFilterPreset,
  getShotSaturation,
  getShotTransitionDuration,
  getShotTransitionOut,
  SPEED_OPTIONS,
  TRANSITION_OPTIONS,
} from "@/lib/video/effects";
import {
  SoundCatalogBrowser,
  type AddAudioTrackOptions,
} from "@/features/audio/sound-catalog-browser";
import { VoiceoverExtrasPanel } from "./voiceover-extras-panel";
import { NumericInput } from "./numeric-input";
import { TouchRangeSlider } from "./touch-range-slider";
import {
  computeAudioOverflowSec,
  computeFitAudioToVideo,
  computeRestoreAudioDuration,
  formatTrimSpeedSummaryThai,
} from "@/lib/video/editor-math";
import { formatThaiVolumeLabel } from "@/lib/audio/audio-utils";
import type {
  AudioAsset,
  AudioAssetCategory,
  EditorShot,
  EditorTrackAudio,
  ShotFrameFit,
  ShotTextOverlay,
  TextOverlayFontSize,
  TextOverlayPosition,
} from "@/types/studio";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

function EmptyShotNotice({ message }: { message: string }) {
  return (
    <div className="py-8 text-center space-y-1.5">
      <Scissors className="h-6 w-6 text-slate-600 mx-auto" />
      <p className="text-sm font-medium text-slate-300">ยังไม่ได้เลือกช็อต</p>
      <p className="text-xs text-slate-500">{message}</p>
    </div>
  );
}

// ============================================================================
// 1. Trim + Speed Panel (optionally includes Transition for Desktop)
// ============================================================================

export function TrimSpeedPanel({
  selectedShot,
  shotIndex,
  includeTransition = false,
  shotTimelineStartSec,
  currentTimeSec,
  onSeekPreview,
  onUpdateShot,
  onSplitShot,
  onShowToast,
}: {
  selectedShot: EditorShot | null;
  shotIndex: number;
  includeTransition?: boolean;
  shotTimelineStartSec?: number;
  currentTimeSec?: number;
  onSeekPreview?: (timelineTimeSec: number) => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onSplitShot?: (shotId: string) => void;
  onShowToast?: (msg: string) => void;
}) {
  if (!selectedShot) {
    return (
      <EmptyShotNotice message="เลือกช็อตวิดีโอเพื่อตัดหัว-ท้าย ปรับความเร็ว หรือแบ่งครึ่งคลิป" />
    );
  }

  // Single source of truth so ต้นฉบับ and จุดสิ้นสุด never disagree (e.g., 6.0 วิ vs 6.2 วิ)
  const { sourceDurationSec, trimStartSec, trimEndSec } =
    clampShotTrim(selectedShot);
  const effectiveDur = getShotEffectiveDuration({
    ...selectedShot,
    durationSec: sourceDurationSec,
    trimStartSec,
    trimEndSec,
  });
  const currentSpeed = getShotSpeed(selectedShot);

  const clampTrimStart = (val: number) => {
    const clamped = clampShotTrim(selectedShot, { trimStartSec: val });
    onUpdateShot(selectedShot.id, {
      durationSec: clamped.sourceDurationSec,
      trimStartSec: clamped.trimStartSec,
      trimEndSec: clamped.trimEndSec,
    });
    // Live-seek preview to exact start frame of the trimmed clip
    if (onSeekPreview && shotTimelineStartSec !== undefined) {
      onSeekPreview(shotTimelineStartSec);
    }
  };

  const clampTrimEnd = (val: number) => {
    const clamped = clampShotTrim(selectedShot, { trimEndSec: val });
    onUpdateShot(selectedShot.id, {
      durationSec: clamped.sourceDurationSec,
      trimStartSec: clamped.trimStartSec,
      trimEndSec: clamped.trimEndSec,
    });
    // Live-seek preview to exact end frame of the trimmed clip
    if (onSeekPreview && shotTimelineStartSec !== undefined) {
      const nextEffDur = Math.max(
        0.1,
        (clamped.trimEndSec - clamped.trimStartSec) / currentSpeed
      );
      onSeekPreview(
        Math.max(shotTimelineStartSec, shotTimelineStartSec + nextEffDur - 0.05)
      );
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Shot Title */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-slate-300">
            ชื่อช็อต (#{shotIndex + 1})
          </label>
          <Badge variant="secondary">
            ความยาวจริง: {formatDurationShort(effectiveDur)}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={selectedShot.title}
            onChange={(e) =>
              onUpdateShot(selectedShot.id, { title: e.target.value })
            }
            className="flex-1 h-10 lg:h-9 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {onSplitShot && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-10 lg:h-9 shrink-0"
              disabled={effectiveDur < 0.4}
              onClick={() => onSplitShot(selectedShot.id)}
              title="แบ่งครึ่งช็อตนี้เป็น 2 ช็อต"
            >
              <Scissors className="h-3.5 w-3.5" />
              แบ่งครึ่ง
            </Button>
          )}
        </div>
      </div>

      {/* Image Shot Duration Controls OR Video Trim Controls */}
      {selectedShot.mediaType === "image" ? (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/15 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-cyan-100">
              ความยาวการแสดงภาพ (1–15 วิ)
            </span>
            <div className="flex items-center gap-1">
              <NumericInput
                ariaLabel="ความยาวการแสดงภาพ (วินาที)"
                value={effectiveDur}
                min={1}
                max={15}
                decimals={1}
                onCommit={(val) => {
                  const clamped = Math.min(15, Math.max(1, val));
                  onUpdateShot(selectedShot.id, {
                    durationSec: 15,
                    trimStartSec: 0,
                    trimEndSec: clamped,
                  });
                  onShowToast?.(`ความยาวภาพ: ${clamped.toFixed(1)} วิ`);
                }}
                className="w-16 h-7 rounded border border-slate-700 bg-slate-900 px-1.5 text-right font-mono text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
              <span className="text-xs text-slate-400">วิ</span>
            </div>
          </div>

          <TouchRangeSlider
            ariaLabel="ความยาวการแสดงภาพ"
            min={1}
            max={15}
            step={0.5}
            showSteppers
            value={Math.min(15, Math.max(1, effectiveDur))}
            onCommit={(val) =>
              onUpdateShot(selectedShot.id, {
                durationSec: 15,
                trimStartSec: 0,
                trimEndSec: Math.min(15, Math.max(1, val)),
              })
            }
            className="w-full accent-cyan-400"
          />

          <div className="grid grid-cols-4 gap-1.5">
            {[2, 4, 6, 8].map((sec) => (
              <button
                key={sec}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateShot(selectedShot.id, {
                    durationSec: 15,
                    trimStartSec: 0,
                    trimEndSec: sec,
                  });
                  onShowToast?.(`ความยาวภาพ: ${sec} วิ`);
                }}
                className={cn(
                  "min-h-9 rounded-lg border text-xs font-mono font-semibold touch-manipulation cursor-pointer transition-colors",
                  Math.abs(effectiveDur - sec) < 0.05
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white"
                )}
              >
                {sec} วิ
              </button>
            ))}
          </div>
        </div>
      ) : (
      <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Scissors className="h-3.5 w-3.5 text-blue-400" />
            ตัดหัว-ท้ายคลิป (Trim)
          </span>
          <span
            className={cn(
              "text-[11px] font-mono",
              Math.abs(currentSpeed - 1) >= 0.01
                ? "text-amber-300"
                : "text-slate-400"
            )}
          >
            {formatTrimSpeedSummaryThai(
              sourceDurationSec,
              effectiveDur,
              currentSpeed
            )}
          </span>
        </div>

        {/* Live Playhead Marker on Trim Range Bar */}
        {sourceDurationSec > 0 && (
          <div className="space-y-1">
            <div className="relative h-2.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="absolute top-0 bottom-0 bg-blue-500/45 border-x border-blue-400"
                style={{
                  left: `${Math.min(100, (trimStartSec / sourceDurationSec) * 100)}%`,
                  width: `${Math.max(
                    2,
                    ((trimEndSec - trimStartSec) / sourceDurationSec) * 100
                  )}%`,
                }}
              />
              {shotTimelineStartSec !== undefined &&
                currentTimeSec !== undefined && (
                  <div
                    aria-hidden="true"
                    title="ตำแหน่งหัวอ่านปัจจุบันบนคลิปนี้"
                    className="absolute top-0 bottom-0 w-1 bg-cyan-300 shadow-[0_0_6px_rgba(34,211,238,0.9)]"
                    style={{
                      left: `${Math.max(
                        0,
                        Math.min(
                          98,
                          ((trimStartSec +
                            Math.max(
                              0,
                              Math.min(
                                effectiveDur,
                                currentTimeSec - shotTimelineStartSec
                              )
                            ) *
                              currentSpeed) /
                            sourceDurationSec) *
                            100
                        )
                      )}%`,
                    }}
                  />
                )}
            </div>
            {shotTimelineStartSec !== undefined &&
              currentTimeSec !== undefined && (
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>ช่วงคลิป: {trimStartSec.toFixed(1)}–{trimEndSec.toFixed(1)} วิ</span>
                  <span className="text-cyan-300">
                    หัวอ่าน:{" "}
                    {Math.max(
                      0,
                      Math.min(
                        effectiveDur,
                        currentTimeSec - shotTimelineStartSec
                      )
                    ).toFixed(1)}{" "}
                    วิ
                  </span>
                </div>
              )}
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>จุดเริ่มต้น</span>
            <div className="flex items-center gap-1">
              <NumericInput
                ariaLabel="จุดเริ่มต้น (วินาที)"
                value={trimStartSec}
                min={0}
                max={Math.max(0, trimEndSec - 0.2)}
                decimals={1}
                onCommit={(val) => clampTrimStart(val)}
                className="w-16 h-7 rounded border border-slate-700 bg-slate-900 px-1.5 text-right font-mono text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <span>วิ</span>
            </div>
          </div>
          <TouchRangeSlider
            ariaLabel="เลื่อนจุดเริ่มต้น"
            min={0}
            max={Math.max(0.2, sourceDurationSec)}
            step={0.1}
            value={trimStartSec}
            onCommit={(val) => clampTrimStart(val)}
            className="w-full accent-blue-500"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>จุดสิ้นสุด</span>
            <div className="flex items-center gap-1">
              <NumericInput
                ariaLabel="จุดสิ้นสุด (วินาที)"
                value={trimEndSec}
                min={Math.min(sourceDurationSec, trimStartSec + 0.2)}
                max={sourceDurationSec}
                decimals={1}
                onCommit={(val) => clampTrimEnd(val)}
                className="w-16 h-7 rounded border border-slate-700 bg-slate-900 px-1.5 text-right font-mono text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <span>วิ</span>
            </div>
          </div>
          <TouchRangeSlider
            ariaLabel="เลื่อนจุดสิ้นสุด"
            min={0}
            max={Math.max(0.2, sourceDurationSec)}
            step={0.1}
            value={trimEndSec}
            onCommit={(val) => clampTrimEnd(val)}
            className="w-full accent-blue-500"
          />
        </div>
      </div>
      )}

      {/* 1-Click Frame Fit (พอดีกรอบ / เต็มจอ / พื้นหลังเบลอ) */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-2">
        <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Maximize className="h-3.5 w-3.5 text-blue-400" />
          การจัดวางกรอบภาพ (Frame Fit)
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "contain", label: "พอดีกรอบ" },
              { id: "cover", label: "เต็มจอ" },
              { id: "blur-bg", label: "พื้นหลังเบลอ" },
            ] as { id: ShotFrameFit; label: string }[]
          ).map((opt) => {
            const active = (selectedShot.frameFit ?? "contain") === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateShot(selectedShot.id, { frameFit: opt.id });
                  onShowToast?.(`การจัดวางกรอบภาพ: ${opt.label}`);
                }}
                className={cn(
                  "min-h-10 lg:min-h-8 rounded-lg border px-1.5 text-xs font-medium transition-colors touch-manipulation cursor-pointer",
                  active
                    ? "border-blue-400 bg-blue-600/25 text-blue-100"
                    : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-100"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Speed Control (video shots only) */}
      {selectedShot.mediaType !== "image" && (
      <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Gauge className="h-3.5 w-3.5 text-cyan-400" />
            ความเร็วคลิป (Speed)
          </span>
          <div className="flex items-center gap-1.5">
            {Math.abs(currentSpeed - 1) >= 0.01 && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateShot(selectedShot.id, { speed: 1 });
                  const nextEff = Math.max(0.1, trimEndSec - trimStartSec);
                  onShowToast?.(`ความเร็วคลิป: 1x (${nextEff.toFixed(1)} วิ)`);
                }}
                className="h-6 px-2 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-semibold text-amber-200 touch-manipulation cursor-pointer"
              >
                รีเซ็ต 1x
              </button>
            )}
            <span className="text-xs font-mono text-cyan-300">
              {currentSpeed}x
            </span>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {SPEED_OPTIONS.map((spd) => {
            const active = Math.abs(currentSpeed - spd) < 0.01;
            return (
              <button
                key={spd}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateShot(selectedShot.id, { speed: spd });
                  const nextEff = Math.max(
                    0.1,
                    (trimEndSec - trimStartSec) / spd
                  );
                  onShowToast?.(
                    `ความเร็วคลิป: ${spd}x (${nextEff.toFixed(1)} วิ)`
                  );
                }}
                className={cn(
                  "min-h-10 lg:min-h-8 rounded-lg border text-xs font-mono font-semibold transition-colors touch-manipulation cursor-pointer",
                  active
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-100"
                )}
              >
                {spd}x
              </button>
            );
          })}
        </div>
      </div>
      )}

      {includeTransition && (
        <TransitionPanel
          selectedShot={selectedShot}
          onUpdateShot={onUpdateShot}
        />
      )}
    </div>
  );
}

// ============================================================================
// 2. Transition Panel
// ============================================================================

export function TransitionPanel({
  selectedShot,
  onUpdateShot,
}: {
  selectedShot: EditorShot | null;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
}) {
  if (!selectedShot) {
    return (
      <EmptyShotNotice message="เลือกช็อตวิดีโอเพื่อตั้งค่าทรานซิชันท้ายช็อต" />
    );
  }

  const transitionOut = getShotTransitionOut(selectedShot);
  const transitionDur = getShotTransitionDuration(selectedShot);

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Wand2 className="h-3.5 w-3.5 text-purple-400" />
          ทรานซิชันท้ายช็อต (Transition Out)
        </span>
        {transitionOut !== "none" && (
          <span className="text-[11px] font-mono text-purple-300">
            {transitionDur.toFixed(1)} วิ
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {TRANSITION_OPTIONS.map((opt) => {
          const active = transitionOut === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onUpdateShot(selectedShot.id, { transitionOut: opt.id })
              }
              className={cn(
                "min-h-10 lg:min-h-8 rounded-lg border px-2 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "border-purple-400 bg-purple-600/25 text-purple-100"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-100"
              )}
            >
              {opt.labelTh}
            </button>
          );
        })}
      </div>

      {transitionOut !== "none" && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>ระยะเวลาทรานซิชัน</span>
            <span className="font-mono text-slate-200">
              {transitionDur.toFixed(1)} วิ
            </span>
          </div>
          <TouchRangeSlider
            ariaLabel="ระยะเวลาทรานซิชัน"
            min={0.3}
            max={1.0}
            step={0.1}
            value={transitionDur}
            onCommit={(val) =>
              onUpdateShot(selectedShot.id, { transitionDurationSec: val })
            }
            className="w-full accent-purple-400"
          />
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. Shot Audio + Live Thai Mic Voiceover + Audio Fade Panel
// ============================================================================

export function ShotAudioPanel({
  selectedShot,
  shotIndex,
  audioAssets,
  onUpdateShot,
}: {
  selectedShot: EditorShot | null;
  shotIndex: number;
  audioAssets: AudioAsset[];
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
}) {
  const [isUploadingVoice, setIsUploadingVoice] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = React.useState(0);
  const [micError, setMicError] = React.useState<string | null>(null);

  const voiceInputRef = React.useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);
  const recordingShotIdRef = React.useRef<string | null>(null);
  const recordingShotIndexRef = React.useRef<number>(shotIndex);

  const voiceAssets = React.useMemo(() => {
    const voices = audioAssets.filter((a) => a.category === "voice");
    const others = audioAssets.filter((a) => a.category !== "voice");
    return [...voices, ...others];
  }, [audioAssets]);

  const cleanupRecorder = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  React.useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupRecorder();
    };
  }, [cleanupRecorder]);

  if (!selectedShot) {
    return (
      <EmptyShotNotice message="เลือกช็อตวิดีโอเพื่อปรับระดับเสียง เฟดเสียง หรืออัดเสียงพากย์ไทย" />
    );
  }

  const fadeInSec = getShotAudioFadeIn(selectedShot);
  const fadeOutSec = getShotAudioFadeOut(selectedShot);

  const handleUploadVoiceForShot = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingVoice(true);
    setMicError(null);
    try {
      const durationSec = await probeAudioDuration(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      const created = await createAudioAsset({
        name: cleanName || file.name,
        category: "voice",
        mimeType: file.type || "audio/mpeg",
        durationSec,
        blob: file,
      });
      onUpdateShot(selectedShot.id, {
        voiceAssetId: created.id,
        voiceOffsetSec: 0,
        voiceVolume: selectedShot.voiceVolume > 0 ? selectedShot.voiceVolume : 1,
      });
    } finally {
      setIsUploadingVoice(false);
      e.target.value = "";
    }
  };

  const handleStartRecording = async () => {
    setMicError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError("เบราว์เซอร์นี้ไม่รองรับการอัดเสียงจากไมโครโฟน");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      recordingShotIdRef.current = selectedShot.id;
      recordingShotIndexRef.current = shotIndex;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || "audio/webm";
        const recordedBlob = new Blob(chunksRef.current, { type: finalMime });
        const targetShotId = recordingShotIdRef.current;
        const targetIdx = recordingShotIndexRef.current;
        cleanupRecorder();
        setIsRecording(false);

        if (recordedBlob.size === 0 || !targetShotId) return;

        const probedDur = await probeAudioDuration(recordedBlob);
        const nowLabel = new Date().toLocaleTimeString("th-TH", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        const created = await createAudioAsset({
          name: `เสียงพากย์ ช็อต #${targetIdx + 1} (${nowLabel})`,
          category: "voice",
          mimeType: finalMime,
          durationSec: probedDur > 0 ? probedDur : Math.max(0.5, recordElapsedSec),
          blob: recordedBlob,
        });

        onUpdateShot(targetShotId, {
          voiceAssetId: created.id,
          voiceOffsetSec: 0,
          voiceVolume: 1,
        });
      };

      mediaRecorderRef.current = recorder;
      setRecordElapsedSec(0);
      setIsRecording(true);
      recorder.start(200);

      timerRef.current = window.setInterval(() => {
        setRecordElapsedSec((sec) => sec + 1);
      }, 1000);
    } catch {
      cleanupRecorder();
      setIsRecording(false);
      setMicError(
        "ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตสิทธิ์ไมโครโฟนในเบราว์เซอร์"
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorder();
      setIsRecording(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Original Clip Volume & Audio Fade */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            {selectedShot.muted ? (
              <VolumeX className="h-3.5 w-3.5 text-red-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-blue-400" />
            )}
            เสียงต้นฉบับของคลิป
          </span>
          <Button
            type="button"
            variant={selectedShot.muted ? "destructive" : "secondary"}
            size="sm"
            className="h-8 px-2.5 text-xs"
            onClick={() =>
              onUpdateShot(selectedShot.id, { muted: !selectedShot.muted })
            }
          >
            {selectedShot.muted ? "ปิดเสียงอยู่" : "ปิดเสียง"}
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <TouchRangeSlider
            ariaLabel="ระดับเสียงต้นฉบับของคลิป"
            min={0}
            max={2}
            step={0.05}
            disabled={selectedShot.muted}
            value={selectedShot.volume}
            onCommit={(val) =>
              onUpdateShot(selectedShot.id, { volume: val })
            }
            className="flex-1 accent-blue-500"
          />
          <span className="text-xs font-mono text-slate-300 shrink-0 text-right">
            {formatThaiVolumeLabel(selectedShot.volume)}
          </span>
        </div>

        {/* Audio Fade In / Fade Out (Progressive Disclosure) */}
        <details className="group pt-1 border-t border-white/[0.08]">
          <summary className="list-none flex items-center justify-between text-[11px] font-medium text-slate-400 hover:text-sky-200 cursor-pointer py-1 select-none">
            <span>ปรับละเอียด (เฟดเสียงเข้า-ออก) ▾</span>
            <span className="font-mono tabular-nums text-[10px] text-slate-500">
              {fadeInSec.toFixed(1)} / {fadeOutSec.toFixed(1)} วิ
            </span>
          </summary>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>เฟดเสียงเข้า</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {fadeInSec.toFixed(1)} วิ
                </span>
              </div>
              <TouchRangeSlider
                ariaLabel="เฟดเสียงเข้า"
                min={0}
                max={2}
                step={0.1}
                disabled={selectedShot.muted}
                value={fadeInSec}
                onCommit={(val) =>
                  onUpdateShot(selectedShot.id, { audioFadeInSec: val })
                }
                className="w-full accent-sky-300"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>เฟดเสียงออก</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {fadeOutSec.toFixed(1)} วิ
                </span>
              </div>
              <TouchRangeSlider
                ariaLabel="เฟดเสียงออก"
                min={0}
                max={2}
                step={0.1}
                disabled={selectedShot.muted}
                value={fadeOutSec}
                onCommit={(val) =>
                  onUpdateShot(selectedShot.id, { audioFadeOutSec: val })
                }
                className="w-full accent-sky-300"
              />
            </div>
          </div>
        </details>
      </div>

      {/* Per-Shot Thai Voiceover + Live Mic Record */}
      <div className="rounded-lg border border-blue-500/25 bg-blue-950/15 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-blue-200 flex items-center gap-1.5">
            <Mic className="h-3.5 w-3.5 text-blue-400" />
            เสียงพากย์ไทยประจำช็อต
          </span>
          {selectedShot.voiceAssetId && (
            <button
              type="button"
              onClick={() =>
                onUpdateShot(selectedShot.id, {
                  voiceAssetId: undefined,
                  voiceOffsetSec: 0,
                })
              }
              className="text-[11px] text-slate-400 hover:text-red-400 flex items-center gap-0.5 cursor-pointer"
            >
              <X className="h-3 w-3" />
              ถอดเสียงพากย์
            </button>
          )}
        </div>

        {/* Live Mic Record Button */}
        <div className="flex flex-wrap items-center gap-2">
          {isRecording ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="flex-1 min-h-10 lg:min-h-9 animate-pulse"
              onClick={handleStopRecording}
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              หยุดอัดเสียง ({String(Math.floor(recordElapsedSec / 60)).padStart(2, "0")}:
              {String(recordElapsedSec % 60).padStart(2, "0")})
            </Button>
          ) : (
            <Button
              type="button"
              variant="default"
              size="sm"
              className="flex-1 min-h-10 lg:min-h-9 bg-rose-600 hover:bg-rose-500 text-white"
              onClick={() => void handleStartRecording()}
            >
              <Mic className="h-3.5 w-3.5" />
              อัดเสียงพากย์
            </Button>
          )}

          <input
            ref={voiceInputRef}
            type="file"
            accept=".mp3,.wav,.m4a,.webm,audio/*"
            onChange={handleUploadVoiceForShot}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-10 lg:min-h-9 shrink-0"
            disabled={isUploadingVoice || isRecording}
            onClick={() => voiceInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            {isUploadingVoice ? "..." : "อัปโหลด"}
          </Button>
        </div>

        {micError && <p className="text-xs text-red-400">{micError}</p>}

        {/* Video-to-Audio Extraction & Free Thai TTS */}
        <VoiceoverExtrasPanel
          disabled={isRecording}
          onPlaceVoiceAsset={(asset) => {
            onUpdateShot(selectedShot.id, {
              voiceAssetId: asset.id,
              voiceOffsetSec: 0,
              voiceVolume:
                selectedShot.voiceVolume > 0 ? selectedShot.voiceVolume : 1,
            });
            setMicError(null);
          }}
        />

        {/* Select existing voice asset */}
        <select
          aria-label="เลือกเสียงพากย์จากคลังเสียง"
          value={selectedShot.voiceAssetId ?? ""}
          onChange={(e) =>
            onUpdateShot(selectedShot.id, {
              voiceAssetId: e.target.value || undefined,
            })
          }
          className="w-full h-10 lg:h-9 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">-- เลือกไฟล์เสียงพากย์ที่มีอยู่ --</option>
          {voiceAssets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({formatDurationShort(a.durationSec)})
            </option>
          ))}
        </select>

        {selectedShot.voiceAssetId && (
          <div className="space-y-2.5 pt-1">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>ดีเลย์เริ่มพูด</span>
                <span className="font-mono">
                  +{selectedShot.voiceOffsetSec.toFixed(1)} วิ
                </span>
              </div>
              <TouchRangeSlider
                ariaLabel="ดีเลย์เริ่มพูด"
                min={0}
                max={Math.max(1, getShotEffectiveDuration(selectedShot))}
                step={0.1}
                value={selectedShot.voiceOffsetSec}
                onCommit={(val) =>
                  onUpdateShot(selectedShot.id, { voiceOffsetSec: val })
                }
                className="w-full accent-blue-400"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>ระดับเสียงพากย์</span>
                <span className="font-mono">
                  {formatThaiVolumeLabel(selectedShot.voiceVolume)}
                </span>
              </div>
              <TouchRangeSlider
                ariaLabel="ระดับเสียงพากย์"
                min={0}
                max={2}
                step={0.05}
                value={selectedShot.voiceVolume}
                onCommit={(val) =>
                  onUpdateShot(selectedShot.id, { voiceVolume: val })
                }
                className="w-full accent-blue-400"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 4. Color Filters & Adjustments Panel
// ============================================================================

export function EffectsPanel({
  selectedShot,
  onUpdateShot,
}: {
  selectedShot: EditorShot | null;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
}) {
  if (!selectedShot) {
    return (
      <EmptyShotNotice message="เลือกช็อตวิดีโอเพื่อใส่ฟิลเตอร์สี ปรับแสง คอนทราสต์ และความสดสี" />
    );
  }

  const activePreset = getShotFilterPreset(selectedShot);
  const brightness = getShotBrightness(selectedShot);
  const contrast = getShotContrast(selectedShot);
  const saturation = getShotSaturation(selectedShot);

  const handleReset = () => {
    onUpdateShot(selectedShot.id, {
      filterPreset: "none",
      brightness: 0,
      contrast: 1,
      saturation: 1,
    });
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          พรีเซ็ตโทนสี (Color Filter)
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-slate-400"
          onClick={handleReset}
        >
          <RotateCcw className="h-3 w-3" />
          รีเซ็ตสี
        </Button>
      </div>

      {/* Filter Preset Grid */}
      <div className="grid grid-cols-4 sm:grid-cols-4 gap-2">
        {FILTER_PRESETS.map((preset) => {
          const active = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onUpdateShot(selectedShot.id, { filterPreset: preset.id })
              }
              className={cn(
                "rounded-lg border p-1.5 flex flex-col items-center gap-1.5 transition-all cursor-pointer",
                active
                  ? "border-blue-400 bg-blue-600/20 text-white ring-1 ring-blue-400/40"
                  : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              )}
            >
              <div
                className={cn(
                  "w-full h-6 rounded-md bg-gradient-to-br",
                  preset.swatchClass
                )}
              />
              <span className="text-[11px] font-medium truncate max-w-full">
                {preset.labelTh}
              </span>
            </button>
          );
        })}
      </div>

      {/* Fine Adjustments (Collapsed by default under ปรับละเอียด ▾) */}
      <details className="rounded-lg border border-white/[0.08] bg-[#0B0F18]/70 px-3 py-2">
        <summary className="list-none flex items-center justify-between text-xs font-medium text-slate-300 hover:text-sky-200 cursor-pointer select-none">
          <span>ปรับละเอียด (แสง · คอนทราสต์ · สีสด) ▾</span>
          <span className="text-[10px] font-mono tabular-nums text-slate-500">
            {Math.round(contrast * 100)}% / {Math.round(saturation * 100)}%
          </span>
        </summary>
        <div className="space-y-3 pt-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>ความสว่าง (Brightness)</span>
              <span className="font-mono tabular-nums">
                {brightness > 0 ? `+${Math.round(brightness * 100)}` : Math.round(brightness * 100)}%
              </span>
            </div>
            <TouchRangeSlider
              ariaLabel="ความสว่าง"
              min={-0.5}
              max={0.5}
              step={0.05}
              value={brightness}
              onCommit={(val) =>
                onUpdateShot(selectedShot.id, { brightness: val })
              }
              className="w-full accent-sky-300"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>คอนทราสต์ (Contrast)</span>
              <span className="font-mono tabular-nums">{Math.round(contrast * 100)}%</span>
            </div>
            <TouchRangeSlider
              ariaLabel="คอนทราสต์"
              min={0.5}
              max={1.5}
              step={0.05}
              value={contrast}
              onCommit={(val) =>
                onUpdateShot(selectedShot.id, { contrast: val })
              }
              className="w-full accent-sky-300"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>ความอิ่มสี (Saturation)</span>
              <span className="font-mono tabular-nums">{Math.round(saturation * 100)}%</span>
            </div>
            <TouchRangeSlider
              ariaLabel="ความอิ่มสี"
              min={0}
              max={2}
              step={0.05}
              value={saturation}
              onCommit={(val) =>
                onUpdateShot(selectedShot.id, { saturation: val })
              }
              className="w-full accent-sky-300"
            />
          </div>
        </div>
      </details>
    </div>
  );
}

// ============================================================================
// 5. Thai Text / Subtitle Overlay Panel
// ============================================================================

const COLOR_SWATCHES = [
  "#ffffff",
  "#fde047",
  "#38bdf8",
  "#4ade80",
  "#fb7185",
  "#f97316",
];

export function TextOverlayPanel({
  selectedShot,
  onUpdateShot,
}: {
  selectedShot: EditorShot | null;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
}) {
  const shotId = selectedShot?.id ?? null;
  const externalText = selectedShot?.textOverlay?.text ?? "";

  // Local synchronous draft state so Android Gboard Thai IME never drops keystrokes
  // while IndexedDB persists asynchronously.
  const [draftText, setDraftText] = React.useState(externalText);
  const debounceRef = React.useRef<number | null>(null);
  const lastShotIdRef = React.useRef<string | null>(shotId);

  React.useEffect(() => {
    if (lastShotIdRef.current !== shotId) {
      lastShotIdRef.current = shotId;
      setDraftText(externalText);
    } else if (externalText !== draftText && debounceRef.current === null) {
      setDraftText(externalText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotId, externalText]);

  React.useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  if (!selectedShot) {
    return (
      <EmptyShotNotice message="เลือกช็อตวิดีโอเพื่อเพิ่มข้อความหรือซับไตเติลภาษาไทย" />
    );
  }

  const overlay: ShotTextOverlay = {
    ...DEFAULT_TEXT_OVERLAY,
    ...(selectedShot.textOverlay ?? {}),
    text: draftText,
  };

  const commitOverlay = (next: ShotTextOverlay) => {
    onUpdateShot(selectedShot.id, {
      textOverlay: next.text.trim().length > 0 ? next : undefined,
    });
  };

  const patchOverlay = (patch: Partial<ShotTextOverlay>) => {
    const next: ShotTextOverlay = { ...overlay, ...patch };
    if (patch.text !== undefined) {
      setDraftText(patch.text);
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null;
        commitOverlay(next);
      }, 180);
      return;
    }
    commitOverlay(next);
  };

  const handleClearText = () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setDraftText("");
    onUpdateShot(selectedShot.id, { textOverlay: undefined });
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Type className="h-3.5 w-3.5 text-sky-400" />
          ข้อความ / ซับไตเติลภาษาไทย
        </span>
        {draftText.trim() && (
          <button
            type="button"
            onClick={handleClearText}
            className="text-[11px] text-slate-400 hover:text-red-400 flex items-center gap-0.5 cursor-pointer"
          >
            <X className="h-3 w-3" />
            ล้างข้อความ
          </button>
        )}
      </div>

      <textarea
        rows={2}
        aria-label="ข้อความ / ซับไตเติลภาษาไทย"
        placeholder="พิมพ์ข้อความภาษาไทยที่ต้องการแสดงบนช็อตนี้..."
        value={draftText}
        onChange={(e) => patchOverlay({ text: e.target.value })}
        onBlur={() => {
          if (debounceRef.current !== null) {
            window.clearTimeout(debounceRef.current);
            debounceRef.current = null;
            commitOverlay({ ...overlay, text: draftText });
          }
        }}
        className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
      />

      {/* Position */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-slate-400">ตำแหน่งข้อความ</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "top", label: "ด้านบน" },
              { id: "center", label: "ตรงกลาง" },
              { id: "bottom", label: "ด้านล่าง" },
            ] as { id: TextOverlayPosition; label: string }[]
          ).map((pos) => (
            <button
              key={pos.id}
              type="button"
              onClick={() => patchOverlay({ position: pos.id })}
              className={cn(
                "min-h-9 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                overlay.position === pos.id
                  ? "border-sky-400 bg-sky-600/25 text-sky-100"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-100"
              )}
            >
              {pos.label}
            </button>
          ))}
        </div>
      </div>

      {/* Font Size */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-slate-400">ขนาดตัวอักษร</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "sm", label: "เล็ก" },
              { id: "md", label: "กลาง" },
              { id: "lg", label: "ใหญ่" },
            ] as { id: TextOverlayFontSize; label: string }[]
          ).map((sz) => (
            <button
              key={sz.id}
              type="button"
              onClick={() => patchOverlay({ fontSize: sz.id })}
              className={cn(
                "min-h-9 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                overlay.fontSize === sz.id
                  ? "border-sky-400 bg-sky-600/25 text-sky-100"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-100"
              )}
            >
              {sz.label}
            </button>
          ))}
        </div>
      </div>

      {/* Text Color & Box Opacity */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-300">สีตัวอักษร</span>
          <div className="flex items-center gap-1.5">
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`เลือกสี ${hex}`}
                onClick={() => patchOverlay({ color: hex })}
                className={cn(
                  "h-6 w-6 rounded-full border-2 cursor-pointer transition-transform",
                  overlay.color.toLowerCase() === hex
                    ? "border-blue-400 scale-110"
                    : "border-slate-700"
                )}
                style={{ backgroundColor: hex }}
              />
            ))}
            <input
              type="color"
              aria-label="เลือกสีตัวอักษรเพิ่มเติม"
              value={overlay.color}
              onChange={(e) => patchOverlay({ color: e.target.value })}
              className="h-6 w-7 rounded border border-slate-700 bg-transparent cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>ความเข้มกล่องพื้นหลัง</span>
            <span className="font-mono">
              {Math.round(overlay.bgOpacity * 100)}%
            </span>
          </div>
          <TouchRangeSlider
            ariaLabel="ความเข้มกล่องพื้นหลัง"
            min={0}
            max={1}
            step={0.05}
            value={overlay.bgOpacity}
            onCommit={(val) => patchOverlay({ bgOpacity: val })}
            className="w-full accent-sky-400"
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. BGM & Built-in SFX Manager Panel
// ============================================================================

export function BgmSfxPanel({
  audioAssets,
  bgmTracks,
  currentTimeSec = 0,
  totalVideoDurationSec = 0,
  hasSpeedAdjustedShots = false,
  focusedTrackId = null,
  panelMode = "all",
  autoDucking = false,
  duckingLevel = 0.25,
  onUpdateAutoDucking,
  onAddBgmTrack,
  onUpdateBgmTrack,
  onDeleteBgmTrack,
  onSwitchTrackCategory,
  onShowToast,
}: {
  audioAssets: AudioAsset[];
  bgmTracks: EditorTrackAudio[];
  currentTimeSec?: number;
  totalVideoDurationSec?: number;
  hasSpeedAdjustedShots?: boolean;
  focusedTrackId?: string | null;
  panelMode?: "all" | "bgm" | "sfx" | "mixer";
  autoDucking?: boolean;
  duckingLevel?: number;
  onUpdateAutoDucking?: (patch: {
    autoDucking?: boolean;
    duckingLevel?: number;
  }) => void;
  onAddBgmTrack: (audioAsset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onUpdateBgmTrack: (trackId: string, patch: Partial<EditorTrackAudio>) => void;
  onDeleteBgmTrack: (trackId: string) => void;
  onSwitchTrackCategory?: (
    track: EditorTrackAudio,
    nextCategory: AudioAssetCategory
  ) => void;
  onShowToast?: (msg: string) => void;
}) {
  const [pendingDeleteTrackId, setPendingDeleteTrackId] = React.useState<
    string | null
  >(null);
  const [previewingTrackId, setPreviewingTrackId] = React.useState<
    string | null
  >(null);
  const trackAudioElRef = React.useRef<HTMLAudioElement | null>(null);
  const trackAudioUrlRef = React.useRef<string | null>(null);

  const stopTrackPreview = React.useCallback(() => {
    if (trackAudioElRef.current) {
      trackAudioElRef.current.pause();
      trackAudioElRef.current.onended = null;
      trackAudioElRef.current.onerror = null;
      trackAudioElRef.current.removeAttribute("src");
      trackAudioElRef.current = null;
    }
    if (trackAudioUrlRef.current) {
      URL.revokeObjectURL(trackAudioUrlRef.current);
      trackAudioUrlRef.current = null;
    }
    setPreviewingTrackId(null);
  }, []);

  React.useEffect(() => {
    return () => stopTrackPreview();
  }, [stopTrackPreview]);

  const handleToggleTrackPreview = (track: EditorTrackAudio, asset?: AudioAsset) => {
    if (previewingTrackId === track.id) {
      stopTrackPreview();
      return;
    }
    if (!asset?.blob) return;
    stopTrackPreview();
    const url = URL.createObjectURL(asset.blob);
    const el = new Audio(url);
    el.volume = Math.min(1, Math.max(0.05, track.volume));
    trackAudioUrlRef.current = url;
    trackAudioElRef.current = el;
    el.onended = () => stopTrackPreview();
    el.onerror = () => stopTrackPreview();
    setPreviewingTrackId(track.id);
    void el.play().catch(() => stopTrackPreview());
  };
  const audioMap = React.useMemo(
    () => new Map(audioAssets.map((a) => [a.id, a])),
    [audioAssets]
  );

  const placedTrackNames = React.useMemo(() => {
    const names = new Set<string>();
    for (const tr of bgmTracks) {
      const a = audioMap.get(tr.audioAssetId);
      if (a?.name) names.add(a.name);
    }
    return names;
  }, [bgmTracks, audioMap]);

  // Scroll focused audio track into view when tapped directly from Mobile Timeline
  React.useEffect(() => {
    if (!focusedTrackId) return;
    const el = document.querySelector<HTMLElement>(
      `[data-bgm-track-id="${focusedTrackId}"]`
    );
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [focusedTrackId]);

  const showAutoDucking =
    (panelMode === "all" || panelMode === "bgm" || panelMode === "mixer") &&
    Boolean(onUpdateAutoDucking);
  const showCatalog =
    panelMode === "all" || panelMode === "bgm" || panelMode === "sfx";
  const showActiveList = panelMode === "all" || panelMode === "mixer";
  const catalogScope =
    panelMode === "bgm" ? "bgm" : panelMode === "sfx" ? "sfx" : "all";

  return (
    <div className="space-y-4">
      {/* Auto-Ducking Control */}
      {showAutoDucking && onUpdateAutoDucking && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-3 space-y-2.5">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-emerald-200">
                หรี่เพลงอัตโนมัติเมื่อมีเสียงพูด
              </div>
              <div className="text-[10px] text-slate-400">
                ลดความดังเพลง BGM อัตโนมัติช่วงที่มีเสียงพากย์ (Auto-Ducking)
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoDucking}
              onChange={(e) =>
                onUpdateAutoDucking({ autoDucking: e.target.checked })
              }
              className="accent-emerald-500 h-4 w-4 shrink-0 cursor-pointer"
            />
          </label>

          {autoDucking && (
            <details className="pt-1 border-t border-white/[0.08]">
              <summary className="list-none flex items-center justify-between text-[11px] text-slate-300 hover:text-sky-200 cursor-pointer py-1 select-none">
                <span>ปรับละเอียด (ระดับความดังขณะพูด) ▾</span>
                <span className="font-mono tabular-nums text-sky-300">
                  {Math.round(duckingLevel * 100)}%
                </span>
              </summary>
              <div className="pt-2">
                <TouchRangeSlider
                  ariaLabel="ระดับความดังเพลงขณะพูด"
                  min={0.15}
                  max={0.5}
                  step={0.05}
                  showSteppers
                  value={Math.min(0.5, Math.max(0.15, duckingLevel))}
                  onCommit={(val) => onUpdateAutoDucking({ duckingLevel: val })}
                  className="w-full accent-sky-300"
                />
              </div>
            </details>
          )}
        </div>
      )}

      {/* 24-Sound Copyright-Free Catalog + Local Uploads */}
      {showCatalog && (
        <SoundCatalogBrowser
          mode="editor"
          compact
          catalogScope={catalogScope}
          placedTrackNames={placedTrackNames}
          audioAssets={audioAssets}
          currentTimeSec={currentTimeSec}
          onAddTrackToTimeline={onAddBgmTrack}
        />
      )}

      {/* Active BGM / SFX Tracks on Timeline */}
      {showActiveList && (
      <div className="space-y-2 pt-2 border-t border-slate-800">
        <span className="text-xs font-semibold text-slate-300">
          แทร็กเพลง / SFX ที่ใช้งานอยู่ ({bgmTracks.length})
        </span>
        {bgmTracks.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4 rounded-lg border border-dashed border-slate-800">
            ยังไม่มีแทร็ก BGM / SFX ในไทม์ไลน์
          </p>
        ) : (
          <div className="space-y-2">
            {bgmTracks.map((track) => {
              const asset = audioMap.get(track.audioAssetId);
              const isFocused = focusedTrackId === track.id;
              return (
                <div
                  key={track.id}
                  data-bgm-track-id={track.id}
                  className={cn(
                    "rounded-lg border p-2.5 space-y-2 transition-colors",
                    isFocused
                      ? "border-emerald-400 bg-emerald-950/35 ring-1 ring-emerald-400/60"
                      : "border-slate-800 bg-slate-950/60"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        title={asset?.name ?? "ไม่พบไฟล์เสียง"}
                        className="text-xs font-semibold text-slate-100 truncate"
                      >
                        {asset?.name ?? "ไม่พบไฟล์เสียง"}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {track.trackType.toUpperCase()} · เริ่มที่{" "}
                        {track.startTimeSec.toFixed(1)} วิ · ยาว{" "}
                        {Math.max(0.1, track.trimEndSec - track.trimStartSec).toFixed(1)} วิ
                        {track.fadeOutSec && track.fadeOutSec > 0
                          ? ` · เฟดจบ ${track.fadeOutSec.toFixed(1)} วิ`
                          : ""}
                        {track.loop ? " · วนลูปเต็มคลิป" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant={previewingTrackId === track.id ? "destructive" : "secondary"}
                        size="sm"
                        className="h-8 px-2 text-[10px]"
                        disabled={!asset?.blob}
                        onClick={() => handleToggleTrackPreview(track, asset)}
                        aria-label={previewingTrackId === track.id ? "หยุดฟังแทร็กเสียง" : "ฟังตัวอย่างแทร็กเสียง"}
                      >
                        {previewingTrackId === track.id ? (
                          <>
                            <Square className="h-3 w-3 fill-current" />
                            หยุด
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            ฟัง
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant={track.loop ? "default" : "ghost"}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() =>
                          onUpdateBgmTrack(track.id, { loop: !track.loop })
                        }
                        aria-label={track.loop ? "ปิดการวนลูป" : "เปิดวนลูปเต็มคลิป"}
                        title={track.loop ? "วนลูปเต็มคลิปอยู่" : "เปิดวนลูปเต็มคลิป"}
                      >
                        <Repeat className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant={track.muted ? "destructive" : "ghost"}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() =>
                          onUpdateBgmTrack(track.id, { muted: !track.muted })
                        }
                        aria-label={track.muted ? "เปิดเสียงแทร็ก" : "ปิดเสียงแทร็ก"}
                      >
                        {track.muted ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <div className="pl-2 ml-1 border-l border-slate-800">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-slate-400 hover:text-red-400"
                          onClick={() => setPendingDeleteTrackId(track.id)}
                          aria-label="ลบแทร็กเสียง"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">เริ่มที่ (วิ)</span>
                      <NumericInput
                        ariaLabel="เวลาเริ่มต้นแทร็กเสียง (วินาที)"
                        value={track.startTimeSec}
                        min={0}
                        decimals={1}
                        onCommit={(val) =>
                          onUpdateBgmTrack(track.id, {
                            startTimeSec: val,
                          })
                        }
                        className="w-24 h-8 rounded border border-slate-700 bg-slate-900 px-2 text-right font-mono text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>ความดัง</span>
                        <span className="font-mono text-slate-200">
                          {formatThaiVolumeLabel(track.volume)}
                        </span>
                      </div>
                      <TouchRangeSlider
                        ariaLabel="ระดับความดังแทร็กเสียง"
                        min={0}
                        max={2}
                        step={0.05}
                        showSteppers
                        value={track.volume}
                        onCommit={(val) =>
                          onUpdateBgmTrack(track.id, { volume: val })
                        }
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>

                  {/* 1-Tap Fit Audio to Video + 2s Fade Out + Restore Full Source Length + Overflow Badge */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/70">
                    {(() => {
                      const overflowSec = computeAudioOverflowSec({
                        trackStartTimeSec: track.startTimeSec,
                        trackTrimStartSec: track.trimStartSec,
                        trackTrimEndSec: track.trimEndSec,
                        totalVideoDurationSec,
                        loop: track.loop,
                      });
                      return overflowSec > 0.2 ? (
                        <span className="rounded-md border border-amber-500/45 bg-amber-950/45 px-2 py-1 text-[10px] font-mono font-semibold text-amber-300">
                          เกินคลิป +{overflowSec.toFixed(1)} วิ
                        </span>
                      ) : null;
                    })()}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={totalVideoDurationSec <= 0}
                      title={
                        totalVideoDurationSec <= 0
                          ? "กรุณาเพิ่มคลิปวิดีโอหรือภาพก่อนตัดเสียงให้พอดีคลิป"
                          : "ตัดความยาวเสียงให้พอดีกับคลิปและใส่เฟดจบอัตโนมัติ"
                      }
                      onClick={() => {
                        const fitted = computeFitAudioToVideo({
                          trackStartTimeSec: track.startTimeSec,
                          trackTrimStartSec: track.trimStartSec,
                          totalVideoDurationSec,
                        });
                        onUpdateBgmTrack(track.id, {
                          loop: false,
                          trimEndSec: fitted.trimEndSec,
                          fadeOutSec: fitted.fadeOutSec,
                        });
                        if (hasSpeedAdjustedShots) {
                          onShowToast?.(
                            `ตัดเสียงเป็น ${fitted.effectiveDurationSec.toFixed(1)} วิ ตามความยาวคลิปปัจจุบัน (มีคลิปเร่งความเร็วอยู่ — กดคืนความยาวเดิมได้)`
                          );
                        } else {
                          onShowToast?.(
                            `ตัดเสียงพอดีคลิป (${fitted.effectiveDurationSec.toFixed(1)} วิ) พร้อมเฟดจบ ${fitted.fadeOutSec.toFixed(1)} วิ แล้ว`
                          );
                        }
                      }}
                      className="h-8 px-2.5 text-[11px] bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/35 text-emerald-200 disabled:opacity-45"
                    >
                      <Scissors className="h-3 w-3 text-emerald-400" />
                      ตัดเสียงพอดีคลิป + เฟดจบ 2 วิ
                    </Button>
                    {asset && asset.durationSec > track.trimEndSec + 0.5 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const restored = computeRestoreAudioDuration({
                            trackTrimStartSec: track.trimStartSec,
                            sourceDurationSec: asset.durationSec,
                          });
                          onUpdateBgmTrack(track.id, {
                            trimEndSec: restored.trimEndSec,
                            fadeOutSec: restored.fadeOutSec,
                          });
                          onShowToast?.(
                            `คืนความยาวเสียงเดิม (${asset.durationSec.toFixed(1)} วิ) แล้ว`
                          );
                        }}
                        className="h-8 px-2.5 text-[11px] border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/40 text-cyan-200"
                      >
                        <RotateCcw className="h-3 w-3 text-cyan-400" />
                        คืนความยาวเดิม ({asset.durationSec.toFixed(1)} วิ)
                      </Button>
                    )}
                    {totalVideoDurationSec <= 0 && (
                      <span className="text-[10px] text-slate-500">
                        เพิ่มคลิปวิดีโอก่อนใช้งาน
                      </span>
                    )}
                  </div>

                  {/* 1-Tap Track Category Switch (A1 Voice <-> A2 BGM <-> A3 SFX) */}
                  {onSwitchTrackCategory && (
                    <div className="space-y-1 pt-1 border-t border-slate-800/70">
                      <span className="text-[10px] text-slate-400">
                        ย้ายประเภทแทร็กเสียง
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: "voice", label: "เสียงพากย์ (A1)" },
                            { id: "bgm", label: "BGM (A2)" },
                            { id: "sfx", label: "SFX (A3)" },
                          ] as { id: AudioAssetCategory; label: string }[]
                        ).map((cat) => {
                          const isCurrent =
                            (cat.id === "bgm" && track.trackType === "bgm") ||
                            (cat.id === "sfx" && track.trackType === "sfx");
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              disabled={isCurrent}
                              onClick={() =>
                                onSwitchTrackCategory(track, cat.id)
                              }
                              className={cn(
                                "h-7 rounded-md border text-[10px] font-medium transition-colors cursor-pointer disabled:cursor-default",
                                isCurrent
                                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                                  : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-cyan-500/50 hover:text-white"
                              )}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteTrackId)}
        title="ยืนยันลบแทร็กเสียง?"
        description="แทร็กเสียงนี้จะถูกลบออกจากไทม์ไลน์ (ไฟล์เสียงในคลังจะยังคงอยู่)"
        confirmLabel="ยืนยันลบแทร็ก"
        onConfirm={() => {
          if (pendingDeleteTrackId) {
            onDeleteBgmTrack(pendingDeleteTrackId);
            setPendingDeleteTrackId(null);
          }
        }}
        onCancel={() => setPendingDeleteTrackId(null)}
      />
    </div>
  );
}
