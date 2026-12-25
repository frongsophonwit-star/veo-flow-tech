"use client";

import * as React from "react";
import {
  Check,
  CopyPlus,
  Edit3,
  FolderPlus,
  Layers,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { ProjectRecord, SceneRecord } from "@/types/studio";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface ProjectSceneBarProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord | null;
  scenes: SceneRecord[];
  activeScene: SceneRecord | null;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string) => Promise<void>;
  onRenameProject: (projectId: string, name: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onSelectScene: (sceneId: string) => void;
  onCreateScene: () => Promise<void>;
  onRenameScene: (sceneId: string, title: string) => Promise<void>;
  onDuplicateScene: (sceneId: string) => Promise<void>;
  onDeleteScene: (sceneId: string) => Promise<void>;
}

export function ProjectSceneBar({
  projects,
  activeProject,
  scenes,
  activeScene,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onSelectScene,
  onCreateScene,
  onRenameScene,
  onDuplicateScene,
  onDeleteScene,
}: ProjectSceneBarProps) {
  const [creatingProject, setCreatingProject] = React.useState(false);
  const [newProjectName, setNewProjectName] = React.useState("");

  const [renamingProject, setRenamingProject] = React.useState(false);
  const [projectNameDraft, setProjectNameDraft] = React.useState("");
  const [confirmDeleteProject, setConfirmDeleteProject] = React.useState(false);

  const [renamingScene, setRenamingScene] = React.useState(false);
  const [sceneTitleDraft, setSceneTitleDraft] = React.useState("");
  const [confirmDeleteScene, setConfirmDeleteScene] = React.useState(false);

  const submitNewProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    await onCreateProject(newProjectName.trim());
    setNewProjectName("");
    setCreatingProject(false);
  };

  const submitRenameProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !projectNameDraft.trim()) return;
    await onRenameProject(activeProject.id, projectNameDraft.trim());
    setRenamingProject(false);
  };

  const submitRenameScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeScene || !sceneTitleDraft.trim()) return;
    await onRenameScene(activeScene.id, sceneTitleDraft.trim());
    setRenamingScene(false);
  };

  return (
    <Card className="border-slate-800/90 bg-slate-900/80">
      <CardContent className="p-4 space-y-4">
        {/* Project Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="text-xs font-semibold text-slate-400 shrink-0">
              โปรเจกต์ปัจจุบัน:
            </span>
            {renamingProject && activeProject ? (
              <form
                onSubmit={submitRenameProject}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={projectNameDraft}
                  onChange={(e) => setProjectNameDraft(e.target.value)}
                  aria-label="แก้ไขชื่อโปรเจกต์"
                  className="h-8 rounded-lg border border-blue-500 bg-slate-950 px-2.5 text-sm text-slate-100 focus:outline-none"
                />
                <Button type="submit" size="sm" className="h-8">
                  <Check className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8"
                  onClick={() => setRenamingProject(false)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </form>
            ) : (
              <select
                aria-label="เลือกโปรเจกต์"
                value={activeProject?.id ?? ""}
                onChange={(e) => {
                  setConfirmDeleteProject(false);
                  onSelectProject(e.target.value);
                }}
                className="h-9 min-w-[200px] max-w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {projects.length === 0 ? (
                  <option value="">ยังไม่มีโปรเจกต์</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.aspectRatio})
                    </option>
                  ))
                )}
              </select>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setCreatingProject((v) => !v)}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                สร้างโปรเจกต์
              </Button>
              {activeProject && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setProjectNameDraft(activeProject.name);
                      setRenamingProject(true);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    เปลี่ยนชื่อ
                  </Button>
                  {confirmDeleteProject ? (
                    <>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={async () => {
                          await onDeleteProject(activeProject.id);
                          setConfirmDeleteProject(false);
                        }}
                      >
                        ยืนยันลบโปรเจกต์
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteProject(false)}
                      >
                        ยกเลิก
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDeleteProject(true)}
                      className="text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบ
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {activeProject && (
            <Badge variant="secondary" className="w-fit">
              บันทึกอัตโนมัติในเครื่อง (IndexedDB)
            </Badge>
          )}
        </div>

        {/* Inline New Project Form */}
        {creatingProject && (
          <form
            onSubmit={submitNewProject}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-500/30 bg-slate-950/70 p-3"
          >
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="ระบุชื่อโปรเจกต์ใหม่..."
              className="flex-1 min-w-[200px] h-9 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" />
              บันทึกโปรเจกต์
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCreatingProject(false)}
            >
              ยกเลิก
            </Button>
          </form>
        )}

        {/* Scene Tabs Row */}
        {activeProject && (
          <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 mr-1">
                <Layers className="h-3.5 w-3.5 text-blue-400" />
                ฉาก ({scenes.length}):
              </span>
              {scenes.map((scene) => {
                const isSelected = activeScene?.id === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteScene(false);
                      setRenamingScene(false);
                      onSelectScene(scene.id);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "border-blue-500/60 bg-blue-600/20 text-blue-200"
                        : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {scene.title}
                  </button>
                );
              })}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={onCreateScene}
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มฉาก
              </Button>
            </div>

            {activeScene && (
              <div className="flex flex-wrap items-center gap-1.5">
                {renamingScene ? (
                  <form
                    onSubmit={submitRenameScene}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={sceneTitleDraft}
                      onChange={(e) => setSceneTitleDraft(e.target.value)}
                      aria-label="แก้ไขชื่อฉาก"
                      className="h-7 w-40 rounded-md border border-blue-500 bg-slate-950 px-2 text-xs text-slate-100 focus:outline-none"
                    />
                    <Button type="submit" size="sm" className="h-7 px-2">
                      <Check className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => setRenamingScene(false)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </form>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setSceneTitleDraft(activeScene.title);
                      setRenamingScene(true);
                    }}
                  >
                    <Edit3 className="h-3 w-3" />
                    แก้ไขชื่อฉาก
                  </Button>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => onDuplicateScene(activeScene.id)}
                >
                  <CopyPlus className="h-3 w-3" />
                  ทำสำเนาฉาก
                </Button>

                {scenes.length > 1 &&
                  (confirmDeleteScene ? (
                    <>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={async () => {
                          await onDeleteScene(activeScene.id);
                          setConfirmDeleteScene(false);
                        }}
                      >
                        ยืนยันลบฉาก
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setConfirmDeleteScene(false)}
                      >
                        ยกเลิก
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-slate-400 hover:text-red-400"
                      onClick={() => setConfirmDeleteScene(true)}
                    >
                      <Trash2 className="h-3 w-3" />
                      ลบฉาก
                    </Button>
                  ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
