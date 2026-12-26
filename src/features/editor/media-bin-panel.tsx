"use client";

import * as React from "react";
import {
  Bot,
  Film,
  FolderOpen,
  Music,
  Plus,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import {
  formatDurationShort,
  getShotEffectiveDuration,
} from "@/lib/video/media-helpers";
import {
  FILTER_PRESETS,
  getShotFilterPreset,
  getShotTransitionOut,
  TRANSITION_OPTIONS,
} from "@/lib/video/effects";
import {
  SoundCatalogBrowser,
  type AddAudioTrackOptions,
} from "@/features/audio/sound-catalog-browser";
import { AiAssistPanel } from "./ai-assist-panel";
import type { EditAssistPlan } from "@/lib/ai/editor-ai-schemas";
import type { AudioAsset, EditorAspectRatio, EditorShot } from "@/types/studio";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type MediaBinTab = "media" | "audio" | "effects" | "ai";

interface MediaBinPanelProps {
  shots: EditorShot[];
  aspectRatio: EditorAspectRatio;
  selectedShot: EditorShot | null;
  selectedShotId: string | null;
  audioAssets: AudioAsset[];
  currentTimeSec: number;
  isImporting: boolean;
  showAiTab?: boolean;
  onUploadVideos: (files: FileList) => void;
  onOpenLibraryPicker: () => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onDuplicateShot: (shotId: string) => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onAddBgmTrack: (audioAsset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onApplyAiPlan: (plan: EditAssistPlan) => Promise<void>;
  onAddImageShot: (params: {
    imageDataUrl: string;
    mimeType: string;
    title: string;
    durationSec?: number;
  }) => Promise<void>;
}

export function MediaBinPanel({
  shots,
  aspectRatio,
  selectedShot,
  selectedShotId,
  audioAssets,
  currentTimeSec,
  isImporting,
  showAiTab = true,
  onUploadVideos,
  onOpenLibraryPicker,
  onSelectShotAndSeek,
  onDuplicateShot,
  onUpdateShot,
  onAddBgmTrack,
  onApplyAiPlan,
  onAddImageShot,
}: MediaBinPanelProps) {
  const [activeTab, setActiveTab] = React.useState<MediaBinTab>("media");
  const videoInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!showAiTab && activeTab === "ai") {
      setActiveTab("media");
    }
  }, [showAiTab, activeTab]);

  return (
    <div className="h-full flex flex-col bg-[#161920] overflow-hidden">
      {/* Hidden file input (supports video + images) */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadVideos(e.target.files);
          }
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* Panel Header */}
      <div className="h-8 px-2.5 border-b border-[#242933] bg-[#12151b] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] font-semibold text-slate-300 truncate">
          คลังสื่อและเครื่องมือ
        </span>
      </div>

      {/* Compact Tabs: สื่อ | เสียง/SFX | เอฟเฟกต์ | ผู้ช่วย AI */}
      <div
        className={cn(
          "grid border-b border-[#242933] bg-[#12151b] p-1 gap-1 shrink-0",
          showAiTab ? "grid-cols-4" : "grid-cols-3"
        )}
      >
        {(
          [
            { id: "media", label: "สื่อ", icon: Film },
            { id: "audio", label: "เสียง/SFX", icon: Music },
            { id: "effects", label: "เอฟเฟกต์", icon: Sparkles },
            ...(showAiTab
              ? [{ id: "ai" as MediaBinTab, label: "ผู้ช่วย AI", icon: Bot }]
              : []),
          ] as {
            id: MediaBinTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "h-7 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer",
                active
                  ? "bg-cyan-600/20 text-cyan-200 border border-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200 hover:bg-[#1e232d] border border-transparent"
              )}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Internal Scroll Area */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
        {activeTab === "media" && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                type="button"
                size="sm"
                className="h-8 text-[11px] px-2 bg-cyan-600 hover:bg-cyan-500 text-white"
                disabled={isImporting}
                onClick={() => videoInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                {isImporting ? "นำเข้า..." : "อัปโหลดคลิป"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-8 text-[11px] px-2 bg-[#1f2430] hover:bg-[#2a303e] border border-[#2d3442]"
                onClick={onOpenLibraryPicker}
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                คลังผลงาน
              </Button>
            </div>

            {shots.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2b313e] bg-[#12151b] p-5 text-center space-y-1.5">
                <Film className="h-6 w-6 text-slate-600 mx-auto" />
                <p className="text-xs font-medium text-slate-400">
                  ยังไม่มีคลิปในโปรเจกต์
                </p>
                <p className="text-[11px] text-slate-500">
                  กดอัปโหลดไฟล์ .mp4/.webm หรือดึงจากคลังผลงาน
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {shots.map((shot, idx) => {
                  const isSelected = shot.id === selectedShotId;
                  return (
                    <div
                      key={shot.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/veoflow-shot-id", shot.id);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => onSelectShotAndSeek(shot.id)}
                      className={cn(
                        "group rounded-lg border bg-[#12151b] overflow-hidden cursor-pointer transition-colors",
                        isSelected
                          ? "border-cyan-400 ring-1 ring-cyan-400/40"
                          : "border-[#242933] hover:border-slate-600"
                      )}
                    >
                      <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
                        {shot.thumbnailDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={shot.thumbnailDataUrl}
                            alt={shot.title}
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none select-none"
                          />
                        ) : (
                          <Film className="h-4 w-4 text-slate-600" />
                        )}
                        <span className="absolute top-1 left-1 rounded bg-black/75 px-1 text-[9px] font-bold text-white">
                          #{idx + 1}
                        </span>
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[9px] font-mono text-slate-200">
                          {formatDurationShort(getShotEffectiveDuration(shot))}
                        </span>
                      </div>
                      <div className="p-1.5 flex items-center justify-between gap-1">
                        <span className="text-[10px] text-slate-200 truncate">
                          {shot.title}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateShot(shot.id);
                          }}
                          title="+ เพิ่มลงไทม์ไลน์ (ทำซ้ำช็อตนี้)"
                          className="h-5 w-5 rounded bg-[#1f2430] hover:bg-cyan-600 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeTab === "audio" && (
          <SoundCatalogBrowser
            mode="editor"
            compact
            audioAssets={audioAssets}
            currentTimeSec={currentTimeSec}
            selectedShotAvailable={Boolean(selectedShot)}
            onAddTrackToTimeline={onAddBgmTrack}
            onAttachVoiceToShot={(asset) => {
              if (!selectedShot) return;
              onUpdateShot(selectedShot.id, {
                voiceAssetId: asset.id,
                voiceOffsetSec: 0,
                voiceVolume: 1,
              });
            }}
          />
        )}

        {activeTab === "effects" && (
          <div className="space-y-3">
            {!selectedShot ? (
              <p className="text-[11px] text-slate-500 text-center py-6">
                เลือกช็อตในไทม์ไลน์เพื่อใส่ฟิลเตอร์สีหรือทรานซิชันทันที
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold text-amber-300 flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    ฟิลเตอร์สีด่วน ({selectedShot.title})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FILTER_PRESETS.map((preset) => {
                      const active = getShotFilterPreset(selectedShot) === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateShot(selectedShot.id, {
                              filterPreset: preset.id,
                            })
                          }
                          className={cn(
                            "rounded-md border p-1.5 flex items-center gap-2 text-left transition-colors cursor-pointer",
                            active
                              ? "border-cyan-400 bg-cyan-600/20 text-white"
                              : "border-[#242933] bg-[#12151b] text-slate-300 hover:border-slate-600"
                          )}
                        >
                          <div
                            className={cn(
                              "h-4 w-4 rounded-sm bg-gradient-to-br shrink-0",
                              preset.swatchClass
                            )}
                          />
                          <span className="text-[11px] truncate">
                            {preset.labelTh}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#242933]">
                  <div className="text-[10px] font-semibold text-purple-300 flex items-center gap-1">
                    <Wand2 className="h-3 w-3" />
                    ทรานซิชันท้ายช็อต
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TRANSITION_OPTIONS.map((opt) => {
                      const active = getShotTransitionOut(selectedShot) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateShot(selectedShot.id, {
                              transitionOut: opt.id,
                            })
                          }
                          className={cn(
                            "h-7 rounded-md border text-[11px] font-medium transition-colors cursor-pointer",
                            active
                              ? "border-purple-400 bg-purple-600/25 text-purple-100"
                              : "border-[#242933] bg-[#12151b] text-slate-400 hover:text-slate-200"
                          )}
                        >
                          {opt.labelTh}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        {activeTab === "ai" && (
          <AiAssistPanel
            shots={shots}
            aspectRatio={aspectRatio}
            compact
            onApplyAiPlan={onApplyAiPlan}
            onAddImageShot={onAddImageShot}
          />
        )}
      </div>
    </div>
  );
}
