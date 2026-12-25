"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Info, type LucideIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";

interface PhaseModulePageProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  notice: string;
  targetPhaseLabel: string;
  capabilities: string[];
  secondaryAction?: {
    href: string;
    label: string;
  };
}

export function PhaseModulePage({
  icon: Icon,
  title,
  subtitle,
  notice,
  targetPhaseLabel,
  capabilities,
  secondaryAction,
}: PhaseModulePageProps) {
  const { t } = useLanguage();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {title}
              </h1>
              <Badge variant="default">{targetPhaseLabel}</Badge>
            </div>
            <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {secondaryAction && (
            <Link href={secondaryAction.href}>
              <Button variant="secondary" size="sm">
                {secondaryAction.label}
              </Button>
            </Link>
          )}
          <Link href="/">
            <Button variant="outline" size="sm">
              {t.nav.dashboard}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      <Card className="border-blue-500/25 bg-blue-950/15">
        <CardContent className="p-4 flex items-start gap-3">
          <Info className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
          <p className="text-sm text-slate-200 leading-relaxed">{notice}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ขอบเขตความสามารถในโมดูลนี้</CardTitle>
          <CardDescription>
            ออกแบบตามสถาปัตยกรรมทำงานในเครื่องร่วมกับคลาวด์ โดยไม่สร้างผลลัพธ์จำลอง
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {capabilities.map((cap, idx) => (
              <li
                key={idx}
                className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/50 px-3.5 py-2.5 text-sm text-slate-300"
              >
                <CheckCircle2 className="h-4 w-4 text-blue-400 shrink-0" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
