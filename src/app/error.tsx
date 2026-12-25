"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { logAndFormatError } from "@/lib/errors/studio-error";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    logAndFormatError(
      "AppErrorBoundary",
      error,
      "เกิดข้อผิดพลาดที่ไม่คาดคิดในระบบ กรุณาลองโหลดหน้านี้อีกครั้ง"
    );
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full border-red-500/30 bg-red-950/15">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center">
            <AlertTriangle className="h-6 w-6 text-red-400" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-white">
              เกิดข้อผิดพลาดในการแสดงผล
            </h2>
            <p className="text-sm text-slate-300">
              ระบบพบข้อผิดพลาดชั่วคราว รายละเอียดทางเทคนิคถูกบันทึกไว้ในบันทึกนักพัฒนาแล้ว
            </p>
          </div>
          <Button type="button" onClick={reset} variant="secondary">
            <RotateCcw className="h-4 w-4" />
            ลองใหม่อีกครั้ง
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
