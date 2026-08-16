import { shortHash } from "./hash";

const reserved = new Set(["con", "aux", "nul", "prn"]);

export function slugifyTitle(title: string, seed = title) {
  const ascii = title
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const slug = ascii && !reserved.has(ascii) ? ascii : `content-${shortHash(seed)}`;
  return slug.slice(0, 70);
}

export function titleFromMarkdown(text: string, fallback: string) {
  const heading = text.match(/^#\s+(.+)$/m)?.[1]?.trim();
  if (heading) return heading;
  const line = text
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find(Boolean);
  return line ? line.slice(0, 80) : fallback;
}
