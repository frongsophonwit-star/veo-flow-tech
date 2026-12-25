"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Clapperboard,
  Cpu,
  Database,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Move3d,
  Plus,
  Settings,
  Sparkles,
  Video,
  Wand2,
} from "lucide-react";
import { db, createProject } from "@/lib/db/database";
import { useLanguage } from "@/lib/i18n/language-context";
import { logAndFormatError } from "@/lib/errors/studio-error";
import {
  formatBytes,
  useStorageEstimate,
} from "@/hooks/use-storage-estimate";
import { ASPECT_RATIO_OPTIONS } from "@/config/studio-config";
import type { AspectRatio } from "@/types/studio";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function DashboardView() {
  const { t } = useLanguage();
  const storage = useStorageEstimate();

  const [showNewForm, setShowNewForm] = React.useState(false);
  const [projectName, setProjectName] = React.useState("");
  const [projectDesc, setProjectDesc] = React.useState("");
  const [aspectRatio, setAspectRatio] = React.useState<AspectRatio>("16:9");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const recentProjects = useLiveQuery(
    () => db.projects.orderBy("updatedAt").reverse().limit(4).toArray(),
    []
  );
  const recentGenerations = useLiveQuery(
    () => db.generations.orderBy("createdAt").reverse().limit(4).toArray(),
    []
  );
  const projectCount = useLiveQuery(() => db.projects.count(), []) ?? 0;
  const assetCount = useLiveQuery(() => db.media_assets.count(), []) ?? 0;
  const generationCount = useLiveQuery(() => db.generations.count(), []) ?? 0;
  const promptCount = useLiveQuery(() => db.prompts.count(), []) ?? 0;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) {
      setErrorMessage("กรุณาระบุชื่อโปรเจกต์ก่อนบันทึก");
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await createProject({
        name: projectName,
        description: projectDesc,
        aspectRatio,
      });
      setProjectName("");
      setProjectDesc("");
      setAspectRatio("16:9");
      setShowNewForm(false);
    } catch (err) {
      const formatted = logAndFormatError(
        "Dashboard.createProject",
        err,
        "ไม่สามารถบันทึกโปรเจกต์ลงฐานข้อมูลในเครื่องได้ กรุณาลองใหม่อีกครั้ง"
      );
      setErrorMessage(formatted.userMessageTh);
    } finally {
      setSubmitting(false);
    }
  };

  const stats = [
    {
      label: "โปรเจกต์ทั้งหมด",
      value: projectCount,
      icon: Clapperboard,
      href: "/library",
    },
    {
      label: "งานสร้างวิดีโอ",
      value: generationCount,
      icon: Video,
      href: "/studio",
    },
    {
      label: "ไฟล์สื่อในเครื่อง",
      value: assetCount,
      icon: ImageIcon,
      href: "/library",
    },
    {
      label: "พรอมต์ที่บันทึก",
      value: promptCount,
      icon: Wand2,
      href: "/motion",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="default">{t.brand.owner}</Badge>
            <Badge variant="secondary">{t.brand.edition}</Badge>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">
            หน้าหลักสตูดิโอ
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            ภาพรวมโปรเจกต์ ประวัติการสร้าง พื้นที่จัดเก็บในเครื่อง และสถานะการเชื่อมต่อ API
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowNewForm((prev) => !prev)}
          >
            <FolderPlus className="h-4 w-4" />
            สร้างโปรเจกต์ใหม่
          </Button>
          <Link href="/studio">
            <Button>
              <Sparkles className="h-4 w-4" />
              สร้างวิดีโอใหม่
            </Button>
          </Link>
        </div>
      </div>

      {/* Inline New Project Form */}
      {showNewForm && (
        <Card className="border-blue-500/35 bg-slate-900/90">
          <CardHeader>
            <CardTitle>สร้างโปรเจกต์วิดีโอใหม่</CardTitle>
            <CardDescription>
              บันทึกข้อมูลลงฐานข้อมูลในเครื่อง (IndexedDB) ทันทีโดยไม่ต้องเชื่อมต่อคลาวด์
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="project-name"
                    className="text-xs font-medium text-slate-300"
                  >
                    ชื่อโปรเจกต์
                  </label>
                  <input
                    id="project-name"
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="เช่น โฆษณาสินค้าแนวภาพยนตร์ 10 วินาที"
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="project-ratio"
                    className="text-xs font-medium text-slate-300"
                  >
                    อัตราส่วนภาพ
                  </label>
                  <select
                    id="project-ratio"
                    value={aspectRatio}
                    onChange={(e) =>
                      setAspectRatio(e.target.value as AspectRatio)
                    }
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelTh}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="project-desc"
                  className="text-xs font-medium text-slate-300"
                >
                  รายละเอียดเพิ่มเติม
                </label>
                <input
                  id="project-desc"
                  type="text"
                  value={projectDesc}
                  onChange={(e) => setProjectDesc(e.target.value)}
                  placeholder="แนวคิดฉากหรือบันทึกช่วยจำ (ไม่บังคับ)"
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              {errorMessage && (
                <p className="text-xs text-red-400">{errorMessage}</p>
              )}
              <div className="flex items-center gap-2">
                <Button type="submit" disabled={submitting}>
                  <Plus className="h-4 w-4" />
                  บันทึกโปรเจกต์
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setShowNewForm(false);
                    setErrorMessage(null);
                  }}
                >
                  ยกเลิก
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} href={stat.href}>
              <Card className="hover:border-blue-500/40 transition-colors h-full">
                <CardContent className="p-5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-400">
                      {stat.label}
                    </p>
                    <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                      {stat.value}
                    </p>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-slate-800/90 border border-slate-700/80 flex items-center justify-center">
                    <Icon className="h-5 w-5 text-blue-400" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Recent Projects & Recent Generations */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>โปรเจกต์ล่าสุด</CardTitle>
                <CardDescription>
                  จัดเก็บในเครื่องผ่าน IndexedDB (Dexie.js)
                </CardDescription>
              </div>
              <Link href="/library">
                <Button variant="ghost" size="sm">
                  ดูทั้งหมด
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {!recentProjects || recentProjects.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700/90 bg-slate-950/40 p-7 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    ยังไม่มีโปรเจกต์ในเครื่อง — เริ่มต้นด้วยการสร้างโปรเจกต์แรกของคุณ
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowNewForm(true)}
                  >
                    <Plus className="h-4 w-4" />
                    สร้างโปรเจกต์ใหม่
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {recentProjects.map((project) => (
                    <Link
                      key={project.id}
                      href="/library"
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 hover:border-blue-500/40 transition-colors block"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-100 truncate">
                          {project.name}
                        </h4>
                        <Badge variant="secondary">{project.aspectRatio}</Badge>
                      </div>
                      {project.description && (
                        <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">
                          {project.description}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 mt-3 font-mono">
                        {new Date(project.updatedAt).toLocaleString("th-TH")}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>ประวัติการสร้างวิดีโอล่าสุด</CardTitle>
                <CardDescription>
                  แสดงรายการงานสร้างวิดีโอจริงเมื่อเชื่อมต่อผู้ให้บริการในระยะที่ 4
                </CardDescription>
              </div>
              <Link href="/studio">
                <Button variant="ghost" size="sm">
                  ไปที่หน้าสร้างวิดีโอ
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {!recentGenerations || recentGenerations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700/90 bg-slate-950/40 p-7 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    ยังไม่มีประวัติการสร้างวิดีโอ (ระบบไม่สร้างผลลัพธ์จำลองก่อนเชื่อมต่อ API จริง)
                  </p>
                  <Link href="/studio">
                    <Button variant="secondary" size="sm">
                      <Sparkles className="h-4 w-4" />
                      เตรียมพรอมต์ในหน้าสร้างวิดีโอ
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentGenerations.map((gen) => (
                    <div
                      key={gen.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-slate-100 truncate">
                          {gen.promptTh || gen.promptEn}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {gen.resolution} · {gen.aspectRatio} · {gen.durationSeconds} วินาที
                        </p>
                      </div>
                      <Badge variant="secondary">{gen.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Storage Usage + API Status + Quick Links */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-blue-400" />
                การใช้งานพื้นที่ในเครื่อง
              </CardTitle>
              <CardDescription>
                ข้อมูลจากเบราว์เซอร์ (IndexedDB Storage)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {storage.loading ? (
                <p className="text-xs text-slate-400">กำลังตรวจสอบพื้นที่จัดเก็บ...</p>
              ) : storage.supported ? (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      ใช้งานแล้ว {formatBytes(storage.usageBytes)}
                    </span>
                    <span className="text-slate-500">
                      โควต้า {formatBytes(storage.quotaBytes)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all"
                      style={{
                        width: `${Math.max(2, storage.percentUsed)}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    ใช้งานประมาณ {storage.percentUsed.toFixed(2)}% ของพื้นที่เบราว์เซอร์
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-400">
                  เบราว์เซอร์นี้ไม่รองรับการรายงานขนาดพื้นที่อัตโนมัติ (IndexedDB ยังทำงานได้ปกติ)
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-blue-400" />
                สถานะการเชื่อมต่อ API
              </CardTitle>
              <CardDescription>
                คีย์เชื่อมต่อจะเก็บฝั่งเซิร์ฟเวอร์เท่านั้น
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                <div className="flex items-center gap-2 text-sm text-slate-200">
                  <Database className="h-4 w-4 text-emerald-400" />
                  <span>ฐานข้อมูลในเครื่อง</span>
                </div>
                <Badge variant="success">พร้อมใช้งาน</Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                <span className="text-sm text-slate-200">fal.ai</span>
                <Badge variant="warning">ยังไม่เชื่อมต่อ</Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                <span className="text-sm text-slate-200">Google Gemini API</span>
                <Badge variant="warning">ยังไม่เชื่อมต่อ</Badge>
              </div>
              <Link href="/models" className="block pt-1">
                <Button variant="outline" size="sm" className="w-full">
                  ดูรายละเอียดที่ศูนย์รวมโมเดล
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>ทางลัดเครื่องมือ</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5">
              <Link href="/studio">
                <Button variant="secondary" size="sm" className="w-full justify-start">
                  <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                  สร้างวิดีโอ
                </Button>
              </Link>
              <Link href="/motion">
                <Button variant="secondary" size="sm" className="w-full justify-start">
                  <Move3d className="h-3.5 w-3.5 text-blue-400" />
                  ควบคุมกล้อง
                </Button>
              </Link>
              <Link href="/models">
                <Button variant="secondary" size="sm" className="w-full justify-start">
                  <Cpu className="h-3.5 w-3.5 text-blue-400" />
                  ศูนย์โมเดล
                </Button>
              </Link>
              <Link href="/settings">
                <Button variant="secondary" size="sm" className="w-full justify-start">
                  <Settings className="h-3.5 w-3.5 text-blue-400" />
                  ตั้งค่า
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
