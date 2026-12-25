import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAdminAuth,
  getAdminDb,
  getFirebaseAdminConfigError,
  getOrSyncUserProfile,
  isFirebaseAdminConfigured,
  SIBLING_USERS_COLLECTION,
  VEOFLOW_USERS_COLLECTION,
  verifyBearerToken,
} from "@/lib/firebase/admin";

const deleteAccountSchema = z.object({
  confirmText: z.literal("DELETE", {
    message: 'กรุณาพิมพ์คำว่า "DELETE" เพื่อยืนยันการลบบัญชีถาวร',
  }),
});

export async function POST(request: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json(
        {
          errorCode: "FIREBASE_NOT_CONFIGURED",
          errorTh:
            getFirebaseAdminConfigError() ??
            "ยังไม่ได้ตั้งค่า Firebase Admin ใน .env.local",
        },
        { status: 503 }
      );
    }

    const decoded = await verifyBearerToken(request);
    if (!decoded) {
      return NextResponse.json(
        {
          errorCode: "UNAUTHORIZED",
          errorTh: "กรุณาเข้าสู่ระบบก่อนดำเนินการลบบัญชี",
        },
        { status: 401 }
      );
    }

    const rawBody: unknown = await request.json();
    const parsed = deleteAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          errorCode: "CONFIRMATION_REQUIRED",
          errorTh:
            parsed.error.issues[0]?.message ??
            'กรุณาพิมพ์คำว่า "DELETE" เพื่อยืนยันการลบบัญชีถาวร',
        },
        { status: 400 }
      );
    }

    const profile = await getOrSyncUserProfile(decoded);
    if (profile?.role === "owner") {
      return NextResponse.json(
        {
          errorCode: "OWNER_DELETE_BLOCKED",
          errorTh: "บัญชีเจ้าของระบบไม่สามารถลบจากหน้าเว็บได้เพื่อป้องกันการพลาด",
        },
        { status: 403 }
      );
    }

    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          errorCode: "FIREBASE_NOT_CONFIGURED",
          errorTh: "ระบบยืนยันตัวตนฝั่งเซิร์ฟเวอร์ยังไม่พร้อมใช้งาน",
        },
        { status: 503 }
      );
    }

    // 1. Always delete this app's namespaced profile document (`veoflow_users/{uid}`)
    await adminDb.collection(VEOFLOW_USERS_COLLECTION).doc(decoded.uid).delete();

    // 2. Check whether the sibling app in `veotech-techflow` owns a `users/{uid}` document
    const siblingSnap = await adminDb
      .collection(SIBLING_USERS_COLLECTION)
      .doc(decoded.uid)
      .get();

    if (siblingSnap.exists) {
      // Preserve shared Firebase Auth account for sibling app; revoke active refresh tokens
      await adminAuth.revokeRefreshTokens(decoded.uid);
      return NextResponse.json(
        {
          deleted: true,
          authAccountRetainedForSiblingApp: true,
          messageTh:
            "ลบข้อมูลโปรไฟล์และเครดิตของ VEO FLOW TECH ออกจากระบบเรียบร้อยแล้ว (คงบัญชี Google หลักไว้เนื่องจากยังใช้งานร่วมกับแอปอื่นในระบบ)",
        },
        { status: 200 }
      );
    }

    // 3. No sibling app profile exists -> delete Firebase Auth user completely
    await adminAuth.deleteUser(decoded.uid);

    return NextResponse.json(
      {
        deleted: true,
        authAccountRetainedForSiblingApp: false,
        messageTh: "ลบบัญชีผู้ใช้และข้อมูลโปรไฟล์ออกจากระบบถาวรเรียบร้อยแล้ว",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[VEO_FLOW_TECH:api/auth/delete-account]", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      {
        errorCode: "DELETE_ACCOUNT_FAILED",
        errorTh: "ไม่สามารถลบบัญชีผู้ใช้ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
      },
      { status: 500 }
    );
  }
}
