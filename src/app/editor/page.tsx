"use client";

import * as React from "react";
import { EditorView } from "@/features/editor/editor-view";

export default function EditorPage() {
  return (
    <React.Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-400">
          กำลังโหลดห้องตัดต่อวิดีโอ...
        </div>
      }
    >
      <EditorView />
    </React.Suspense>
  );
}
