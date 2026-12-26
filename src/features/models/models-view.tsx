"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Cpu,
  Home,
  Lock,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  ACTIVE_VIDEO_MODEL_KEY,
  VIDEO_MODEL_REGISTRY,
} from "@/config/provider-registry";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AiStatusResponse {
  providers: {
    fal: { id: string; name: string; configured: boolean; statusTh: string };
    gemini: {
      id: string;
      name: string;
      configured: boolean;
      model: string;
      statusTh: string;
    };
  };
}

export function ModelsView() {
  const { user, loading: authLoading } = useAuth();
  const isOwner = user?.role === "owner";

  const [status, setStatus] = React.useState<AiStatusResponse | null>(null);
  const [testing, setTesting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const checkConnections = React.useCallback(async () => {
    if (!isOwner) return;
    setTesting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/status", { cache: "no-store" });
      if (!res.ok) {
        setErrorMsg("ไม่สามารถตรวจสอบสถานะผู้ให้บริการได้");
        return;
      }
      const data = (await res.json()) as AiStatusResponse;
      setStatus(data);
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์");
    } finally {
      setTesting(false);
    }
  }, [isOwner]);

  React.useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetch("/api/ai/status", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<AiStatusResponse>) : null))
      .then((data) => {
        if (active && data) setStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOwner]);

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto py-16 text-center text-sm text-slate-400">
        กำลังตรวจสอบสิทธิ์การเข้าถึง...
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="max-w-md mx-auto py-14">
        <Card className="border-slate-800/90 bg-slate-900/80 text-center">
          <CardContent className="p-7 space-y-4">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center">
              <Lock className="h-5 w-5 text-slate-300" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-white">
                หน้านี้สงวนไว้สำหรับผู้ดูแลระบบเท่านั้น
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                คุณสามารถใช้งานหน้าตัดต่อและเครื่องมือสร้างคลิปได้ตามปกติจากหน้าหลัก
              </p>
            </div>
            <Link href="/" className="inline-block">
              <Button type="button" className="min-h-[44px] px-5">
                <Home className="h-4 w-4" />
                กลับหน้าหลัก
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const h3 = VIDEO_MODEL_REGISTRY[ACTIVE_VIDEO_MODEL_KEY];
  const falConnected = status?.providers.fal.configured ?? false;
  const geminiConnected = status?.providers.gemini.configured ?? false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Cpu className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                ศูนย์รวมโมเดล
              </h1>
              <Badge variant={falConnected ? "success" : "warning"}>
                {falConnected ? "fal.ai พร้อมใช้งาน" : "รอตั้งค่าคีย์ API"}
              </Badge>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              ผู้ให้บริการที่เปิดใช้งานจริงในระยะที่ 4: fal.ai (MiniMax H3 Max Turbo) และ Google Gemini API
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={testing}
            onClick={() => void checkConnections()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
            ทดสอบการเชื่อมต่อ API
          </Button>
          <Link href="/settings">
            <Button variant="outline" size="sm">
              วิธีตั้งค่าคีย์ API
            </Button>
          </Link>
        </div>
      </div>

      {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

      {/* Provider Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                {falConnected ? (
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
                ) : (
                  <XCircle className="h-4.5 w-4.5 text-amber-400" />
                )}
                fal.ai
              </CardTitle>
              <Badge variant={falConnected ? "success" : "warning"}>
                {falConnected ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ"}
              </Badge>
            </div>
            <CardDescription>
              ผู้ให้บริการสร้างวิดีโอ AI ผ่าน Queue API และพื้นที่อัปโหลดภาพอย่างปลอดภัย
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">ข้อความเป็นวิดีโอ (Text-to-Video)</Badge>
              <Badge variant="secondary">ภาพเป็นวิดีโอ (Image-to-Video)</Badge>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">ตัวแปรฝั่งเซิร์ฟเวอร์ (.env.local)</span>
              <code className="font-mono text-blue-300">FAL_KEY</code>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                {geminiConnected ? (
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
                ) : (
                  <XCircle className="h-4.5 w-4.5 text-amber-400" />
                )}
                Google Gemini API
              </CardTitle>
              <Badge variant={geminiConnected ? "success" : "warning"}>
                {geminiConnected ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ"}
              </Badge>
            </div>
            <CardDescription>
              ผู้ช่วยแปลงพรอมต์ภาษาไทยเป็นภาษาอังกฤษระดับมืออาชีพ (Prompt Assistant)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">
                โมเดลข้อความ: {status?.providers.gemini.model ?? "gemini-2.5-flash"}
              </Badge>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">ตัวแปรฝั่งเซิร์ฟเวอร์ (.env.local)</span>
              <code className="font-mono text-blue-300">GEMINI_API_KEY</code>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Verified Model Card: H3 Max Turbo */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{h3.displayName}</CardTitle>
              <CardDescription>
                ผู้ให้บริการ: {h3.providerName} · โมเดลสร้างวิดีโอหลักที่เชื่อมต่อผ่าน Allowlist
              </CardDescription>
            </div>
            <Badge variant={falConnected ? "success" : "warning"}>
              {falConnected ? "พร้อมรับคำสั่งผ่าน API" : "ยังไม่เชื่อมต่อ FAL_KEY"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
              <p className="text-slate-400">โหมดที่รองรับ</p>
              <p className="font-medium text-slate-100">
                Text-to-Video &amp; Image-to-Video
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
              <p className="text-slate-400">ความละเอียดที่รองรับ</p>
              <p className="font-mono font-medium text-slate-100">
                {h3.supportedResolutions.join(" / ")}
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
              <p className="text-slate-400">ความยาววิดีโอ</p>
              <p className="font-mono font-medium text-slate-100">
                {h3.supportedDurations.join(" / ")} วินาที
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
              <p className="text-slate-400">ราคาประมาณการต่อวินาที</p>
              <p className="font-mono font-medium text-blue-300">
                480P: $0.025 · 768P: $0.04 · 1080P: $0.08
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs font-mono text-slate-400 space-y-1">
            <div>T2V Endpoint: {h3.endpoints["text-to-video"]}</div>
            <div>I2V Endpoint: {h3.endpoints["image-to-video"]}</div>
          </div>

          <p className="text-xs text-amber-300/90 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {h3.pricingDisclaimerTh} — โมเดลอื่นในอนาคตจะยังไม่ถูกแสดงว่าพร้อมใช้งานจนกว่าจะตรวจสอบเอกสาร API อย่างเป็นทางการแล้ว
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
