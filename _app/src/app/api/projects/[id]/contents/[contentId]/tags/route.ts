import { NextResponse } from "next/server";
import type { ContentGoal, ContentStructureType, ContentTags, ContentTopicType } from "@/lib/domain/types";
import { saveContentTags, getContent } from "@/lib/server/cheat-file-adapter";

const TOPIC_TYPES = new Set<ContentTopicType>(["tutorial", "review", "opinion", "case", "list", "controversy"]);
const STRUCTURE_TYPES = new Set<ContentStructureType>(["result_first", "pain_point", "contrast", "story", "step_by_step"]);
const GOALS = new Set<ContentGoal>(["growth", "conversion", "interaction", "brand", "education"]);

export async function PATCH(
  _request: Request,
  { params }: { params: { contentId: string } }
) {
  try {
    const body = (await _request.json()) as { tags?: ContentTags };
    if (!body.tags) {
      return NextResponse.json({ error: "缺少标签数据。" }, { status: 400 });
    }
    const validationError = validateTags(body.tags);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const content = await getContent(params.contentId);
    if (!content) {
      return NextResponse.json({ error: "没有找到这条内容。" }, { status: 404 });
    }

    await saveContentTags(params.contentId, body.tags);
    return NextResponse.json({ contentId: params.contentId, tags: body.tags });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "标签保存失败。" },
      { status: 500 }
    );
  }
}

function validateTags(tags: ContentTags) {
  if (tags.topicType && !TOPIC_TYPES.has(tags.topicType)) return "主题类型标签无效。";
  if (tags.structureType && !STRUCTURE_TYPES.has(tags.structureType)) return "结构类型标签无效。";
  if (tags.goal && !GOALS.has(tags.goal)) return "内容目标标签无效。";
  return "";
}
