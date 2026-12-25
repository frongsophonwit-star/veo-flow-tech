import "server-only";
import type { UserTier } from "@/lib/auth/entitlements";
import {
  getAdminDb,
  getOrSyncUserProfile,
  isFirebaseAdminConfigured,
  VEOFLOW_USERS_COLLECTION,
  verifyBearerToken,
} from "@/lib/firebase/admin";

export type AiActionType = "edit-assist" | "generate-image" | "generate-video";

export type AiExecutionMode =
  | "byok"
  | "owner-server"
  | "credit-server"
  | "blocked";

export const AI_CREDIT_COSTS: Record<AiActionType, number> = {
  "edit-assist": 1,
  "generate-image": 2,
  "generate-video": 15,
};

export interface AiExecutionAuthResult {
  mode: AiExecutionMode;
  geminiKey?: string;
  falKey?: string;
  creditCost: number;
  uid?: string;
  blockReasonThai?: string;
  httpStatus?: number;
  /** Call this to refund deducted Firestore credits if upstream AI call fails. */
  refundCredits?: () => Promise<void>;
}

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_SERVER_AI_REQUESTS_PER_HOUR = 20;

const ipRequestTimestamps = new Map<string, number[]>();

export function resetAiRateLimitForTests(): void {
  ipRequestTimestamps.clear();
}

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local-client";
}

function checkAndRecordServerRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const existing = ipRequestTimestamps.get(ip) ?? [];
  const recent = existing.filter((ts) => ts > windowStart);

  if (recent.length >= MAX_SERVER_AI_REQUESTS_PER_HOUR) {
    ipRequestTimestamps.set(ip, recent);
    return false;
  }

  recent.push(now);
  ipRequestTimestamps.set(ip, recent);
  return true;
}

export interface ResolveAuthOptions {
  overrideTier?: UserTier;
  overrideAllowPublicServerAi?: boolean;
  overrideCreditBalance?: number;
  skipRateLimit?: boolean;
}

async function deductFirestoreCreditsAtomically(
  uid: string,
  cost: number
): Promise<{ ok: boolean; remaining: number }> {
  const db = getAdminDb();
  if (!db) return { ok: false, remaining: 0 };

  const userRef = db.collection(VEOFLOW_USERS_COLLECTION).doc(uid);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const data = snap.data() as { credits?: number } | undefined;
    const current =
      typeof data?.credits === "number" && Number.isFinite(data.credits)
        ? Math.max(0, Math.floor(data.credits))
        : 0;

    if (current < cost) {
      return { ok: false, remaining: current };
    }

    const next = current - cost;
    tx.update(userRef, { credits: next, updatedAt: Date.now() });
    return { ok: true, remaining: next };
  });
}

async function refundFirestoreCreditsAtomically(
  uid: string,
  cost: number
): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  const userRef = db.collection(VEOFLOW_USERS_COLLECTION).doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists) return;
    const data = snap.data() as { credits?: number } | undefined;
    const current =
      typeof data?.credits === "number" && Number.isFinite(data.credits)
        ? Math.max(0, Math.floor(data.credits))
        : 0;
    tx.update(userRef, { credits: current + cost, updatedAt: Date.now() });
  });
}

/**
 * Central Server-Enforced AI Cost-Guard & BYOK Resolver.
 * Precedence:
 * 1. Valid BYOK key header (`x-user-gemini-key` / `x-user-fal-key`) -> 0 credits, no server key used.
 * 2. Per-IP rate limit on server keys (20 req/hr).
 * 3. Verified Firebase ID token with `role === 'owner'` -> `owner-server` (0 credits).
 * 4. Verified logged-in user when `ALLOW_PUBLIC_SERVER_AI=true` -> atomic Firestore credit deduction.
 * 5. Otherwise -> `blocked` with clear Thai guidance.
 */
export async function resolveAiExecutionAuth(
  request: Request,
  action: AiActionType,
  options?: ResolveAuthOptions
): Promise<AiExecutionAuthResult> {
  const baseCost = AI_CREDIT_COSTS[action];

  // 1. BYOK header check (NEVER log key values!)
  const userGeminiKey = request.headers.get("x-user-gemini-key")?.trim() || "";
  const userFalKey = request.headers.get("x-user-fal-key")?.trim() || "";
  const needsGemini = action === "edit-assist" || action === "generate-image";
  const needsFal = action === "generate-video";

  if (
    (needsGemini && userGeminiKey.length > 0) ||
    (needsFal && userFalKey.length > 0)
  ) {
    return {
      mode: "byok",
      geminiKey: userGeminiKey || undefined,
      falKey: userFalKey || undefined,
      creditCost: 0,
    };
  }

  // 2. Per-IP rate limit for server-key path
  if (!options?.skipRateLimit) {
    const ip = extractClientIp(request);
    if (!checkAndRecordServerRateLimit(ip)) {
      return {
        mode: "blocked",
        creditCost: baseCost,
        httpStatus: 429,
        blockReasonThai:
          "ใช้งาน AI ผ่านคีย์เซิร์ฟเวอร์เกินโควตาชั่วคราว (สูงสุด 20 ครั้ง/ชั่วโมง) กรุณารอสักครู่หรือใส่คีย์ส่วนตัว (BYOK) ในหน้าตั้งค่า",
      };
    }
  }

  const serverGeminiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const serverFalKey = process.env.FAL_KEY?.trim() || "";

  // 3. Resolve verified tier via Firebase Admin (or explicit test override)
  let resolvedTier: UserTier = "guest";
  let verifiedUid: string | undefined;

  if (options?.overrideTier) {
    resolvedTier = options.overrideTier;
  } else if (isFirebaseAdminConfigured()) {
    const decoded = await verifyBearerToken(request);
    if (decoded) {
      verifiedUid = decoded.uid;
      const profile = await getOrSyncUserProfile(decoded);
      if (profile?.role === "owner") {
        resolvedTier = "owner";
      } else if (profile?.plan === "pro") {
        resolvedTier = "pro";
      } else {
        resolvedTier = "free";
      }
    } else {
      resolvedTier = "guest";
    }
  } else if (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_LOCAL_DEV_OWNER !== "false"
  ) {
    // Local dev / unit-test fallback when Firebase Admin is not configured yet
    resolvedTier = "owner";
  }

  if (resolvedTier === "owner") {
    return {
      mode: "owner-server",
      uid: verifiedUid,
      geminiKey: serverGeminiKey || undefined,
      falKey: serverFalKey || undefined,
      creditCost: 0,
    };
  }

  const allowPublicServerAi =
    options?.overrideAllowPublicServerAi ??
    process.env.ALLOW_PUBLIC_SERVER_AI === "true";

  if (!allowPublicServerAi) {
    return {
      mode: "blocked",
      creditCost: baseCost,
      httpStatus: 403,
      blockReasonThai:
        resolvedTier === "guest"
          ? "กรุณาเข้าสู่ระบบด้วย Google หรือใส่คีย์ AI ส่วนตัว (BYOK) ที่หน้าตั้งค่า เพื่อใช้งานฟรีด้วยโควตาของคุณเอง"
          : "ระบบป้องกันค่าใช้จ่ายเปิดอยู่: กรุณาใส่คีย์ AI ส่วนตัว (BYOK) ที่หน้าตั้งค่า เพื่อใช้งานฟรีด้วยโควตาของคุณเอง หรือรอระบบเติมเครดิตในเฟส 3",
    };
  }

  if (resolvedTier === "guest" && options?.overrideCreditBalance === undefined) {
    return {
      mode: "blocked",
      creditCost: baseCost,
      httpStatus: 401,
      blockReasonThai:
        "กรุณาเข้าสู่ระบบด้วย Google หรือใส่คีย์ AI ส่วนตัว (BYOK) ที่หน้าตั้งค่าก่อนใช้งาน AI",
    };
  }

  // Test override credit check (without live Firestore)
  if (options?.overrideCreditBalance !== undefined) {
    if (options.overrideCreditBalance < baseCost) {
      return {
        mode: "blocked",
        creditCost: baseCost,
        httpStatus: 402,
        blockReasonThai: `เครดิตไม่เพียงพอ (ต้องใช้ ${baseCost} เครดิต) กรุณาเติมเครดิตหรือใส่คีย์ AI ส่วนตัว (BYOK) ที่หน้าตั้งค่า`,
      };
    }
    return {
      mode: "credit-server",
      geminiKey: serverGeminiKey || undefined,
      falKey: serverFalKey || undefined,
      creditCost: baseCost,
    };
  }

  // Live Firestore atomic credit deduction
  if (!verifiedUid) {
    return {
      mode: "blocked",
      creditCost: baseCost,
      httpStatus: 401,
      blockReasonThai: "กรุณาเข้าสู่ระบบด้วย Google ก่อนใช้งานเครดิต AI",
    };
  }

  const deducted = await deductFirestoreCreditsAtomically(verifiedUid, baseCost);
  if (!deducted.ok) {
    return {
      mode: "blocked",
      creditCost: baseCost,
      httpStatus: 402,
      blockReasonThai: `เครดิตไม่เพียงพอ (คงเหลือ ${deducted.remaining} เครดิต, ต้องใช้ ${baseCost} เครดิต) กรุณาเติมเครดิตหรือใส่คีย์ AI ส่วนตัว (BYOK) ที่หน้าตั้งค่า`,
    };
  }

  const uidForRefund = verifiedUid;
  return {
    mode: "credit-server",
    uid: verifiedUid,
    geminiKey: serverGeminiKey || undefined,
    falKey: serverFalKey || undefined,
    creditCost: baseCost,
    refundCredits: async () => {
      await refundFirestoreCreditsAtomically(uidForRefund, baseCost).catch(
        () => {}
      );
    },
  };
}
