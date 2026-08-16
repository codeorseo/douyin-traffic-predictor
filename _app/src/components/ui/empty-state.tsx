import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
};

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center p-8 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
        <Icon className="h-10 w-10 text-slate-400" />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-2 max-w-sm text-sm text-slate-600 leading-relaxed">{description}</p>
      {action ? (
        action.href ? (
          <Link href={action.href} className="mt-5">
            <Button variant="primary" size="sm">
              {action.label}
            </Button>
          </Link>
        ) : (
          <Button variant="primary" size="sm" className="mt-5" onClick={action.onClick}>
            {action.label}
          </Button>
        )
      ) : null}
    </div>
  );
}
