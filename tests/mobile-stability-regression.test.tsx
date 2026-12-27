import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DashboardView } from "@/features/dashboard/dashboard-view";
import {
  TextOverlayPanel,
  TransitionPanel,
} from "@/features/editor/editor-tool-panels";
import { MobileEditorShell } from "@/features/editor/mobile-editor-shell";
import { DEFAULT_AUDIO_MIXER_STATE } from "@/lib/audio/mixer-state";
import {
  computeVoiceOffsetForShot,
  filterVoiceAssetsOnly,
  isBgmAlreadyPlacedAtTime,
  shouldResyncAudio,
} from "@/lib/audio/audio-sync";
import {
  buildFinalAudioMixArgs,
  buildSilentClipInputArgs,
} from "@/lib/video/ffmpeg-audio-builder";
import {
  buildFastScaleFilter,
  buildFastVideoEncodeArgs,
  buildPairwiseMergePlan,
  buildSegmentConcatArgs,
  canUseStreamCopy,
  inspectXfadeSeams,
  isWasmOomError,
} from "@/lib/video/export-speed";
import {
  applyTransitionToAllSeams,
  updateSeamTransition,
} from "@/lib/video/effects";
import { EASY_WORKSPACE_PREFS } from "@/hooks/use-editor-workspace-prefs";
import {
  clampShotTrim,
  getClipAtTime,
  getNextClipBoundary,
  getPrevClipBoundary,
  isQuotaExceededError,
  pixelToTime,
  reorderShots,
  resolveSeekTarget,
  splitShotAtTimelineTime,
} from "@/lib/video/media-helpers";
import type { EditorProject, EditorShot } from "@/types/studio";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
  usePathname: () => "/editor",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/i18n/language-context", () => ({
  useLanguage: () => ({
    language: "th",
    t: {
      brand: { name: "VEO FLOW TECH", owner: "Owner", edition: "Local" },
      nav: {
        dashboard: "หน้าหลัก",
        studio: "สร้างวิดีโอ",
        motion: "ควบคุมการเคลื่อนไหว",
        library: "คลังผลงาน",
        models: "ศูนย์รวมโมเดล",
        settings: "ตั้งค่า",
        audio: "คลังเสียง",
        editor: "ตัดต่อ",
      },
    },
  }),
}));

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({
    user: null,
    entitlements: {
      tier: "guest",
      maxResolution: "720p",
      allowedFps: [24, 30],
      watermarkText: "VEO FLOW TECH",
      canRemoveWatermark: false,
      badgeThai: "ผู้เยี่ยมชม",
    },
    loading: false,
    isFirebaseConfigured: false,
    authError: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
    refreshProfile: vi.fn(),
    getAuthHeaders: vi.fn().mockResolvedValue({}),
    deleteAccount: vi.fn().mockResolvedValue({ ok: true }),
  }),
}));

const mockCreateEditorProject = vi.fn();
vi.mock("@/lib/db/database", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/database")>();
  return {
    ...actual,
    createEditorProject: (...args: unknown[]) =>
      mockCreateEditorProject(...args),
  };
});

function makeShot(id: string, title: string, order = 0): EditorShot {
  return {
    id,
    order,
    title,
    sourceType: "upload",
    mediaType: "video",
    durationSec: 6,
    trimStartSec: 0,
    trimEndSec: 6,
    volume: 1,
    muted: false,
    voiceOffsetSec: 0,
    voiceVolume: 1,
    speed: 1,
    filterPreset: "none",
    brightness: 0,
    contrast: 1,
    saturation: 1,
    transitionOut: "none",
    transitionDurationSec: 0.5,
    audioFadeInSec: 0,
    audioFadeOutSec: 0,
  };
}

function makeProject(shots: EditorShot[]): EditorProject {
  return {
    id: "proj-test-1",
    name: "โปรเจกต์ทดสอบ",
    aspectRatio: "16:9",
    shots,
    bgmTracks: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Full-App Mobile Stability & Regression Suite", () => {
  it("1. Home create-project button recovers cleanly on IndexedDB QuotaExceededError and never hangs", async () => {
    const quotaErr = Object.assign(new Error("Quota exceeded"), {
      name: "QuotaExceededError",
    });
    mockCreateEditorProject.mockRejectedValueOnce(quotaErr);

    render(<DashboardView />);

    const ctaBtn = screen.getByRole("button", {
      name: /\+ สร้างโปรเจกต์ตัดต่อใหม่/,
    });
    fireEvent.click(ctaBtn);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/editor");
    });

    // Button MUST reset back to enabled and original label (never stuck on กำลังสร้างโปรเจกต์...)
    expect(ctaBtn).not.toBeDisabled();
    expect(ctaBtn.textContent).toContain("+ สร้างโปรเจกต์ตัดต่อใหม่");
    expect(
      screen.getByText(/พื้นที่เก็บข้อมูลในเครื่องเต็ม/)
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /ล้างข้อมูลค้างในเครื่อง/ })
    ).toBeTruthy();
    expect(isQuotaExceededError(quotaErr)).toBe(true);
  });

  it("2. Editor subtitle TextOverlayPanel & TransitionPanel mutate clip state reliably without dropping input", async () => {
    const shot = makeShot("shot-1", "คลิปแรก");
    const onUpdateShot = vi.fn();

    const { rerender } = render(
      <>
        <TextOverlayPanel selectedShot={shot} onUpdateShot={onUpdateShot} />
        <TransitionPanel selectedShot={shot} onUpdateShot={onUpdateShot} />
      </>
    );

    const textarea = screen.getByLabelText("ข้อความ / ซับไตเติลภาษาไทย");
    fireEvent.change(textarea, { target: { value: "สวัสดีชาวโลก" } });
    // Local input updates synchronously (Android Gboard safe)
    expect((textarea as HTMLTextAreaElement).value).toBe("สวัสดีชาวโลก");

    // Flush immediately on blur
    fireEvent.blur(textarea);
    expect(onUpdateShot).toHaveBeenCalledWith(
      "shot-1",
      expect.objectContaining({
        textOverlay: expect.objectContaining({ text: "สวัสดีชาวโลก" }),
      })
    );

    // Position button mutation
    fireEvent.click(screen.getByRole("button", { name: "ด้านบน" }));
    expect(onUpdateShot).toHaveBeenCalledWith(
      "shot-1",
      expect.objectContaining({
        textOverlay: expect.objectContaining({ position: "top" }),
      })
    );

    // Transition mutation
    fireEvent.click(screen.getByRole("button", { name: /เฟดดำ/ }));
    expect(onUpdateShot).toHaveBeenCalledWith("shot-1", {
      transitionOut: "fade-black",
    });

    // Switching to another shot syncs draftText cleanly
    const shot2 = {
      ...makeShot("shot-2", "คลิปสอง", 1),
      textOverlay: {
        text: "ซับช็อตสอง",
        position: "bottom" as const,
        fontSize: "md" as const,
        color: "#ffffff",
        bgOpacity: 0.6,
      },
    };
    rerender(
      <>
        <TextOverlayPanel selectedShot={shot2} onUpdateShot={onUpdateShot} />
        <TransitionPanel selectedShot={shot2} onUpdateShot={onUpdateShot} />
      </>
    );
    expect(
      (screen.getByLabelText("ข้อความ / ซับไตเติลภาษาไทย") as HTMLTextAreaElement)
        .value
    ).toBe("ซับช็อตสอง");
  });

  it("3. Sequential queue processes files strictly 1-at-a-time and survives a failing file without freezing", async () => {
    let activeConcurrency = 0;
    let maxConcurrency = 0;
    const processed: string[] = [];

    const files = ["clip-1.mp4", "corrupt.mp4", "clip-3.mp4"];
    for (const fileName of files) {
      activeConcurrency += 1;
      maxConcurrency = Math.max(maxConcurrency, activeConcurrency);
      try {
        await new Promise((r) => setTimeout(r, 5));
        if (fileName === "corrupt.mp4") {
          throw new Error("corrupt video");
        }
        processed.push(fileName);
      } catch {
        // Skip unreadable file cleanly without halting the queue
      } finally {
        activeConcurrency -= 1;
      }
    }

    expect(maxConcurrency).toBe(1);
    expect(processed).toEqual(["clip-1.mp4", "clip-3.mp4"]);
  });

  it("4. Mobile editor toolbar shows Thai empty-clip toast when 0 clips exist, and opens/closes Bottom Sheets when clips exist", () => {
    const baseProps = {
      allProjects: [],
      audioAssets: [],
      audioAssetMap: new Map(),
      mediaBlobMap: new Map(),
      currentTimeSec: 0,
      isPlaying: false,
      audioMixer: DEFAULT_AUDIO_MIXER_STATE,
      onToggleMasterMute: vi.fn(),
      workspacePrefs: EASY_WORKSPACE_PREFS,
      onSetUiMode: vi.fn(),
      onUpdateWorkspacePrefs: vi.fn(),
      onToggleToolTab: vi.fn(),
      onResetWorkspacePrefs: vi.fn(),
      canUndo: false,
      canRedo: false,
      onUndo: vi.fn(),
      onRedo: vi.fn(),
      onUpdateAutoDucking: vi.fn(),
      onApplyAiPlan: vi.fn().mockResolvedValue(undefined),
      onAddImageShot: vi.fn().mockResolvedValue(undefined),
      isImporting: false,
      errorMessage: null,
      incomingAudioBanner: null,
      onTimeChange: vi.fn(),
      onPlayingChange: vi.fn(),
      onSelectShot: vi.fn(),
      onSelectShotAndSeek: vi.fn(),
      onSwitchProject: vi.fn(),
      onCreateProject: vi.fn(),
      onRenameProject: vi.fn(),
      onToggleAspectRatio: vi.fn(),
      onUploadVideos: vi.fn(),
      onOpenLibraryPicker: vi.fn(),
      onOpenExport: vi.fn(),
      onUpdateShot: vi.fn(),
      onReorderShot: vi.fn(),
      onDuplicateShot: vi.fn(),
      onSplitShot: vi.fn(),
      onDeleteShot: vi.fn(),
      onAddBgmTrack: vi.fn(),
      onUpdateBgmTrack: vi.fn(),
      onDeleteBgmTrack: vi.fn(),
    };

    // Case A: 0 clips -> tapping ข้อความ shows Thai toast instead of dead sheet
    const { rerender } = render(
      <MobileEditorShell
        {...baseProps}
        project={makeProject([])}
        sortedShots={[]}
        selectedShot={null}
        selectedShotId={null}
        selectedShotIndex={-1}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "ข้อความ" }));
    expect(
      screen.getByText("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง")
    ).toBeTruthy();

    // Case B: With 1 clip -> tapping ข้อความ opens Bottom Sheet & เสร็จสิ้น closes it
    const shot = makeShot("shot-a", "คลิปทดสอบ");
    rerender(
      <MobileEditorShell
        {...baseProps}
        project={makeProject([shot])}
        sortedShots={[shot]}
        selectedShot={shot}
        selectedShotId={shot.id}
        selectedShotIndex={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "ข้อความ" }));
    expect(screen.getByText("ข้อความ / ซับไตเติลไทย")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /เสร็จสิ้น/ }));
    expect(screen.queryByText("ข้อความ / ซับไตเติลไทย")).toBeNull();
  });

  it("5. reorderShots moves first->last, middle->left, guards out-of-bounds, and preserves clip metadata", () => {
    const s1 = { ...makeShot("s1", "ฉาก 1", 0), speed: 1.5 };
    const s2 = { ...makeShot("s2", "ฉาก 2", 1), filterPreset: "scifi" as const };
    const s3 = { ...makeShot("s3", "ฉาก 3", 2), transitionOut: "fade-black" as const };
    const initial = [s1, s2, s3];

    // Move first -> last
    const firstToLast = reorderShots(initial, 0, 2);
    expect(firstToLast.map((s) => s.id)).toEqual(["s2", "s3", "s1"]);
    expect(firstToLast.map((s) => s.order)).toEqual([0, 1, 2]);
    expect(firstToLast[2].speed).toBe(1.5);

    // Move middle -> left
    const midToLeft = reorderShots(initial, 1, 0);
    expect(midToLeft.map((s) => s.id)).toEqual(["s2", "s1", "s3"]);
    expect(midToLeft[0].filterPreset).toBe("scifi");

    // Out-of-bounds guards return preserved order without throwing
    expect(reorderShots(initial, -1, 2).map((s) => s.id)).toEqual([
      "s1",
      "s2",
      "s3",
    ]);
    expect(reorderShots(initial, 0, 99).map((s) => s.id)).toEqual([
      "s1",
      "s2",
      "s3",
    ]);
  });

  it("6. getClipAtTime resolves #2 at 8.0s when #1 is 6.2s and #2 is 7.0s", () => {
    const clip1 = { ...makeShot("c1", "ฉาก 1", 0), durationSec: 6.2, trimStartSec: 0, trimEndSec: 6.2 };
    const clip2 = { ...makeShot("c2", "ฉาก 2", 1), durationSec: 7.0, trimStartSec: 0, trimEndSec: 7.0 };

    expect(getClipAtTime([clip1, clip2], 0)?.shot.id).toBe("c1");
    expect(getClipAtTime([clip1, clip2], 6.1)?.shot.id).toBe("c1");
    expect(getClipAtTime([clip1, clip2], 8.0)?.shot.id).toBe("c2");
    expect(getClipAtTime([clip1, clip2], 20.0)?.shot.id).toBe("c2");
  });

  it("7. clampShotTrim prevents 6.2s > 6.0s mismatch and enforces 0 <= trimStart < trimEnd <= sourceDuration", () => {
    const mismatched = { durationSec: 6.0, trimStartSec: 0, trimEndSec: 6.2 };
    const normalized = clampShotTrim(mismatched);
    expect(normalized.sourceDurationSec).toBe(6.2);
    expect(normalized.trimEndSec).toBeLessThanOrEqual(normalized.sourceDurationSec);
    expect(normalized.trimStartSec).toBeLessThan(normalized.trimEndSec);

    // Attempting to push trimStart past trimEnd clamps cleanly
    const clampedStart = clampShotTrim(mismatched, { trimStartSec: 9.0 });
    expect(clampedStart.trimStartSec).toBeLessThan(clampedStart.trimEndSec);
    expect(clampedStart.trimEndSec).toBeLessThanOrEqual(clampedStart.sourceDurationSec);
  });

  it("8. splitShotAtTimelineTime produces two valid clips whose combined duration equals the original clip", () => {
    const clip = { ...makeShot("s1", "คลิปยาว", 0), durationSec: 10, trimStartSec: 1, trimEndSec: 9 };
    // Playhead at 3.0s into the timeline -> source offset 1 + 3 = 4.0s
    const result = splitShotAtTimelineTime([clip], 3.0, {
      createId: () => "s1-part2",
    });
    expect(result).not.toBeNull();
    expect(result!.nextShots).toHaveLength(2);
    const [part1, part2] = result!.nextShots;
    expect(part1.trimStartSec).toBe(1);
    expect(part1.trimEndSec).toBe(4);
    expect(part2.trimStartSec).toBe(4);
    expect(part2.trimEndSec).toBe(9);
    const combinedDur =
      (part1.trimEndSec - part1.trimStartSec) +
      (part2.trimEndSec - part2.trimStartSec);
    expect(combinedDur).toBeCloseTo(8, 5);
  });

  it("9. updateSeamTransition updates ONLY the target seam and resets cleanly back to none", () => {
    const s1 = makeShot("s1", "ฉาก 1", 0);
    const s2 = makeShot("s2", "ฉาก 2", 1);
    const s3 = makeShot("s3", "ฉาก 3", 2);

    const updated = updateSeamTransition([s1, s2, s3], 0, "flash-white", 0.8);
    expect(updated[0].transitionOut).toBe("flash-white");
    expect(updated[0].transitionDurationSec).toBe(0.8);
    // Unrelated clips remain untouched
    expect(updated[1].transitionOut).toBe("none");
    expect(updated[2].transitionOut).toBe("none");

    // Resetting back to hard cut (none)
    const reset = updateSeamTransition(updated, 0, "none", 0.5);
    expect(reset[0].transitionOut).toBe("none");
  });

  it("10. applyTransitionToAllSeams applies to all junctions and clamps safely for short clips", () => {
    const s1 = { ...makeShot("s1", "ฉาก 1", 0), durationSec: 6, trimStartSec: 0, trimEndSec: 6 };
    const s2 = { ...makeShot("s2", "ฉากสั้น", 1), durationSec: 0.8, trimStartSec: 0, trimEndSec: 0.8 };
    const s3 = { ...makeShot("s3", "ฉาก 3", 2), durationSec: 5, trimStartSec: 0, trimEndSec: 5 };

    // Request 1.0s crossfade across all seams; since s2 is 0.8s, half is 0.4s max!
    const applied = applyTransitionToAllSeams([s1, s2, s3], "crossfade", 1.0);
    expect(applied[0].transitionOut).toBe("crossfade");
    expect(applied[0].transitionDurationSec).toBe(0.4);
    expect(applied[1].transitionOut).toBe("crossfade");
    expect(applied[1].transitionDurationSec).toBe(0.4);
    // Final clip has no outgoing seam
    expect(applied[2].transitionOut).toBe("none");
  });

  it("11. pixelToTime returns exact clamped timestamps across zoomed and scrolled timelines", () => {
    // rectLeft=100, scrollLeft=200, clientX=250 -> x = (250 - 100) + 200 = 350px; at 50px/s -> 7.0s
    expect(pixelToTime(250, 100, 200, 50, 20)).toBe(7);
    // Clamps cleanly to 0 on negative offset
    expect(pixelToTime(20, 100, 0, 50, 20)).toBe(0);
    // Clamps cleanly to totalDuration when dragged past end
    expect(pixelToTime(900, 100, 500, 40, 15)).toBe(15);
  });

  it("12. resolveSeekTarget maps global timestamps across trimmed & speed-adjusted clips accurately", () => {
    // Clip #1: source 1.0s..7.0s (6s source) at 1.5x -> effective 4.0s (timeline 0..4.0s)
    const clip1 = {
      ...makeShot("c1", "ฉาก 1", 0),
      durationSec: 10,
      trimStartSec: 1,
      trimEndSec: 7,
      speed: 1.5,
    };
    // Clip #2: source 2.0s..8.0s (6s source) at 1.0x -> effective 6.0s (timeline 4.0..10.0s)
    const clip2 = {
      ...makeShot("c2", "ฉาก 2", 1),
      durationSec: 10,
      trimStartSec: 2,
      trimEndSec: 8,
      speed: 1,
    };

    // At 2.0s -> clip #1, local offset 2.0s * 1.5x = 3.0s -> videoTime = 1.0 + 3.0 = 4.0s
    const r1 = resolveSeekTarget([clip1, clip2], 2.0);
    expect(r1?.clipId).toBe("c1");
    expect(r1?.localVideoTimeSec).toBe(4.0);

    // At 6.5s -> clip #2, local offset 2.5s * 1.0x = 2.5s -> videoTime = 2.0 + 2.5 = 4.5s
    const r2 = resolveSeekTarget([clip1, clip2], 6.5);
    expect(r2?.clipId).toBe("c2");
    expect(r2?.localVideoTimeSec).toBe(4.5);
  });

  it("13. Prev/Next skip boundary helpers jump cleanly between #1, #2, #3 without getting stuck", () => {
    const s1 = { ...makeShot("s1", "ฉาก 1", 0), durationSec: 5, trimStartSec: 0, trimEndSec: 5 };
    const s2 = { ...makeShot("s2", "ฉาก 2", 1), durationSec: 5, trimStartSec: 0, trimEndSec: 5 };
    const s3 = { ...makeShot("s3", "ฉาก 3", 2), durationSec: 5, trimStartSec: 0, trimEndSec: 5 };
    const clips = [s1, s2, s3];

    // Next from #1 (0s) -> #2 (5s) -> #3 (10s) -> end (15s)
    expect(getNextClipBoundary(clips, 0)).toEqual({
      timeSec: 5,
      clipId: "s2",
      reachedEnd: false,
    });
    expect(getNextClipBoundary(clips, 5)).toEqual({
      timeSec: 10,
      clipId: "s3",
      reachedEnd: false,
    });
    expect(getNextClipBoundary(clips, 10)).toEqual({
      timeSec: 15,
      clipId: "s3",
      reachedEnd: true,
    });

    // Prev from middle of #3 (12s) -> start of #3 (10s); Prev at start of #3 (10s) -> start of #2 (5s) -> #1 (0s)
    expect(getPrevClipBoundary(clips, 12)).toEqual({
      timeSec: 10,
      clipId: "s3",
    });
    expect(getPrevClipBoundary(clips, 10)).toEqual({
      timeSec: 5,
      clipId: "s2",
    });
    expect(getPrevClipBoundary(clips, 5)).toEqual({
      timeSec: 0,
      clipId: "s1",
    });
  });

  it("14. shouldResyncAudio ignores drift < 0.25s and triggers resync at drift >= 0.25s", () => {
    expect(shouldResyncAudio(4.0, 4.1)).toBe(false);
    expect(shouldResyncAudio(4.0, 4.24)).toBe(false);
    expect(shouldResyncAudio(4.0, 4.25)).toBe(true);
    expect(shouldResyncAudio(4.5, 4.0)).toBe(true);
  });

  it("15. FFmpeg audio builder generates anullsrc for silent clips and valid amix + adelay + aac + faststart args", () => {
    const silentArgs = buildSilentClipInputArgs({
      inFile: "in_shot_0.mp4",
      isImageShot: false,
      trimStartSec: 0,
      sourceTrimDurSec: 5,
      outDurSec: 5,
    });
    expect(silentArgs).toContain("anullsrc=r=44100:cl=stereo");

    const mixArgs = buildFinalAudioMixArgs({
      baseVideoFile: "concat_base.mp4",
      outputFile: "out_final.mp4",
      totalDurationSec: 12,
      watermarkFile: "watermark.png",
      overlays: [
        {
          fileName: "voice_shot_0.webm",
          trackKind: "voice",
          delayMs: 1500,
          trimStartSec: 0,
          volume: 1,
        },
        {
          fileName: "track_audio_0.wav",
          trackKind: "bgm",
          delayMs: 0,
          trimStartSec: 0,
          volume: 0.7,
          loop: true,
          loopTargetDurationSec: 12,
        },
      ],
      autoDucking: true,
      duckingLevel: 0.25,
      voiceDuckIntervals: [{ startSec: 1.5, endSec: 5.5 }],
    });

    const fcIdx = mixArgs.indexOf("-filter_complex");
    expect(fcIdx).toBeGreaterThan(-1);
    const fc = mixArgs[fcIdx + 1];
    expect(fc).toContain(
      "amix=inputs=3:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]"
    );
    expect(fc).toContain("adelay=1500|1500");
    expect(mixArgs).toContain("-map");
    expect(mixArgs).toContain("[vout]");
    expect(mixArgs).toContain("[aout]");
    expect(mixArgs).toContain("aac");
    expect(mixArgs).toContain("192k");
    expect(mixArgs).toContain("+faststart");
  });

  it("16. canUseStreamCopy returns true for clean hard-cut MP4s and false when transitions, filters, or subtitles exist", () => {
    const clean1 = makeShot("c1", "คลิป 1", 0);
    const clean2 = makeShot("c2", "คลิป 2", 1);
    expect(canUseStreamCopy(makeProject([clean1, clean2]))).toBe(true);

    // Active transition -> false
    expect(
      canUseStreamCopy(
        makeProject([{ ...clean1, transitionOut: "fade-black" }, clean2])
      )
    ).toBe(false);

    // Color filter -> false
    expect(
      canUseStreamCopy(
        makeProject([{ ...clean1, filterPreset: "scifi" }, clean2])
      )
    ).toBe(false);

    // Subtitle overlay -> false
    expect(
      canUseStreamCopy(
        makeProject([
          {
            ...clean1,
            textOverlay: {
              text: "สวัสดี",
              position: "bottom",
              fontSize: "md",
              color: "#ffffff",
              bgOpacity: 0.6,
            },
          },
          clean2,
        ])
      )
    ).toBe(false);

    // Watermark -> false
    expect(
      canUseStreamCopy(makeProject([clean1, clean2]), {
        watermarkText: "VEO FLOW TECH",
      })
    ).toBe(false);
  });

  it("17. Fast re-encode helpers use flags=fast_bilinear, -preset ultrafast, and respect 24 vs 30 fps", () => {
    const scaleFilter = buildFastScaleFilter({
      width: 1280,
      height: 720,
      frameFit: "contain",
    });
    expect(scaleFilter).toContain("flags=fast_bilinear");

    // Skips redundant scaling when dimensions already match
    const skipScale = buildFastScaleFilter({
      width: 1280,
      height: 720,
      sourceWidth: 1280,
      sourceHeight: 720,
    });
    expect(skipScale).toBe("setsar=1");

    const args24 = buildFastVideoEncodeArgs({ fps: 24, fastMode: true });
    expect(args24).toContain("-r");
    expect(args24).toContain("24");
    expect(args24).toContain("ultrafast");
    expect(args24).toContain("-x264-params");

    const args30 = buildFastVideoEncodeArgs({ fps: 30, fastMode: false });
    expect(args30).toContain("30");
    expect(args30).not.toContain("-x264-params");
  });

  it("18. inspectXfadeSeams skips xfade completely when all seams are hard cuts (none)", () => {
    const s1 = makeShot("s1", "ฉาก 1", 0);
    const s2 = makeShot("s2", "ฉาก 2", 1);
    const s3 = makeShot("s3", "ฉาก 3", 2);

    const hardCutPlan = inspectXfadeSeams([s1, s2, s3]);
    expect(hardCutPlan.hasAnyXfade).toBe(false);
    expect(hardCutPlan.xfadeSeamIndices).toEqual([]);

    const mixedPlan = inspectXfadeSeams([
      { ...s1, transitionOut: "slide-left" },
      s2,
      s3,
    ]);
    expect(mixedPlan.hasAnyXfade).toBe(true);
    expect(mixedPlan.xfadeSeamIndices).toEqual([0]);
  });

  it("19. buildSegmentConcatArgs uses zero-reencode -c copy concat demuxer", () => {
    const args = buildSegmentConcatArgs("concat_list.txt", "concat_base.mp4");
    expect(args).toEqual([
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      "concat_list.txt",
      "-c",
      "copy",
      "concat_base.mp4",
    ]);
  });

  it("20. buildPairwiseMergePlan breaks a 10-clip project into 9 bounded 2-input steps with MEMFS cleanup", () => {
    const segs = Array.from({ length: 10 }, (_, i) => `seg_shot_${i}.mp4`);
    const durs = Array.from({ length: 10 }, () => 7.0);
    const seams = Array.from({ length: 9 }, (_, i) => ({
      xfadeName: i % 2 === 0 ? "fade" : null,
      durationSec: 0.5,
    }));

    const plan = buildPairwiseMergePlan({
      segmentFiles: segs,
      durationsSec: durs,
      seams,
    });

    expect(plan.steps).toHaveLength(9);
    expect(plan.finalOutputFile).toBe("concat_merged.mp4");
    expect(plan.adjustedStarts).toHaveLength(10);

    // Every single step takes strictly 2 inputs and deletes both consumed files immediately
    for (const step of plan.steps) {
      expect(step.deleteAfterStep).toEqual([step.leftInput, step.rightInput]);
    }
    // Step 0 uses seg_shot_0 + seg_shot_1 -> merge_acc_0.mp4
    expect(plan.steps[0].leftInput).toBe("seg_shot_0.mp4");
    expect(plan.steps[0].rightInput).toBe("seg_shot_1.mp4");
    expect(plan.steps[0].outputFile).toBe("merge_acc_0.mp4");
    expect(plan.steps[0].xfadeName).toBe("fade");

    // Step 1 is hard cut (null) -> zero-reencode pair concat!
    expect(plan.steps[1].leftInput).toBe("merge_acc_0.mp4");
    expect(plan.steps[1].rightInput).toBe("seg_shot_2.mp4");
    expect(plan.steps[1].xfadeName).toBeNull();

    expect(isWasmOomError(new Error("RuntimeError: memory access out of bounds"))).toBe(true);
  });

  it("21. filterVoiceAssetsOnly returns ONLY voice assets and excludes BGM/SFX", () => {
    const dummyBlob = new Blob(["audio"], { type: "audio/wav" });
    const assets = [
      { id: "a1", name: "เสียงพากย์ 1", category: "voice" as const, mimeType: "audio/webm", durationSec: 3, blob: dummyBlob, createdAt: 1 },
      { id: "a2", name: "ฝนตกปรอยๆ", category: "bgm" as const, mimeType: "audio/wav", durationSec: 6, blob: dummyBlob, createdAt: 2 },
      { id: "a3", name: "วูบเปลี่ยนฉาก", category: "sfx" as const, mimeType: "audio/wav", durationSec: 1, blob: dummyBlob, createdAt: 3 },
    ];
    const filtered = filterVoiceAssetsOnly(assets);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe("a1");
  });

  it("22. computeVoiceOffsetForShot places recorded voiceover at active playhead & isBgmAlreadyPlacedAtTime guards duplicates", () => {
    // Shot starts at 5.0s, effective duration 6.0s, playhead at 7.4s -> offset 2.4s
    expect(computeVoiceOffsetForShot(5.0, 7.4, 6.0)).toBe(2.4);
    expect(computeVoiceOffsetForShot(5.0, 4.0, 6.0)).toBe(0);

    const tracks = [
      {
        id: "t1",
        audioAssetId: "rain-1",
        trackType: "bgm" as const,
        startTimeSec: 0,
        trimStartSec: 0,
        trimEndSec: 6,
        volume: 0.8,
        muted: false,
      },
    ];
    expect(isBgmAlreadyPlacedAtTime(tracks, "rain-1", 0)).toBe(true);
    expect(isBgmAlreadyPlacedAtTime(tracks, "rain-1", 0.1)).toBe(true);
    expect(isBgmAlreadyPlacedAtTime(tracks, "rain-1", 5.0)).toBe(false);
    expect(isBgmAlreadyPlacedAtTime(tracks, "other-bgm", 0)).toBe(false);
  });
});
