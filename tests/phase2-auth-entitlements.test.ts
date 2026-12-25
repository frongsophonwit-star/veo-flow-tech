// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { resolveExportEntitlements } from "@/lib/auth/entitlements";
import {
  isOwnerEmail,
  isValidAdminPrivateKey,
  normalizeAdminPrivateKey,
  VEOFLOW_USERS_COLLECTION,
} from "@/lib/firebase/admin";
import { GET as getAuthMe } from "@/app/api/auth/me/route";
import { POST as postDeleteAccount } from "@/app/api/auth/delete-account/route";

describe("Phase 2 — Entitlements, Owner Elevation & Auth Routes", () => {
  const originalOwners = process.env.OWNER_EMAILS;

  afterEach(() => {
    if (originalOwners === undefined) {
      delete process.env.OWNER_EMAILS;
    } else {
      process.env.OWNER_EMAILS = originalOwners;
    }
  });

  it("resolves authoritative export entitlements for Owner, Pro, Free, and Guest", () => {
    const owner = resolveExportEntitlements({ role: "owner", plan: "pro" });
    expect(owner.tier).toBe("owner");
    expect(owner.maxResolution).toBe("4k");
    expect(owner.allowedResolutions).toEqual(["720p", "1080p", "4k"]);
    expect(owner.watermarkText).toBeNull();
    expect(owner.canRemoveWatermark).toBe(true);
    expect(owner.badgeThai).toBe("เจ้าของระบบ (ฟรีตลอดชีพ)");

    const pro = resolveExportEntitlements({ role: "user", plan: "pro" });
    expect(pro.tier).toBe("pro");
    expect(pro.maxResolution).toBe("4k");
    expect(pro.watermarkText).toBeNull();
    expect(pro.canRemoveWatermark).toBe(true);

    const free = resolveExportEntitlements({ role: "user", plan: "free" });
    expect(free.tier).toBe("free");
    expect(free.maxResolution).toBe("720p");
    expect(free.allowedResolutions).toEqual(["720p"]);
    expect(free.watermarkText).toBe("VEO FLOW TECH · รุ่นทดลองใช้ฟรี");
    expect(free.canRemoveWatermark).toBe(false);

    const guest = resolveExportEntitlements(null);
    expect(guest.tier).toBe("guest");
    expect(guest.maxResolution).toBe("720p");
    expect(guest.watermarkText).toBe("VEO FLOW TECH · รุ่นทดลองใช้ฟรี");
    expect(guest.canRemoveWatermark).toBe(false);
  });

  it("namespaces Firestore user collection to veoflow_users", () => {
    expect(VEOFLOW_USERS_COLLECTION).toBe("veoflow_users");
  });

  it("normalizes and validates FIREBASE_ADMIN_PRIVATE_KEY safely", () => {
    const wrapped =
      '  "-----BEGIN PRIVATE KEY-----\\nABC123\\n-----END PRIVATE KEY-----\\n"  ';
    const normalized = normalizeAdminPrivateKey(wrapped);
    expect(normalized.startsWith("-----BEGIN PRIVATE KEY-----\n")).toBe(true);
    expect(normalized.endsWith("-----END PRIVATE KEY-----")).toBe(true);
    expect(isValidAdminPrivateKey(normalized)).toBe(true);
    expect(isValidAdminPrivateKey("not-a-valid-key")).toBe(false);
  });

  it("matches server-only OWNER_EMAILS case-insensitively", () => {
    process.env.OWNER_EMAILS = "boss@techflow.dev, Admin@Example.com ";
    expect(isOwnerEmail("BOSS@techflow.dev")).toBe(true);
    expect(isOwnerEmail("admin@example.com")).toBe(true);
    expect(isOwnerEmail("guest@example.com")).toBe(false);
    expect(isOwnerEmail("")).toBe(false);
  });

  it("returns graceful 503 Thai error on /api/auth/me and /api/auth/delete-account when Firebase Admin is unconfigured", async () => {
    const meRes = await getAuthMe(
      new Request("http://localhost/api/auth/me", { method: "GET" })
    );
    expect(meRes.status).toBe(503);
    const meBody = await meRes.json();
    expect(meBody.errorCode).toBe("FIREBASE_NOT_CONFIGURED");

    const delRes = await postDeleteAccount(
      new Request("http://localhost/api/auth/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmText: "DELETE" }),
      })
    );
    expect(delRes.status).toBe(503);
    const delBody = await delRes.json();
    expect(delBody.errorCode).toBe("FIREBASE_NOT_CONFIGURED");
  });
});
