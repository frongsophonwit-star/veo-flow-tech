import { describe, it, expect, beforeEach } from "vitest";
import {
  compileMotionGuidance,
  compileMotionLabPrompt,
} from "@/lib/motion/motion-compiler";
import { DEFAULT_MOTION_LAB_SETTINGS } from "@/config/motion-config";
import { getModelMotionCapabilities } from "@/lib/motion/model-capabilities";
import {
  createProject,
  createScene,
  db,
  deleteMotionPreset,
  saveMotionPreset,
  updateScene,
} from "@/lib/db/database";

describe("Motion Lab Prompt Builder & Capability Rules", () => {
  beforeEach(async () => {
    await db.motion_presets.clear();
    await db.projects.clear();
    await db.scenes.clear();
  });

  it("preserves legacy Phase 1 compileMotionGuidance behavior", () => {
    const result = compileMotionGuidance({
      cameraMovementId: "orbit",
      cameraAngleId: "low-angle",
      subjectMovementEn: "character turns slowly toward camera",
      environmentMotionId: "smoke",
      lightingAtmosphereId: "neon-night",
      negativePromptEn: "blurry, watermark",
    });

    expect(result.promptInstructionEn).toContain("orbital camera arc");
    expect(result.negativePromptEn).toBe("blurry, watermark");
  });

  it("generates natural professional English for Orbit + 30 degrees + Slow speed", () => {
    const result = compileMotionLabPrompt({
      ...DEFAULT_MOTION_LAB_SETTINGS,
      camera: {
        ...DEFAULT_MOTION_LAB_SETTINGS.camera,
        movement: "orbit",
        orbitDegrees: 30,
        speed: "slow",
        direction: "none",
      },
      originalThaiPrompt: "ฉากเปิดตัวสินค้าแนวภาพยนตร์",
    });

    expect(result.cameraInstructionEn).toContain(
      "The camera slowly orbits around the subject through a smooth 30-degree arc, maintaining consistent framing and cinematic depth"
    );
    expect(result.originalThaiPrompt).toBe("ฉากเปิดตัวสินค้าแนวภาพยนตร์");
    expect(result.subjectInstructionEn.length).toBeGreaterThan(0);
    expect(result.environmentInstructionEn.length).toBeGreaterThan(0);
    expect(result.visualInstructionEn.length).toBeGreaterThan(0);
  });

  it("updates generated prompt when camera, subject, environment, or visual controls change", () => {
    const baseline = compileMotionLabPrompt(DEFAULT_MOTION_LAB_SETTINGS);

    const modified = compileMotionLabPrompt({
      ...DEFAULT_MOTION_LAB_SETTINGS,
      camera: {
        ...DEFAULT_MOTION_LAB_SETTINGS.camera,
        movement: "crane",
        tiltDegrees: 20,
        rollDegrees: -10,
        zoomLevel: 1.8,
        speed: "fast",
      },
      subject: {
        ...DEFAULT_MOTION_LAB_SETTINGS.subject,
        characterMovement: "running",
        facialExpression: "determined",
        objectMovement: "flowing-fabric",
      },
      environment: {
        ...DEFAULT_MOTION_LAB_SETTINGS.environment,
        water: "rain",
        smoke: "volumetric-smoke",
        fire: "embers-and-flames",
      },
      visual: {
        ...DEFAULT_MOTION_LAB_SETTINGS.visual,
        lightingStyle: "neon-night",
        colorMood: "teal-and-orange",
        timeOfDay: "night",
      },
    });

    expect(modified.cameraInstructionEn).not.toBe(baseline.cameraInstructionEn);
    expect(modified.cameraInstructionEn).toContain("20-degree upward tilt");
    expect(modified.cameraInstructionEn).toContain("10-degree counter-clockwise roll");
    expect(modified.cameraInstructionEn).toContain("1.8x magnification");
    expect(modified.subjectInstructionEn).toContain("runs forward");
    expect(modified.environmentInstructionEn).toContain("rain streaks");
    expect(modified.environmentInstructionEn).toContain("volumetric smoke");
    expect(modified.environmentInstructionEn).toContain("glowing embers");
    expect(modified.visualInstructionEn).toContain("teal-and-orange");
  });

  it("classifies model capabilities into direct-parameter, prompt-guidance, and unsupported", () => {
    const kling = getModelMotionCapabilities("fal-kling-candidate");
    expect(kling.controls.cameraMovement).toBe("prompt-guidance");
    expect(kling.controls.physicalCameraRigTelemetry).toBe("unsupported");
    expect(kling.controls.negativePrompt).toBe("direct-parameter");
  });

  it("saves and loads motion presets and persists motionSettings per scene in Dexie", async () => {
    const preset = await saveMotionPreset({
      name: "Slow Orbit 30",
      description: "orbit · slow",
      settings: DEFAULT_MOTION_LAB_SETTINGS,
    });
    expect(await db.motion_presets.count()).toBe(1);
    expect((await db.motion_presets.get(preset.id))?.settings.camera.orbitDegrees).toBe(30);

    const project = await createProject({
      name: "Motion Test Project",
      description: "",
      aspectRatio: "16:9",
    });
    const scene = await createScene(project.id);
    await updateScene(scene.id, {
      motionSettings: {
        ...DEFAULT_MOTION_LAB_SETTINGS,
        camera: { ...DEFAULT_MOTION_LAB_SETTINGS.camera, movement: "dolly" },
      },
    });

    const storedScene = await db.scenes.get(scene.id);
    expect(storedScene?.motionSettings?.camera.movement).toBe("dolly");

    await deleteMotionPreset(preset.id);
    expect(await db.motion_presets.count()).toBe(0);
  });
});
