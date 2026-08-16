import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type FormFieldProps = {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
};

export function FormField({
  label,
  error,
  hint,
  required,
  children,
  className
}: FormFieldProps) {
  return (
    <label className={cn("block", className)}>
      <span className="text-sm font-medium text-ink">
        {label}
        {required ? <span className="ml-0.5 text-danger">*</span> : null}
      </span>
      <div className="mt-2">{children}</div>
      {error ? (
        <span className="mt-1.5 flex items-center gap-1 text-xs text-danger">
          <AlertCircle className="h-3 w-3" />
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}
