import { NextResponse } from "next/server";
import { ensureProject, getProject, listScriptOptions } from "@/lib/server/cheat-file-adapter";

export async function GET() {
  const project = await getProject();
  const needsInit = project.checks.some((check) => !check.ok);
  if (needsInit) await ensureProject(project.rootPath);
  const scripts = await listScriptOptions(project.rootPath);
  return NextResponse.json({ scripts });
}
