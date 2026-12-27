"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Download,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
} from "lucide-react";
import {
  computeTimelineLayout,
  formatTimecode,
  getShotEffectiveDuration,
} from "@/lib/video/media-helpers";
import { computeVoiceOffsetForShot } from "@/lib/audio/audio-sync";
import type {
  AudioAsset,
  AudioAssetCategory,
  EditorProject,
  EditorShot,
  EditorTrackAudio,
} from "@/types/studio";
import { TaskQueueBar } from "./task-queue-bar";
import type { EditorAudioMixerState } from "@/lib/audio/mixer-state";
import type { AddAudioTrackOptions } from "@/features/audio/sound-catalog-browser";
import type { TimelineFocusSignal } from "./timeline-panel";
import { PreviewPlayer } from "./preview-player";
import { MobileTimeline } from "./mobile-timeline";
import {
  BgmSfxPanel,
  EffectsPanel,
  ShotAudioPanel,
  TextOverlayPanel,
  TrimSpeedPanel,
} from "./editor-tool-panels";
import { VoiceoverExtrasPanel } from "./voiceover-extras-panel";
import { cn } from "@/lib/utils";

type LandscapeToolTab =
  | "trim"
  | "bgm"
  | "sfx"
  | "voice"
  | "tts"
  | "volume"
  | "text"
  | "effects";

const LANDSCAPE_TABS: { id: LandscapeToolTab; labelTh: string }[] = [
  { id: "trim", labelTh: "ตัดแต่ง" },
  { id: "bgm", labelTh: "BGM" },
  { id: "sfx", labelTh: "SFX" },
  { id: "voice", labelTh: "อัดพากย์" },
  { id: "tts", labelTh: "TTS" },
  { id: "volume", labelTh: "ปรับเสียง" },
  { id: "text", labelTh: "ข้อความ" },
  { id: "effects", labelTh: "เอฟเฟกต์" },
];

interface MobileLandscapeShellProps {
  project: EditorProject;
  sortedShots: EditorShot[];
  selectedShot: EditorShot | null;
  selectedShotId: string | null;
  audioAssets: AudioAsset[];
  audioAssetMap: Map<string, AudioAsset>;
  mediaBlobMap: Map<string, Blob>;
  currentTimeSec: number;
  isPlaying: boolean;
  audioMixer: EditorAudioMixerState;
  focusSignal?: TimelineFocusSignal | null;
  highlightedItemId?: string | null;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onOpenExport: () => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onSplitAtPlayhead: () => void;
  onAddClipClick: () => void;
  onOpenSeamTransition?: (seamIndex: number) => void;
  onAddBgmTrack: (audioAsset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onUpdateBgmTrack: (trackId: string, patch: Partial<EditorTrackAudio>) => void;
  onDeleteBgmTrack: (trackId: string) => void;
  onSwitchTrackCategory?: (
    track: EditorTrackAudio,
    nextCategory: AudioAssetCategory
  ) => void;
  totalVideoDurationSec?: number;
  previewResetKey?: number;
  onShowToast: (msg: string) => void;
}

export function MobileLandscapeShell({
  project,
  sortedShots,
  selectedShot,
  selectedShotId,
  audioAssets,
  audioAssetMap,
  mediaBlobMap,
  currentTimeSec,
  isPlaying,
  audioMixer,
  focusSignal = null,
  highlightedItemId = null,
  onTimeChange,
  onPlayingChange,
  onSelectShotAndSeek,
  onOpenExport,
  onUpdateShot,
  onSplitAtPlayhead,
  onAddClipClick,
  onOpenSeamTransition,
  onAddBgmTrack,
  onUpdateBgmTrack,
  onDeleteBgmTrack,
  onSwitchTrackCategory,
  totalVideoDurationSec = 0,
  previewResetKey = 0,
  onShowToast,
}: MobileLandscapeShellProps) {
  const [activeTab, setActiveTab] = React.useState<LandscapeToolTab>("trim");
  const [panelCollapsed, setPanelCollapsed] = React.useState(false);

  const { items: shotTimings, totalDurationSec } = React.useMemo(
    () => computeTimelineLayout(sortedShots),
    [sortedShots]
  );

  const selectedShotIndex = React.useMemo(() => {
    if (!selectedShot) return 0;
    const idx = sortedShots.findIndex((s) => s.id === selectedShot.id);
    return idx >= 0 ? idx : 0;
  }, [sortedShots, selectedShot]);

  const selectedShotStartSec = React.useMemo(() => {
    if (!selectedShot) return 0;
    return (
      shotTimings.find((it) => it.shot.id === selectedShot.id)
        ?.timelineStartSec ?? 0
    );
  }, [shotTimings, selectedShot]);

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#080B13] text-slate-100">
      {/* 1. Ultra-Slim Top Bar (~36px) */}
      <header className="h-9 shrink-0 border-b border-slate-800/90 bg-[#0B101D] px-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            aria-label="กลับหน้าหลัก"
            className="h-7 px-2 rounded-md border border-slate-800 bg-slate-900/90 text-slate-200 hover:text-white inline-flex items-center gap-1 text-[11px] shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            หน้าหลัก
          </Link>
          <span className="text-xs font-semibold text-white truncate">
            {project.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPanelCollapsed((v) => !v)}
            aria-label={panelCollapsed ? "เปิดแผงเครื่องมือ" : "ซ่อนแผงเครื่องมือ"}
            title={panelCollapsed ? "เปิดแผงเครื่องมือ" : "ซ่อนแผงเครื่องมือ"}
            className="h-7 px-2 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:text-white inline-flex items-center gap-1 text-[10px] cursor-pointer"
          >
            {panelCollapsed ? (
              <PanelRightOpen className="h-3.5 w-3.5 text-cyan-400" />
            ) : (
              <PanelRightClose className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{panelCollapsed ? "เครื่องมือ" : "ขยายจอ"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="h-7 px-2.5 rounded-md bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="h-3 w-3" />
            ส่งออก
          </button>
        </div>
      </header>

      {/* Non-Blocking Top-Docked 2-Slot Task Queue Bar */}
      <TaskQueueBar />

      {/* 2. Upper Row (~52% height): Top-Left Preview + Top-Right Side Tool Panel */}
      <div className="h-[52%] min-h-0 flex border-b border-slate-800/90 overflow-hidden">
        {/* Top-Left: Always-Visible Video Preview + Compact 1-Row Transport */}
        <div
          className={cn(
            "h-full flex flex-col bg-[#050811] border-r border-slate-800/90 min-w-0 transition-[width] duration-150",
            panelCollapsed ? "w-full border-r-0" : "w-[48%]"
          )}
        >
          <div className="flex-1 min-h-0 flex items-center justify-center p-1 overflow-hidden">
            <PreviewPlayer
              key={previewResetKey}
              project={project}
              audioAssetMap={audioAssetMap}
              mediaBlobMap={mediaBlobMap}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              audioMixer={audioMixer}
              compactMobile
              onTimeChange={onTimeChange}
              onPlayingChange={onPlayingChange}
              onSelectShot={onSelectShotAndSeek}
            />
          </div>

          <div className="h-7 shrink-0 border-t border-slate-800/80 bg-[#0B101D] px-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onPlayingChange(!isPlaying)}
              aria-label={isPlaying ? "หยุดเล่น" : "เล่นวิดีโอ"}
              className="h-6 px-2 rounded bg-blue-600/25 border border-blue-500/40 text-blue-200 inline-flex items-center gap-1 text-[10px] font-medium cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-3 w-3" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span>{isPlaying ? "หยุด" : "เล่น"}</span>
            </button>
            <span className="text-[10px] font-mono text-slate-300 tabular-nums">
              {formatTimecode(currentTimeSec)} / {formatTimecode(totalDurationSec)}
            </span>
          </div>
        </div>

        {/* Top-Right: Dedicated Side Tool Panel (~52% width, independently scrollable) */}
        {!panelCollapsed && (
          <div className="w-[52%] h-full flex flex-col bg-[#0D1322] min-w-0 overflow-hidden">
            <div className="shrink-0 border-b border-slate-800/90 px-1.5 py-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
              {LANDSCAPE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "h-6 px-2 rounded-md text-[10px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors",
                    activeTab === tab.id
                      ? "bg-cyan-600/25 border border-cyan-500/50 text-cyan-200"
                      : "bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-slate-200"
                  )}
                >
                  {tab.labelTh}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
              {activeTab === "trim" && (
                <TrimSpeedPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  onUpdateShot={onUpdateShot}
                />
              )}

              {(activeTab === "bgm" || activeTab === "sfx") && (
                <BgmSfxPanel
                  audioAssets={audioAssets}
                  bgmTracks={project.bgmTracks}
                  currentTimeSec={currentTimeSec}
                  totalVideoDurationSec={totalVideoDurationSec}
                  onAddBgmTrack={onAddBgmTrack}
                  onUpdateBgmTrack={onUpdateBgmTrack}
                  onDeleteBgmTrack={onDeleteBgmTrack}
                  onSwitchTrackCategory={onSwitchTrackCategory}
                />
              )}

              {(activeTab === "voice" || activeTab === "volume") && (
                <ShotAudioPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  audioAssets={audioAssets}
                  onUpdateShot={onUpdateShot}
                />
              )}

              {activeTab === "tts" && (
                <VoiceoverExtrasPanel
                  onPlaceVoiceAsset={(asset, toastMsg) => {
                    if (selectedShot) {
                      const offsetSec = computeVoiceOffsetForShot(
                        selectedShotStartSec,
                        currentTimeSec,
                        getShotEffectiveDuration(selectedShot)
                      );
                      onUpdateShot(selectedShot.id, {
                        voiceAssetId: asset.id,
                        voiceOffsetSec: offsetSec,
                        voiceVolume: 1,
                      });
                      onShowToast(toastMsg);
                    } else {
                      onShowToast(
                        "บันทึกเสียงพากย์แล้ว กรุณาเพิ่มหรือเลือกช็อตเพื่อวางลงไทม์ไลน์ (A1)"
                      );
                    }
                  }}
                />
              )}

              {activeTab === "text" && (
                <TextOverlayPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}

              {activeTab === "effects" && (
                <EffectsPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. Lower Row (~48% height, full 100% width): Compact Multi-Track Timeline with independent vertical scroll */}
      <div className="flex-1 min-h-0 overflow-y-auto p-1 bg-[#080B13]">
        <MobileTimeline
          project={project}
          sortedShots={sortedShots}
          selectedShotId={selectedShotId}
          audioAssetMap={audioAssetMap}
          mediaBlobMap={mediaBlobMap}
          currentTimeSec={currentTimeSec}
          focusSignal={focusSignal}
          highlightedItemId={highlightedItemId}
          compactLandscape
          onSeekTime={onTimeChange}
          onSelectShotAndSeek={onSelectShotAndSeek}
          onSplitAtPlayhead={onSplitAtPlayhead}
          onAddClipClick={onAddClipClick}
          onSelectTextShot={(shotId) => {
            onSelectShotAndSeek(shotId);
            setActiveTab("text");
            setPanelCollapsed(false);
          }}
          onSelectVoiceShot={(shotId) => {
            onSelectShotAndSeek(shotId);
            setActiveTab("voice");
            setPanelCollapsed(false);
          }}
          onSelectBgmTrack={() => {
            setActiveTab("bgm");
            setPanelCollapsed(false);
          }}
          onOpenSeamTransition={onOpenSeamTransition}
        />
      </div>
    </div>
  );
}
