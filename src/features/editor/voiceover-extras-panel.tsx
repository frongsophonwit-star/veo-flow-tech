"use client";

import * as React from "react";
import {
  FileAudio,
  Loader2,
  Play,
  Plus,
  Square,
  Volume2,
} from "lucide-react";
import { createAudioAsset, db } from "@/lib/db/database";
import { findDuplicateAudioAsset } from "@/lib/audio/audio-utils";
import { extractAudioFromVideo } from "@/lib/audio/extract-audio";
import {
  TTS_MAX_CHARS,
  type ThaiTtsVoice,
} from "@/lib/audio/tts-validator";
import { probeAudioDuration } from "@/lib/video/media-helpers";
import type { AudioAsset } from "@/types/studio";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TTS_SPEED_OPTIONS = [0.9, 1.0, 1.15, 1.25] as const;

interface VoiceoverExtrasPanelProps {
  /** Called after saving an extracted or TTS voice AudioAsset to Dexie so the editor places it on A1 at playhead. */
  onPlaceVoiceAsset: (asset: AudioAsset, toastMessageTh: string) => void;
  disabled?: boolean;
}

export function VoiceoverExtrasPanel({
  onPlaceVoiceAsset,
  disabled = false,
}: VoiceoverExtrasPanelProps) {
  // Video-to-Audio Extraction state
  const extractInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isExtracting, setIsExtracting] = React.useState(false);
  const [extractProgress, setExtractProgress] = React.useState(0);
  const [extractError, setExtractError] = React.useState<string | null>(null);

  // Free Thai TTS state
  const [ttsText, setTtsText] = React.useState("");
  const [ttsVoice, setTtsVoice] = React.useState<ThaiTtsVoice>("female");
  const [ttsRate, setTtsRate] = React.useState<number>(1.0);
  const [isGeneratingTts, setIsGeneratingTts] = React.useState(false);
  const [isPlacingTts, setIsPlacingTts] = React.useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = React.useState(false);
  const [ttsError, setTtsError] = React.useState<string | null>(null);
  const [localSuccessMsg, setLocalSuccessMsg] = React.useState<string | null>(
    null
  );

  const flashSuccess = React.useCallback((msg: string) => {
    setLocalSuccessMsg(msg);
    window.setTimeout(() => {
      setLocalSuccessMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Cache last generated TTS blob for current (text + voice + rate)
  const lastTtsRef = React.useRef<{
    signature: string;
    blob: Blob;
  } | null>(null);
  const audioElRef = React.useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = React.useRef<string | null>(null);

  const stopPreview = React.useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.removeAttribute("src");
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setIsPlayingPreview(false);
  }, []);

  React.useEffect(() => {
    return () => stopPreview();
  }, [stopPreview]);

  const handleExtractFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setExtractError(null);
    setIsExtracting(true);
    setExtractProgress(5);

    try {
      const extracted = await extractAudioFromVideo(file, (pct) => {
        setExtractProgress(pct);
      });
      const baseName = file.name.replace(/\.[^/.]+$/, "").trim() || "เสียงจากวิดีโอ";
      const assetName = `เสียง: ${baseName}`;
      const existingList = await db.audioAssets.toArray();
      const duplicate = findDuplicateAudioAsset(existingList, {
        name: assetName,
        sizeBytes: extracted.blob.size,
        durationSec: extracted.durationSec,
      });
      const targetAsset =
        duplicate ??
        (await createAudioAsset({
          name: assetName,
          category: "voice",
          mimeType: extracted.mimeType,
          durationSec: extracted.durationSec,
          blob: extracted.blob,
        }));
      const msg = duplicate
        ? "ใช้ไฟล์เสียงที่มีอยู่แล้วในคลัง และวางลงไทม์ไลน์ (A1) แล้ว"
        : "ดึงเสียงจากวิดีโอและวางลงไทม์ไลน์ (A1) แล้ว";
      onPlaceVoiceAsset(targetAsset, msg);
      flashSuccess(msg);
    } catch (err) {
      setExtractError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถแยกเสียงจากไฟล์วิดีโอนี้ได้ กรุณาลองไฟล์อื่น"
      );
    } finally {
      setIsExtracting(false);
      setExtractProgress(0);
    }
  };

  const fetchOrReuseTtsBlob = async (): Promise<Blob> => {
    const trimmed = ttsText.trim();
    if (!trimmed) {
      throw new Error("กรุณาพิมพ์บทพากย์ภาษาไทยก่อนสร้างเสียง");
    }
    if (trimmed.length > TTS_MAX_CHARS) {
      throw new Error(`ข้อความยาวเกิน ${TTS_MAX_CHARS} ตัวอักษร`);
    }

    const signature = `${ttsVoice}|${ttsRate}|${trimmed}`;
    if (lastTtsRef.current?.signature === signature) {
      return lastTtsRef.current.blob;
    }

    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: trimmed,
        voice: ttsVoice,
        rate: ttsRate,
      }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(
        errData.error || "ไม่สามารถสร้างเสียงพากย์ได้ในขณะนี้ กรุณาลองใหม่"
      );
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      throw new Error("ไม่ได้รับไฟล์เสียงจากระบบสร้างเสียงพากย์");
    }

    lastTtsRef.current = { signature, blob };
    return blob;
  };

  const handlePreviewTts = async () => {
    if (isPlayingPreview) {
      stopPreview();
      return;
    }

    setTtsError(null);
    setIsGeneratingTts(true);
    try {
      const blob = await fetchOrReuseTtsBlob();
      stopPreview();

      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;

      if (!audioElRef.current) {
        audioElRef.current = new Audio();
      }
      const el = audioElRef.current;
      el.src = url;
      el.playbackRate = ttsRate;
      el.onended = () => setIsPlayingPreview(false);
      el.onerror = () => {
        setIsPlayingPreview(false);
        setTtsError("ไม่สามารถเล่นตัวอย่างเสียงพากย์ได้");
      };
      await el.play();
      setIsPlayingPreview(true);
    } catch (err) {
      setTtsError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถสร้างและเล่นตัวอย่างเสียงพากย์ได้"
      );
    } finally {
      setIsGeneratingTts(false);
    }
  };

  const handlePlaceTtsToTimeline = async () => {
    setTtsError(null);
    setIsPlacingTts(true);
    try {
      const blob = await fetchOrReuseTtsBlob();
      const rawDuration = await probeAudioDuration(blob);
      const durationSec = Math.max(0.5, rawDuration);
      const shortTitle = ttsText.trim().slice(0, 28);
      const voiceLabel = ttsVoice === "male" ? "ชาย" : "หญิง";

      const created = await createAudioAsset({
        name: `TTS (${voiceLabel}): ${shortTitle}`,
        category: "voice",
        mimeType: "audio/mpeg",
        durationSec,
        blob,
      });

      const msg = "วางเสียงพากย์ลงไทม์ไลน์แล้ว";
      onPlaceVoiceAsset(created, msg);
      flashSuccess(msg);
    } catch (err) {
      setTtsError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกเสียงพากย์ลงไทม์ไลน์ได้"
      );
    } finally {
      setIsPlacingTts(false);
    }
  };

  const charCount = ttsText.length;
  const overLimit = charCount > TTS_MAX_CHARS;

  return (
    <div className="space-y-3 pt-2 border-t border-slate-800/80">
      {/* 1. Video-to-Audio Extraction (0 Baht Client-Side FFmpeg.wasm) */}
      <div className="space-y-1.5">
        <input
          ref={extractInputRef}
          type="file"
          accept="video/*,audio/*"
          onChange={(e) => void handleExtractFile(e)}
          className="hidden"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || isExtracting}
          onClick={() => extractInputRef.current?.click()}
          className="w-full min-h-[44px] lg:min-h-9 text-xs font-medium justify-center border border-slate-700/90 bg-slate-900/90 hover:bg-slate-800"
        >
          {isExtracting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
              กำลังแยกเสียงจากวิดีโอ... {extractProgress}%
            </>
          ) : (
            <>
              <FileAudio className="h-3.5 w-3.5 text-cyan-400" />
              ดึงเสียงจากวิดีโอ (.mp4/.mov)
            </>
          )}
        </Button>

        {isExtracting && (
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-cyan-500 transition-all duration-150"
              style={{ width: `${Math.max(5, extractProgress)}%` }}
            />
          </div>
        )}

        {extractError && (
          <p className="text-xs text-rose-400" role="alert">
            {extractError}
          </p>
        )}
      </div>

      {/* 2. Free Thai Text-to-Speech (TTS) */}
      <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/10 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
            <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
            แปลงข้อความเป็นเสียง (TTS)
          </span>
          <span
            className={cn(
              "text-[11px] font-mono",
              overLimit ? "text-rose-400 font-semibold" : "text-slate-400"
            )}
          >
            {charCount}/{TTS_MAX_CHARS}
          </span>
        </div>

        <textarea
          rows={3}
          value={ttsText}
          onChange={(e) => setTtsText(e.target.value)}
          placeholder="พิมพ์บทพากย์ภาษาไทยที่นี่ เช่น สวัสดีครับ วันนี้เราจะมาดู..."
          className="w-full rounded-lg border border-slate-700 bg-slate-950/90 p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 resize-y"
        />

        {/* Voice Toggle Pills */}
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "female", label: "เสียงผู้หญิง (ไทย)" },
              { id: "male", label: "เสียงผู้ชาย (ไทย)" },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setTtsVoice(v.id)}
              className={cn(
                "h-8 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer",
                ttsVoice === v.id
                  ? "border-cyan-500 bg-cyan-600/20 text-cyan-200"
                  : "border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200"
              )}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Speed Pills */}
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] text-slate-400 shrink-0">ความเร็ว:</span>
          <div className="grid grid-cols-4 gap-1 flex-1">
            {TTS_SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setTtsRate(spd)}
                className={cn(
                  "h-7 rounded-md border text-[11px] font-mono transition-colors cursor-pointer",
                  ttsRate === spd
                    ? "border-cyan-500 bg-cyan-600/20 text-cyan-200"
                    : "border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200"
                )}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {ttsError && (
          <p className="text-xs text-rose-400" role="alert">
            {ttsError}
          </p>
        )}

        {localSuccessMsg && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-2.5 py-1.5"
          >
            {localSuccessMsg}
          </p>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || isGeneratingTts || isPlacingTts || overLimit || !ttsText.trim()}
            onClick={() => void handlePreviewTts()}
            className="min-h-[44px] lg:min-h-9 text-xs"
          >
            {isGeneratingTts ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                กำลังสร้างเสียง...
              </>
            ) : isPlayingPreview ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current text-rose-400" />
                หยุดฟังตัวอย่าง
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                สร้างและฟังตัวอย่าง
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={disabled || isGeneratingTts || isPlacingTts || overLimit || !ttsText.trim()}
            onClick={() => void handlePlaceTtsToTimeline()}
            className="min-h-[44px] lg:min-h-9 text-xs bg-cyan-600 hover:bg-cyan-500 text-white"
          >
            {isPlacingTts ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                กำลังวางลง A1...
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                + วางลงไทม์ไลน์ (A1)
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
