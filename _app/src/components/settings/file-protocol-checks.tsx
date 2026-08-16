"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, FolderSync } from "lucide-react";
import type { Project } from "@/lib/domain/types";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

export function FileProtocolChecks({ project: initial }: { project: Project }) {
  const router = useRouter();
  const toast = useToast();
  const [project, setProject] = useState<Project>(initial);
  const [pending, startTransition] = useTransition();

  const missingCount = project.checks.filter((c) => !c.ok).length;

  async function handleInit() {
    startTransition(async () => {
      try {
        const res = await fetch("/api/projects/default/init", { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "初始化失败，请稍后重试。");
          return;
        }
        setProject(data.project);
        toast.success("项目目录已初始化完成。");
        router.refresh();
      } catch {
        toast.error("网络请求失败，请检查本地服务是否正常运行。");
      }
    });
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold">文件协议校验</h2>
          <p className="mt-1 text-sm text-slate-500">
            检查项目目录结构是否完整
            {missingCount > 0 && (
              <span className="ml-1 text-clay">
                — 缺少 {missingCount} 项
              </span>
            )}
          </p>
        </div>
        {missingCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            loading={pending}
            onClick={handleInit}
          >
            <FolderSync className="-ml-1 mr-1.5 h-4 w-4" />
            一键初始化
          </Button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {project.checks.map((check) => (
          <div
            key={check.path}
            className="flex items-center justify-between gap-4 rounded-md bg-paper p-3 text-sm"
          >
            <div>
              <div className="font-medium">{check.label}</div>
              <div className="text-slate-500">{check.path}</div>
            </div>
            {pending ? (
              <Spinner className="h-5 w-5" />
            ) : check.ok ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <CircleAlert className="h-5 w-5 text-clay" />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
