"use client";

import { useState } from "react";
import { ArrowRight, FileText, BarChart3, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    icon: FileText,
    title: "粘贴脚本",
    desc: "把你要发的抖音脚本贴进来，工具会自动分析内容质量",
    detail: "支持直接粘贴文案、标题、口播稿等任何形式的内容"
  },
  {
    icon: BarChart3,
    title: "查看预测",
    desc: "AI 告诉你预估点赞区间和改稿建议",
    detail: "基于 16 个维度打分，给出预测点赞区间和优化方向"
  },
  {
    icon: RotateCcw,
    title: "发布后复盘",
    desc: "回来填实际数据，越复盘判断越准",
    detail: "系统会记录每次预测与实际对比，帮你提升内容判断力"
  }
] as const;

export function OnboardingGuide() {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <div className="flex min-h-80 flex-col items-center justify-center px-8 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-moss/10">
        <span className="text-2xl">👋</span>
      </div>
      <h2 className="mt-5 text-xl font-semibold text-ink">欢迎使用内容预判工作台</h2>
      <p className="mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
        帮你预判抖音内容表现，发布后复盘对比，越用判断越准。
      </p>

      <div className="mt-8 flex items-center gap-2">
        {STEPS.map((_, i) => (
          <button
            key={i}
            onClick={() => setActiveStep(i)}
            className={`h-2 rounded-full transition-all ${
              i === activeStep ? "w-6 bg-tide" : "w-2 bg-slate-300"
            }`}
          />
        ))}
      </div>

      <div className="mt-6 w-full max-w-sm">
        <StepDetailCard
          step={activeStep + 1}
          icon={STEPS[activeStep].icon}
          title={STEPS[activeStep].title}
          desc={STEPS[activeStep].desc}
          detail={STEPS[activeStep].detail}
        />
      </div>

      <div className="mt-6 flex items-center gap-3">
        {activeStep < STEPS.length - 1 ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
              disabled={activeStep === 0}
            >
              上一步
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setActiveStep((s) => Math.min(STEPS.length - 1, s + 1))}
            >
              下一步
              <ArrowRight className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <Link href="/contents?newPrediction=new">
            <Button variant="primary" className="h-11 px-5 text-base">
              开始预测第一条内容
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        )}
      </div>

      <p className="mt-4 text-xs text-slate-500">
        5 分钟搞定 · 全程无命令行
      </p>
    </div>
  );
}

function StepDetailCard({
  step,
  icon: Icon,
  title,
  desc,
  detail
}: {
  step: number;
  icon: React.ElementType;
  title: string;
  desc: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tide text-white">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">第 {step} 步</div>
          <div className="text-base font-semibold text-ink">{title}</div>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-700 leading-relaxed">{desc}</p>
      <p className="mt-2 text-xs text-slate-500 leading-relaxed">{detail}</p>
    </div>
  );
}
