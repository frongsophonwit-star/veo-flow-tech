"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Download,
  Film,
  Loader2,
  Lock,
  LogIn,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  type ExportFps,
  type ExportResolution,
} from "@/lib/auth/entitlements";
import { useAuth } from "@/components/auth/auth-provider";
import { renderEngine } from "@/lib/video/render-engine";
import {
  canUseStreamCopy,
  type RenderResolution,
} from "@/lib/video/export-speed";
import {
  computeTimelineLayout,
  formatDurationShort,
} from "@/lib/video/media-helpers";
import type { AudioAsset, EditorProject } from "@/types/studio";
import type { EditorAudioMixerState } from "@/lib/audio/mixer-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  project: EditorProject;
  audioAssets: AudioAsset[];
  mediaBlobMap: Map<string, Blob>;
  audioMixer?: EditorAudioMixerState;
}

const RESOLUTION_LABELS: Record<RenderResolution, { label: string; hint: string }> = {
  "540p": { label: "540p ไวมาก", hint: "โหมดไวมาก · ประหยัดเวลา" },
  "720p": { label: "720p HD", hint: "เรนเดอร์เร็ว เหมาะกับมือถือ" },
  "1080p": { label: "1080p Full HD", hint: "คมชัดมาตรฐาน แนะนำ" },
  "4k": { label: "4K Ultra HD", hint: "คมชัดสูงสุด (ใช้ RAM สูง)" },
};

export function ExportDialog({
  open,
  onClose,
  project,
  audioAssets,
  mediaBlobMap,
  audioMixer,
}: ExportDialogProps) {
  const { user, entitlements, isFirebaseConfigured, signIn } = useAuth();

  const [resolution, setResolution] = React.useState<RenderResolution>(
    entitlements.allowedResolutions.includes("1080p") ? "720p" : "720p"
  );
  const [fps, setFps] = React.useState<ExportFps>(24);
  const [preferStreamCopy, setPreferStreamCopy] = React.useState<boolean>(true);
  const [pricingModalOpen, setPricingModalOpen] = React.useState(false);

  const streamCopyEligible = React.useMemo(
    () =>
      canUseStreamCopy(project, {
        watermarkText: entitlements.watermarkText,
        preferStreamCopy,
      }),
    [project, entitlements.watermarkText, preferStreamCopy]
  );

  // Auto-clamp resolution whenever entitlements change (540p is always allowed for all tiers)
  React.useEffect(() => {
    if (
      resolution !== "540p" &&
      !entitlements.allowedResolutions.includes(resolution as ExportResolution)
    ) {
      setResolution("720p");
    }
  }, [entitlements.allowedResolutions, resolution]);
  const [isRendering, setIsRendering] = React.useState(false);
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [progress, setProgress] = React.useState(0);
  const [stageText, setStageText] = React.useState("");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = React.useState<string | null>(null);
  const [outputBlob, setOutputBlob] = React.useState<Blob | null>(null);
  const [outputSizeBytes, setOutputSizeBytes] = React.useState<number>(0);
  const [shareNotice, setShareNotice] = React.useState<string | null>(null);

  const abortControllerRef = React.useRef<AbortController | null>(null);

  const { totalDurationSec } = React.useMemo(
    () => computeTimelineLayout(project.shots),
    [project.shots]
  );

  // Revoke exported blob URL when changed or unmounted
  React.useEffect(() => {
    return () => {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
    };
  }, [downloadUrl]);

  // Live 1-second heartbeat timer while FFmpeg.wasm is rendering
  React.useEffect(() => {
    if (!isRendering) return;
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRendering]);

  // Reset state when dialog closes
  React.useEffect(() => {
    if (!open) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsRendering(false);
      setProgress(0);
      setStageText("");
      setErrorMessage(null);
      setDownloadUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setOutputBlob(null);
      setOutputSizeBytes(0);
      setShareNotice(null);
    }
  }, [open]);

  if (!open) return null;

  const handleStartExport = async () => {
    setErrorMessage(null);
    setProgress(0);
    setStageText("กำลังเตรียมข้อมูลโปรเจกต์...");
    setDownloadUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setOutputBlob(null);
    setOutputSizeBytes(0);
    setShareNotice(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsRendering(true);

    try {
      const audioBlobs = new Map<string, Blob>();
      const audioDurations = new Map<string, number>();
      for (const a of audioAssets) {
        audioBlobs.set(a.id, a.blob);
        if (a.durationSec > 0) audioDurations.set(a.id, a.durationSec);
      }

      const mp4Blob = await renderEngine.renderProject(
        {
          project,
          audioBlobs,
          audioDurations,
          mediaBlobs: mediaBlobMap,
        },
        {
          resolution,
          fps,
          watermarkText: entitlements.watermarkText,
          preferStreamCopy,
          fastMode: resolution === "540p" || resolution === "720p",
          audioMixer,
          onProgress: (pct, stage) => {
            setProgress(pct);
            setStageText(stage);
          },
          signal: controller.signal,
        }
      );

      const url = URL.createObjectURL(mp4Blob);
      setDownloadUrl(url);
      setOutputBlob(mp4Blob);
      setOutputSizeBytes(mp4Blob.size);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดระหว่างส่งออกวิดีโอ";
      setErrorMessage(msg);
    } finally {
      setIsRendering(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelRender = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const safeFilename = `${(project.name || "veo-flow-export")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .trim()}_${resolution}_${fps}fps.mp4`;

  const mp4ShareFile = React.useMemo(() => {
    if (!outputBlob || typeof File === "undefined") return null;
    try {
      return new File([outputBlob], safeFilename, { type: "video/mp4" });
    } catch {
      return null;
    }
  }, [outputBlob, safeFilename]);

  const canWebShareFile = React.useMemo(() => {
    if (!mp4ShareFile || typeof navigator === "undefined") return false;
    try {
      return Boolean(navigator.canShare?.({ files: [mp4ShareFile] }));
    } catch {
      return false;
    }
  }, [mp4ShareFile]);

  const handleWebShare = async () => {
    if (!mp4ShareFile || typeof navigator === "undefined" || !navigator.share) {
      return;
    }
    setShareNotice(null);
    try {
      await navigator.share({
        title: project.name || "VEO FLOW TECH Video",
        files: [mp4ShareFile],
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return; // User cancelled share sheet cleanly
      }
      setShareNotice(
        "ไม่สามารถเปิดหน้าต่างแชร์ได้ กรุณาใช้ปุ่มดาวน์โหลด MP4 แทน"
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => {
        if (!isRendering) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0B1222] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                ส่งออกวิดีโอ MP4 (H.264 + AAC)
              </h2>
              <p className="text-xs text-slate-400">
                ประมวลผลด้วย FFmpeg.wasm ในเครื่องของคุณ ไม่ต้องอัปโหลดขึ้นเซิร์ฟเวอร์
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isRendering}
            onClick={onClose}
            aria-label="ปิดหน้าต่างส่งออก"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {/* Entitlements Badge */}
          <div
            className={cn(
              "rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5 text-xs",
              entitlements.tier === "owner" || entitlements.tier === "pro"
                ? "border-emerald-500/35 bg-emerald-950/20 text-emerald-200"
                : "border-amber-500/35 bg-amber-950/20 text-amber-200"
            )}
          >
            <ShieldCheck
              className={cn(
                "h-4 w-4 shrink-0",
                entitlements.tier === "owner" || entitlements.tier === "pro"
                  ? "text-emerald-400"
                  : "text-amber-400"
              )}
            />
            <span>
              {entitlements.tier === "owner"
                ? "สิทธิ์เจ้าของระบบ · ปลดล็อก 4K ไร้ลายน้ำ 100%"
                : entitlements.tier === "pro"
                  ? entitlements.labelTh
                  : "รุ่นฟรีส่งออกได้ที่ 720p พร้อมลายน้ำมุมขวาล่าง"}
            </span>
          </div>

          {/* Upgrade Comparison Card for Guest / Free users */}
          {(entitlements.tier === "guest" || entitlements.tier === "free") && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/15 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>อัปเกรดเป็น Pro — ปลดลายน้ำ + 1080p/4K</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!user && isFirebaseConfigured && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    onClick={() => void signIn()}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    เข้าสู่ระบบด้วย Google
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs bg-cyan-600 hover:bg-cyan-500 text-white"
                  onClick={() => setPricingModalOpen((v) => !v)}
                >
                  ดูแพ็กเกจ Pro (เปิดรับชำระเงินเฟส 3)
                </Button>
              </div>

              {pricingModalOpen && (
                <div className="rounded-lg border border-slate-700 bg-slate-950/90 p-3 space-y-2 text-[11px] text-slate-300">
                  <div className="font-semibold text-white">
                    แผนแพ็กเกจที่เตรียมเปิดให้บริการ (เฟส 3):
                  </div>
                  <ul className="list-disc list-inside space-y-1">
                    <li>
                      <strong className="text-cyan-300">แพ็กเกจ Pro รายเดือน:</strong>{" "}
                      159 บาท/เดือน (ส่งออก 1080p / 4K ไร้ลายน้ำ)
                    </li>
                    <li>
                      <strong className="text-emerald-300">แพ็กเกจ Pro ซื้อขาด:</strong>{" "}
                      399 บาท (ใช้ฟีเจอร์ส่งออกไร้ลายน้ำถาวร)
                    </li>
                    <li>
                      <strong className="text-amber-300">เครดิต AI เพิ่มเติม:</strong>{" "}
                      เริ่มต้น 99 บาท (หรือใส่คีย์ส่วนตัว BYOK ใช้ฟรีได้ทันที)
                    </li>
                  </ul>
                  <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                    หมายเหตุ: สำหรับแอป Android บน Google Play Store จะรองรับการชำระเงินผ่าน Google Play Billing อย่างเป็นทางการ
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Summary */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-[11px] text-slate-400">จำนวนช็อต</div>
              <div className="text-sm font-semibold text-white font-mono">
                {project.shots.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-[11px] text-slate-400">ความยาวรวม</div>
              <div className="text-sm font-semibold text-white font-mono">
                {formatDurationShort(totalDurationSec)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-[11px] text-slate-400">สัดส่วนภาพ</div>
              <div className="text-sm font-semibold text-blue-300 font-mono">
                {project.aspectRatio}
              </div>
            </div>
          </div>

          {/* Active Export Speed Mode Indicator */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold text-cyan-200 truncate">
                {streamCopyEligible
                  ? "โหมดด่วนพิเศษพร้อมใช้งาน (ต่อคลิปไม่เรนเดอร์ใหม่)"
                  : `โหมดเรนเดอร์ความเร็วสูง (${resolution} · ${fps}fps)`}
              </p>
              <p className="text-[11px] text-slate-400">
                {streamCopyEligible
                  ? "ใช้ -c:v copy เสร็จไว ~2–5 วินาที (ยังคงเสียงพากย์/เพลงครบ)"
                  : "ใช้ fast_bilinear + ultrafast ลดเวลาเรนเดอร์บนเบราว์เซอร์"}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-cyan-100 shrink-0 cursor-pointer">
              <input
                type="checkbox"
                checked={preferStreamCopy}
                disabled={isRendering}
                onChange={(e) => setPreferStreamCopy(e.target.checked)}
                className="accent-cyan-400"
              />
              ด่วนพิเศษ
            </label>
          </div>

          {/* Resolution Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">
              ความละเอียด (Resolution)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(["540p", "720p", "1080p", "4k"] as RenderResolution[]).map((res) => {
                const allowed =
                  res === "540p" ||
                  entitlements.allowedResolutions.includes(res as ExportResolution);
                const selected = resolution === res;
                return (
                  <button
                    key={res}
                    type="button"
                    disabled={isRendering || !allowed}
                    onClick={() => {
                      setResolution(res);
                      if (res === "540p") setFps(24);
                    }}
                    className={cn(
                      "rounded-xl border p-2.5 text-left transition-colors cursor-pointer disabled:opacity-45",
                      selected
                        ? "border-blue-500 bg-blue-600/20 text-white"
                        : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                      <span>{RESOLUTION_LABELS[res].label}</span>
                      {!allowed && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 border border-amber-500/40 px-1 py-0.5 text-[9px] text-amber-300">
                          <Lock className="h-2.5 w-2.5" />
                          Pro
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {RESOLUTION_LABELS[res].hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FPS Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">
              เฟรมเรต (FPS)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([24, 30] as ExportFps[]).map((f) => {
                const allowed = entitlements.allowedFps.includes(f);
                const selected = fps === f;
                return (
                  <button
                    key={f}
                    type="button"
                    disabled={isRendering || !allowed}
                    onClick={() => setFps(f)}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45",
                      selected
                        ? "border-blue-500 bg-blue-600/20 text-white"
                        : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
                    )}
                  >
                    {f} fps {f === 24 ? "(เร็วกว่า 25%)" : "(ลื่นไหลมาตรฐาน)"}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Progress Area with Live Elapsed Heartbeat Timer */}
          {(isRendering || progress > 0) && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-200 flex items-center gap-1.5 min-w-0">
                  {isRendering ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-emerald-400 animate-ping shrink-0"
                      />
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400 shrink-0" />
                    </>
                  ) : downloadUrl ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  ) : null}
                  <span className="truncate">
                    {isRendering
                      ? `ใช้เวลา ${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(elapsedSec % 60).padStart(2, "0")} · ${stageText || "กำลังประมวลผล..."}`
                      : stageText || "กำลังประมวลผล..."}
                  </span>
                </span>
                <span className="font-mono text-blue-300 shrink-0">
                  {progress}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                />
              </div>
            </div>
          )}

          {/* Error */}
          {errorMessage && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/25 p-3 flex items-start gap-2 text-xs text-red-200">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Ready Download & Web Share Box */}
          {downloadUrl && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-200">
                    ไฟล์ MP4 พร้อมดาวน์โหลดแล้ว!
                  </p>
                  <p className="text-[11px] font-mono text-emerald-300/80 truncate">
                    {safeFilename} · {(outputSizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  {canWebShareFile && (
                    <Button
                      type="button"
                      onClick={() => void handleWebShare()}
                      className="min-h-10 px-3 text-xs font-semibold bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white"
                    >
                      <Share2 className="h-4 w-4" />
                      แชร์คลิปทันที (TikTok / LINE)
                    </Button>
                  )}
                  <a
                    href={downloadUrl}
                    download={safeFilename}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-950/50 text-xs font-medium px-3 min-h-10 w-full sm:w-auto transition-all"
                  >
                    <Download className="h-4 w-4" />
                    ดาวน์โหลด MP4
                  </a>
                </div>
              </div>
              {shareNotice && (
                <p className="text-[11px] text-amber-300">{shareNotice}</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-800 bg-slate-950/60">
          <Badge variant="secondary" className="text-[11px]">
            {entitlements.watermarkText
              ? "มีลายน้ำ (รุ่นฟรี)"
              : entitlements.tier === "owner"
                ? "ไร้ลายน้ำ (Owner)"
                : "ไร้ลายน้ำ (Pro)"}
          </Badge>

          <div className="flex items-center gap-2">
            {isRendering ? (
              <Button
                type="button"
                variant="destructive"
                onClick={handleCancelRender}
              >
                ยกเลิกการเรนเดอร์
              </Button>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={onClose}>
                  ปิด
                </Button>
                <Button
                  type="button"
                  disabled={project.shots.length === 0}
                  onClick={() => void handleStartExport()}
                >
                  <Film className="h-4 w-4" />
                  {downloadUrl ? "เรนเดอร์ใหม่อีกครั้ง" : "เริ่มส่งออก MP4"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
