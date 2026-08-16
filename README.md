# Cheat on Content — 抖音内容预测与复盘工作台

发视频之前先预判，发完后复盘真实数据，让工具学会你的账号规律，下次预判更准。这是一个帮你把"内容判断力"练出来的本地工作台。

> 它不是"猜播放量神器"，而是一套**预测 → 发布 → 复盘 → 校准**的内容评估闭环。

## 核心流程

```text
新建内容 → 生成预测草稿 → 确认锁定 → 登记发布 → 手动/自动复盘 → 查看偏差 → 沉淀观察规则
```

- **预测**：对脚本做多因素评分（钩子、结构、执行力、平台适配、知识因子等），输出播放量分桶概率分布 + 锚点
- **锁定**：预测结果不可变（immutable），防止事后修改美化
- **复盘**：发布 T+N 天后回填真实数据（点赞/收藏/评论/转发），支持手动录入或 Playwright 自动抓取
- **校准**：对比预测 vs 实绩，量化偏差，沉淀成观察规则，让模型越用越准

## 特性

- **多因子融合评分引擎**：启发式因子 + 历史锚点因子 + 知识因子 + LLM 因子，融合出复合分
- **平台适配评估**：抖音专项评估（时长/钩子/违禁词/收藏引导）
- **不可变预测**：锁定后不可篡改，复盘对比可追溯
- **自动复盘**：可选 Playwright 爬取抖音公开数据（点赞/评论），无需手动抄数
- **LLM 可插拔**：OpenAI 兼容 API（支持 DeepSeek / 豆包 / 通义等任意 OpenAI 兼容端点）
- **本地优先**：纯文件系统存储（markdown + JSON），无数据库依赖，数据全在你机器上
- **零配置启动**：便携 Node 运行时自动下载，双击即用（macOS）

## 技术栈

Next.js 14 (App Router) · TypeScript · TailwindCSS · Vitest · Playwright（可选）

## 快速开始

```bash
npm install
npm run dev
# 打开 http://127.0.0.1:3000
```

首次启动会自动创建示例数据目录；也可用环境变量指定数据项目位置：

```bash
CHEAT_ON_CONTENT_ROOT=/你的/项目/路径 npm run dev
```

数据项目默认位置：`~/CheatOnContent`（scripts / predictions / retros / 状态文件）。

### LLM 配置（可选，用于自动评分）

支持环境变量（优先级最高）或 Web UI 设置页持久化：

| 变量 | 说明 | 默认 |
|------|------|------|
| `LLM_ENABLED` | 开启 LLM 因子评分 | `false` |
| `LLM_API_KEY` | API Key | — |
| `LLM_API_BASE_URL` | OpenAI 兼容端点 | `https://api.openai.com/v1` |
| `LLM_MODEL_ID` | 模型名 | `gpt-4o-mini` |

Key 持久化在数据目录的 `.coc-llm-config.json`，不写入代码仓库。

## 数据目录结构

```text
~/CheatOnContent/
├── .cheat-state.json        # 项目状态（rubric 版本、账号等）
├── .coc-web-state.json      # Web UI 状态
├── .coc-llm-config.json     # LLM 配置（含 Key，勿提交）
├── scripts/                 # 内容脚本（每篇一个 md）
├── predictions/             # 预测记录（md + 前置元数据）
└── retros/                  # 复盘记录
```

## 自动复盘（可选）

```bash
npm install playwright        # 可选依赖
node scripts/run-auto-retro.mjs
```

> 自动复盘通过 Playwright 访问抖音公开页面抓取互动数据。请遵守抖音平台规则与相关法律法规，抓取行为责任自负。

## 测试

```bash
npm test    # vitest
```

## License

[MIT](./LICENSE)
