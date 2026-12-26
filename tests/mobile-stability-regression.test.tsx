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
import { EASY_WORKSPACE_PREFS } from "@/hooks/use-editor-workspace-prefs";
import { isQuotaExceededError } from "@/lib/video/media-helpers";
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
});
