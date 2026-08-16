import { cn } from "@/lib/utils/cn";

const sizes = {
  sm: "h-3.5 w-3.5 border-[1.5px]",
  md: "h-5 w-5 border-2",
  lg: "h-8 w-8 border-[3px]"
} as const;

export function Spinner({
  size = "md",
  className
}: {
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <>
      <span
        role="status"
        aria-label="加载中"
        className={cn(
          "inline-block animate-spin rounded-full border-current border-t-transparent",
          sizes[size],
          className
        )}
      />
      <span className="sr-only">加载中...</span>
    </>
  );
}
