import { describe, expect, it } from "vitest";
import { extractCommentBody, parseDouyinNumber, resolveScrapedMetrics } from "./auto-retro";

describe("parseDouyinNumber", () => {
  it("parses plain integers", () => {
    expect(parseDouyinNumber("4180")).toBe(4180);
    expect(parseDouyinNumber("128")).toBe(128);
  });

  it("parses 万 / w suffix", () => {
    expect(parseDouyinNumber("1.6万")).toBe(16000);
    expect(parseDouyinNumber("1.4万")).toBe(14000);
    expect(parseDouyinNumber("2.5w")).toBe(25000);
  });

  it("parses 亿 suffix", () => {
    expect(parseDouyinNumber("1.2亿")).toBe(120_000_000);
  });

  it("strips commas and whitespace", () => {
    expect(parseDouyinNumber("12,814")).toBe(12814);
    expect(parseDouyinNumber(" 999 ")).toBe(999);
  });

  it("returns 0 for unparseable input", () => {
    expect(parseDouyinNumber("")).toBe(0);
    expect(parseDouyinNumber("赞")).toBe(0);
  });
});

describe("resolveScrapedMetrics", () => {
  it("prefers labeled values over the positional bar", () => {
    const result = resolveScrapedMetrics({
      labeled: { likes: "10万", comments: "500", saves: "2万", shares: "800" },
      barNumbers: ["1", "2", "3", "4"]
    });
    expect(result).toEqual({ likes: 100_000, comments: 500, saves: 20_000, shares: 800 });
  });

  it("falls back to positional bar order (likes → comments → saves → shares)", () => {
    // Real interaction bar from video 7643776365501730074:
    // 1.6万 likes / 128 comments / 1.4万 saves / 4180 shares
    const result = resolveScrapedMetrics({
      labeled: {},
      barNumbers: ["1.6万", "128", "1.4万", "4180"]
    });
    expect(result).toEqual({ likes: 16000, comments: 128, saves: 14000, shares: 4180 });
  });

  it("regression: separated tokens never merge adjacent numbers", () => {
    // The old textContent path merged "128" + "1.4万" into "1281.4万",
    // yielding ~12.8M comments. innerText keeps them on separate lines so the
    // bar arrives already split — comments must stay at 128.
    const result = resolveScrapedMetrics({
      labeled: {},
      barNumbers: ["1.6万", "128", "1.4万", "4180"]
    });
    expect(result.comments).toBe(128);
    expect(result.comments).not.toBe(12_814_000);
  });

  it("mixes labeled and positional fallback for missing fields", () => {
    // likes resolved via label; the rest filled positionally from a clean bar.
    const result = resolveScrapedMetrics({
      labeled: { likes: "16000" },
      barNumbers: ["1.6万", "128", "1.4万", "4180"]
    });
    expect(result.likes).toBe(16000); // labeled wins
    expect(result.comments).toBe(128); // positional fill
    expect(result.saves).toBe(14000);
    expect(result.shares).toBe(4180);
  });

  it("ignores zero-valued bar entries", () => {
    const result = resolveScrapedMetrics({
      labeled: {},
      barNumbers: ["0", "1.6万", "128"]
    });
    // leading 0 filtered out, so the remaining numbers shift into order
    expect(result.likes).toBe(16000);
    expect(result.comments).toBe(128);
  });
});

describe("extractCommentBody", () => {
  it("strips nickname, ellipsis decoration, time/region and action bar", () => {
    expect(
      extractCommentBody(
        "Joseph Joestar.\n...\n@豆包 你真的要收费了吗\n11小时前·江苏\n\n0\n\n分享\n回复"
      )
    ).toBe("@豆包 你真的要收费了吗");
  });

  it("joins multi-line body and removes 作者赞过 tag", () => {
    expect(
      extractCommentBody(
        "豆蔻\n...\n课代表来了\n1.某AI工具\n2.chetexcel\n3.notebook lm\n作者赞过\n4天前·重庆\n\n31\n\n分享\n回复"
      )
    ).toBe("课代表来了 1.某AI工具 2.chetexcel 3.notebook lm");
  });

  it("handles nickname rendered as truncation ellipsis", () => {
    // When CSS truncates the nickname entirely, line 1 itself is "..."
    expect(
      extractCommentBody("...\n他会收费我不会卸载吗\n20小时前·江苏\n\n12\n\n分享\n回复")
    ).toBe("他会收费我不会卸载吗");
  });

  it("returns null when the time boundary is missing (not a comment item)", () => {
    expect(extractCommentBody("全部评论\n请先登录后发表评论")).toBeNull();
  });

  it("returns null when only nickname is present", () => {
    expect(extractCommentBody("用户名\n5分钟前·北京\n\n0\n\n分享\n回复")).toBeNull();
  });
});
