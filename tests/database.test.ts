import { describe, it, expect, beforeEach } from "vitest";
import {
  attachImageAssetToScene,
  clearAllLocalData,
  createProject,
  createScene,
  db,
  deleteProjectCascade,
  duplicateScene,
  ensureProjectHasScene,
  getOrInitSettings,
  removeImageFromScene,
  renameProject,
  seedModelCatalogIfEmpty,
  updateScene,
} from "@/lib/db/database";
import { logAndFormatError } from "@/lib/errors/studio-error";

describe("VeoFlowDatabase (8-Table IndexedDB / Dexie)", () => {
  beforeEach(async () => {
    await clearAllLocalData();
    await db.app_settings.clear();
    await db.model_catalog.clear();
  });

  it("initializes default settings with Thai UI, English AI, 10s, 16:9, and 768P", async () => {
    const settings = await getOrInitSettings();
    expect(settings.id).toBe("default");
    expect(settings.language).toBe("th");
    expect(settings.aiGenerationLanguage).toBe("en");
    expect(settings.defaultDurationSeconds).toBe(10);
    expect(settings.defaultAspectRatio).toBe("16:9");
    expect(settings.defaultResolution).toBe("768P");
  });

  it("supports project rename, scene CRUD/duplicate, image association, and cascade delete", async () => {
    const project = await createProject({
      name: "  Cyberpunk Bangkok  ",
      description: "  Neon rain intro  ",
      aspectRatio: "16:9",
    });
    await renameProject(project.id, "Cyberpunk Bangkok v2");
    expect((await db.projects.get(project.id))?.name).toBe(
      "Cyberpunk Bangkok v2"
    );

    const scene = await createScene(project.id, {
      title: "Opening Shot",
      mode: "image-to-video",
      durationSeconds: 15,
      resolution: "1080P",
      generateAudio: true,
    });

    await updateScene(scene.id, {
      promptTh: "ฉากเปิดตัวกลางสายฝน",
      promptEn: "Opening rain shot",
      enhancedPromptEn: "Cinematic opening rain shot, anamorphic lens",
    });

    const blob = new Blob(["fake-image-bytes"], { type: "image/png" });
    const asset = await attachImageAssetToScene({
      projectId: project.id,
      sceneId: scene.id,
      file: blob,
      name: "frame01.png",
      mimeType: "image/png",
      sizeBytes: blob.size,
      width: 1280,
      height: 720,
    });

    const updatedScene = await db.scenes.get(scene.id);
    expect(updatedScene?.imageAssetId).toBe(asset.id);
    expect(updatedScene?.enhancedPromptEn).toContain("anamorphic lens");

    const duplicated = await duplicateScene(scene.id);
    expect(duplicated?.title).toBe("Opening Shot (สำเนา)");
    expect(await db.scenes.where("projectId").equals(project.id).count()).toBe(
      2
    );

    await removeImageFromScene(scene.id);
    expect((await db.scenes.get(scene.id))?.imageAssetId).toBeUndefined();

    await seedModelCatalogIfEmpty();
    expect(await db.model_catalog.count()).toBeGreaterThanOrEqual(3);

    await deleteProjectCascade(project.id);
    expect(await db.projects.count()).toBe(0);
    expect(await db.scenes.count()).toBe(0);
    expect(await db.media_assets.count()).toBe(0);
  });

  it("ensureProjectHasScene is idempotent under concurrent calls", async () => {
    const project = await createProject({
      name: "Reload Test",
      description: "",
      aspectRatio: "16:9",
    });

    await Promise.all([
      ensureProjectHasScene(project.id),
      ensureProjectHasScene(project.id),
      ensureProjectHasScene(project.id),
    ]);

    expect(await db.scenes.where("projectId").equals(project.id).count()).toBe(
      1
    );
  });

  it("formats errors with Thai user message while preserving English technical details", () => {
    const result = logAndFormatError(
      "UnitTest.sample",
      new Error("IndexedDB quota exceeded"),
      "พื้นที่จัดเก็บในเครื่องไม่เพียงพอ"
    );
    expect(result.userMessageTh).toBe("พื้นที่จัดเก็บในเครื่องไม่เพียงพอ");
    expect(result.technicalError).toContain("IndexedDB quota exceeded");
  });
});
