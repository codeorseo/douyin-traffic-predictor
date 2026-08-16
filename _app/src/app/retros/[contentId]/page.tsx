import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ManualRetroForm } from "@/components/retro/manual-retro-form";
import { RetroReadonlyView } from "@/components/retro/retro-readonly-view";
import { getContent, getRetro } from "@/lib/server/cheat-file-adapter";

export default async function RetroPage({ params }: { params: { contentId: string } }) {
  const content = await getContent(params.contentId);
  if (!content) notFound();
  const retro = await getRetro(params.contentId);
  return (
    <div className="space-y-6">
      <Link href={`/predictions/${content.id}`} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-ink">
        <ArrowLeft className="h-4 w-4" />
        预测详情
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">复盘</h1>
        <p className="mt-2 text-sm text-slate-600">
          {content.title} · 预测 {content.predictedBucket || "-"} · 中枢 {content.predictedCenter || "-"}
        </p>
      </div>
      {retro ? <RetroReadonlyView retro={retro} /> : <ManualRetroForm content={content} />}
    </div>
  );
}
