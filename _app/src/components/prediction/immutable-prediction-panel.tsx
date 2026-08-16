import { Lock } from "lucide-react";

export function ImmutablePredictionPanel({ markdown }: { markdown: string }) {
  return (
    <section className="relative overflow-hidden rounded-lg border-2 border-slate-400 bg-slate-50 p-6">
      <div className="pointer-events-none absolute inset-0 flex rotate-[-12deg] items-center justify-center text-6xl font-black tracking-widest text-slate-300 opacity-20">
        IMMUTABLE
      </div>
      <div className="relative">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Lock className="h-4 w-4" />
          已锁定预测区
        </div>
        <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap rounded-md bg-white/70 p-4 text-sm leading-7 text-slate-800">
          {markdown}
        </pre>
        <p className="mt-4 text-sm text-slate-600">允许复制，不允许在复盘中回写或覆盖。</p>
      </div>
    </section>
  );
}
