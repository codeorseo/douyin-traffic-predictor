import { TableSkeleton, MetricSkeleton } from "@/components/ui/skeleton";

export default function ContentsLoading() {
  return (
    <div className="space-y-6">
      <div>
        <div className="h-7 w-24 rounded shimmer animate-shimmer" />
        <div className="mt-2 h-4 w-72 rounded shimmer animate-shimmer" />
      </div>
      <MetricSkeleton />
      <TableSkeleton />
    </div>
  );
}
