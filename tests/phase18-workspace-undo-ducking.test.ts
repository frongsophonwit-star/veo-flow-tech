import { describe, expect, it } from "vitest";
import type { EditorProject } from "@/types/studio";
import { createProjectSnapshot } from "@/hooks/use-undo-history";
import {
  EASY_WORKSPACE_PREFS,
  PRO_WORKSPACE_PREFS,
} from "@/hooks/use-editor-workspace-prefs";
import { buildAutoDuckingVolumeFilter } from "@/lib/video/render-engine";

describe("Phase 1.8 — Workspace Prefs, Undo Snapshot & Auto-Ducking", () => {
  it("defines distinct Easy and Pro workspace defaults", () => {
    expect(PRO_WORKSPACE_PREFS.uiMode).toBe("pro");
    expect(PRO_WORKSPACE_PREFS.showMediaBin).toBe(true);
    expect(PRO_WORKSPACE_PREFS.showInspector).toBe(true);
    expect(PRO_WORKSPACE_PREFS.showVuMeter).toBe(true);

    expect(EASY_WORKSPACE_PREFS.uiMode).toBe("easy");
    expect(EASY_WORKSPACE_PREFS.showMediaBin).toBe(false);
    expect(EASY_WORKSPACE_PREFS.showInspector).toBe(false);
    expect(EASY_WORKSPACE_PREFS.showVuMeter).toBe(false);
  });

  it("snapshots project state for Undo/Redo while sharing Blob references", () => {
    const videoBlob = new Blob(["mock-video-bytes"], { type: "video/mp4" });
    const project: EditorProject = {
      id: "proj-1",
      name: "โปรเจกต์ทดสอบ",
      aspectRatio: "16:9",
      autoDucking: true,
      duckingLevel: 0.25,
      createdAt: 1,
      updatedAt: 2,
      shots: [
        {
          id: "shot-1",
          order: 0,
          title: "ช็อต 1",
          sourceType: "upload",
          videoBlob,
          durationSec: 5,
          trimStartSec: 0,
          trimEndSec: 5,
          volume: 1,
          muted: false,
          voiceOffsetSec: 0,
          voiceVolume: 1,
          frameFit: "blur-bg",
          textOverlay: {
            text: "สวัสดี",
            position: "bottom",
            fontSize: "md",
            color: "#ffffff",
            bgOpacity: 0.6,
          },
        },
      ],
      bgmTracks: [],
    };

    const snap = createProjectSnapshot(project);
    expect(snap.shots).not.toBe(project.shots);
    expect(snap.shots[0]).not.toBe(project.shots[0]);
    expect(snap.shots[0].textOverlay).not.toBe(project.shots[0].textOverlay);
    // Binary Blob reference MUST be shared without duplicating memory
    expect(snap.shots[0].videoBlob).toBe(videoBlob);
    expect(snap.shots[0].frameFit).toBe("blur-bg");
    expect(snap.autoDucking).toBe(true);
    expect(snap.duckingLevel).toBe(0.25);
  });

  it("builds deterministic FFmpeg Auto-Ducking volume expression for voice intervals", () => {
    expect(buildAutoDuckingVolumeFilter([], 0.25)).toBeNull();

    const expr = buildAutoDuckingVolumeFilter(
      [
        { startSec: 1.5, endSec: 4.2 },
        { startSec: 8.0, endSec: 11.5 },
      ],
      0.25
    );

    expect(expr).toBe(
      "volume='if(between(t,1.50,4.20)+between(t,8.00,11.50),0.25,1)':eval=frame"
    );
  });
});
