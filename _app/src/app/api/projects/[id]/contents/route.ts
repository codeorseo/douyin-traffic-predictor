import { NextResponse } from "next/server";
import { ensureProject, getProject, listContents } from "@/lib/server/cheat-file-adapter";

export async function GET() {
  const project = await getProject();
  const needsInit = project.checks.some((check) => !check.ok);
  if (needsInit) await ensureProject(project.rootPath);
  const contents = await listContents(project.rootPath);
  return NextResponse.json({ project: await getProject(project.rootPath), contents });
}
