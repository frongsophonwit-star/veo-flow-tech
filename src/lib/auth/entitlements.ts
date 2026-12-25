export type UserTier = "owner" | "pro" | "free" | "guest";

export type ExportResolution = "720p" | "1080p" | "4k";

export type ExportFps = 24 | 30;

export interface UserProfileSummary {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  role: "owner" | "user";
  plan: "free" | "pro";
  credits: number;
}

export interface EditorEntitlements {
  tier: UserTier;
  maxResolution: ExportResolution;
  allowedResolutions: ExportResolution[];
  allowedFps: ExportFps[];
  watermarkText: string | null;
  canRemoveWatermark: boolean;
  canExport4k: boolean;
  maxShots: number | null;
  badgeThai: string;
  labelTh: string;
}

const FREE_WATERMARK_TEXT = "VEO FLOW TECH · รุ่นทดลองใช้ฟรี";

const OWNER_ENTITLEMENTS: EditorEntitlements = {
  tier: "owner",
  maxResolution: "4k",
  allowedResolutions: ["720p", "1080p", "4k"],
  allowedFps: [24, 30],
  watermarkText: null,
  canRemoveWatermark: true,
  canExport4k: true,
  maxShots: null,
  badgeThai: "เจ้าของระบบ (ฟรีตลอดชีพ)",
  labelTh: "สิทธิ์เจ้าของระบบ · ปลดล็อก 4K ไร้ลายน้ำ 100%",
};

const PRO_ENTITLEMENTS: EditorEntitlements = {
  tier: "pro",
  maxResolution: "4k",
  allowedResolutions: ["720p", "1080p", "4k"],
  allowedFps: [24, 30],
  watermarkText: null,
  canRemoveWatermark: true,
  canExport4k: true,
  maxShots: null,
  badgeThai: "แพ็กเกจ Pro",
  labelTh: "แพ็กเกจ Pro · ส่งออกสูงสุด 4K ไร้ลายน้ำ",
};

const FREE_ENTITLEMENTS: EditorEntitlements = {
  tier: "free",
  maxResolution: "720p",
  allowedResolutions: ["720p"],
  allowedFps: [24, 30],
  watermarkText: FREE_WATERMARK_TEXT,
  canRemoveWatermark: false,
  canExport4k: false,
  maxShots: null,
  badgeThai: "รุ่นฟรี",
  labelTh: "รุ่นฟรี · ส่งออกได้สูงสุด 720p พร้อมลายน้ำมุมขวาล่าง",
};

const GUEST_ENTITLEMENTS: EditorEntitlements = {
  tier: "guest",
  maxResolution: "720p",
  allowedResolutions: ["720p"],
  allowedFps: [24, 30],
  watermarkText: FREE_WATERMARK_TEXT,
  canRemoveWatermark: false,
  canExport4k: false,
  maxShots: null,
  badgeThai: "ผู้เยี่ยมชม",
  labelTh: "ผู้เยี่ยมชม · ส่งออกได้สูงสุด 720p พร้อมลายน้ำมุมขวาล่าง",
};

/**
 * Resolves authoritative export entitlements from a server-verified user profile.
 * Never trusts client-hardcoded emails.
 */
export function resolveExportEntitlements(
  userProfile: Pick<UserProfileSummary, "role" | "plan"> | null | undefined
): EditorEntitlements {
  if (!userProfile) return GUEST_ENTITLEMENTS;
  if (userProfile.role === "owner") return OWNER_ENTITLEMENTS;
  if (userProfile.plan === "pro") return PRO_ENTITLEMENTS;
  return FREE_ENTITLEMENTS;
}

export function getCurrentEntitlements(
  userProfile?: Pick<UserProfileSummary, "role" | "plan"> | null
): EditorEntitlements {
  return resolveExportEntitlements(userProfile);
}

export function isResolutionAllowed(
  resolution: ExportResolution,
  entitlements: EditorEntitlements = GUEST_ENTITLEMENTS
): boolean {
  return entitlements.allowedResolutions.includes(resolution);
}

export function isFpsAllowed(
  fps: ExportFps,
  entitlements: EditorEntitlements = GUEST_ENTITLEMENTS
): boolean {
  return entitlements.allowedFps.includes(fps);
}
