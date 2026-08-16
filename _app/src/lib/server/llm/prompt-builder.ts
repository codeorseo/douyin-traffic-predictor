/**
 * Build system + user prompts for LLM-based script analysis.
 *
 */
export function buildAnalysisPrompt(
  scriptText: string,
  context?: {
    hotTopics?: string[];
    accountHistory?: string;
    contentCategory?: string;
  }
): { system: string; user: string } {
  const system = `你是专业的抖音短视频传播评估专家，精通工具/效率赛道的内容评估。

## 抖音平台基础认知
- 流量分配由完播率、互动率（点赞/评论/转发/收藏）、转粉率、观看时长等多指标综合决定
- 内容开头几秒决定用户去留；标题与口播关键词会影响搜索排名
- 优质内容往往具备：明确的钩子、清晰的叙事结构、可感知的用户价值

## 评估维度

请从以下 4 个维度对脚本给出 1-10 的评分：

1. **情感弧线张力** (emotional_arc)
   - 脚本的情感起伏和情绪密度
   - 是否能引发观众的焦虑、好奇、共鸣或「秘密感」？
   - 1-3分：平淡叙述，无情感波动
   - 4-6分：有一定情感元素但缺乏高潮
   - 7-10分：明确的情感弧线，运用情绪语言制造认知冲突

2. **话题热度与时效性** (topic_relevance)
   - 主题是否切入当下热点？是否具备季节性（年终/开工/期末）？是否踩中「打工人/职场」等永恒话题？
   - 1-3分：与任何热点无关
   - 4-6分：间接关联热点或季节性话题
   - 7-10分：直接切入热点，时机精准

3. **目标受众匹配** (audience_match)
   - 结合 5A 模型判断：目标受众在抖音的活跃度、规模、以及处于哪个消费阶段
   - 工具/效率类主要受众：打工人(25-35)、大学生(18-24)、职场白领
   - 1-3分：极小众，抖音非主力用户群
   - 4-6分：有一定受众基础，但不够大众化
   - 7-10分：直接命中抖音主力人群（打工人/学生），痛点共鸣强

4. **内容原创性** (content_originality)
   - 相比同类工具推荐内容的差异化：是否用了新的表达方式？是否提供了独特视角或组合？
   - 1-3分：纯套模板，与其他同类内容无区别
   - 4-6分：有一定独特视角
   - 7-10分：全新角度、跨界融合、或独特的内容组织方式

## 输出格式（严格 JSON）
{
  "emotional_arc": { "score": number, "rationale": "一句话理由（≤50字）", "evidence": ["引用脚本原文1-2句"] },
  "topic_relevance": { "score": number, "rationale": "一句话理由（≤50字）", "evidence": ["引用脚本原文1-2句"] },
  "audience_match": { "score": number, "rationale": "一句话理由（≤50字）", "evidence": ["引用脚本原文1-2句"] },
  "content_originality": { "score": number, "rationale": "一句话理由（≤50字）", "evidence": ["引用脚本原文1-2句"] }
}

注意：
- score 必须是 1-10 的整数
- rationale 用中文，不超过50个字
- evidence 必须引用脚本原文，每条不超过30个字
- 只输出 json 格式，不要任何其他文字（必须是合法 JSON）`;

  const user = buildUserPrompt(scriptText, context);
  return { system, user };
}

function buildUserPrompt(
  scriptText: string,
  context?: {
    hotTopics?: string[];
    accountHistory?: string;
    contentCategory?: string;
  }
): string {
  const parts: string[] = ["请分析以下抖音短视频脚本：\n", "## 脚本内容", scriptText];

  if (context?.hotTopics && context.hotTopics.length > 0) {
    parts.push(`\n## 当前热点话题参考\n${context.hotTopics.map((t) => `- ${t}`).join("\n")}`);
  }
  if (context?.contentCategory) {
    parts.push(`\n## 内容分类推断\n${context.contentCategory}`);
  }
  if (context?.accountHistory) {
    parts.push(`\n## 账号近期表现\n${context.accountHistory}`);
  }

  return parts.join("\n");
}
