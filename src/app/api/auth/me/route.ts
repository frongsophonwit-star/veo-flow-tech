import { NextResponse } from "next/server";
import {
  getFirebaseAdminConfigError,
  getOrSyncUserProfile,
  isFirebaseAdminConfigured,
  verifyBearerToken,
} from "@/lib/firebase/admin";

export async function GET(request: Request) {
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
          errorTh: "กรุณาเข้าสู่ระบบด้วย Google ก่อนดำเนินการ",
        },
        { status: 401 }
      );
    }

    const profile = await getOrSyncUserProfile(decoded);
    if (!profile) {
      return NextResponse.json(
        {
          errorCode: "PROFILE_SYNC_FAILED",
          errorTh: "ไม่สามารถโหลดข้อมูลบัญชีผู้ใช้ได้ในขณะนี้",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName,
        photoURL: profile.photoURL,
        role: profile.role,
        plan: profile.plan,
        credits: profile.credits,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[VEO_FLOW_TECH:api/auth/me]", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      {
        errorCode: "INTERNAL_ERROR",
        errorTh: "เกิดข้อผิดพลาดระหว่างตรวจสอบบัญชีผู้ใช้",
      },
      { status: 500 }
    );
  }
}
