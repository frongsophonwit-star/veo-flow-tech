"use client";

import * as React from "react";
import Link from "next/link";
import {
  Check,
  Download,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Wand2,
} from "lucide-react";
import { buildByokHeaders, getByokKeys } from "@/lib/ai/byok-storage";
import { useAuth } from "@/components/auth/auth-provider";
import { BUILTIN_SOUND_CATALOG } from "@/lib/audio/sound-catalog";
import type {
  AiImageStyle,
  EditAssistPlan,
} from "@/lib/ai/editor-ai-schemas";
import type { EditorAspectRatio, EditorShot } from "@/types/studio";
import { getShotEffectiveDuration, getShotSpeed } from "@/lib/video/media-helpers";
import { getShotFilterPreset } from "@/lib/video/effects";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AiSubTab = "edit" | "image";

interface AiAssistPanelProps {
  shots: EditorShot[];
  aspectRatio: EditorAspectRatio;
  compact?: boolean;
  onApplyAiPlan: (plan: EditAssistPlan) => Promise<void>;
  onAddImageShot: (params: {
    imageDataUrl: string;
    mimeType: string;
    title: string;
    durationSec?: number;
  }) => Promise<void>;
}

const STARTER_EDIT_CHIPS = [
  "แต่งโทนไซไฟ + เสียงอวกาศ",
  "ทำสไตล์คลิปสั้น TikTok กระชับ",
  "ใส่ซับหัวข้อไทยทุกช็อต",
  "จัดโทนภาพยนตร์ดราม่า",
];

const IMAGE_STYLE_OPTIONS: { id: AiImageStyle; labelTh: string }[] = [
  { id: "cinematic", labelTh: "ภาพยนตร์" },
  { id: "anime", labelTh: "อนิเมะ" },
  { id: "scifi", labelTh: "ไซไฟ" },
  { id: "realistic", labelTh: "สมจริง" },
  { id: "thumbnail", labelTh: "ปกคลิป" },
];

export function AiAssistPanel({
  shots,
  aspectRatio,
  compact = false,
  onApplyAiPlan,
  onAddImageShot,
}: AiAssistPanelProps) {
  const [subTab, setSubTab] = React.useState<AiSubTab>("edit");
  const [hasByokGemini, setHasByokGemini] = React.useState(false);
  const { entitlements, getAuthHeaders } = useAuth();

  // Edit Assist state
  const [instruction, setInstruction] = React.useState("");
  const [isRunningEdit, setIsRunningEdit] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [pendingPlan, setPendingPlan] = React.useState<EditAssistPlan | null>(
    null
  );
  const [isApplyingPlan, setIsApplyingPlan] = React.useState(false);
  const [appliedNotice, setAppliedNotice] = React.useState(false);

  // Image Generation state
  const [imagePrompt, setImagePrompt] = React.useState("");
  const [imageStyle, setImageStyle] = React.useState<AiImageStyle>("cinematic");
  const [isGeneratingImage, setIsGeneratingImage] = React.useState(false);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = React.useState<{
    imageDataUrl: string;
    mimeType: string;
    promptTitle: string;
  } | null>(null);
  const [addedImageNotice, setAddedImageNotice] = React.useState(false);

  React.useEffect(() => {
    const keys = getByokKeys();
    setHasByokGemini(Boolean(keys.geminiKey));
  }, []);

  const editCostBadge = hasByokGemini
    ? "ฟรี (คีย์ส่วนตัว)"
    : entitlements.tier === "owner"
      ? "โหมดเจ้าของ (ฟรี)"
      : "ใช้ 1 เครดิต";

  const imageCostBadge = hasByokGemini
    ? "ฟรี (คีย์ส่วนตัว)"
    : entitlements.tier === "owner"
      ? "โหมดเจ้าของ (ฟรี)"
      : "ใช้ 2 เครดิต";

  const handleRunEditAssist = async (customPrompt?: string) => {
    const text = (customPrompt ?? instruction).trim();
    if (!text) return;
    if (shots.length === 0) {
      setEditError("กรุณาเพิ่มคลิปหรือภาพลงไทม์ไลน์อย่างน้อย 1 ช็อตก่อนใช้ผู้ช่วยตัดแต่ง");
      return;
    }

    setIsRunningEdit(true);
    setEditError(null);
    setPendingPlan(null);
    setAppliedNotice(false);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/ai/edit-assist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
          ...buildByokHeaders(),
        },
        body: JSON.stringify({
          instruction: text,
          aspectRatio,
          shots: shots.map((s) => ({
            id: s.id,
            order: s.order,
            title: s.title,
            durationSec: getShotEffectiveDuration(s),
            currentFilter: getShotFilterPreset(s),
            currentSpeed: getShotSpeed(s),
            currentText: s.textOverlay?.text || undefined,
          })),
          availableSoundIds: BUILTIN_SOUND_CATALOG.map((item) => item.id),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setEditError(
          data.errorTh || "ไม่สามารถสร้างแผนการตัดต่อจาก AI ได้ กรุณาลองใหม่"
        );
        return;
      }

      setPendingPlan(data.plan as EditAssistPlan);
    } catch {
      setEditError("ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ AI ได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsRunningEdit(false);
    }
  };

  const handleConfirmApplyPlan = async () => {
    if (!pendingPlan) return;
    setIsApplyingPlan(true);
    try {
      await onApplyAiPlan(pendingPlan);
      setAppliedNotice(true);
      setPendingPlan(null);
      window.setTimeout(() => setAppliedNotice(false), 2500);
    } finally {
      setIsApplyingPlan(false);
    }
  };

  const handleGenerateImage = async () => {
    const prompt = imagePrompt.trim();
    if (!prompt) return;

    setIsGeneratingImage(true);
    setImageError(null);
    setAddedImageNotice(false);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/ai/generate-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
          ...buildByokHeaders(),
        },
        body: JSON.stringify({
          prompt,
          style: imageStyle,
          aspectRatio,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setImageError(
          data.errorTh || "ไม่สามารถสร้างภาพ AI ได้ในขณะนี้ กรุณาลองใหม่"
        );
        return;
      }

      setGeneratedImage({
        imageDataUrl: data.imageDataUrl,
        mimeType: data.mimeType || "image/png",
        promptTitle: prompt.slice(0, 36),
      });
    } catch {
      setImageError("ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์สร้างภาพได้");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleAddGeneratedImage = async () => {
    if (!generatedImage) return;
    await onAddImageShot({
      imageDataUrl: generatedImage.imageDataUrl,
      mimeType: generatedImage.mimeType,
      title: generatedImage.promptTitle || "ภาพจาก AI",
      durationSec: 4,
    });
    setAddedImageNotice(true);
    window.setTimeout(() => setAddedImageNotice(false), 2000);
  };

  return (
    <div className="space-y-2.5">
      {/* Sub-tabs: ช่วยตัดแต่งคลิป | เจนภาพลงคลิป */}
      <div className="grid grid-cols-2 rounded-lg border border-[#242933] bg-[#12151b] p-0.5 gap-1">
        <button
          type="button"
          onClick={() => setSubTab("edit")}
          className={cn(
            "h-7 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer",
            subTab === "edit"
              ? "bg-cyan-600/25 text-cyan-200"
              : "text-slate-400 hover:text-slate-200"
          )}
        >
          <Wand2 className="h-3 w-3 shrink-0" />
          <span className="truncate">ช่วยตัดแต่งคลิป</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("image")}
          className={cn(
            "h-7 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer",
            subTab === "image"
              ? "bg-purple-600/25 text-purple-200"
              : "text-slate-400 hover:text-slate-200"
          )}
        >
          <ImageIcon className="h-3 w-3 shrink-0" />
          <span className="truncate">เจนภาพลงคลิป</span>
        </button>
      </div>

      {/* Mode / Cost Info Strip */}
      <div className="flex items-center justify-between gap-1 text-[10px] px-1">
        <span className="rounded-full border border-emerald-500/35 bg-emerald-950/35 px-2 py-0.5 font-medium text-emerald-300">
          {subTab === "edit" ? editCostBadge : imageCostBadge}
        </span>
        <Link
          href="/settings"
          className="text-cyan-400 hover:underline"
        >
          ตั้งค่าคีย์ BYOK
        </Link>
      </div>

      {subTab === "edit" ? (
        <div className="space-y-2.5">
          <textarea
            rows={compact ? 2 : 3}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="พิมพ์คำสั่งภาษาไทย เช่น ปรับโทนไซไฟ ใส่ทรานซิชันเฟดดำ และเปิดหรี่เพลงอัตโนมัติ..."
            className="w-full rounded-lg border border-[#2a303c] bg-[#0f1115] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 resize-none"
          />

          {/* 4 One-Click Starter Chips */}
          <div className="flex flex-wrap gap-1">
            {STARTER_EDIT_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isRunningEdit}
                onClick={() => {
                  setInstruction(chip);
                  void handleRunEditAssist(chip);
                }}
                className="rounded-md border border-[#2a303c] bg-[#12151b] hover:border-cyan-500/50 hover:text-cyan-200 px-2 py-1 text-[10px] text-slate-300 transition-colors cursor-pointer text-left"
              >
                {chip}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            className="w-full h-8 text-xs bg-cyan-600 hover:bg-cyan-500 text-white"
            disabled={isRunningEdit || !instruction.trim()}
            onClick={() => void handleRunEditAssist()}
          >
            {isRunningEdit ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                AI กำลังวางแผนตัดแต่ง...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                ให้ AI ช่วยวางแผนตัดแต่ง
              </>
            )}
          </Button>

          {editError && (
            <p className="text-[11px] text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-2.5 py-2">
              {editError}
            </p>
          )}

          {appliedNotice && (
            <p className="text-[11px] text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-2.5 py-2 flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" />
              ปรับแต่งเรียบร้อยแล้ว! กด Ctrl+Z หรือปุ่มย้อนกลับได้ตลอดเวลา
            </p>
          )}

          {pendingPlan && (
            <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/20 p-2.5 space-y-2">
              <div className="text-[11px] font-semibold text-cyan-200">
                สรุปแผนการปรับแต่งจาก AI:
              </div>
              <p className="text-[11px] text-slate-200 leading-relaxed">
                {pendingPlan.summaryThai}
              </p>
              <div className="text-[10px] text-slate-400 flex flex-wrap gap-2">
                {pendingPlan.shotUpdates && pendingPlan.shotUpdates.length > 0 && (
                  <span>ปรับช็อต {pendingPlan.shotUpdates.length} รายการ</span>
                )}
                {pendingPlan.recommendedSoundIds &&
                  pendingPlan.recommendedSoundIds.length > 0 && (
                    <span>
                      เพิ่มเสียง {pendingPlan.recommendedSoundIds.length} รายการ
                    </span>
                  )}
                {pendingPlan.projectUpdates?.autoDucking !== undefined && (
                  <span>
                    หรี่เพลงอัตโนมัติ:{" "}
                    {pendingPlan.projectUpdates.autoDucking ? "เปิด" : "ปิด"}
                  </span>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                className="w-full h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                disabled={isApplyingPlan}
                onClick={() => void handleConfirmApplyPlan()}
              >
                <Check className="h-3.5 w-3.5" />
                {isApplyingPlan ? "กำลังปรับแต่ง..." : "ใช้การปรับแต่งนี้"}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <textarea
            rows={compact ? 2 : 3}
            value={imagePrompt}
            onChange={(e) => setImagePrompt(e.target.value)}
            placeholder="อธิบายภาพที่ต้องการเจน เช่น เมืองกรุงเทพฯ ยุคอนาคตฝนตก แสงนีออนไซไฟ..."
            className="w-full rounded-lg border border-[#2a303c] bg-[#0f1115] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 resize-none"
          />

          {/* Style Pills */}
          <div className="flex flex-wrap gap-1">
            {IMAGE_STYLE_OPTIONS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setImageStyle(st.id)}
                className={cn(
                  "h-6 px-2 rounded-md border text-[10px] font-medium transition-colors cursor-pointer",
                  imageStyle === st.id
                    ? "border-purple-400 bg-purple-600/25 text-purple-100"
                    : "border-[#242933] bg-[#12151b] text-slate-400 hover:text-slate-200"
                )}
              >
                {st.labelTh}
              </button>
            ))}
            <span className="ml-auto text-[10px] font-mono text-slate-400 self-center">
              {aspectRatio}
            </span>
          </div>

          <Button
            type="button"
            size="sm"
            className="w-full h-8 text-xs bg-purple-600 hover:bg-purple-500 text-white"
            disabled={isGeneratingImage || !imagePrompt.trim()}
            onClick={() => void handleGenerateImage()}
          >
            {isGeneratingImage ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                กำลังสร้างภาพด้วย AI...
              </>
            ) : (
              <>
                <ImageIcon className="h-3.5 w-3.5" />
                เจนภาพ AI ({aspectRatio})
              </>
            )}
          </Button>

          {imageError && (
            <p className="text-[11px] text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-2.5 py-2">
              {imageError}
            </p>
          )}

          {generatedImage && (
            <div className="rounded-lg border border-purple-500/40 bg-[#12151b] p-2 space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={generatedImage.imageDataUrl}
                alt={generatedImage.promptTitle}
                className="w-full rounded-md border border-[#242933] object-contain max-h-40 bg-black"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-500 text-white"
                  onClick={() => void handleAddGeneratedImage()}
                >
                  {addedImageNotice ? (
                    <>
                      <Check className="h-3 w-3" />
                      เพิ่มแล้ว!
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      เพิ่มลงไทม์ไลน์ (4 วิ)
                    </>
                  )}
                </Button>
                <a
                  href={generatedImage.imageDataUrl}
                  download={`veoflow-ai-${Date.now()}.png`}
                  className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md border border-[#2a303c] bg-[#1a1e27] hover:bg-[#232936] text-[10px] font-medium text-slate-200"
                >
                  <Download className="h-3 w-3" />
                  ดาวน์โหลดภาพ
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
