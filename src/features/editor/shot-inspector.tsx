"use client";

import * as React from "react";
import {
  Mic,
  Music,
  Scissors,
  Sparkles,
  Type,
  Volume2,
  X,
} from "lucide-react";
import type {
  AudioAsset,
  AudioAssetCategory,
  EditorShot,
  EditorTrackAudio,
} from "@/types/studio";
import type { AddAudioTrackOptions } from "@/features/audio/sound-catalog-browser";
import type { EnabledToolTabs } from "@/hooks/use-editor-workspace-prefs";
import { cn } from "@/lib/utils";
import {
  BgmSfxPanel,
  EffectsPanel,
  ShotAudioPanel,
  TextOverlayPanel,
  TrimSpeedPanel,
} from "./editor-tool-panels";

export type InspectorTab = "trim" | "effects" | "audio" | "text";

interface ShotInspectorProps {
  selectedShot: EditorShot | null;
  shotIndex: number;
  audioAssets: AudioAsset[];
  bgmTracks: EditorTrackAudio[];
  currentTimeSec?: number;
  totalVideoDurationSec?: number;
  hasSpeedAdjustedShots?: boolean;
  premiereDesktop?: boolean;
  requestedTab?: InspectorTab | null;
  enabledToolTabs?: EnabledToolTabs;
  autoDucking?: boolean;
  duckingLevel?: number;
  onUpdateAutoDucking?: (patch: {
    autoDucking?: boolean;
    duckingLevel?: number;
  }) => void;
  onCloseInspector?: () => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onSplitShot?: (shotId: string) => void;
  onAddBgmTrack: (audioAsset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onUpdateBgmTrack: (
    trackId: string,
    patch: Partial<EditorTrackAudio>
  ) => void;
  onDeleteBgmTrack: (trackId: string) => void;
  onSwitchTrackCategory?: (
    track: EditorTrackAudio,
    nextCategory: AudioAssetCategory
  ) => void;
  onShowToast?: (msg: string) => void;
}

const INSPECTOR_TABS: {
  id: InspectorTab;
  labelTh: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "trim", labelTh: "ตัด/สปีด", icon: Scissors },
  { id: "effects", labelTh: "สี/เอฟเฟกต์", icon: Sparkles },
  { id: "audio", labelTh: "เสียง", icon: Volume2 },
  { id: "text", labelTh: "ข้อความ", icon: Type },
];

export function ShotInspector({
  selectedShot,
  shotIndex,
  audioAssets,
  bgmTracks,
  currentTimeSec = 0,
  totalVideoDurationSec = 0,
  hasSpeedAdjustedShots = false,
  premiereDesktop = false,
  requestedTab = null,
  enabledToolTabs,
  autoDucking = false,
  duckingLevel = 0.25,
  onUpdateAutoDucking,
  onCloseInspector,
  onUpdateShot,
  onSplitShot,
  onAddBgmTrack,
  onUpdateBgmTrack,
  onDeleteBgmTrack,
  onSwitchTrackCategory,
  onShowToast,
}: ShotInspectorProps) {
  const [activeTab, setActiveTab] = React.useState<InspectorTab>("trim");
  const [audioSubTab, setAudioSubTab] = React.useState<"shot" | "bgm">("shot");

  const visibleTabs = React.useMemo(() => {
    if (!enabledToolTabs) return INSPECTOR_TABS;
    const filtered = INSPECTOR_TABS.filter((tab) => {
      if (tab.id === "trim")
        return enabledToolTabs.trimSpeed || enabledToolTabs.transitions;
      if (tab.id === "effects") return enabledToolTabs.colorEffects;
      if (tab.id === "audio")
        return enabledToolTabs.audio || enabledToolTabs.bgmSfx;
      if (tab.id === "text") return enabledToolTabs.text;
      return true;
    });
    return filtered.length > 0 ? filtered : INSPECTOR_TABS;
  }, [enabledToolTabs]);

  React.useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [visibleTabs, activeTab]);

  React.useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
      if (requestedTab === "audio") {
        setAudioSubTab("bgm");
      }
    }
  }, [requestedTab]);

  return (
    <div
      className={cn(
        "flex flex-col h-full overflow-hidden",
        premiereDesktop
          ? "bg-[#161920]"
          : "rounded-xl border border-slate-800/90 bg-slate-900/75 max-h-[540px]"
      )}
    >
      {premiereDesktop && (
        <div className="h-8 px-3 border-b border-[#242933] bg-[#12151b] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-slate-300">
            ปรับแต่ง
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            {selectedShot && (
              <span className="text-[10px] font-mono text-slate-400 truncate max-w-[130px]">
                #{shotIndex + 1} · {selectedShot.title}
              </span>
            )}
            {onCloseInspector && (
              <button
                type="button"
                onClick={onCloseInspector}
                aria-label="ซ่อนแผงปรับแต่ง"
                title="ซ่อนแผงปรับแต่ง"
                className="h-5 w-5 rounded hover:bg-[#1e232d] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean Tabs (filtered by user workspace prefs) */}
      <div
        className={cn(
          "flex items-center border-b p-1 gap-1 shrink-0",
          premiereDesktop
            ? "border-[#242933] bg-[#12151b]"
            : "border-slate-800/90 bg-slate-950/70"
        )}
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex-1 min-w-0 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer px-1",
                premiereDesktop ? "h-7" : "min-h-9",
                active
                  ? "bg-cyan-600/20 text-cyan-200 border border-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200 hover:bg-[#1e232d] border border-transparent"
              )}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{tab.labelTh}</span>
            </button>
          );
        })}
      </div>

      {/* Internal Scrollable Body */}
      <div className={cn("overflow-y-auto flex-1 min-h-0", premiereDesktop ? "p-3" : "p-4")}>
        {activeTab === "trim" && (
          <TrimSpeedPanel
            selectedShot={selectedShot}
            shotIndex={shotIndex}
            currentTimeSec={currentTimeSec}
            includeTransition={enabledToolTabs ? enabledToolTabs.transitions : true}
            onUpdateShot={onUpdateShot}
            onSplitShot={onSplitShot}
            onShowToast={onShowToast}
          />
        )}

        {activeTab === "effects" && (
          <EffectsPanel
            selectedShot={selectedShot}
            onUpdateShot={onUpdateShot}
          />
        )}

        {activeTab === "audio" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 rounded-lg border border-[#242933] bg-[#12151b] p-0.5 gap-1">
              <button
                type="button"
                onClick={() => setAudioSubTab("shot")}
                className={cn(
                  "h-7 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer",
                  audioSubTab === "shot"
                    ? "bg-cyan-600/25 text-cyan-200"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Mic className="h-3 w-3" />
                เสียงช็อต & พากย์
              </button>
              <button
                type="button"
                onClick={() => setAudioSubTab("bgm")}
                className={cn(
                  "h-7 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer",
                  audioSubTab === "bgm"
                    ? "bg-emerald-600/25 text-emerald-200"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Music className="h-3 w-3" />
                เพลง / SFX ({bgmTracks.length})
              </button>
            </div>

            {audioSubTab === "shot" ? (
              <ShotAudioPanel
                selectedShot={selectedShot}
                shotIndex={shotIndex}
                audioAssets={audioAssets}
                onUpdateShot={onUpdateShot}
              />
            ) : (
              <BgmSfxPanel
                audioAssets={audioAssets}
                bgmTracks={bgmTracks}
                currentTimeSec={currentTimeSec}
                totalVideoDurationSec={totalVideoDurationSec}
                hasSpeedAdjustedShots={hasSpeedAdjustedShots}
                autoDucking={autoDucking}
                duckingLevel={duckingLevel}
                onUpdateAutoDucking={onUpdateAutoDucking}
                onAddBgmTrack={onAddBgmTrack}
                onUpdateBgmTrack={onUpdateBgmTrack}
                onDeleteBgmTrack={onDeleteBgmTrack}
                onSwitchTrackCategory={onSwitchTrackCategory}
                onShowToast={onShowToast}
              />
            )}
          </div>
        )}

        {activeTab === "text" && (
          <TextOverlayPanel
            selectedShot={selectedShot}
            onUpdateShot={onUpdateShot}
          />
        )}
      </div>
    </div>
  );
}
