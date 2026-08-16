import type { DouyinFeatureKey } from "./types";

export const douyinFeatureLabels: Record<
  DouyinFeatureKey,
  { label: string; description: string; direction: "positive" | "risk" }
> = {
  hook_3s: {
    label: "前 3 秒 hook",
    description: "是否能阻止用户立刻划走",
    direction: "positive"
  },
  completion_risk: {
    label: "完播风险",
    description: "中段掉人、信息密度失衡或节奏拖沓的风险",
    direction: "risk"
  },
  comment_trigger: {
    label: "评论触发",
    description: "是否诱发共鸣、争议、玩梗或 @ 朋友",
    direction: "positive"
  },
  share_identity: {
    label: "转发理由",
    description: "是否有安全转发给同事、朋友或目标人群的理由",
    direction: "positive"
  },
  replay_value: {
    label: "复看收藏",
    description: "是否包含金句、教程、清单或复看价值",
    direction: "positive"
  },
  breakout_potential: {
    label: "破圈潜力",
    description: "陌生人是否能低成本理解并扩散",
    direction: "positive"
  }
};

export const douyinFeatureOrder: DouyinFeatureKey[] = [
  "hook_3s",
  "completion_risk",
  "comment_trigger",
  "share_identity",
  "replay_value",
  "breakout_potential"
];
