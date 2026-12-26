"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkPlus,
  Camera,
  Check,
  ChevronRight,
  CloudRain,
  Code2,
  Copy,
  Gauge,
  Info,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import {
  db,
  deleteMotionPreset,
  ensureInitialProjectAndScene,
  ensureProjectHasScene,
  saveMotionPreset,
  updateScene,
} from "@/lib/db/database";
import {
  ATMOSPHERE_OPTIONS,
  BACKGROUND_MOVEMENT_OPTIONS,
  BODY_MOVEMENT_OPTIONS,
  CAMERA_ANGLE_OPTIONS,
  CAMERA_DIRECTION_OPTIONS,
  CAMERA_MOVEMENT_OPTIONS,
  CHARACTER_MOVEMENT_OPTIONS,
  CLOUDS_OPTIONS,
  COLOR_MOOD_OPTIONS,
  DEFAULT_MOTION_LAB_SETTINGS,
  DEPTH_OF_FIELD_OPTIONS,
  FACIAL_EXPRESSION_OPTIONS,
  FIRE_OPTIONS,
  LIGHTING_STYLE_OPTIONS,
  MOTION_BLUR_OPTIONS,
  OBJECT_MOVEMENT_OPTIONS,
  PARTICLES_OPTIONS,
  SHADOW_INTENSITY_OPTIONS,
  SMOKE_OPTIONS,
  SPEED_OPTIONS,
  SUBJECT_POSITION_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  WATER_OPTIONS,
  WIND_OPTIONS,
} from "@/config/motion-config";
import { compileMotionLabPrompt } from "@/lib/motion/motion-compiler";
import { logAndFormatError } from "@/lib/errors/studio-error";
import type {
  CameraDirection,
  EnvironmentMotionState,
  MotionLabSettings,
  MotionPresetRecord,
  SpeedLevel,
  VisualControlsState,
} from "@/types/motion";
import { Button } from "@/components/ui/button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

const ACTIVE_PROJECT_KEY = "veo_flow_active_project_id";
const ACTIVE_SCENE_KEY = "veo_flow_active_scene_id";
const MOTION_DRAFT_KEY = "veo-flow-motion-draft-v1";

type MotionSheet =
  | null
  | "camera"
  | "speed"
  | "subject"
  | "environment"
  | "visual"
  | "presets"
  | "prompt";

function findLabel(
  options: readonly { id: string; labelTh: string }[],
  id: string
): string {
  return options.find((o) => o.id === id)?.labelTh ?? id;
}

export function MotionView() {
  const projects = useLiveQuery(
    () =>
      typeof window === "undefined"
        ? []
        : db.projects.orderBy("updatedAt").reverse().toArray(),
    []
  );
  const presets = useLiveQuery(
    () =>
      typeof window === "undefined"
        ? []
        : db.motion_presets.orderBy("updatedAt").reverse().toArray(),
    []
  );

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>("");
  const [selectedSceneId, setSelectedSceneId] = React.useState<string>("");
  const [activeSheet, setActiveSheet] = React.useState<MotionSheet>(null);
  const [presetName, setPresetName] = React.useState("");
  const [localSettings, setLocalSettings] = React.useState<MotionLabSettings>(
    DEFAULT_MOTION_LAB_SETTINGS
  );
  const [draftHydrated, setDraftHydrated] = React.useState(false);
  const [draftSaved, setDraftSaved] = React.useState(false);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [confirmDeletePreset, setConfirmDeletePreset] =
    React.useState<MotionPresetRecord | null>(null);

  const showToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // SSR-safe hydration from sessionStorage & localStorage draft
  React.useEffect(() => {
    const savedProj = window.sessionStorage.getItem(ACTIVE_PROJECT_KEY) ?? "";
    const savedScene = window.sessionStorage.getItem(ACTIVE_SCENE_KEY) ?? "";
    if (savedProj) setSelectedProjectId(savedProj);
    if (savedScene) setSelectedSceneId(savedScene);

    try {
      const raw = window.localStorage.getItem(MOTION_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MotionLabSettings>;
        setLocalSettings({
          ...DEFAULT_MOTION_LAB_SETTINGS,
          ...parsed,
          camera: {
            ...DEFAULT_MOTION_LAB_SETTINGS.camera,
            ...(parsed.camera ?? {}),
          },
          subject: {
            ...DEFAULT_MOTION_LAB_SETTINGS.subject,
            ...(parsed.subject ?? {}),
          },
          environment: {
            ...DEFAULT_MOTION_LAB_SETTINGS.environment,
            ...(parsed.environment ?? {}),
          },
          visual: {
            ...DEFAULT_MOTION_LAB_SETTINGS.visual,
            ...(parsed.visual ?? {}),
          },
        });
        setDraftSaved(true);
      }
    } catch {
      // Ignore malformed draft
    }
    setDraftHydrated(true);
  }, []);

  React.useEffect(() => {
    if (!projects || projects.length > 0) return;
    ensureInitialProjectAndScene().then((created) => {
      if (created) {
        setSelectedProjectId(created.projectId);
        setSelectedSceneId(created.sceneId);
      }
    });
  }, [projects]);

  const activeProject = React.useMemo(() => {
    if (!projects || projects.length === 0) return null;
    return projects.find((p) => p.id === selectedProjectId) ?? projects[0];
  }, [projects, selectedProjectId]);

  const activeProjectId = activeProject?.id ?? "";

  const scenes = useLiveQuery(
    async () => {
      if (typeof window === "undefined" || !activeProjectId) return undefined;
      return db.scenes
        .where("projectId")
        .equals(activeProjectId)
        .sortBy("orderIndex");
    },
    [activeProjectId]
  );

  React.useEffect(() => {
    if (!activeProjectId || scenes === undefined || scenes.length > 0) return;
    ensureProjectHasScene(activeProjectId).then((created) => {
      if (created) setSelectedSceneId(created.id);
    });
  }, [activeProjectId, scenes]);

  const activeScene = React.useMemo(() => {
    if (!scenes || scenes.length === 0) return null;
    return scenes.find((s) => s.id === selectedSceneId) ?? scenes[0];
  }, [scenes, selectedSceneId]);

  // Sync from activeScene if no local draft yet
  React.useEffect(() => {
    if (!draftHydrated || !activeScene?.motionSettings || draftSaved) return;
    setLocalSettings(activeScene.motionSettings);
  }, [draftHydrated, activeScene, draftSaved]);

  const compiled = React.useMemo(
    () => compileMotionLabPrompt(localSettings),
    [localSettings]
  );

  // Auto-save to localStorage + active Dexie scene
  const persistSettings = React.useCallback(
    (next: MotionLabSettings) => {
      setLocalSettings(next);
      try {
        window.localStorage.setItem(MOTION_DRAFT_KEY, JSON.stringify(next));
        setDraftSaved(true);
      } catch {
        // Ignore storage errors
      }
      if (activeScene) {
        void updateScene(activeScene.id, { motionSettings: next });
      }
    },
    [activeScene]
  );

  const updateCamera = (patch: Partial<MotionLabSettings["camera"]>) => {
    persistSettings({
      ...localSettings,
      camera: { ...localSettings.camera, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const updateSubject = (patch: Partial<MotionLabSettings["subject"]>) => {
    persistSettings({
      ...localSettings,
      subject: { ...localSettings.subject, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const updateEnvironment = (patch: Partial<EnvironmentMotionState>) => {
    persistSettings({
      ...localSettings,
      environment: { ...localSettings.environment, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const updateVisual = (patch: Partial<VisualControlsState>) => {
    persistSettings({
      ...localSettings,
      visual: { ...localSettings.visual, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const handleReset = () => {
    persistSettings({
      ...DEFAULT_MOTION_LAB_SETTINGS,
      originalThaiPrompt: localSettings.originalThaiPrompt,
    });
    showToast("รีเซ็ตค่าการเคลื่อนไหวเรียบร้อยแล้ว");
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiled.enhancedEnglishPrompt);
      showToast("คัดลอกพรอมต์แล้ว");
    } catch {
      showToast("ไม่สามารถคัดลอกได้ กรุณาคัดลอกด้วยตนเอง");
    }
  };

  const handleApplyToStudio = async () => {
    if (!activeScene) return;
    try {
      await updateScene(activeScene.id, {
        motionSettings: localSettings,
        promptTh: localSettings.originalThaiPrompt,
        enhancedPromptEn: compiled.enhancedEnglishPrompt,
        negativePromptEn: compiled.negativePromptEn,
      });
      showToast("บันทึกพรอมต์เข้าหน้า AI สร้างคลิปแล้ว");
      setActiveSheet(null);
    } catch (err) {
      const formatted = logAndFormatError(
        "MotionView.applyToStudio",
        err,
        "ไม่สามารถบันทึกพรอมต์เข้าฉากได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) {
      setErrorMessage("กรุณาระบุชื่อพรีเซ็ตก่อนบันทึก");
      return;
    }
    setErrorMessage(null);
    try {
      await saveMotionPreset({
        name: presetName.trim(),
        description: `${findLabel(CAMERA_MOVEMENT_OPTIONS, localSettings.camera.movement)} · ${findLabel(SPEED_OPTIONS, localSettings.camera.speed)}`,
        settings: localSettings,
      });
      setPresetName("");
      showToast("บันทึกพรีเซ็ตแล้ว");
    } catch (err) {
      const formatted = logAndFormatError(
        "MotionView.savePreset",
        err,
        "ไม่สามารถบันทึกพรีเซ็ตได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleLoadPreset = (preset: MotionPresetRecord) => {
    persistSettings({
      ...preset.settings,
      originalThaiPrompt:
        preset.settings.originalThaiPrompt || localSettings.originalThaiPrompt,
    });
    showToast(`โหลดพรีเซ็ต "${preset.name}" แล้ว`);
    setActiveSheet(null);
  };

  const categoryCards = [
    {
      id: "camera" as const,
      title: "กล้องและมุมมอง",
      summary: `${findLabel(CAMERA_MOVEMENT_OPTIONS, localSettings.camera.movement)} · ${findLabel(CAMERA_ANGLE_OPTIONS, localSettings.camera.angle)} · ${localSettings.camera.zoomLevel.toFixed(1)}x`,
      icon: Camera,
      accent: "text-blue-400 bg-blue-600/15 border-blue-500/25",
    },
    {
      id: "speed" as const,
      title: "ความเร็ว & องศา",
      summary: `${findLabel(SPEED_OPTIONS, localSettings.camera.speed)} · ${findLabel(CAMERA_DIRECTION_OPTIONS, localSettings.camera.direction)} · โคจร ${localSettings.camera.orbitDegrees}°`,
      icon: Gauge,
      accent: "text-cyan-400 bg-cyan-600/15 border-cyan-500/25",
    },
    {
      id: "subject" as const,
      title: "ตัวละคร & วัตถุ",
      summary: `${findLabel(CHARACTER_MOVEMENT_OPTIONS, localSettings.subject.characterMovement)} · ${findLabel(FACIAL_EXPRESSION_OPTIONS, localSettings.subject.facialExpression)}`,
      icon: User,
      accent: "text-indigo-300 bg-indigo-600/15 border-indigo-500/25",
    },
    {
      id: "environment" as const,
      title: "สภาพแวดล้อม",
      summary: `${findLabel(WIND_OPTIONS, localSettings.environment.wind)} · ${findLabel(WATER_OPTIONS, localSettings.environment.water)}`,
      icon: CloudRain,
      accent: "text-emerald-400 bg-emerald-600/15 border-emerald-500/25",
    },
    {
      id: "visual" as const,
      title: "แสง & บรรยากาศ",
      summary: `${findLabel(LIGHTING_STYLE_OPTIONS, localSettings.visual.lightingStyle)} · ${findLabel(TIME_OF_DAY_OPTIONS, localSettings.visual.timeOfDay)}`,
      icon: Sparkles,
      accent: "text-purple-300 bg-purple-600/15 border-purple-500/25",
    },
    {
      id: "presets" as const,
      title: "พรีเซ็ตที่บันทึก",
      summary:
        presets && presets.length > 0
          ? `บันทึกไว้ ${presets.length} รายการ — แตะเพื่อเลือก`
          : "ยังไม่มีพรีเซ็ต — แตะเพื่อบันทึก",
      icon: Bookmark,
      accent: "text-amber-300 bg-amber-600/15 border-amber-500/25",
    },
  ];

  return (
    <div className="space-y-4 pb-24 lg:pb-6 max-w-4xl mx-auto">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              ควบคุมการเคลื่อนไหว
            </h1>
            {draftSaved && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-950/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                <Check className="h-3 w-3" />
                บันทึกร่างในเครื่องแล้ว
              </span>
            )}
          </div>
          {/* Single subtle info note (no repetitive orange badges) */}
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span>
              ค่าที่เลือกจะถูกแปลงเป็นแนวทางพรอมต์ภาษาอังกฤษให้ AI โดยอัตโนมัติ
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            aria-label="รีเซ็ตค่าทั้งหมด"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">รีเซ็ต</span>
          </Button>
          <Link href="/studio" className="hidden sm:inline-flex">
            <Button variant="secondary" size="sm">
              ไปหน้า AI สร้างคลิป
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Compact Scene Description Input */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-3.5 space-y-1.5">
        <label
          htmlFor="motion-scene-th"
          className="text-xs font-medium text-slate-300"
        >
          คำอธิบายฉากสั้นๆ (ไทย)
        </label>
        <input
          id="motion-scene-th"
          type="text"
          value={localSettings.originalThaiPrompt}
          onChange={(e) =>
            persistSettings({
              ...localSettings,
              originalThaiPrompt: e.target.value,
            })
          }
          placeholder="เช่น นักเดินทางยืนกลางถนนเมืองไซเบอร์ยามฝนตก..."
          className="w-full h-10 rounded-xl border border-slate-800 bg-slate-950/90 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Compact Category Summary Cards (Tap to open Bottom Sheet) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {categoryCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveSheet(card.id)}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/75 hover:border-blue-500/40 px-3.5 py-3 text-left transition-colors cursor-pointer min-h-[58px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${card.accent}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">
                    {card.title}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {card.summary}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
            </button>
          );
        })}
      </div>

      {/* Desktop Action Bar (Raw English prompt hidden behind button) */}
      <div className="hidden lg:flex items-center gap-2.5 pt-1">
        <Button
          type="button"
          variant="secondary"
          className="h-11 px-4 rounded-xl"
          onClick={() => setActiveSheet("prompt")}
        >
          <Code2 className="h-4 w-4 text-cyan-400" />
          ดูพรอมต์ที่สร้าง
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4 rounded-xl"
          onClick={() => void handleCopyPrompt()}
        >
          <Copy className="h-4 w-4" />
          คัดลอกพรอมต์
        </Button>
        <Button
          type="button"
          className="h-11 px-5 rounded-xl flex-1 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold"
          onClick={() => void handleApplyToStudio()}
        >
          ส่งพรอมต์เข้าหน้า AI สร้างคลิป
        </Button>
      </div>

      {/* Mobile Sticky Footer (Thumb-Zone + Safe-Area) */}
      <div className="fixed bottom-[62px] inset-x-0 z-30 lg:hidden border-t border-slate-800/90 bg-[#070B14]/95 backdrop-blur-md px-4 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveSheet("prompt")}
          className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Code2 className="h-4 w-4" />
          ดูพรอมต์ที่สร้าง
        </button>
        <button
          type="button"
          onClick={() => void handleCopyPrompt()}
          aria-label="คัดลอกพรอมต์"
          className="min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Copy className="h-4 w-4 text-cyan-400" />
          คัดลอก
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-32 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-xl flex items-center gap-1.5"
        >
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          {toastMessage}
        </div>
      )}

      {/* Sheet: Camera & Angle */}
      <BottomSheet
        open={activeSheet === "camera"}
        onClose={() => setActiveSheet(null)}
        title="กล้องและมุมมอง"
        subtitle="เลือกรูปแบบการเคลื่อนไหว มุมกล้อง และระยะซูม"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              รูปแบบการเคลื่อนไหวกล้อง
            </span>
            <div className="grid grid-cols-2 gap-2">
              {CAMERA_MOVEMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateCamera({ movement: opt.id })}
                  className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-medium text-left cursor-pointer ${
                    localSettings.camera.movement === opt.id
                      ? "border-blue-500 bg-blue-600/20 text-blue-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-300"
                  }`}
                >
                  {opt.labelTh}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="m-cam-angle" className="text-xs font-medium text-slate-300">
              มุมกล้อง
            </label>
            <select
              id="m-cam-angle"
              value={localSettings.camera.angle}
              onChange={(e) => updateCamera({ angle: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100"
            >
              {CAMERA_ANGLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.labelTh}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="flex justify-between text-xs">
              <label htmlFor="m-cam-zoom" className="text-slate-300">
                ระดับการซูม
              </label>
              <span className="font-mono text-blue-300">
                {localSettings.camera.zoomLevel.toFixed(1)}x
              </span>
            </div>
            <input
              id="m-cam-zoom"
              type="range"
              min={0.5}
              max={3.0}
              step={0.1}
              value={localSettings.camera.zoomLevel}
              onChange={(e) =>
                updateCamera({ zoomLevel: Number(e.target.value) })
              }
              className="w-full accent-blue-500"
            />
          </div>
        </div>
      </BottomSheet>

      {/* Sheet: Speed & Degrees */}
      <BottomSheet
        open={activeSheet === "speed"}
        onClose={() => setActiveSheet(null)}
        title="ความเร็ว & องศากล้อง"
        subtitle="ปรับความเร็ว ทิศทาง และองศาการโคจร/ก้มเงย"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m-cam-speed" className="text-xs font-medium text-slate-300">
                ความเร็วกล้อง
              </label>
              <select
                id="m-cam-speed"
                value={localSettings.camera.speed}
                onChange={(e) =>
                  updateCamera({ speed: e.target.value as SpeedLevel })
                }
                className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m-cam-dir" className="text-xs font-medium text-slate-300">
                ทิศทาง
              </label>
              <select
                id="m-cam-dir"
                value={localSettings.camera.direction}
                onChange={(e) =>
                  updateCamera({ direction: e.target.value as CameraDirection })
                }
                className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100"
              >
                {CAMERA_DIRECTION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">องศาโคจร (Orbit)</span>
                <span className="font-mono text-blue-300">
                  {localSettings.camera.orbitDegrees}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={15}
                value={localSettings.camera.orbitDegrees}
                onChange={(e) =>
                  updateCamera({ orbitDegrees: Number(e.target.value) })
                }
                className="w-full accent-blue-500"
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">องศาก้ม-เงย (Tilt)</span>
                <span className="font-mono text-blue-300">
                  {localSettings.camera.tiltDegrees}°
                </span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={5}
                value={localSettings.camera.tiltDegrees}
                onChange={(e) =>
                  updateCamera({ tiltDegrees: Number(e.target.value) })
                }
                className="w-full accent-blue-500"
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">องศาเอียงกล้อง (Roll)</span>
                <span className="font-mono text-blue-300">
                  {localSettings.camera.rollDegrees}°
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                step={5}
                value={localSettings.camera.rollDegrees}
                onChange={(e) =>
                  updateCamera({ rollDegrees: Number(e.target.value) })
                }
                className="w-full accent-blue-500"
              />
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* Sheet: Subject & Object */}
      <BottomSheet
        open={activeSheet === "subject"}
        onClose={() => setActiveSheet(null)}
        title="ตัวละคร & วัตถุ"
        subtitle="กำหนดการเคลื่อนไหว สีหน้า และตำแหน่งในเฟรม"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[
            {
              id: "sub-char",
              label: "การเคลื่อนไหวตัวละคร",
              value: localSettings.subject.characterMovement,
              options: CHARACTER_MOVEMENT_OPTIONS,
              onChange: (v: string) => updateSubject({ characterMovement: v }),
            },
            {
              id: "sub-face",
              label: "สีหน้าและอารมณ์",
              value: localSettings.subject.facialExpression,
              options: FACIAL_EXPRESSION_OPTIONS,
              onChange: (v: string) => updateSubject({ facialExpression: v }),
            },
            {
              id: "sub-body",
              label: "การเคลื่อนไหวร่างกาย",
              value: localSettings.subject.bodyMovement,
              options: BODY_MOVEMENT_OPTIONS,
              onChange: (v: string) => updateSubject({ bodyMovement: v }),
            },
            {
              id: "sub-obj",
              label: "วัตถุประกอบ",
              value: localSettings.subject.objectMovement,
              options: OBJECT_MOVEMENT_OPTIONS,
              onChange: (v: string) => updateSubject({ objectMovement: v }),
            },
            {
              id: "sub-pos",
              label: "ตำแหน่งในเฟรม",
              value: localSettings.subject.subjectPosition,
              options: SUBJECT_POSITION_OPTIONS,
              onChange: (v: string) => updateSubject({ subjectPosition: v }),
            },
            {
              id: "sub-speed",
              label: "ความเร็วตัวละคร",
              value: localSettings.subject.subjectSpeed,
              options: SPEED_OPTIONS,
              onChange: (v: string) =>
                updateSubject({ subjectSpeed: v as SpeedLevel }),
            },
          ].map((field) => (
            <div key={field.id} className="space-y-1.5">
              <label htmlFor={field.id} className="text-xs font-medium text-slate-300">
                {field.label}
              </label>
              <select
                id={field.id}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100"
              >
                {field.options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* Sheet: Environment */}
      <BottomSheet
        open={activeSheet === "environment"}
        onClose={() => setActiveSheet(null)}
        title="สภาพแวดล้อม"
        subtitle="ลม ฝน ควัน ไฟ อนุภาค และฉากหลัง"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[
            {
              id: "env-wind",
              label: "แรงลม",
              value: localSettings.environment.wind,
              options: WIND_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({ wind: v as EnvironmentMotionState["wind"] }),
            },
            {
              id: "env-water",
              label: "น้ำและฝน",
              value: localSettings.environment.water,
              options: WATER_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({
                  water: v as EnvironmentMotionState["water"],
                }),
            },
            {
              id: "env-smoke",
              label: "ควันและหมอก",
              value: localSettings.environment.smoke,
              options: SMOKE_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({
                  smoke: v as EnvironmentMotionState["smoke"],
                }),
            },
            {
              id: "env-fire",
              label: "เปลวไฟ",
              value: localSettings.environment.fire,
              options: FIRE_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({ fire: v as EnvironmentMotionState["fire"] }),
            },
            {
              id: "env-particles",
              label: "อนุภาคในอากาศ",
              value: localSettings.environment.particles,
              options: PARTICLES_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({
                  particles: v as EnvironmentMotionState["particles"],
                }),
            },
            {
              id: "env-clouds",
              label: "เมฆบนท้องฟ้า",
              value: localSettings.environment.clouds,
              options: CLOUDS_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({
                  clouds: v as EnvironmentMotionState["clouds"],
                }),
            },
            {
              id: "env-bg",
              label: "การเคลื่อนไหวฉากหลัง",
              value: localSettings.environment.backgroundMovement,
              options: BACKGROUND_MOVEMENT_OPTIONS,
              onChange: (v: string) =>
                updateEnvironment({
                  backgroundMovement:
                    v as EnvironmentMotionState["backgroundMovement"],
                }),
            },
          ].map((field) => (
            <div key={field.id} className="space-y-1.5">
              <label htmlFor={field.id} className="text-xs font-medium text-slate-300">
                {field.label}
              </label>
              <select
                id={field.id}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100"
              >
                {field.options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* Sheet: Visual & Lighting */}
      <BottomSheet
        open={activeSheet === "visual"}
        onClose={() => setActiveSheet(null)}
        title="แสง & บรรยากาศภาพยนตร์"
        subtitle="สไตล์แสง โทนสี ช่วงเวลา และระยะชัดลึก"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[
            {
              id: "vis-light",
              label: "สไตล์แสง",
              value: localSettings.visual.lightingStyle,
              options: LIGHTING_STYLE_OPTIONS,
              onChange: (v: string) => updateVisual({ lightingStyle: v }),
            },
            {
              id: "vis-shadow",
              label: "ความเข้มเงา",
              value: localSettings.visual.shadowIntensity,
              options: SHADOW_INTENSITY_OPTIONS,
              onChange: (v: string) =>
                updateVisual({
                  shadowIntensity: v as VisualControlsState["shadowIntensity"],
                }),
            },
            {
              id: "vis-dof",
              label: "ระยะชัดลึก",
              value: localSettings.visual.depthOfField,
              options: DEPTH_OF_FIELD_OPTIONS,
              onChange: (v: string) =>
                updateVisual({
                  depthOfField: v as VisualControlsState["depthOfField"],
                }),
            },
            {
              id: "vis-blur",
              label: "ความเบลอการเคลื่อนไหว",
              value: localSettings.visual.motionBlur,
              options: MOTION_BLUR_OPTIONS,
              onChange: (v: string) =>
                updateVisual({
                  motionBlur: v as VisualControlsState["motionBlur"],
                }),
            },
            {
              id: "vis-atmo",
              label: "บรรยากาศภาพยนตร์",
              value: localSettings.visual.cinematicAtmosphere,
              options: ATMOSPHERE_OPTIONS,
              onChange: (v: string) =>
                updateVisual({ cinematicAtmosphere: v }),
            },
            {
              id: "vis-color",
              label: "โทนสีและอารมณ์",
              value: localSettings.visual.colorMood,
              options: COLOR_MOOD_OPTIONS,
              onChange: (v: string) => updateVisual({ colorMood: v }),
            },
            {
              id: "vis-time",
              label: "ช่วงเวลาของวัน",
              value: localSettings.visual.timeOfDay,
              options: TIME_OF_DAY_OPTIONS,
              onChange: (v: string) => updateVisual({ timeOfDay: v }),
            },
          ].map((field) => (
            <div key={field.id} className="space-y-1.5">
              <label htmlFor={field.id} className="text-xs font-medium text-slate-300">
                {field.label}
              </label>
              <select
                id={field.id}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100"
              >
                {field.options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* Sheet: Presets */}
      <BottomSheet
        open={activeSheet === "presets"}
        onClose={() => setActiveSheet(null)}
        title="พรีเซ็ตการเคลื่อนไหว"
        subtitle="บันทึกค่าที่ตั้งไว้เพื่อนำกลับมาใช้ซ้ำได้ในแตะเดียว"
      >
        <form onSubmit={handleSavePreset} className="flex gap-2">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="ชื่อพรีเซ็ต เช่น โคจรช้าแสงเย็น..."
            className="flex-1 h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-xs text-slate-100 placeholder:text-slate-500"
          />
          <Button type="submit" size="sm" className="h-10 px-3.5">
            <BookmarkPlus className="h-4 w-4" />
            บันทึก
          </Button>
        </form>

        {errorMessage && (
          <p className="text-xs text-rose-400">{errorMessage}</p>
        )}

        {!presets || presets.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-5 text-center text-xs text-slate-400">
            ยังไม่มีพรีเซ็ตที่บันทึก — ตั้งค่ากล้องที่ชอบแล้วพิมพ์ชื่อเพื่อบันทึกด้านบน
          </p>
        ) : (
          <div className="space-y-2">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    {preset.name}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {preset.description}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleLoadPreset(preset)}
                  >
                    ใช้ค่านี้
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="ลบพรีเซ็ต"
                    onClick={() => setConfirmDeletePreset(preset)}
                    className="h-8 w-8 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </BottomSheet>

      {/* Sheet: Generated English Prompt Viewer + 1-Tap Copy */}
      <BottomSheet
        open={activeSheet === "prompt"}
        onClose={() => setActiveSheet(null)}
        title="พรอมต์ที่สร้างขึ้น"
        subtitle="คัดลอกไปใช้ได้ทันที หรือส่งเข้าหน้า AI สร้างคลิป"
        doneLabel="ปิด"
        footerExtra={
          <>
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="flex-1 min-h-[44px] rounded-xl border border-cyan-500/40 bg-cyan-950/40 hover:bg-cyan-900/40 text-cyan-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="h-4 w-4" />
              คัดลอกพรอมต์
            </button>
            <button
              type="button"
              onClick={() => void handleApplyToStudio()}
              className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              ส่งเข้าสตูดิโอ
            </button>
          </>
        }
        hideDoneButton
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="sheet-prompt-en"
                className="text-xs font-medium text-blue-300"
              >
                พรอมต์ภาษาอังกฤษ (แก้ไขเพิ่มเติมได้)
              </label>
              {localSettings.customEditedPromptEn && (
                <button
                  type="button"
                  onClick={() =>
                    persistSettings({
                      ...localSettings,
                      customEditedPromptEn: undefined,
                    })
                  }
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                >
                  คืนค่าอัตโนมัติ
                </button>
              )}
            </div>
            <textarea
              id="sheet-prompt-en"
              rows={5}
              value={compiled.enhancedEnglishPrompt}
              onChange={(e) =>
                persistSettings({
                  ...localSettings,
                  customEditedPromptEn: e.target.value,
                })
              }
              className="w-full rounded-xl border border-blue-500/35 bg-slate-950/90 p-3 text-xs font-mono text-blue-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sheet-neg-en"
              className="text-xs font-medium text-slate-300"
            >
              สิ่งที่ไม่ต้องการ (Negative Prompt)
            </label>
            <input
              id="sheet-neg-en"
              type="text"
              value={localSettings.negativePromptEn}
              onChange={(e) =>
                persistSettings({
                  ...localSettings,
                  negativePromptEn: e.target.value,
                })
              }
              className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-xs font-mono text-slate-200"
            />
          </div>
        </div>
      </BottomSheet>
      {/* 2-Step Confirmation Modal: Delete Motion Preset */}
      <ConfirmDialog
        open={Boolean(confirmDeletePreset)}
        title="ยืนยันการลบพรีเซ็ต?"
        description={`พรีเซ็ต "${confirmDeletePreset?.name ?? ""}" จะถูกลบออกจากเครื่องอย่างถาวร`}
        confirmLabel="ยืนยันลบพรีเซ็ต"
        onConfirm={async () => {
          if (!confirmDeletePreset) return;
          await deleteMotionPreset(confirmDeletePreset.id);
          setConfirmDeletePreset(null);
          showToast("ลบพรีเซ็ตเรียบร้อยแล้ว");
        }}
        onCancel={() => setConfirmDeletePreset(null)}
      />
    </div>
  );
}
