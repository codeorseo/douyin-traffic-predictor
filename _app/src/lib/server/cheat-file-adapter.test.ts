import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ConfirmedPrediction } from "@/lib/domain/types";
import { PATCH as patchContentTags } from "@/app/api/projects/[id]/contents/[contentId]/tags/route";
import {
  buildRetroDraft,
  confirmPrediction,
  confirmRetro,
  ensureProject,
  getContent,
  getLatestPrediction,
  listPredictionVersions,
  listScriptOptions,
  listContents,
  saveContentTags
} from "./cheat-file-adapter";
import { generatePredictionDraft } from "./prediction-engine";

async function makeProjectRoot() {
  return fs.mkdtemp(path.join(os.tmpdir(), "coc-web-ui-"));
}

function confirmedFromScript(scriptText: string): ConfirmedPrediction {
  const draft = generatePredictionDraft(scriptText);
  return {
    ...draft,
    immutableConfirmed: true,
    confirmedAt: "2026-06-11T06:00:00.000Z",
    version: 1,
    predictionPath: ""
  };
}

describe("cheat-file-adapter P0 write guards", () => {
  it("lists existing scripts for the prediction flow selector", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);
    const scriptPath = path.join(rootPath, "scripts", "existing-douyin-script.md");
    await fs.writeFile(scriptPath, "# 已有抖音脚本\n\n前三秒先给结果，再解释为什么。", "utf8");

    const scripts = await listScriptOptions(rootPath);

    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toMatchObject({
      id: "existing-douyin-script",
      title: "已有抖音脚本",
      text: "# 已有抖音脚本\n\n前三秒先给结果，再解释为什么。",
      path: scriptPath
    });
  });

  it("does not create prediction files before confirmPrediction is called", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const script = "# 第一条抖音测试脚本\n\n前三秒直接抛出冲突：为什么你的视频总是没人看？";
    const draft = generatePredictionDraft(script);

    const predictionPath = path.join(rootPath, "predictions", `${draft.contentId}.md`);
    await expect(fs.access(predictionPath)).rejects.toThrow();

    const contents = await listContents(rootPath);
    expect(contents).toEqual([]);
  });

  it("writes a locked prediction once and refuses to overwrite it", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const confirmed = confirmedFromScript(
      "# 抖音领域创作者计划\n\n前三秒讲清楚普通人如何用内容计划拿到第一批反馈。"
    );

    const result = await confirmPrediction(confirmed, rootPath);
    const predictionMarkdown = await fs.readFile(result.predictionPath, "utf8");

    expect(predictionMarkdown).toContain("<!-- coc:prediction");
    expect(predictionMarkdown).toContain("## 复盘");
    expect(predictionMarkdown).toContain("_等待发布后手动复盘。_");
    await expect(confirmPrediction(confirmed, rootPath)).rejects.toThrow("已经存在已锁定预测");
  });

  it("writes retro files without modifying the immutable prediction", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const confirmed = confirmedFromScript(
      "# 抖音复盘保护测试\n\n前三秒给出明确收益，然后用一个真实案例说明内容判断如何复盘。"
    );
    const predictionResult = await confirmPrediction(confirmed, rootPath);
    const beforePrediction = await fs.readFile(predictionResult.predictionPath, "utf8");

    const content = await getContent(predictionResult.contentId, rootPath);
    expect(content).toBeDefined();

    const retroDraft = buildRetroDraft(content!, {
      url: "https://www.douyin.com/video/test",
      likes: 8200,
      saves: 2100,
      comments: 450,
      shares: 890,
      views: 280000,
      topComments: ["这个方法很实用", "终于知道怎么复盘了", "想看下一期"],
      subjectiveNote: "评论区追问较多，后续可以出续集。"
    });

    const retroResult = await confirmRetro(retroDraft, rootPath);
    const afterPrediction = await fs.readFile(predictionResult.predictionPath, "utf8");
    const retroMarkdown = await fs.readFile(retroResult.retroPath, "utf8");

    expect(afterPrediction).toBe(beforePrediction);
    expect(retroMarkdown).toContain("<!-- coc:retro");
    expect(retroMarkdown).toContain("## 偏差结论");

    const updatedContent = await getContent(predictionResult.contentId, rootPath);
    expect(updatedContent?.status).toBe("retro_done");
    expect(updatedContent?.actualLikes).toBe(8200);
  });
});

describe("buildRetroDraft validation（点赞为主指标）", () => {
  it("flags likes greater than views when views provided", () => {
    const draft = buildRetroDraft(
      {
        id: "test-anomaly",
        title: "异常数据测试",
        platform: "douyin",
        contentForm: "short_video",
        status: "predicted",
        predictedBucket: "2w-10w",
        predictedCenter: 25000
      },
      {
        url: "https://www.douyin.com/video/test",
        likes: 5000,
        comments: 100,
        views: 1000,
        topComments: ["评论1", "评论2", "评论3"]
      }
    );
    expect(draft.validationWarnings).toBeDefined();
    expect(draft.validationWarnings!.some((w) => w.field === "likes")).toBe(true);
  });

  it("flags comments greater than likes", () => {
    const draft = buildRetroDraft(
      {
        id: "test-comment-anomaly",
        title: "评论异常测试",
        platform: "douyin",
        contentForm: "short_video",
        status: "predicted",
        predictedBucket: "2w-10w",
        predictedCenter: 25000
      },
      {
        url: "https://www.douyin.com/video/test",
        likes: 50,
        comments: 3000,
        topComments: ["评论1", "评论2", "评论3"]
      }
    );
    expect(draft.validationWarnings!.some((w) => w.field === "comments")).toBe(true);
  });

  it("does NOT flag saves greater than likes (normal for tool content)", () => {
    const draft = buildRetroDraft(
      {
        id: "test-save-ok",
        title: "高收藏工具内容",
        platform: "douyin",
        contentForm: "short_video",
        status: "predicted",
        predictedBucket: "2w-10w",
        predictedCenter: 25000
      },
      {
        url: "https://www.douyin.com/video/test",
        likes: 2000,
        comments: 30,
        saves: 5000,
        topComments: ["评论1", "评论2", "评论3"]
      }
    );
    expect(draft.validationWarnings?.some((w) => w.field === "saves") ?? false).toBe(false);
  });

  it("flags like deviation > 300%", () => {
    const draft = buildRetroDraft(
      {
        id: "test-huge-deviation",
        title: "大偏差测试",
        platform: "douyin",
        contentForm: "short_video",
        status: "predicted",
        predictedBucket: "1k-5k",
        predictedCenter: 1000
      },
      {
        url: "https://www.douyin.com/video/test",
        likes: 5000,
        comments: 300,
        topComments: ["评论1", "评论2", "评论3"]
      }
    );
    expect(draft.validationWarnings!.some((w) => w.field === "likes")).toBe(true);
  });

  it("deduplicates and filters empty top comments", () => {
    const draft = buildRetroDraft(
      {
        id: "test-dedup",
        title: "评论去重测试",
        platform: "douyin",
        contentForm: "short_video",
        status: "predicted",
        predictedBucket: "2w-10w",
        predictedCenter: 25000
      },
      {
        url: "https://www.douyin.com/video/test",
        likes: 5000,
        comments: 50,
        topComments: ["重复评论", "", "   ", "重复评论", "唯一评论"]
      }
    );
    expect(draft.metrics.topComments).toHaveLength(2);
    expect(draft.metrics.topComments).toContain("重复评论");
    expect(draft.metrics.topComments).toContain("唯一评论");
  });

  it("emits each data quality warning only once", () => {
    const draft = buildRetroDraft(
      {
        id: "test-warning-dedupe",
        title: "异常提示去重测试",
        platform: "douyin",
        contentForm: "short_video",
        status: "predicted",
        predictedBucket: "2w-10w",
        predictedCenter: 25000
      },
      {
        url: "https://www.douyin.com/video/test",
        likes: 2000,
        comments: 3000,
        views: 1000,
        topComments: ["评论1", "评论2", "评论3"]
      }
    );

    const fields = draft.validationWarnings?.map((warning) => warning.field) || [];
    expect(fields.filter((field) => field === "likes")).toHaveLength(1);
    expect(fields.filter((field) => field === "comments")).toHaveLength(1);
  });
});

describe("prediction v2 versioning", () => {
  it("keeps v1 unchanged when appending v2", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const confirmed = confirmedFromScript(
      "# v1 脚本\n\n第一版预测内容。"
    );
    const v1Result = await confirmPrediction(confirmed, rootPath);
    const v1Content = await fs.readFile(v1Result.predictionPath, "utf8");

    // Generate a different draft for v2 with same contentId
    const v2draft = confirmedFromScript(
      "# v1 脚本 改稿版\n\n第二版改稿内容，开头更直接。"
    );
    const v2draftWithId = { ...v2draft, contentId: v1Result.contentId };
    const v2Result = await confirmPrediction(v2draftWithId, rootPath, "append_version");

    // v1 file unchanged
    const v1After = await fs.readFile(v1Result.predictionPath, "utf8");
    expect(v1After).toBe(v1Content);

    // v2 file exists
    expect(v2Result.predictionPath).toContain(".v2.md");
    const v2Content = await fs.readFile(v2Result.predictionPath, "utf8");
    expect(v2Content).toContain("<!-- coc:prediction");
    expect(v2Content).toContain("v2");

    // Content pool shows latest version data
    const contents = await listContents(rootPath);
    expect(contents).toHaveLength(1);
    expect(contents[0].predictedBucket).toBe(v2draft.predictedBucket);
    expect(contents[0].predictedCenter).toBe(v2draft.predictedCenter);
  });

  it("still refuses to overwrite v1 with normal confirm", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const confirmed = confirmedFromScript("# 覆盖测试\n\n尝试覆盖已有 v1。");
    await confirmPrediction(confirmed, rootPath);

    // Same draft (same contentId) should fail
    await expect(confirmPrediction(confirmed, rootPath)).rejects.toThrow("已经存在已锁定预测");
  });

  it("lists prediction versions correctly", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const v1 = confirmedFromScript("# 版本测试 v1\n\n第一个版本。");
    const v1Result = await confirmPrediction(v1, rootPath);

    // Use the same contentId for v2
    const v2 = confirmedFromScript("# 版本测试 v1 改稿\n\n第二个版本，内容有变化。");
    // Override contentId to match v1
    const v2withContentId = { ...v2, contentId: v1Result.contentId };
    await confirmPrediction(v2withContentId, rootPath, "append_version");

    const versions = await listPredictionVersions(v1Result.contentId, rootPath);
    expect(versions).toHaveLength(2);
    expect(versions[0].version).toBe(1);
    expect(versions[1].version).toBe(2);

    const latest = await getLatestPrediction(v1Result.contentId, rootPath);
    expect(latest).toBeDefined();
    expect(latest!.version).toBe(2);
  });

  it("refuses to append v2 when v1 does not exist", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const draft = confirmedFromScript("# 没有 v1 的脚本\n\n尝试直接创建 v2。");
    await expect(confirmPrediction(draft, rootPath, "append_version")).rejects.toThrow("没有找到 v1 预测");
  });

  it("appends v2 with different title using baseContentId", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    // v1 with title "原始标题"
    const v1 = confirmedFromScript("# 原始标题\n\n第一版脚本内容。");
    const v1Result = await confirmPrediction(v1, rootPath);

    // Simulate user changing the title when editing v2
    const v2 = confirmedFromScript("# 改过标题 v2\n\n第二版改稿，标题完全不一样。");

    // Use baseContentId to pin to original v1
    await confirmPrediction(v2, rootPath, "append_version", v1Result.contentId);

    // Verify v2 file exists at the original contentId path
    const versions = await listPredictionVersions(v1Result.contentId, rootPath);
    expect(versions).toHaveLength(2);
    expect(versions[0].version).toBe(1);
    expect(versions[1].version).toBe(2);

    // v2 file exists with .v2 suffix
    const v2Path = versions[1].path;
    expect(v2Path).toContain(".v2.md");
    const v2Content = await fs.readFile(v2Path, "utf8");
    expect(v2Content).toContain("改过标题 v2");
  });
});

describe("content tags", () => {
  it("saves and reads content tags from web state", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    // Create a prediction to have a contentId
    const confirmed = confirmedFromScript("# 标签测试脚本\n\n带标签的内容。");
    const result = await confirmPrediction(confirmed, rootPath);

    const tags = {
      topicType: "tutorial" as const,
      structureType: "result_first" as const,
      goal: "growth" as const
    };

    await saveContentTags(result.contentId, tags, rootPath);

    const content = await getContent(result.contentId, rootPath);
    expect(content).toBeDefined();
    expect(content!.contentTags).toEqual(tags);
  });

  it("does not write tags into prediction markdown", async () => {
    const rootPath = await makeProjectRoot();
    await ensureProject(rootPath);

    const confirmed = confirmedFromScript("# 标签隔离测试\n\n标签不应出现在预测文件中。");
    const result = await confirmPrediction(confirmed, rootPath);

    const tags = {
      topicType: "review" as const,
      structureType: "contrast" as const,
      goal: "conversion" as const
    };

    await saveContentTags(result.contentId, tags, rootPath);

    // Read prediction file directly
    const predictionMd = await fs.readFile(result.predictionPath, "utf8");
    expect(predictionMd).not.toContain("review");
    expect(predictionMd).not.toContain("contrast");
    expect(predictionMd).not.toContain("conversion");

    // Tags survive refresh (re-read via listContents)
    const contents = await listContents(rootPath);
    const item = contents.find((c) => c.id === result.contentId);
    expect(item).toBeDefined();
    expect(item!.contentTags).toEqual(tags);
  });

  it("rejects invalid tag enum values at the API boundary", async () => {
    const response = await patchContentTags(
      new Request("http://localhost/api/projects/default/contents/test/tags", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tags: { topicType: "invalid-topic" } })
      }),
      { params: { contentId: "test" } }
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: "主题类型标签无效。"
    });
  });
});
