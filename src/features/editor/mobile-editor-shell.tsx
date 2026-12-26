"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bot,
  Check,
  ChevronLeft,
  Copy,
  Download,
  Film,
  FolderOpen,
  Menu,
  Mic,
  Music,
  Plus,
  Redo2,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { createAudioAsset } from "@/lib/db/database";
import { probeAudioDuration } from "@/lib/video/media-helpers";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  formatDurationShort,
  getShotEffectiveDuration,
  getShotSpeed,
} from "@/lib/video/media-helpers";
import {
  getShotFilterPreset,
  getShotTransitionOut,
} from "@/lib/video/effects";
import type {
  AudioAsset,
  EditorAspectRatio,
  EditorProject,
  EditorShot,
  EditorTrackAudio,
} from "@/types/studio";
import type { EditorAudioMixerState } from "@/lib/audio/mixer-state";
import type { AddAudioTrackOptions } from "@/features/audio/sound-catalog-browser";
import type {
  EditorUiMode,
  EditorWorkspacePrefs,
  EnabledToolTabs,
} from "@/hooks/use-editor-workspace-prefs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PreviewPlayer } from "./preview-player";
import { LayoutCustomizerPopover } from "./layout-customizer-popover";
import { AiAssistPanel } from "./ai-assist-panel";
import type { EditAssistPlan } from "@/lib/ai/editor-ai-schemas";
import type { TimelineFocusSignal } from "./timeline-panel";
import {
  BgmSfxPanel,
  EffectsPanel,
  ShotAudioPanel,
  TextOverlayPanel,
  TransitionPanel,
  TrimSpeedPanel,
} from "./editor-tool-panels";

export type MobileDockTool =
  | "trim"
  | "audio"
  | "effects"
  | "transition"
  | "text"
  | "bgm"
  | "ai";

interface MobileEditorShellProps {
  project: EditorProject;
  allProjects: EditorProject[];
  sortedShots: EditorShot[];
  selectedShot: EditorShot | null;
  selectedShotId: string | null;
  selectedShotIndex: number;
  audioAssets: AudioAsset[];
  audioAssetMap: Map<string, AudioAsset>;
  mediaBlobMap: Map<string, Blob>;
  currentTimeSec: number;
  isPlaying: boolean;
  audioMixer: EditorAudioMixerState;
  onToggleMasterMute: () => void;
  workspacePrefs: EditorWorkspacePrefs;
  onSetUiMode: (mode: EditorUiMode) => void;
  onUpdateWorkspacePrefs: (
    updater: (prev: EditorWorkspacePrefs) => EditorWorkspacePrefs
  ) => void;
  onToggleToolTab: (key: keyof EnabledToolTabs) => void;
  onResetWorkspacePrefs: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateAutoDucking: (patch: {
    autoDucking?: boolean;
    duckingLevel?: number;
  }) => void;
  onApplyAiPlan: (plan: EditAssistPlan) => Promise<void>;
  onAddImageShot: (params: {
    imageDataUrl: string;
    mimeType: string;
    title: string;
    durationSec?: number;
  }) => Promise<void>;
  isImporting: boolean;
  focusSignal?: TimelineFocusSignal | null;
  highlightedItemId?: string | null;
  errorMessage: string | null;
  incomingAudioBanner: React.ReactNode;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSelectShot: (shotId: string) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onSwitchProject: (projectId: string) => void;
  onCreateProject: () => void;
  onRenameProject: (name: string) => void;
  onToggleAspectRatio: (ratio: EditorAspectRatio) => void;
  onUploadVideos: (files: FileList) => void;
  onOpenLibraryPicker: () => void;
  onOpenExport: () => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onReorderShot: (fromIndex: number, toIndex: number) => void;
  onDuplicateShot: (shotId: string) => void;
  onSplitShot: (shotId: string) => void;
  onDeleteShot: (shotId: string) => void;
  onAddBgmTrack: (audioAsset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onUpdateBgmTrack: (trackId: string, patch: Partial<EditorTrackAudio>) => void;
  onDeleteBgmTrack: (trackId: string) => void;
}

const MOBILE_DOCK_ITEMS: {
  id: MobileDockTool;
  labelTh: string;
  sheetTitleTh: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "trim",
    labelTh: "ตัด/ความเร็ว",
    sheetTitleTh: "ตัดแต่งและความเร็ว",
    icon: Scissors,
  },
  {
    id: "audio",
    labelTh: "เสียง",
    sheetTitleTh: "เสียงคลิปและอัดพากย์ไทย",
    icon: Volume2,
  },
  {
    id: "effects",
    labelTh: "เอฟเฟกต์",
    sheetTitleTh: "ฟิลเตอร์สีและปรับแสง",
    icon: Sparkles,
  },
  {
    id: "transition",
    labelTh: "ทรานซิชัน",
    sheetTitleTh: "ทรานซิชันเปลี่ยนฉาก",
    icon: Wand2,
  },
  {
    id: "text",
    labelTh: "ข้อความ",
    sheetTitleTh: "ข้อความ / ซับไตเติลไทย",
    icon: Type,
  },
  {
    id: "bgm",
    labelTh: "เพลง/SFX",
    sheetTitleTh: "เพลงพื้นหลัง (BGM) และ SFX",
    icon: Music,
  },
  {
    id: "ai",
    labelTh: "ผู้ช่วย AI",
    sheetTitleTh: "ผู้ช่วย AI ตัดแต่ง & เจนภาพ",
    icon: Bot,
  },
];

export function MobileEditorShell({
  project,
  allProjects,
  sortedShots,
  selectedShot,
  selectedShotId,
  selectedShotIndex,
  audioAssets,
  audioAssetMap,
  mediaBlobMap,
  currentTimeSec,
  isPlaying,
  audioMixer,
  onToggleMasterMute,
  workspacePrefs,
  onSetUiMode,
  onUpdateWorkspacePrefs,
  onToggleToolTab,
  onResetWorkspacePrefs,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUpdateAutoDucking,
  onApplyAiPlan,
  onAddImageShot,
  isImporting,
  focusSignal = null,
  highlightedItemId = null,
  errorMessage,
  incomingAudioBanner,
  onTimeChange,
  onPlayingChange,
  onSelectShot,
  onSelectShotAndSeek,
  onSwitchProject,
  onCreateProject,
  onRenameProject,
  onToggleAspectRatio,
  onUploadVideos,
  onOpenLibraryPicker,
  onOpenExport,
  onUpdateShot,
  onReorderShot,
  onDuplicateShot,
  onSplitShot,
  onDeleteShot,
  onAddBgmTrack,
  onUpdateBgmTrack,
  onDeleteBgmTrack,
}: MobileEditorShellProps) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const visibleNavItems = React.useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) => isOwner || (item.href !== "/models" && item.href !== "/settings")
      ),
    [isOwner]
  );

  const [activeSheet, setActiveSheet] = React.useState<MobileDockTool | null>(
    null
  );
  const [dockSubmenu, setDockSubmenu] = React.useState<"root" | "audio">("root");
  const [dockToast, setDockToast] = React.useState<string | null>(null);
  const dockToastTimerRef = React.useRef<number | null>(null);

  const showDockToast = React.useCallback((msg: string) => {
    setDockToast(msg);
    if (dockToastTimerRef.current !== null) {
      window.clearTimeout(dockToastTimerRef.current);
    }
    dockToastTimerRef.current = window.setTimeout(() => {
      setDockToast(null);
    }, 2400);
  }, []);

  React.useEffect(() => {
    return () => {
      if (dockToastTimerRef.current !== null) {
        window.clearTimeout(dockToastTimerRef.current);
      }
    };
  }, []);

  const requiresClip = (tool: MobileDockTool): boolean =>
    tool === "trim" ||
    tool === "effects" ||
    tool === "transition" ||
    tool === "text" ||
    tool === "audio";

  const handleOpenToolSheet = (tool: MobileDockTool) => {
    if (requiresClip(tool) && sortedShots.length === 0) {
      showDockToast("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง");
      return;
    }
    setVoiceRecBarOpen(false);
    setActiveSheet((prev) => (prev === tool ? null : tool));
  };
  const [voiceRecBarOpen, setVoiceRecBarOpen] = React.useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = React.useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = React.useState(0);
  const [micLevel, setMicLevel] = React.useState(0);
  const [micBarError, setMicBarError] = React.useState<string | null>(null);

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [addClipSheetOpen, setAddClipSheetOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const shotStripRef = React.useRef<HTMLDivElement | null>(null);
  const bgmStripRef = React.useRef<HTMLButtonElement | null>(null);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const recordChunksRef = React.useRef<Blob[]>([]);
  const recordTimerRef = React.useRef<number | null>(null);
  const levelRafRef = React.useRef<number | null>(null);
  const audioCtxRef = React.useRef<AudioContext | null>(null);

  const cleanupVoiceRecorder = React.useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setMicLevel(0);
  }, []);

  React.useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceRecorder();
    };
  }, [cleanupVoiceRecorder]);

  const handleStartCompactVoiceRecord = async () => {
    setMicBarError(null);
    if (!selectedShot) {
      setMicBarError("กรุณาเลือกช็อตวิดีโอก่อนอัดเสียงพากย์");
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicBarError("เบราว์เซอร์นี้ไม่รองรับการอัดเสียงจากไมโครโฟน");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordChunksRef.current = [];

      // Live mic level meter via Web Audio AnalyserNode
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const pollLevel = () => {
          analyser.getByteTimeDomainData(dataArr);
          let maxDev = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const dev = Math.abs(dataArr[i] - 128) / 128;
            if (dev > maxDev) maxDev = dev;
          }
          setMicLevel(Math.min(1, maxDev * 2.8));
          levelRafRef.current = window.requestAnimationFrame(pollLevel);
        };
        levelRafRef.current = window.requestAnimationFrame(pollLevel);
      }

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const targetShotId = selectedShot.id;
      const targetShotIdx = selectedShotIndex;
      let elapsedSnapshot = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || "audio/webm";
        const recordedBlob = new Blob(recordChunksRef.current, {
          type: finalMime,
        });
        cleanupVoiceRecorder();
        setIsRecordingVoice(false);

        if (recordedBlob.size === 0) return;

        const probedDur = await probeAudioDuration(recordedBlob);
        const nowLabel = new Date().toLocaleTimeString("th-TH", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        const created = await createAudioAsset({
          name: `เสียงพากย์ ช็อต #${targetShotIdx + 1} (${nowLabel})`,
          category: "voice",
          mimeType: finalMime,
          durationSec: probedDur > 0 ? probedDur : Math.max(0.5, elapsedSnapshot),
          blob: recordedBlob,
        });

        onUpdateShot(targetShotId, {
          voiceAssetId: created.id,
          voiceOffsetSec: 0,
          voiceVolume: 1,
        });
        setVoiceRecBarOpen(false);
      };

      mediaRecorderRef.current = recorder;
      setRecordElapsedSec(0);
      setIsRecordingVoice(true);
      recorder.start(200);

      recordTimerRef.current = window.setInterval(() => {
        elapsedSnapshot += 1;
        setRecordElapsedSec((s) => s + 1);
      }, 1000);
    } catch {
      cleanupVoiceRecorder();
      setIsRecordingVoice(false);
      setMicBarError("ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตสิทธิ์ไมโครโฟน");
    }
  };

  const handleStopCompactVoiceRecord = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      cleanupVoiceRecorder();
      setIsRecordingVoice(false);
    }
  };

  // Auto-close bottom sheet & scroll smoothly to newly placed clip/audio on mobile
  React.useEffect(() => {
    if (!focusSignal) return;
    setActiveSheet(null);
    setAddClipSheetOpen(false);

    if (focusSignal.targetLane === "a2" || focusSignal.targetLane === "a3") {
      window.setTimeout(() => {
        bgmStripRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 60);
    } else if (shotStripRef.current) {
      const targetShotId = focusSignal.highlightItemId.replace(/^a1-/, "");
      window.setTimeout(() => {
        const el = shotStripRef.current?.querySelector<HTMLElement>(
          `[data-shot-id="${targetShotId}"]`
        );
        el?.scrollIntoView({
          behavior: "smooth",
          inline: "center",
          block: "nearest",
        });
      }, 60);
    }
  }, [focusSignal]);

  const activeDockDef = MOBILE_DOCK_ITEMS.find((d) => d.id === activeSheet);

  const visibleDockItems = React.useMemo(() => {
    const tabs = workspacePrefs.enabledToolTabs;
    const rootItems = MOBILE_DOCK_ITEMS.filter((tool) => {
      if (tool.id === "bgm") return false; // Nested inside 'เสียง' submenu for compact single-row dock
      if (tool.id === "trim") return tabs.trimSpeed;
      if (tool.id === "audio") return tabs.audio || tabs.bgmSfx;
      if (tool.id === "effects") return tabs.colorEffects;
      if (tool.id === "transition") return tabs.transitions;
      if (tool.id === "text") return tabs.text;
      if (tool.id === "ai") return tabs.aiAssist;
      return true;
    });
    return rootItems.length > 0 ? rootItems : MOBILE_DOCK_ITEMS.slice(0, 5);
  }, [workspacePrefs.enabledToolTabs]);

  return (
    <div className="lg:hidden min-h-screen bg-[#070B14] flex flex-col pb-24">
      {/* Hidden file input for mobile clip / image upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadVideos(e.target.files);
            setAddClipSheetOpen(false);
          }
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* 1. Slim 48px Mobile Top Bar */}
      <header className="sticky top-0 z-30 h-12 border-b border-slate-800/90 bg-[#070B14]/95 backdrop-blur-md px-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="เปิดเมนูนำทางและโปรเจกต์"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-800/70 shrink-0 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <input
            type="text"
            aria-label="ชื่อโปรเจกต์ตัดต่อ"
            value={project.name}
            onChange={(e) => onRenameProject(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-white truncate focus:outline-none focus:bg-slate-900/90 focus:px-2 rounded-md h-8"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="ย้อนกลับ"
            className="h-8 w-7 rounded-md flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="ทำซ้ำ"
            className="h-8 w-7 rounded-md flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              onToggleAspectRatio(project.aspectRatio === "16:9" ? "9:16" : "16:9")
            }
            title="แตะเพื่อสลับสัดส่วนภาพ 16:9 / 9:16"
            className="h-8 px-1.5 rounded-md border border-slate-700 bg-slate-900 text-[10px] font-mono font-semibold text-blue-300 cursor-pointer"
          >
            {project.aspectRatio}
          </button>

          <LayoutCustomizerPopover
            prefs={workspacePrefs}
            compact
            onSetUiMode={onSetUiMode}
            onUpdatePrefs={onUpdateWorkspacePrefs}
            onToggleToolTab={onToggleToolTab}
            onResetPrefs={onResetWorkspacePrefs}
          />

          <Button
            type="button"
            size="sm"
            className="h-8 px-2.5 text-xs font-semibold"
            disabled={sortedShots.length === 0}
            onClick={onOpenExport}
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก
          </Button>
        </div>
      </header>

      {/* 2. Sticky Top Preview Player */}
      <div className="sticky top-12 z-20 bg-[#070B14]">
        <PreviewPlayer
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
          onSelectShot={onSelectShot}
          onQuickAddClip={() => setAddClipSheetOpen(true)}
        />
      </div>

      {/* Incoming audio banner or error message */}
      {(incomingAudioBanner || errorMessage) && (
        <div className="px-3 pt-2 space-y-1.5">
          {incomingAudioBanner}
          {errorMessage && (
            <p className="text-xs text-red-400 bg-red-950/30 border border-red-500/30 rounded-lg px-3 py-2">
              {errorMessage}
            </p>
          )}
        </div>
      )}

      {/* 3. Horizontal Thumb-Friendly Shot Strip */}
      <section className="px-3 pt-3 space-y-2.5 flex-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">
            แทร็กวิดีโอ ({sortedShots.length} ช็อต)
          </span>
          {selectedShot && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={selectedShotIndex <= 0}
                onClick={() =>
                  onReorderShot(selectedShotIndex, selectedShotIndex - 1)
                }
                aria-label="เลื่อนช็อตไปทางซ้าย"
                className="h-8 w-8 rounded-md border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={selectedShotIndex >= sortedShots.length - 1}
                onClick={() =>
                  onReorderShot(selectedShotIndex, selectedShotIndex + 1)
                }
                aria-label="เลื่อนช็อตไปทางขวา"
                className="h-8 w-8 rounded-md border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicateShot(selectedShot.id)}
                aria-label="ทำซ้ำช็อต"
                className="h-8 w-8 rounded-md border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteShot(selectedShot.id)}
                aria-label="ลบช็อตที่เลือก"
                className="h-8 w-8 rounded-md border border-slate-800 bg-slate-900 flex items-center justify-center text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable horizontal track of shot cards + "+ เพิ่มคลิป" */}
        <div
          ref={shotStripRef}
          className="flex items-stretch gap-2.5 overflow-x-auto pb-2 snap-x"
        >
          {sortedShots.map((shot, idx) => {
            const isSelected = shot.id === selectedShotId;
            const isHighlighted =
              highlightedItemId === shot.id ||
              highlightedItemId === `a1-${shot.id}`;
            const dur = getShotEffectiveDuration(shot);
            const speed = getShotSpeed(shot);
            const hasFilter = getShotFilterPreset(shot) !== "none";
            const hasTrans = getShotTransitionOut(shot) !== "none";
            const hasText = Boolean(shot.textOverlay?.text?.trim());
            const hasVoice = Boolean(shot.voiceAssetId);

            return (
              <button
                key={shot.id}
                data-shot-id={shot.id}
                type="button"
                onClick={() => onSelectShotAndSeek(shot.id)}
                className={cn(
                  "snap-start shrink-0 w-32 rounded-xl border bg-slate-900/90 overflow-hidden text-left transition-all cursor-pointer flex flex-col",
                  isHighlighted
                    ? "border-cyan-300 ring-2 ring-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.65)] animate-pulse"
                    : isSelected
                      ? "border-blue-500 ring-2 ring-blue-500/35"
                      : "border-slate-800"
                )}
              >
                <div className="relative h-18 bg-[#050811] flex items-center justify-center overflow-hidden">
                  {shot.thumbnailDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={shot.thumbnailDataUrl}
                      alt={shot.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="h-5 w-5 text-slate-600" />
                  )}
                  <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{idx + 1}
                  </span>
                  <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-mono text-slate-100">
                    {formatDurationShort(dur)}
                  </span>
                </div>

                <div className="p-1.5 space-y-1">
                  <p className="text-[11px] font-medium text-slate-100 truncate">
                    {shot.title}
                  </p>
                  <div className="flex items-center gap-1 flex-wrap">
                    {speed !== 1 && (
                      <span className="rounded bg-cyan-950/90 border border-cyan-500/30 px-1 text-[9px] font-mono text-cyan-300">
                        {speed}x
                      </span>
                    )}
                    {hasVoice && (
                      <Mic className="h-3 w-3 text-blue-400" />
                    )}
                    {hasFilter && (
                      <Sparkles className="h-3 w-3 text-amber-400" />
                    )}
                    {hasTrans && (
                      <Wand2 className="h-3 w-3 text-purple-400" />
                    )}
                    {hasText && (
                      <Type className="h-3 w-3 text-sky-400" />
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {/* "+ เพิ่มคลิป" Card */}
          <button
            type="button"
            disabled={isImporting}
            onClick={() => setAddClipSheetOpen(true)}
            className="snap-start shrink-0 w-28 min-h-[112px] rounded-xl border border-dashed border-blue-500/50 bg-blue-950/20 hover:bg-blue-950/35 flex flex-col items-center justify-center gap-1.5 text-blue-300 cursor-pointer px-2"
          >
            <div className="h-8 w-8 rounded-full bg-blue-600/25 flex items-center justify-center">
              <Plus className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold text-center">
              {isImporting ? "กำลังนำเข้า..." : "+ เพิ่มคลิป"}
            </span>
          </button>
        </div>

        {/* Compact BGM / SFX Indicator Strip */}
        <button
          ref={bgmStripRef}
          type="button"
          onClick={() => setActiveSheet("bgm")}
          className={cn(
            "w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer active:bg-emerald-950/30 transition-all",
            focusSignal &&
              (focusSignal.targetLane === "a2" ||
                focusSignal.targetLane === "a3") &&
              highlightedItemId
              ? "border-emerald-300 bg-emerald-950/40 ring-2 ring-emerald-300/80 shadow-[0_0_16px_rgba(52,211,153,0.55)] animate-pulse"
              : "border-emerald-500/30 bg-emerald-950/15"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Music className="h-4 w-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-200 truncate">
                แทร็กเพลงพื้นหลัง & SFX ({project.bgmTracks.length})
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {project.bgmTracks.length === 0
                  ? "แตะเพื่อเพิ่มเพลงประกอบหรือ SFX สำเร็จรูป"
                  : project.bgmTracks
                      .map(
                        (tr) =>
                          audioAssetMap.get(tr.audioAssetId)?.name ?? "เสียงประกอบ"
                      )
                      .join(", ")}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-emerald-300 shrink-0">
            จัดการ
          </span>
        </button>
      </section>

      {/* 4. Half-Height Non-Blocking Bottom Sheet Drawer (max-h-[46vh], top preview stays visible) */}
      {activeSheet && activeDockDef && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setActiveSheet(null)}
            className="fixed inset-x-0 top-0 bottom-[58px] z-30 bg-black/25"
          />
          <div className="fixed inset-x-0 bottom-[58px] z-40 rounded-t-2xl border-t border-slate-700 bg-[#0B1222]/98 backdrop-blur-md shadow-2xl flex flex-col max-h-[46vh]">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 shrink-0">
              <span className="text-xs font-semibold text-white truncate">
                {activeDockDef.sheetTitleTh}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setActiveSheet(null)}
                >
                  <Check className="h-3.5 w-3.5" />
                  เสร็จสิ้น
                </Button>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label="ปิดแผงเครื่องมือ"
                  className="h-7 w-7 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-3.5 overflow-y-auto flex-1">
              {activeSheet === "trim" && (
                <TrimSpeedPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  onUpdateShot={onUpdateShot}
                  onSplitShot={onSplitShot}
                />
              )}
              {activeSheet === "audio" && (
                <ShotAudioPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  audioAssets={audioAssets}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "effects" && (
                <EffectsPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "transition" && (
                <TransitionPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "text" && (
                <TextOverlayPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "bgm" && (
                <BgmSfxPanel
                  audioAssets={audioAssets}
                  bgmTracks={project.bgmTracks}
                  currentTimeSec={currentTimeSec}
                  autoDucking={Boolean(project.autoDucking)}
                  duckingLevel={project.duckingLevel ?? 0.25}
                  onUpdateAutoDucking={onUpdateAutoDucking}
                  onAddBgmTrack={onAddBgmTrack}
                  onUpdateBgmTrack={onUpdateBgmTrack}
                  onDeleteBgmTrack={onDeleteBgmTrack}
                />
              )}
              {activeSheet === "ai" && (
                <AiAssistPanel
                  shots={sortedShots}
                  aspectRatio={project.aspectRatio}
                  compact
                  onApplyAiPlan={onApplyAiPlan}
                  onAddImageShot={onAddImageShot}
                />
              )}
            </div>
          </div>
        </>
      )}

      {/* 4.5. Compact Voiceover Recording Bar (video preview & timeline remain 100% visible!) */}
      {voiceRecBarOpen && (
        <div className="fixed inset-x-0 bottom-[58px] z-40 border-t border-rose-500/40 bg-[#0d111a]/98 backdrop-blur-md px-3 py-2 shadow-2xl space-y-1">
          <div className="flex items-center justify-between gap-2">
            {isRecordingVoice ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-9 px-3 text-xs animate-pulse shrink-0"
                onClick={handleStopCompactVoiceRecord}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                หยุดบันทึก
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="h-9 px-3 text-xs bg-rose-600 hover:bg-rose-500 text-white shrink-0"
                onClick={() => void handleStartCompactVoiceRecord()}
              >
                <Mic className="h-3.5 w-3.5" />
                เริ่มอัดพากย์
              </Button>
            )}

            {/* Timer + Live Mic Level Bar */}
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <span className="text-xs font-mono text-rose-300 tabular-nums shrink-0">
                {String(Math.floor(recordElapsedSec / 60)).padStart(2, "0")}:
                {String(recordElapsedSec % 60).padStart(2, "0")}
              </span>
              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                  style={{ width: `${Math.round(micLevel * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isRecordingVoice) handleStopCompactVoiceRecord();
                setVoiceRecBarOpen(false);
                setMicBarError(null);
              }}
              aria-label="ปิดแถบอัดเสียงพากย์"
              className="h-8 w-8 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {micBarError && (
            <p className="text-[11px] text-rose-400">{micBarError}</p>
          )}
        </div>
      )}

      {/* 5. Single-Row Slim Horizontally Scrollable Bottom Bar + 1-Level Nested Audio Submenu */}
      <nav
        aria-label="เครื่องมือตัดต่อวิดีโอ"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/95 bg-[#0A101E]/98 backdrop-blur-md px-1.5 pt-1 pb-[calc(env(safe-area-inset-bottom)+4px)]"
      >
        {dockSubmenu === "audio" ? (
          <div className="flex items-center gap-1 overflow-x-auto flex-nowrap">
            <button
              type="button"
              onClick={() => {
                setDockSubmenu("root");
                setVoiceRecBarOpen(false);
              }}
              aria-label="กลับเมนูหลัก"
              className="min-h-[44px] px-2.5 rounded-lg bg-slate-800/80 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setVoiceRecBarOpen(false);
                setActiveSheet((prev) => (prev === "bgm" ? null : "bgm"));
              }}
              className={cn(
                "min-h-[44px] min-w-[68px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                activeSheet === "bgm"
                  ? "bg-emerald-600/25 text-emerald-300"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <Music className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                BGM
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setVoiceRecBarOpen(false);
                setActiveSheet((prev) => (prev === "bgm" ? null : "bgm"));
              }}
              className="min-h-[44px] min-w-[68px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 text-slate-300 active:bg-slate-800/70 cursor-pointer"
            >
              <AudioLines className="h-4 w-4 shrink-0 text-teal-300" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                SFX
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (sortedShots.length === 0) {
                  showDockToast("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง");
                  return;
                }
                setActiveSheet(null);
                setVoiceRecBarOpen((v) => !v);
              }}
              className={cn(
                "min-h-[44px] min-w-[74px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                voiceRecBarOpen
                  ? "bg-rose-600/25 text-rose-300"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <Mic className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                อัดพากย์
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenToolSheet("audio")}
              className={cn(
                "min-h-[44px] min-w-[82px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                activeSheet === "audio"
                  ? "bg-blue-600/25 text-blue-300"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <Sliders className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                ปรับระดับเสียง
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 overflow-x-auto flex-nowrap">
            {visibleDockItems.map((tool) => {
              const Icon = tool.icon;
              const active = activeSheet === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    if (tool.id === "audio") {
                      setActiveSheet(null);
                      setDockSubmenu("audio");
                      return;
                    }
                    handleOpenToolSheet(tool.id);
                  }}
                  className={cn(
                    "min-h-[44px] min-w-[62px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-1.5 shrink-0 transition-colors cursor-pointer",
                    active
                      ? "bg-blue-600/25 text-blue-300"
                      : "text-slate-400 active:bg-slate-800/70"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="text-[10px] font-medium leading-tight whitespace-nowrap">
                    {tool.labelTh}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Dock Feedback Toast (e.g., 0 clips warning) */}
      {dockToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 rounded-full border border-amber-500/40 bg-[#0C1222]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-2xl whitespace-nowrap"
        >
          {dockToast}
        </div>
      )}

      {/* Add Clip Picker Bottom Sheet */}
      {addClipSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end"
          onClick={() => setAddClipSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-slate-700 bg-[#0B1222] p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                เพิ่มคลิปวิดีโอเข้าไทม์ไลน์
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setAddClipSheetOpen(false)}
                aria-label="ปิดหน้าต่างเพิ่มคลิป"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                className="min-h-12"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                อัปโหลดจากเครื่อง
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="min-h-12"
                onClick={() => {
                  setAddClipSheetOpen(false);
                  onOpenLibraryPicker();
                }}
              >
                <FolderOpen className="h-4 w-4" />
                ดึงจากคลังผลงาน
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Slide-Out Menu Drawer (Navigation + Project Switcher) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[#0A101E] border-r border-slate-800 p-4 flex flex-col gap-4 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">
                {t.brand.name}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMenuOpen(false)}
                aria-label="ปิดเมนู"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Project Switcher */}
            <div className="space-y-2 border-b border-slate-800 pb-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  โปรเจกต์ตัดต่อ
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    onCreateProject();
                    setMenuOpen(false);
                  }}
                >
                  <Plus className="h-3 w-3" />
                  สร้างใหม่
                </Button>
              </div>
              <select
                aria-label="เลือกโปรเจกต์ตัดต่อ"
                value={project.id}
                onChange={(e) => {
                  onSwitchProject(e.target.value);
                  setMenuOpen(false);
                }}
                className="w-full h-9 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
              >
                {allProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.shots.length} ช็อต)
                  </option>
                ))}
              </select>
            </div>

            {/* App Navigation Links */}
            <nav className="space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = item.href === "/editor";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-blue-600/20 text-blue-300 border border-blue-500/30"
                        : "text-slate-300 hover:bg-slate-800/70"
                    )}
                  >
                    <Icon className="h-4 w-4 text-blue-400 shrink-0" />
                    <span>{t.nav[item.key]}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
