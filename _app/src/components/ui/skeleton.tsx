import { cn } from "@/lib/utils/cn";

function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      className={cn("rounded shimmer animate-shimmer", className)}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      {/* Filter bar */}
      <div className="flex gap-2 border-b border-slate-200 p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-8 w-16" />
        ))}
      </div>
      {/* Rows */}
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-4">
            <div className="flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-48" />
              <SkeletonBlock className="h-3 w-32" />
            </div>
            <SkeletonBlock className="h-6 w-16" />
            <SkeletonBlock className="h-4 w-20" />
            <SkeletonBlock className="h-5 w-14" />
            <SkeletonBlock className="h-4 w-12" />
            <SkeletonBlock className="h-8 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <SkeletonBlock className="h-5 w-24" />
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <SkeletonBlock className="h-7 w-2/3" />
        <div className="mt-3 flex gap-3">
          <SkeletonBlock className="h-5 w-24" />
          <SkeletonBlock className="h-5 w-20" />
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-md bg-paper p-4">
              <SkeletonBlock className="h-3 w-16" />
              <SkeletonBlock className="mt-2 h-6 w-24" />
            </div>
          ))}
        </div>
      </div>
      {/* Content blocks */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <SkeletonBlock className="h-5 w-32" />
        <div className="mt-4 space-y-3">
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-5/6" />
          <SkeletonBlock className="h-4 w-4/6" />
        </div>
      </div>
    </div>
  );
}

export function MetricSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="rounded-lg border border-slate-200 bg-white p-4">
          <SkeletonBlock className="h-3 w-16" />
          <SkeletonBlock className="mt-3 h-7 w-20" />
          <SkeletonBlock className="mt-2 h-3 w-24" />
        </div>
      ))}
    </div>
  );
}
