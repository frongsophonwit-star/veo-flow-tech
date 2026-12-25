"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  Copy,
  Info,
  Layers,
  Move3d,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  db,
  deleteMotionPreset,
  ensureInitialProjectAndScene,
  ensureProjectHasScene,
  saveMotionPreset,
  updateScene,
} from "@/lib/db/database";
import { DEFAULT_MOTION_LAB_SETTINGS } from "@/config/motion-config";
import { compileMotionLabPrompt } from "@/lib/motion/motion-compiler";
import {
  getModelMotionCapabilities,
  MODEL_MOTION_CAPABILITIES,
  SUPPORT_LEVEL_META,
} from "@/lib/motion/model-capabilities";
import { logAndFormatError } from "@/lib/errors/studio-error";
import type { MotionLabSettings, MotionPresetRecord } from "@/types/motion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MotionControlsPanel } from "./motion-controls-panel";

const ACTIVE_PROJECT_KEY = "veo_flow_active_project_id";
const ACTIVE_SCENE_KEY = "veo_flow_active_scene_id";

export function MotionView() {
  const projects = useLiveQuery(
    () => db.projects.orderBy("updatedAt").reverse().toArray(),
    []
  );
  const presets = useLiveQuery(
    () => db.motion_presets.orderBy("updatedAt").reverse().toArray(),
    []
  );

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>(
    () =>
      typeof window !== "undefined"
        ? (window.sessionStorage.getItem(ACTIVE_PROJECT_KEY) ?? "")
        : ""
  );
  const [selectedSceneId, setSelectedSceneId] = React.useState<string>(() =>
    typeof window !== "undefined"
      ? (window.sessionStorage.getItem(ACTIVE_SCENE_KEY) ?? "")
      : ""
  );
  const [selectedModelId, setSelectedModelId] = React.useState<string>(
    "fal-hailuo-candidate"
  );
  const [presetName, setPresetName] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  const [appliedNotice, setAppliedNotice] = React.useState(false);
  const [presetSavedNotice, setPresetSavedNotice] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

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
      if (!activeProjectId) return undefined;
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

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (activeProjectId) {
      window.sessionStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    }
    if (activeScene && activeScene.projectId === activeProjectId) {
      window.sessionStorage.setItem(ACTIVE_SCENE_KEY, activeScene.id);
    }
  }, [activeProjectId, activeScene]);

  const motionSettings: MotionLabSettings = React.useMemo(() => {
    if (activeScene?.motionSettings) return activeScene.motionSettings;
    return {
      ...DEFAULT_MOTION_LAB_SETTINGS,
      originalThaiPrompt: activeScene?.promptTh ?? "",
      negativePromptEn:
        activeScene?.negativePromptEn ||
        DEFAULT_MOTION_LAB_SETTINGS.negativePromptEn,
    };
  }, [activeScene]);

  const compiled = React.useMemo(
    () => compileMotionLabPrompt(motionSettings),
    [motionSettings]
  );

  const capabilities = React.useMemo(
    () => getModelMotionCapabilities(selectedModelId),
    [selectedModelId]
  );

  const persistMotionSettings = React.useCallback(
    (next: MotionLabSettings) => {
      if (!activeScene) return;
      void updateScene(activeScene.id, { motionSettings: next });
    },
    [activeScene]
  );

  const handleResetControls = () => {
    persistMotionSettings({
      ...DEFAULT_MOTION_LAB_SETTINGS,
      originalThaiPrompt: motionSettings.originalThaiPrompt,
    });
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiled.enhancedEnglishPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      const formatted = logAndFormatError(
        "MotionView.copyPrompt",
        err,
        "ไม่สามารถคัดลอกพรอมต์ไปยังคลิปบอร์ดได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleApplyToSceneStudio = async () => {
    if (!activeScene) return;
    setErrorMessage(null);
    try {
      await updateScene(activeScene.id, {
        motionSettings,
        promptTh: motionSettings.originalThaiPrompt,
        enhancedPromptEn: compiled.enhancedEnglishPrompt,
        negativePromptEn: compiled.negativePromptEn,
      });
      setAppliedNotice(true);
      setTimeout(() => setAppliedNotice(false), 2500);
    } catch (err) {
      const formatted = logAndFormatError(
        "MotionView.applyToScene",
        err,
        "ไม่สามารถบันทึกพรอมต์ลงในฉากปัจจุบันได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) {
      setErrorMessage("กรุณาระบุชื่อพรีเซ็ตการเคลื่อนไหวก่อนบันทึก");
      return;
    }
    setErrorMessage(null);
    try {
      await saveMotionPreset({
        name: presetName.trim(),
        description: `${motionSettings.camera.movement} · ${motionSettings.camera.speed} · ${motionSettings.visual.lightingStyle}`,
        settings: motionSettings,
      });
      setPresetName("");
      setPresetSavedNotice(true);
      setTimeout(() => setPresetSavedNotice(false), 2500);
    } catch (err) {
      const formatted = logAndFormatError(
        "MotionView.savePreset",
        err,
        "ไม่สามารถบันทึกพรีเซ็ตการเคลื่อนไหวได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleLoadPreset = (preset: MotionPresetRecord) => {
    persistMotionSettings({
      ...preset.settings,
      originalThaiPrompt:
        preset.settings.originalThaiPrompt || motionSettings.originalThaiPrompt,
    });
  };

  const capabilityRows: {
    labelTh: string;
    key: keyof typeof capabilities.controls;
  }[] = [
    { labelTh: "รูปแบบการเคลื่อนไหวกล้อง", key: "cameraMovement" },
    { labelTh: "มุมกล้องและองศา (Tilt / Roll / Orbit)", key: "cameraAnglesAndDegrees" },
    { labelTh: "ความเร็วกล้องและระดับซูม", key: "cameraSpeedAndZoom" },
    { labelTh: "การควบคุมองศากล้องเชิงกายภาพแม่นยำ (Rig Telemetry)", key: "physicalCameraRigTelemetry" },
    { labelTh: "การเคลื่อนไหวตัวละครและวัตถุ", key: "subjectMotion" },
    { labelTh: "การเคลื่อนไหวสภาพแวดล้อม", key: "environmentMotion" },
    { labelTh: "แสง เงา และบรรยากาศภาพยนตร์", key: "visualControls" },
    { labelTh: "คำสั่งสิ่งที่ไม่ต้องการ (Negative Prompt)", key: "negativePrompt" },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Move3d className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                ควบคุมการเคลื่อนไหว
              </h1>
              <Badge variant="default">ระยะที่ 3: Motion Lab</Badge>
              <Badge variant="warning">แนวทางพรอมต์ (Prompt Guidance)</Badge>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              ออกแบบมุมกล้อง การเคลื่อนไหวตัวละคร สภาพแวดล้อม และแสงภาพยนตร์ พร้อมบันทึกผูกกับฉากปัจจุบัน
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetControls}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            รีเซ็ตค่าทั้งหมด
          </Button>
          <Link href="/studio">
            <Button variant="secondary" size="sm">
              ไปที่หน้าสร้างวิดีโอ
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Active Project & Scene Sync Bar */}
      <Card className="border-slate-800/90 bg-slate-900/80">
        <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Layers className="h-3.5 w-3.5 text-blue-400" />
              เชื่อมโยงกับฉาก:
            </span>
            <select
              aria-label="เลือกโปรเจกต์ในหน้าควบคุมการเคลื่อนไหว"
              value={activeProject?.id ?? ""}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setSelectedSceneId("");
              }}
              className="h-8 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {(projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="เลือกฉากในหน้าควบคุมการเคลื่อนไหว"
              value={activeScene?.id ?? ""}
              onChange={(e) => setSelectedSceneId(e.target.value)}
              className="h-8 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {(scenes ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
          <Badge variant="secondary" className="w-fit">
            บันทึกค่าควบคุมลงฉากอัตโนมัติ (IndexedDB)
          </Badge>
        </CardContent>
      </Card>

      {/* Capability Transparency Notice */}
      <Card className="border-amber-500/30 bg-amber-950/15">
        <CardContent className="p-3.5 flex items-start gap-2.5">
          <ShieldAlert className="h-4.5 w-4.5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-200 leading-relaxed">
            <strong className="text-amber-200">ข้อจำกัดด้านการควบคุมกล้อง:</strong>{" "}
            การตั้งค่าที่แปลงเป็นพรอมต์ทำหน้าที่เป็น <strong>แนวทางพรอมต์ (Prompt Guidance)</strong>{" "}
            เท่านั้น ไม่ใช่การควบคุมมุมกล้องเชิงกายภาพแบบแม่นยำ 100%
            ความสามารถจริงของแต่ละโมเดลจะถูกตรวจสอบและจับคู่กับ Schema ในระยะที่ 4
          </p>
        </CardContent>
      </Card>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Controls + Model Capability Matrix */}
        <div className="lg:col-span-7 space-y-5">
          <MotionControlsPanel
            settings={motionSettings}
            capabilities={capabilities}
            onChange={persistMotionSettings}
          />

          {/* Model Capability Classification Card */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    ตารางระดับความสามารถของโมเดล
                  </CardTitle>
                  <CardDescription>
                    แยกชัดเจนระหว่างพารามิเตอร์โดยตรง แนวทางพรอมต์ และส่วนที่ยังไม่รองรับ
                  </CardDescription>
                </div>
                <select
                  aria-label="เลือกโมเดลเพื่อดูระดับการรองรับ"
                  value={selectedModelId}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                  className="h-9 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {Object.values(MODEL_MOTION_CAPABILITIES).map((cap) => (
                    <option key={cap.modelId} value={cap.modelId}>
                      {cap.modelNameTh}
                    </option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {capabilityRows.map((row) => {
                const level = capabilities.controls[row.key];
                const meta = SUPPORT_LEVEL_META[level];
                return (
                  <div
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-200">{row.labelTh}</span>
                    <Badge variant={meta.badgeVariant}>{meta.labelTh}</Badge>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right 5 Cols: Real-Time Prompt Builder + Presets */}
        <div className="lg:col-span-5 space-y-5">
          {/* Real-Time Prompt Builder */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">
                  พรอมต์ที่สร้างขึ้นแบบเรียลไทม์
                </CardTitle>
                <Badge variant="default">English AI Output</Badge>
              </div>
              <CardDescription>
                ปรับเปลี่ยนทันทีตามค่าควบคุม และแยกเก็บคำอธิบายแต่ละหมวดชัดเจน
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Preserved Original Thai Prompt */}
              <div className="space-y-1.5">
                <label
                  htmlFor="motion-thai-prompt"
                  className="text-xs font-medium text-slate-300"
                >
                  พรอมต์ภาษาไทยต้นฉบับ (Original Thai Prompt)
                </label>
                <textarea
                  id="motion-thai-prompt"
                  rows={2}
                  value={motionSettings.originalThaiPrompt}
                  onChange={(e) =>
                    persistMotionSettings({
                      ...motionSettings,
                      originalThaiPrompt: e.target.value,
                    })
                  }
                  placeholder="บันทึกคำอธิบายฉากภาษาไทยต้นฉบับไว้คู่กับค่าการเคลื่อนไหว..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/90 p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Structured Breakdown */}
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-blue-400 font-mono">
                    Camera Instructions
                  </p>
                  <p className="font-mono text-slate-200 leading-relaxed">
                    {compiled.cameraInstructionEn}
                  </p>
                </div>
                {compiled.subjectInstructionEn && (
                  <div className="space-y-0.5 pt-2 border-t border-slate-800/80">
                    <p className="text-[10px] uppercase tracking-wider text-blue-400 font-mono">
                      Subject Movement
                    </p>
                    <p className="font-mono text-slate-300 leading-relaxed">
                      {compiled.subjectInstructionEn}
                    </p>
                  </div>
                )}
                {compiled.environmentInstructionEn && (
                  <div className="space-y-0.5 pt-2 border-t border-slate-800/80">
                    <p className="text-[10px] uppercase tracking-wider text-blue-400 font-mono">
                      Environment Motion
                    </p>
                    <p className="font-mono text-slate-300 leading-relaxed">
                      {compiled.environmentInstructionEn}
                    </p>
                  </div>
                )}
                {compiled.visualInstructionEn && (
                  <div className="space-y-0.5 pt-2 border-t border-slate-800/80">
                    <p className="text-[10px] uppercase tracking-wider text-blue-400 font-mono">
                      Visual &amp; Lighting
                    </p>
                    <p className="font-mono text-slate-300 leading-relaxed">
                      {compiled.visualInstructionEn}
                    </p>
                  </div>
                )}
              </div>

              {/* Editable Enhanced English Prompt */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="motion-edited-en"
                    className="text-xs font-medium text-blue-300"
                  >
                    พรอมต์ภาษาอังกฤษรวม (แก้ไขเพิ่มเติมได้)
                  </label>
                  {motionSettings.customEditedPromptEn && (
                    <button
                      type="button"
                      onClick={() =>
                        persistMotionSettings({
                          ...motionSettings,
                          customEditedPromptEn: undefined,
                        })
                      }
                      className="text-[11px] text-blue-400 hover:underline cursor-pointer"
                    >
                      กลับไปใช้ข้อความอัตโนมัติ
                    </button>
                  )}
                </div>
                <textarea
                  id="motion-edited-en"
                  rows={4}
                  value={compiled.enhancedEnglishPrompt}
                  onChange={(e) =>
                    persistMotionSettings({
                      ...motionSettings,
                      customEditedPromptEn: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-blue-500/40 bg-slate-950/90 p-3 text-xs font-mono text-blue-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Negative Prompt */}
              <div className="space-y-1.5">
                <label
                  htmlFor="motion-neg-en"
                  className="text-xs font-medium text-slate-300"
                >
                  คำสั่งสิ่งที่ไม่ต้องการ (Negative Prompt — ภาษาอังกฤษ)
                </label>
                <input
                  id="motion-neg-en"
                  type="text"
                  value={motionSettings.negativePromptEn}
                  onChange={(e) =>
                    persistMotionSettings({
                      ...motionSettings,
                      negativePromptEn: e.target.value,
                    })
                  }
                  className="w-full h-9 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-xs font-mono text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {errorMessage && (
                <p className="text-xs text-red-400" role="alert">
                  {errorMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyPrompt}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "คัดลอกแล้ว" : "คัดลอกพรอมต์"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="flex-1"
                  onClick={handleApplyToSceneStudio}
                >
                  {appliedNotice ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Info className="h-3.5 w-3.5" />
                  )}
                  {appliedNotice
                    ? "ส่งเข้าฉากในสตูดิโอแล้ว"
                    : "บันทึกพรอมต์เข้าหน้าสร้างวิดีโอ"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Save & Load Motion Presets */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                พรีเซ็ตการเคลื่อนไหว (Motion Presets)
              </CardTitle>
              <CardDescription>
                บันทึกชุดการตั้งค่ากล้องและแสงไว้ใช้ซ้ำในฉากอื่นได้ทันที
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleSavePreset} className="flex gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="ชื่อพรีเซ็ต เช่น โคจรช้า 30 องศาแสงเย็น..."
                  className="flex-1 h-9 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <Button type="submit" size="sm">
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  {presetSavedNotice ? "บันทึกแล้ว" : "บันทึก"}
                </Button>
              </form>

              {!presets || presets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/40 p-4 text-center text-xs text-slate-500">
                  ยังไม่มีพรีเซ็ตที่บันทึกไว้
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {presets.map((preset) => (
                    <div
                      key={preset.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100 truncate">
                          {preset.name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          {preset.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => handleLoadPreset(preset)}
                        >
                          โหลด
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-red-400"
                          aria-label="ลบพรีเซ็ต"
                          onClick={() => void deleteMotionPreset(preset.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
