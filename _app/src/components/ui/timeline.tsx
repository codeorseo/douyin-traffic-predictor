import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { Check } from "lucide-react";

export type TimelineStageStatus = "done" | "current" | "pending";

export type TimelineStage = {
  id: string;
  label: string;
  status: TimelineStageStatus;
  timestamp?: string;
  action?: {
    label: string;
    href: string;
  };
};

export function Timeline({ stages }: { stages: TimelineStage[] }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">状态时间线</h2>
      <div className="mt-6 overflow-x-auto">
        <div className="flex min-w-[500px] items-start">
          {stages.map((stage, index) => (
            <div key={stage.id} className="flex flex-1 flex-col items-center">
              {/* Dot + Connector row */}
              <div className="flex w-full items-center">
                {/* Left connector */}
                {index > 0 ? (
                  <div
                    className={`h-px flex-1 ${
                      stages[index - 1].status === "done"
                        ? "bg-success"
                        : "bg-slate-300"
                    }`}
                  />
                ) : (
                  <div className="flex-1" />
                )}

                {/* Dot */}
                <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                  {stage.status === "done" ? (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-success text-white">
                      <Check className="h-4 w-4" />
                    </div>
                  ) : stage.status === "current" ? (
                    <div className="relative flex h-8 w-8 items-center justify-center">
                      <div className="absolute h-8 w-8 animate-pulse-dot rounded-full bg-info/30" />
                      <div className="relative h-3.5 w-3.5 rounded-full bg-info" />
                    </div>
                  ) : (
                    <div className="h-3.5 w-3.5 rounded-full border-2 border-slate-300" />
                  )}
                </div>

                {/* Right connector */}
                {index < stages.length - 1 ? (
                  <div
                    className={`h-px flex-1 ${
                      stage.status === "done"
                        ? "bg-success"
                        : "bg-slate-300"
                    }`}
                  />
                ) : (
                  <div className="flex-1" />
                )}
              </div>

              {/* Label + timestamp + action */}
              <div className="mt-3 flex flex-col items-center text-center">
                <span
                  className={cn(
                    "text-sm font-medium",
                    stage.status === "done"
                      ? "text-success"
                      : stage.status === "current"
                        ? "text-info"
                        : "text-slate-500"
                  )}
                >
                  {stage.label}
                </span>
                {stage.timestamp ? (
                  <span className="mt-1 text-xs text-slate-500">{stage.timestamp}</span>
                ) : null}
                {stage.action ? (
                  <Link
                    href={stage.action.href}
                    className="mt-2 inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-ink hover:bg-slate-50 transition"
                  >
                    {stage.action.label}
                  </Link>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
