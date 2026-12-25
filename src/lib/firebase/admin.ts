import "server-only";
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import {
  getAuth,
  type Auth,
  type DecodedIdToken,
} from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export const VEOFLOW_USERS_COLLECTION = "veoflow_users";
export const SIBLING_USERS_COLLECTION = "users";

export type UserRole = "owner" | "user";
export type UserPlan = "free" | "pro";

export interface ServerUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  role: UserRole;
  plan: UserPlan;
  credits: number;
  createdAt: number;
  updatedAt: number;
}

/**
 * Normalizes a PEM private key from environment variables:
 * strips accidental surrounding single/double quotes and converts escaped `\n` / `\\n` to real newlines.
 */
export function normalizeAdminPrivateKey(raw: string): string {
  let key = raw.trim();
  while (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  key = key.replace(/\r\n/g, "\n").replace(/\\\\n/g, "\n").replace(/\\n/g, "\n").trim();
  return key;
}

export function isValidAdminPrivateKey(normalizedKey: string): boolean {
  return (
    normalizedKey.includes("-----BEGIN PRIVATE KEY-----") &&
    normalizedKey.includes("-----END PRIVATE KEY-----")
  );
}

function getAdminEnv() {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() || "";
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim() || "";
  const rawPrivateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY || "";
  const privateKey = normalizeAdminPrivateKey(rawPrivateKey);
  return { projectId, clientEmail, rawPrivateKey, privateKey };
}

/**
 * Returns a clear Thai error message when Firebase Admin env vars are partially set
 * or the private key format is invalid (never logs the private key itself).
 */
export function getFirebaseAdminConfigError(): string | null {
  const { projectId, clientEmail, rawPrivateKey, privateKey } = getAdminEnv();
  if (!projectId && !clientEmail && !rawPrivateKey.trim()) {
    return "ยังไม่ได้ตั้งค่า Firebase Admin ใน .env.local";
  }
  if (!projectId || !clientEmail || !rawPrivateKey.trim()) {
    return "ตั้งค่า Firebase Admin ใน .env.local ไม่ครบถ้วน กรุณาตรวจสอบ FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL และ FIREBASE_ADMIN_PRIVATE_KEY";
  }
  if (!isValidAdminPrivateKey(privateKey)) {
    console.warn(
      "[VEO_FLOW_TECH:firebase/admin] Invalid FIREBASE_ADMIN_PRIVATE_KEY format (missing PEM BEGIN/END PRIVATE KEY markers)."
    );
    return "คีย์ Firebase Admin ใน .env.local ยังไม่ถูกต้อง กรุณาตรวจสอบ FIREBASE_ADMIN_PRIVATE_KEY";
  }
  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  return getFirebaseAdminConfigError() === null;
}

function getOrInitAdminApp(): App | null {
  if (!isFirebaseAdminConfigured()) return null;
  if (getApps().length > 0) return getApp();
  const { projectId, clientEmail, privateKey } = getAdminEnv();
  try {
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
  } catch (err) {
    console.warn(
      "[VEO_FLOW_TECH:firebase/admin] Failed to initialize Firebase Admin SDK:",
      err instanceof Error ? err.message : "Unknown credential error"
    );
    return null;
  }
}

export function getAdminAuth(): Auth | null {
  const app = getOrInitAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getOrInitAdminApp();
  return app ? getFirestore(app) : null;
}

/**
 * Checks whether an email matches server-only `OWNER_EMAILS` (comma-separated, case-insensitive).
 * NEVER exposed to client bundles.
 */
export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const rawList = process.env.OWNER_EMAILS || "";
  const owners = rawList
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return owners.includes(normalized);
}

/**
 * Verifies `Authorization: Bearer <idToken>` via Firebase Admin SDK.
 * Returns null if header is missing, invalid, or Admin SDK is not configured.
 */
export async function verifyBearerToken(
  request: Request
): Promise<DecodedIdToken | null> {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return null;

  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;

  try {
    return await adminAuth.verifyIdToken(match[1].trim(), true);
  } catch {
    return null;
  }
}

/**
 * Loads `users/{uid}` from Firestore, creating it on first sign-in and
 * elevating `role: 'owner', plan: 'pro'` server-side if email is in `OWNER_EMAILS`.
 */
export async function getOrSyncUserProfile(
  decoded: DecodedIdToken
): Promise<ServerUserProfile | null> {
  const db = getAdminDb();
  if (!db) return null;

  const uid = decoded.uid;
  const email = (decoded.email || "").trim().toLowerCase();
  const displayName =
    (typeof decoded.name === "string" && decoded.name.trim()) ||
    email.split("@")[0] ||
    "ผู้ใช้งาน";
  const photoURL =
    typeof decoded.picture === "string" && decoded.picture.trim()
      ? decoded.picture.trim()
      : null;

  const owner = isOwnerEmail(email);
  const now = Date.now();
  const userRef = db.collection(VEOFLOW_USERS_COLLECTION).doc(uid);
  const snap = await userRef.get();

  if (!snap.exists) {
    const created: ServerUserProfile = {
      uid,
      email,
      displayName,
      photoURL,
      role: owner ? "owner" : "user",
      plan: owner ? "pro" : "free",
      credits: 0,
      createdAt: now,
      updatedAt: now,
    };
    await userRef.set(created);
    return created;
  }

  const data = snap.data() as Partial<ServerUserProfile>;
  let role: UserRole = data.role === "owner" ? "owner" : "user";
  let plan: UserPlan = data.plan === "pro" ? "pro" : "free";
  const credits =
    typeof data.credits === "number" && Number.isFinite(data.credits)
      ? Math.max(0, Math.floor(data.credits))
      : 0;

  // Server-side owner elevation if email is in OWNER_EMAILS
  if (owner && (role !== "owner" || plan !== "pro")) {
    role = "owner";
    plan = "pro";
    await userRef.update({
      role: "owner",
      plan: "pro",
      email,
      updatedAt: now,
    });
  }

  return {
    uid,
    email: data.email || email,
    displayName: data.displayName || displayName,
    photoURL: data.photoURL ?? photoURL,
    role,
    plan,
    credits,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : now,
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : now,
  };
}
