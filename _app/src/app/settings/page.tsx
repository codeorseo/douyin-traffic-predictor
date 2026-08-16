import { Info } from "lucide-react";
import { getProject } from "@/lib/server/cheat-file-adapter";
import { LlmConfigForm } from "@/components/settings/llm-config-form";

export default async function SettingsPage() {
  const project = await getProject();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">设置</h1>
        <p className="mt-2 text-sm text-slate-600">调整工具行为，让它更适合你的工作方式。</p>
      </div>

      {/* AI 辅助预测 */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-700">AI 辅助预测</h2>
        <p className="mt-1 text-xs text-slate-500">
          连接 AI 后，预测会更精准（包含话题热度、受众匹配等分析）。不连接也能正常使用基础预测。
        </p>
        <div className="mt-5">
          <LlmConfigForm />
        </div>
      </section>

      {/* 复盘设置 */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-700">复盘规则</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="rounded-md bg-paper p-4">
            <div className="text-xs text-slate-500">复盘窗口</div>
            <div className="mt-1 font-semibold">
              发布后 3 天
              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-normal text-amber-700">
                固定
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              留 3 天让算法跑完流量池，数据才有参考价值。
            </div>
          </div>
          <div className="rounded-md bg-paper p-4">
            <div className="text-xs text-slate-500">对比方式</div>
            <div className="mt-1 font-semibold">预测区间命中 + 中枢偏差</div>
            <div className="mt-1 text-xs text-slate-500">
              不光看区间对不对，还看中心值差了多少。
            </div>
          </div>
          <div className="rounded-md bg-paper p-4">
            <div className="text-xs text-slate-500">观察沉淀</div>
            <div className="mt-1 font-semibold">自动生成 + 人工确认</div>
            <div className="mt-1 text-xs text-slate-500">
              每次复盘自动提炼规律，持续提升判断力。
            </div>
          </div>
        </div>
      </section>

      {/* 关于 */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Info className="h-4 w-4" />
          关于
        </h2>
        <div className="mt-4 space-y-3 text-sm text-slate-600">
          <div className="flex items-baseline gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500">数据位置</span>
            <span className="font-mono text-xs">{project.rootPath}</span>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500">当前平台</span>
            <span>抖音 · 短视频</span>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500">预测引擎</span>
            <span>16 因子多维度评分（启发式 + AI + 历史 + 知识）</span>
          </div>
        </div>
        <p className="mt-4 text-xs text-slate-400">
          所有数据存储在本地，不会上传到任何服务器。不依赖外部数据库，备份只需要复制文件夹。
        </p>
      </section>
    </div>
  );
}
