import { NextResponse } from "next/server";
import { ensureProject, getProject } from "@/lib/server/cheat-file-adapter";

export async function POST() {
  try {
    const project = await getProject();
    await ensureProject(project.rootPath);
    const updated = await getProject(project.rootPath);
    return NextResponse.json({ project: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "项目初始化失败，请检查磁盘空间或文件权限。" },
      { status: 500 }
    );
  }
}
