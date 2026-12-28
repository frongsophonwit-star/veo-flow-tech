"use client";

import * as React from "react";
import Link from "next/link";
import {
  AudioLines,
  Check,
  ChevronLeft,
  Download,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Pause,
  Play,
  Redo2,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import {
  computeTimelineLayout,
  formatTimecode,
  getNextClipBoundary,
  getPrevClipBoundary,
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
import type { EditorAudioMixerState } from "@/lib/audio/mixer-state";
import type { AddAudioTrackOptions } from "@/features/audio/sound-catalog-browser";
import type { TimelineFocusSignal } from "./timeline-panel";
import { PreviewPlayer } from "./preview-player";
import { MobileTimeline } from "./mobile-timeline";
import { TaskQueueBar } from "./task-queue-bar";
import {
  BgmSfxPanel,
  EffectsPanel,
  ShotAudioPanel,
  TextOverlayPanel,
  TransitionPanel,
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
  | "effects"
  | "transition";

const LANDSCAPE_TABS: {
  id: LandscapeToolTab;
  labelTh: string;
  titleTh: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "trim", labelTh: "ตัดแต่ง", titleTh: "ตัดแต่งและความเร็ว", icon: Scissors },
  { id: "bgm", labelTh: "BGM", titleTh: "เพลงพื้นหลัง (BGM)", icon: Music },
  { id: "sfx", labelTh: "SFX", titleTh: "เอฟเฟกต์เสียง (SFX)", icon: AudioLines },
  { id: "voice", labelTh: "อัดพากย์", titleTh: "เสียงคลิปและอัดพากย์", icon: Mic },
  { id: "tts", labelTh: "TTS", titleTh: "แปลงข้อความเป็นเสียง (TTS)", icon: Volume2 },
  { id: "volume", labelTh: "ปรับเสียง", titleTh: "ปรับระดับเสียง & มิกเซอร์", icon: Sliders },
  { id: "text", labelTh: "ข้อความ", titleTh: "ข้อความ / ซับไตเติลไทย", icon: Type },
  { id: "effects", labelTh: "เอฟเฟกต์", titleTh: "ฟิลเตอร์สีและปรับแสง", icon: Sparkles },
  { id: "transition", labelTh: "ทรานซิชัน", titleTh: "ทรานซิชันเปลี่ยนฉาก", icon: Wand2 },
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
  onToggleMasterMute?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  focusSignal?: TimelineFocusSignal | null;
  highlightedItemId?: string | null;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onOpenExport: () => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onSplitAtPlayhead: () => void;
  onDuplicateShot?: (shotId: string) => void;
  onDeleteShot?: (shotId: string) => void;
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
  onToggleMasterMute,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  focusSignal = null,
  highlightedItemId = null,
  onTimeChange,
  onPlayingChange,
  onSelectShotAndSeek,
  onOpenExport,
  onUpdateShot,
  onSplitAtPlayhead,
  onDuplicateShot,
  onDeleteShot,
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
  // Default collapsed (null) so Preview + Timeline stay spacious on load
  const [activeTab, setActiveTab] = React.useState<LandscapeToolTab | null>(
    null
  );
  const [drawerFullWidth, setDrawerFullWidth] = React.useState(false);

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

  const isMasterMuted = audioMixer.isMasterMuted;
  const activeTabMeta = LANDSCAPE_TABS.find((t) => t.id === activeTab) ?? null;

  const handlePrevClip = () => {
    const prev = getPrevClipBoundary(sortedShots, currentTimeSec);
    if (prev) onTimeChange(prev.timeSec);
  };

  const handleNextClip = () => {
    const next = getNextClipBoundary(sortedShots, currentTimeSec);
    if (next) {
      onTimeChange(next.timeSec);
      if (next.reachedEnd) onPlayingChange(false);
    }
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#080B13] text-slate-100">
      {/* 1. Ultra-Slim Top Bar (h-9 shrink-0) */}
      <header className="h-9 shrink-0 border-b border-slate-800/90 bg-[#0B101D] px-2.5 flex items-center justify-between gap-2 z-20">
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
          {onToggleMasterMute && (
            <button
              type="button"
              onClick={onToggleMasterMute}
              aria-label={isMasterMuted ? "เปิดเสียงหลัก" : "ปิดเสียงหลัก"}
              className={cn(
                "h-7 px-2 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors",
                isMasterMuted
                  ? "border-rose-500/70 bg-rose-600/30 text-rose-100"
                  : "border-slate-700 bg-slate-900 text-slate-200"
              )}
            >
              {isMasterMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                  <span>ปิดเสียง</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>เปิดเสียง</span>
                </>
              )}
            </button>
          )}

          {onUndo && (
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              aria-label="ย้อนกลับ"
              className="h-7 w-7 rounded-md border border-slate-800 bg-slate-900 text-slate-200 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          )}
          {onRedo && (
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              aria-label="ทำซ้ำ"
              className="h-7 w-7 rounded-md border border-slate-800 bg-slate-900 text-slate-200 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={sortedShots.length === 0}
            onClick={onOpenExport}
            className="h-7 px-2.5 rounded-md bg-gradient-to-r from-blue-600 to-cyan-500 disabled:opacity-45 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="h-3 w-3" />
            ส่งออก MP4
          </button>
        </div>
      </header>

      {/* Non-Blocking Top-Docked 2-Slot Task Queue Bar */}
      <TaskQueueBar />

      {/* 2. Middle Workspace (flex-1 min-h-0 flex relative): Left Preview + Right Tool Launcher Strip */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Left Preview Area (expands cleanly across available width) */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#050811]">
          <div className="flex-1 min-h-0 flex items-center justify-center p-1 overflow-hidden">
            <PreviewPlayer
              key={previewResetKey}
              project={project}
              audioAssetMap={audioAssetMap}
              mediaBlobMap={mediaBlobMap}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              audioMixer={audioMixer}
              onToggleMasterMute={onToggleMasterMute}
              compactMobile
              onTimeChange={onTimeChange}
              onPlayingChange={onPlayingChange}
              onSelectShot={onSelectShotAndSeek}
            />
          </div>

          {/* Compact 1-Row Transport Bar underneath Preview */}
          <div className="h-9 shrink-0 border-t border-slate-800/80 bg-[#0B101D] px-2 flex items-center gap-2">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={sortedShots.length === 0}
                onClick={handlePrevClip}
                aria-label="ช็อตก่อนหน้า"
                className="h-7 w-7 rounded bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={sortedShots.length === 0}
                onClick={() => onPlayingChange(!isPlaying)}
                aria-label={isPlaying ? "หยุดเล่น" : "เล่นวิดีโอ"}
                className="h-7 px-2.5 rounded bg-blue-600/25 border border-blue-500/45 text-blue-100 disabled:opacity-35 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                <span>{isPlaying ? "หยุด" : "เล่น"}</span>
              </button>
              <button
                type="button"
                disabled={sortedShots.length === 0}
                onClick={handleNextClip}
                aria-label="ช็อตถัดไป"
                className="h-7 w-7 rounded bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              type="range"
              aria-label="เลื่อนเวลาพรีวิวแนวนอน"
              min={0}
              max={Math.max(0.1, totalDurationSec)}
              step={0.05}
              value={Math.min(currentTimeSec, Math.max(0.1, totalDurationSec))}
              disabled={sortedShots.length === 0}
              onChange={(e) => onTimeChange(parseFloat(e.target.value))}
              className="flex-1 min-w-0 accent-cyan-400 h-1.5 cursor-pointer"
            />

            <span className="text-[10px] font-mono text-slate-300 tabular-nums shrink-0">
              {formatTimecode(currentTimeSec)} / {formatTimecode(totalDurationSec)}
            </span>

            {onToggleMasterMute && (
              <button
                type="button"
                onClick={onToggleMasterMute}
                aria-label={isMasterMuted ? "เปิดเสียง" : "ปิดเสียง"}
                className={cn(
                  "h-7 px-2 rounded border text-[10px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer",
                  isMasterMuted
                    ? "border-rose-500/70 bg-rose-600/30 text-rose-100"
                    : "border-slate-700 bg-slate-900 text-slate-200"
                )}
              >
                {isMasterMuted ? (
                  <VolumeX className="h-3 w-3 text-rose-400" />
                ) : (
                  <Volume2 className="h-3 w-3 text-emerald-400" />
                )}
                <span>{isMasterMuted ? "ปิดเสียง" : "เสียง"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Slim Vertical Tool Launcher Strip (shrink-0) */}
        <aside
          aria-label="แถบเปิดเครื่องมือแนวนอน"
          className="w-[68px] shrink-0 border-l border-slate-800/90 bg-[#0B101D] overflow-y-auto py-1 px-1 flex flex-col gap-1"
        >
          {LANDSCAPE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setActiveTab((prev) => (prev === tab.id ? null : tab.id))
                }
                className={cn(
                  "min-h-[38px] w-full rounded-lg border px-1 py-1 flex flex-col items-center justify-center gap-0.5 text-[9px] font-medium transition-colors cursor-pointer shrink-0",
                  active
                    ? "border-cyan-400/60 bg-cyan-600/25 text-cyan-100"
                    : "border-slate-800/90 bg-slate-900/75 text-slate-300 hover:text-white hover:bg-slate-800/80"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate max-w-full leading-tight">
                  {tab.labelTh}
                </span>
              </button>
            );
          })}
        </aside>
      </div>

      {/* 3. Locked Bottom Timeline Area (shrink-0 h-[132px]): Toolbar ALWAYS visible + Scrollable Tracks */}
      <div className="shrink-0 h-[132px] flex flex-col border-t border-slate-800/90 bg-[#080B13] overflow-hidden">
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
          onDuplicateActiveShot={
            onDuplicateShot && selectedShotId
              ? () => onDuplicateShot(selectedShotId)
              : undefined
          }
          onDeleteActiveShot={
            onDeleteShot && selectedShotId
              ? () => onDeleteShot(selectedShotId)
              : undefined
          }
          onAddClipClick={onAddClipClick}
          onSelectTextShot={(shotId) => {
            onSelectShotAndSeek(shotId);
            setActiveTab("text");
          }}
          onSelectVoiceShot={(shotId) => {
            onSelectShotAndSeek(shotId);
            setActiveTab("voice");
          }}
          onSelectBgmTrack={() => {
            setActiveTab("bgm");
          }}
          onOpenSeamTransition={onOpenSeamTransition}
        />
      </div>

      {/* 4. Full-Height Right Tool Drawer (ONLY mounted when activeTab !== null so hidden overlays NEVER block taps) */}
      {activeTab && activeTabMeta && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setActiveTab(null)}
            className="fixed top-9 bottom-0 inset-x-0 z-30 bg-black/45"
          />
          <div
            role="dialog"
            aria-label={activeTabMeta.titleTh}
            className={cn(
              "fixed top-9 bottom-0 right-0 z-40 border-l border-slate-700 bg-[#0D1322] shadow-2xl flex flex-col transition-[width] duration-150",
              drawerFullWidth ? "w-full" : "w-[60vw] min-w-[300px] max-w-[520px]"
            )}
          >
            {/* Drawer Header */}
            <div className="h-10 shrink-0 border-b border-slate-800 px-3 flex items-center justify-between gap-2 bg-[#0A101E]">
              <span className="text-xs font-semibold text-white truncate">
                {activeTabMeta.titleTh}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDrawerFullWidth((v) => !v)}
                  className="h-7 px-2 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[10px] font-medium text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {drawerFullWidth ? (
                    <>
                      <Minimize2 className="h-3 w-3" />
                      ครึ่งจอ
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3 w-3" />
                      เต็มจอ
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(null)}
                  className="h-7 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  เสร็จสิ้น
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(null)}
                  aria-label="ปิดแผงเครื่องมือ"
                  className="h-7 w-7 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Quick Tab Switch Strip inside Drawer */}
            <div className="shrink-0 border-b border-slate-800/80 px-2 py-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar bg-[#0B1120]">
              {LANDSCAPE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors",
                    activeTab === tab.id
                      ? "bg-cyan-600/25 border border-cyan-500/50 text-cyan-100"
                      : "bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-slate-200"
                  )}
                >
                  {tab.labelTh}
                </button>
              ))}
            </div>

            {/* Full-Height Scrollable Drawer Content */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              {activeTab === "trim" && (
                <TrimSpeedPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  shotTimelineStartSec={selectedShotStartSec}
                  onSeekPreview={onTimeChange}
                  onUpdateShot={onUpdateShot}
                  onSplitShot={() => onSplitAtPlayhead()}
                />
              )}

              {(activeTab === "bgm" || activeTab === "sfx") && (
                <BgmSfxPanel
                  audioAssets={audioAssets}
                  bgmTracks={project.bgmTracks}
                  currentTimeSec={currentTimeSec}
                  totalVideoDurationSec={totalVideoDurationSec}
                  panelMode={activeTab}
                  onAddBgmTrack={onAddBgmTrack}
                  onUpdateBgmTrack={onUpdateBgmTrack}
                  onDeleteBgmTrack={onDeleteBgmTrack}
                  onSwitchTrackCategory={onSwitchTrackCategory}
                />
              )}

              {activeTab === "voice" && (
                <ShotAudioPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  audioAssets={audioAssets}
                  onUpdateShot={onUpdateShot}
                />
              )}

              {activeTab === "volume" && (
                <BgmSfxPanel
                  audioAssets={audioAssets}
                  bgmTracks={project.bgmTracks}
                  currentTimeSec={currentTimeSec}
                  totalVideoDurationSec={totalVideoDurationSec}
                  panelMode="mixer"
                  onAddBgmTrack={onAddBgmTrack}
                  onUpdateBgmTrack={onUpdateBgmTrack}
                  onDeleteBgmTrack={onDeleteBgmTrack}
                  onSwitchTrackCategory={onSwitchTrackCategory}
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

              {activeTab === "transition" && (
                <TransitionPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
