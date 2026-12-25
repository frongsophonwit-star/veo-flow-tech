"use client";

import * as React from "react";
import { Camera, CloudRain, Sparkles, User } from "lucide-react";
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
import { SUPPORT_LEVEL_META } from "@/lib/motion/model-capabilities";
import type {
  CameraDirection,
  EnvironmentMotionState,
  ModelMotionCapabilities,
  MotionLabSettings,
  SpeedLevel,
  VisualControlsState,
} from "@/types/motion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface MotionControlsPanelProps {
  settings: MotionLabSettings;
  capabilities: ModelMotionCapabilities;
  onChange: (next: MotionLabSettings) => void;
}

type ControlSectionTab = "camera" | "subject" | "environment" | "visual";

export function MotionControlsPanel({
  settings,
  capabilities,
  onChange,
}: MotionControlsPanelProps) {
  const [activeTab, setActiveTab] = React.useState<ControlSectionTab>("camera");

  const updateCamera = (patch: Partial<MotionLabSettings["camera"]>) => {
    onChange({
      ...settings,
      camera: { ...settings.camera, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const updateSubject = (patch: Partial<MotionLabSettings["subject"]>) => {
    onChange({
      ...settings,
      subject: { ...settings.subject, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const updateEnvironment = (patch: Partial<EnvironmentMotionState>) => {
    onChange({
      ...settings,
      environment: { ...settings.environment, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const updateVisual = (patch: Partial<VisualControlsState>) => {
    onChange({
      ...settings,
      visual: { ...settings.visual, ...patch },
      customEditedPromptEn: undefined,
    });
  };

  const tabs: {
    id: ControlSectionTab;
    labelTh: string;
    icon: React.ComponentType<{ className?: string }>;
    supportKey: keyof ModelMotionCapabilities["controls"];
  }[] = [
    { id: "camera", labelTh: "กล้องและองศา", icon: Camera, supportKey: "cameraMovement" },
    { id: "subject", labelTh: "ตัวละครและวัตถุ", icon: User, supportKey: "subjectMotion" },
    { id: "environment", labelTh: "สภาพแวดล้อม", icon: CloudRain, supportKey: "environmentMotion" },
    { id: "visual", labelTh: "แสงและภาพยนตร์", icon: Sparkles, supportKey: "visualControls" },
  ];

  const activeSupportMeta =
    SUPPORT_LEVEL_META[
      capabilities.controls[
        tabs.find((t) => t.id === activeTab)?.supportKey ?? "cameraMovement"
      ]
    ];

  return (
    <Card>
      <CardHeader className="pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">แผงควบคุมการเคลื่อนไหวและภาพ</CardTitle>
            <CardDescription>
              เลือกค่าควบคุมภาษาไทยเพื่อสร้างคำสั่งภาษาอังกฤษแบบเรียลไทม์
            </CardDescription>
          </div>
          <Badge variant={activeSupportMeta.badgeVariant}>
            {activeSupportMeta.labelTh}
          </Badge>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="หมวดควบคุมการเคลื่อนไหว"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-blue-500 bg-blue-600/20 text-blue-200"
                    : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.labelTh}</span>
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* 1. CAMERA CONTROLS & PARAMETERS */}
        {activeTab === "camera" && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  รูปแบบการเคลื่อนไหวกล้อง (8 แบบ)
                </span>
                <Badge variant="secondary">{settings.camera.movement}</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CAMERA_MOVEMENT_OPTIONS.map((opt) => {
                  const selected = settings.camera.movement === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateCamera({ movement: opt.id })}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                        selected
                          ? "border-blue-500 bg-blue-600/25 text-blue-100"
                          : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-100"
                      }`}
                    >
                      {opt.labelTh}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="cam-angle"
                  className="text-xs font-medium text-slate-300"
                >
                  มุมกล้อง (Camera Angle)
                </label>
                <select
                  id="cam-angle"
                  value={settings.camera.angle}
                  onChange={(e) => updateCamera({ angle: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CAMERA_ANGLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.labelTh}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cam-speed"
                  className="text-xs font-medium text-slate-300"
                >
                  ความเร็วกล้อง (Speed)
                </label>
                <select
                  id="cam-speed"
                  value={settings.camera.speed}
                  onChange={(e) =>
                    updateCamera({ speed: e.target.value as SpeedLevel })
                  }
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {SPEED_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.labelTh}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cam-direction"
                  className="text-xs font-medium text-slate-300"
                >
                  ทิศทางการเคลื่อนที่ (Direction)
                </label>
                <select
                  id="cam-direction"
                  value={settings.camera.direction}
                  onChange={(e) =>
                    updateCamera({
                      direction: e.target.value as CameraDirection,
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CAMERA_DIRECTION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.labelTh}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Numeric Degree & Zoom Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex justify-between text-xs">
                  <label htmlFor="cam-orbit-deg" className="text-slate-300">
                    องศาโคจร (Orbit Degrees)
                  </label>
                  <span className="font-mono text-blue-300">
                    {settings.camera.orbitDegrees}°
                  </span>
                </div>
                <input
                  id="cam-orbit-deg"
                  type="range"
                  min={0}
                  max={360}
                  step={15}
                  value={settings.camera.orbitDegrees}
                  onChange={(e) =>
                    updateCamera({ orbitDegrees: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex justify-between text-xs">
                  <label htmlFor="cam-tilt-deg" className="text-slate-300">
                    องศาก้ม-เงย (Tilt Degrees)
                  </label>
                  <span className="font-mono text-blue-300">
                    {settings.camera.tiltDegrees}°
                  </span>
                </div>
                <input
                  id="cam-tilt-deg"
                  type="range"
                  min={-45}
                  max={45}
                  step={5}
                  value={settings.camera.tiltDegrees}
                  onChange={(e) =>
                    updateCamera({ tiltDegrees: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex justify-between text-xs">
                  <label htmlFor="cam-roll-deg" className="text-slate-300">
                    องศาเอียงกล้อง (Roll Degrees)
                  </label>
                  <span className="font-mono text-blue-300">
                    {settings.camera.rollDegrees}°
                  </span>
                </div>
                <input
                  id="cam-roll-deg"
                  type="range"
                  min={-30}
                  max={30}
                  step={5}
                  value={settings.camera.rollDegrees}
                  onChange={(e) =>
                    updateCamera({ rollDegrees: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex justify-between text-xs">
                  <label htmlFor="cam-zoom" className="text-slate-300">
                    ระดับการซูม (Zoom Level)
                  </label>
                  <span className="font-mono text-blue-300">
                    {settings.camera.zoomLevel.toFixed(1)}x
                  </span>
                </div>
                <input
                  id="cam-zoom"
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.1}
                  value={settings.camera.zoomLevel}
                  onChange={(e) =>
                    updateCamera({ zoomLevel: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* 2. SUBJECT MOTION */}
        {activeTab === "subject" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="sub-char" className="text-xs font-medium text-slate-300">
                การเคลื่อนไหวตัวละคร (Character Movement)
              </label>
              <select
                id="sub-char"
                value={settings.subject.characterMovement}
                onChange={(e) =>
                  updateSubject({ characterMovement: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CHARACTER_MOVEMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-face" className="text-xs font-medium text-slate-300">
                การแสดงออกทางสีหน้า (Facial Expression)
              </label>
              <select
                id="sub-face"
                value={settings.subject.facialExpression}
                onChange={(e) =>
                  updateSubject({ facialExpression: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {FACIAL_EXPRESSION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-body" className="text-xs font-medium text-slate-300">
                การเคลื่อนไหวร่างกาย (Body Movement)
              </label>
              <select
                id="sub-body"
                value={settings.subject.bodyMovement}
                onChange={(e) =>
                  updateSubject({ bodyMovement: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {BODY_MOVEMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-obj" className="text-xs font-medium text-slate-300">
                การเคลื่อนไหววัตถุประกอบ (Object Movement)
              </label>
              <select
                id="sub-obj"
                value={settings.subject.objectMovement}
                onChange={(e) =>
                  updateSubject({ objectMovement: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {OBJECT_MOVEMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-pos" className="text-xs font-medium text-slate-300">
                ตำแหน่งวัตถุหลักในเฟรม (Subject Position)
              </label>
              <select
                id="sub-pos"
                value={settings.subject.subjectPosition}
                onChange={(e) =>
                  updateSubject({ subjectPosition: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SUBJECT_POSITION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-speed" className="text-xs font-medium text-slate-300">
                ความเร็วการเคลื่อนไหวตัวละคร (Subject Speed)
              </label>
              <select
                id="sub-speed"
                value={settings.subject.subjectSpeed}
                onChange={(e) =>
                  updateSubject({ subjectSpeed: e.target.value as SpeedLevel })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 3. ENVIRONMENT MOTION */}
        {activeTab === "environment" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="env-wind" className="text-xs font-medium text-slate-300">
                แรงลม (Wind)
              </label>
              <select
                id="env-wind"
                value={settings.environment.wind}
                onChange={(e) =>
                  updateEnvironment({
                    wind: e.target.value as EnvironmentMotionState["wind"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {WIND_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="env-water" className="text-xs font-medium text-slate-300">
                น้ำและฝน (Water)
              </label>
              <select
                id="env-water"
                value={settings.environment.water}
                onChange={(e) =>
                  updateEnvironment({
                    water: e.target.value as EnvironmentMotionState["water"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {WATER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="env-smoke" className="text-xs font-medium text-slate-300">
                ควันและหมอก (Smoke)
              </label>
              <select
                id="env-smoke"
                value={settings.environment.smoke}
                onChange={(e) =>
                  updateEnvironment({
                    smoke: e.target.value as EnvironmentMotionState["smoke"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SMOKE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="env-fire" className="text-xs font-medium text-slate-300">
                เปลวไฟ (Fire)
              </label>
              <select
                id="env-fire"
                value={settings.environment.fire}
                onChange={(e) =>
                  updateEnvironment({
                    fire: e.target.value as EnvironmentMotionState["fire"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {FIRE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="env-particles" className="text-xs font-medium text-slate-300">
                อนุภาคในอากาศ (Particles)
              </label>
              <select
                id="env-particles"
                value={settings.environment.particles}
                onChange={(e) =>
                  updateEnvironment({
                    particles: e.target
                      .value as EnvironmentMotionState["particles"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {PARTICLES_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="env-clouds" className="text-xs font-medium text-slate-300">
                เมฆบนท้องฟ้า (Clouds)
              </label>
              <select
                id="env-clouds"
                value={settings.environment.clouds}
                onChange={(e) =>
                  updateEnvironment({
                    clouds: e.target.value as EnvironmentMotionState["clouds"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CLOUDS_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="env-bg" className="text-xs font-medium text-slate-300">
                การเคลื่อนไหวฉากหลัง (Background Movement)
              </label>
              <select
                id="env-bg"
                value={settings.environment.backgroundMovement}
                onChange={(e) =>
                  updateEnvironment({
                    backgroundMovement: e.target
                      .value as EnvironmentMotionState["backgroundMovement"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {BACKGROUND_MOVEMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 4. VISUAL CONTROLS */}
        {activeTab === "visual" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="vis-light" className="text-xs font-medium text-slate-300">
                สไตล์แสง (Lighting Style)
              </label>
              <select
                id="vis-light"
                value={settings.visual.lightingStyle}
                onChange={(e) =>
                  updateVisual({ lightingStyle: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {LIGHTING_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vis-shadow" className="text-xs font-medium text-slate-300">
                ความเข้มของเงา (Shadow Intensity)
              </label>
              <select
                id="vis-shadow"
                value={settings.visual.shadowIntensity}
                onChange={(e) =>
                  updateVisual({
                    shadowIntensity: e.target
                      .value as VisualControlsState["shadowIntensity"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SHADOW_INTENSITY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vis-dof" className="text-xs font-medium text-slate-300">
                ระยะชัดลึก (Depth of Field)
              </label>
              <select
                id="vis-dof"
                value={settings.visual.depthOfField}
                onChange={(e) =>
                  updateVisual({
                    depthOfField: e.target
                      .value as VisualControlsState["depthOfField"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {DEPTH_OF_FIELD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vis-blur" className="text-xs font-medium text-slate-300">
                ความเบลอจากการเคลื่อนไหว (Motion Blur)
              </label>
              <select
                id="vis-blur"
                value={settings.visual.motionBlur}
                onChange={(e) =>
                  updateVisual({
                    motionBlur: e.target
                      .value as VisualControlsState["motionBlur"],
                  })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {MOTION_BLUR_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vis-atmo" className="text-xs font-medium text-slate-300">
                บรรยากาศภาพยนตร์ (Cinematic Atmosphere)
              </label>
              <select
                id="vis-atmo"
                value={settings.visual.cinematicAtmosphere}
                onChange={(e) =>
                  updateVisual({ cinematicAtmosphere: e.target.value })
                }
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {ATMOSPHERE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vis-color" className="text-xs font-medium text-slate-300">
                โทนสีและอารมณ์ (Color Mood)
              </label>
              <select
                id="vis-color"
                value={settings.visual.colorMood}
                onChange={(e) => updateVisual({ colorMood: e.target.value })}
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {COLOR_MOOD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="vis-time" className="text-xs font-medium text-slate-300">
                ช่วงเวลาของวัน (Time of Day)
              </label>
              <select
                id="vis-time"
                value={settings.visual.timeOfDay}
                onChange={(e) => updateVisual({ timeOfDay: e.target.value })}
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {TIME_OF_DAY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.labelTh}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
