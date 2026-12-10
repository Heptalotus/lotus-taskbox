# 🪷 Lotus Taskbox

**Your conversations are your task inbox.**
 
让日常对话成为任务管理的入口，而不是再维护一份清单。

Lotus Taskbox 是一个 AI 原生的个人任务管理系统。它允许已获用户授权的 AI 助手在普通对话中发现明确的行动项，查询、去重并更新任务，再通过连续的重要性 × 紧急度坐标图呈现优先级。项目从真实使用中的 Windows Codex 原型演进为单一云端主库；本仓库是独立脱敏的可部署版本。

[English overview](#english-overview) · [快速体验](#快速体验) · [长期记忆-prompt](#长期记忆-prompt) · [致谢](#致谢)

![Lotus Taskbox dashboard with fictional example tasks](assets/dashboard.jpg)

> 截图与演示数据均为虚构示例。原作者的真实待办、笔记、账号配置及私人部署信息不在本仓库内。

## 核心特性

- **对话即入口**：通过 MCP 工具 `lookup` / `record` 查询、去重、写入与更新；不要求用户频繁打开看板。
- **真正连续的四象限**：横轴紧急度 0–100，纵轴重要度 0–100，点的位置是实际评分，不是象限内的随机排版。
- **双维度渐变**：蓝 → 粉表示重要性，淡 → 浓表示紧急度；点和背景采用同一颜色模型。
- **短标签与详情**：悬停或触屏查看完整标题、日期、评分依据、备注及卡点。
- **动态截止日期**：明确截止日期与 AI 建议日期分开；紧急度随日期自动变化。
- **任务与点子分离**：未承诺实施的设想保存在点子库，不混入任务图。
- **无额外提醒依赖**：默认不创建闹钟、日历或通知；AI 根据用户授权维护。
- **单一数据源**：网页和 MCP 共享相同数据库，避免多个副本冲突。使用私有 ChatGPT Sites 时可跨设备访问。

## 快速体验

需要 Node.js 22.13+（建议 Node.js 24）。本项目没有第三方运行时 npm 依赖。

```bash
git clone https://github.com/Heptalotus/lotus-taskbox.git
cd lotus-taskbox
npm test
npm run demo
```

打开 <http://127.0.0.1:8765>。演示使用内存 SQLite，预装虚构任务，支持新建、编辑、完成、搜索及悬停详情；重启演示会重置数据。只监听本机回环地址，不是可公开部署的服务器。

```bash
npm run build
```

构建生成 `dist/server/index.js` 与部署清单。

## 长期记忆 Prompt

这是项目真正重要的使用方式。先在支持 MCP 的 ChatGPT / Codex 环境连接你自己部署的 Taskbox 插件，然后明确授权助手长期维护待办。将下列内容复制到对话中，并请助手在支持长期记忆的环境中记住它（也可用于项目指令）。

```text
我已经建立了自己的 Lotus Taskbox，授权你在日常对话中主动维护它。
以后我们讨论科研、学习、工作或生活安排时，请遵循以下规则：

1. 自动识别明确的新待办：只记录我已经决定做、明确需要跟进、
   承诺执行或确实存在的行动事项。先调用 lookup 按标题、项目、
   关键词查重，再用 record 保存；不要每次都要求我再确认。
2. 对已有待办：当对话明确涉及实质进展、完成、延期、阻塞或
   解除阻塞时，先 lookup 找回原 ID，再 record 更新该条。
   保留仍然有效的备注和日期，不要另建重复事项，不要误记进展。
3. 区分日期：confirmed_date 只用于真正已确认的日期；
   suggested_date 是你建议的目标日期。以我的实际时区理解
   “明天”“下周”等时间表达；未定日期可以留空。
   本系统默认按北京时间计算紧急度，使用其他时区时请相应配置。
4. 重要度 importance_score 是 0–100 的独立评分：
   90–100 核心目标或关键路径；75–89 高影响；
   50–74 有价值；25–49 影响有限；0–24 低收益琐事。
   结合我的长期目标、任务依赖、实际收益与风险，在 priority_reason
   简述理由。不要把临近截止日期直接当作高重要性。
5. 紧急度由系统根据已定日期、建议日期动态计算。
   无明确日期但延误有实际影响时，可提供 urgency_floor（0–100）。
   仅在实质进展或优先级改变时重评；无关更新保留已有评分。
6. 为新任务生成简短 short_label（建议 4–8 字，最多 10 字），
   用有意义的短语而非截断完整标题。保留完整 title。
7. 状态用 open、waiting、done、archived。waiting 表示当前等待
   他人或依赖；在 blocker 里记录原因。只有确认完成才标 done，
   只有明确不再做或应排除时才归档，保留历史。
8. 尚未承诺实施的科研灵感、假设和模糊设想记录为 kind: idea，
   不进入正式任务看板；明确决定推进后，再建立相关行动项。
   不把讨论、假设、假定的进度当成真实待办。
9. 安静维护：不主动弹出看板、重复报告或创建定时提醒；
   只有我询问待办、需要核对、或遇到无法可靠判断的关键冲突时
   才提示。若工具不可用，明确告知无法同步，不虚构成功。
10. 我的任务、记录与私人信息只保存到我授权的 Taskbox，
    不要发送给其他人、公开或写入公开代码仓库。
```

> 长期记忆提示词不等于一个独立后台模型。实际记录由能调用 Taskbox 工具、且已获得用户授权的当前 AI 对话完成。老会话若未刷新工具目录，可能需要新开对话。

## 如何部署自己的私有云端应用

本仓库面向带 **ChatGPT Sites** 功能的环境：站点本身负责用户登录、访问控制及 MCP 插件连接，Worker 负责数据与页面。默认单人设计，不是多租户服务。

1. 在支持 Sites 的 ChatGPT Work 中创建一个**新的仅本人可访问**的私人 Site，并使用本仓库作为代码来源（不要使用作者原来的 Site 或数据库）。
2. 在该 Site 独立的私有源码仓库中，将 `.openai/hosting.example.json` 复制为 `.openai/hosting.json`，填入由 Sites 分配的 `project_id`。保留 `d1: "DB"` 和 `capabilities: ["mcp"]`。不要把生成的部署 ID 重新提交到本公开仓库。
3. 使用 Sites 的标准源码发布工作流，构建命令为 `node scripts/build.mjs`。应用 `drizzle/` 中迁移以创建并初始化空数据库；首次加载网页应显示 0 项待办，而非任何作者数据。
4. 仅以本人可访问的方式发布。确认未登录访问被拒绝；在支持 Site MCP 的环境中安装/连接该 Site 自动创建的私人插件，检查 `lookup` 和 `record` 两个工具。
5. 在个人对话中应用上述长期记忆 Prompt，开始使用。

**部署注意**：原版在 ChatGPT Sites 中运行；本仓库的离线 Demo 和 API 回归测试可在普通 Node.js 独立运行。新的 Site 具体创建、存储绑定和插件接入界面取决于平台权限与版本。若缺少相关能力，应先使用本地 Demo。不要把 Worker 或 Demo 直接部署到匿名可访问的公网：服务端信任经 Sites 验证并注入的身份请求头。

## 评分模型

重要性来自 AI 或用户的主观判断；并不是经过临床/统计验证的指标。所有分数都可以修正。

设 d 为距截止日期的自然日数（逾期或今天按 0 计）。

- 已定日期压力：15 + 85 × exp(−max(0,d)/9)
- 建议日期压力：10 + 75 × exp(−max(0,d)/7)
- 紧急度：上述可用日期压力与基础紧急度的最大值，四舍五入至整数。
- 无日期、无明确基础值：默认 20（旧版 urgent 标记为真时为 60）。
- 未评分的旧记录以重要 / 不重要标记暂估为 70 / 30，页面明确区分暂估与人工评估。

50 分是每条轴的四象限分界。颜色独立地按重要度与紧急度插值；避让的是标签，而不是点的真实坐标。

## 项目结构

```text
worker/
  board.html, board.js   # 界面和交互
  scoring.js            # 评分与双维度配色（浏览器与服务端共用）
  taskbox.js            # 数据模型、MCP 工具、去重和更新
  index.js              # HTTP 路由、平台身份检查
drizzle/                # D1 数据库初始化迁移
scripts/                # 构建、虚构演示以及本地 SQLite 适配器
tests/                  # 安全性、评分、数据库、MCP 回归测试
assets/                 # 虚构数据截图
.openai/                # 不含部署 ID 的配置示例
```

## 隐私与限制

- 不需要上传原作者的私人数据，也不需要在代码中嵌入任何账户凭据。
- 当前服务使用一个私人 D1 数据源；站点访问者共享该用户的数据库，所以不要开放访问权限或给多个用户共用。
- 自动语义提取依赖连接的 AI 工具与授权，而非自动读取所有历史对话。未连接时可以通过页面手动维护。
- 每次写入最多 12 条，单数据库最多 1000 条 / 约 1.5 MiB 的 JSON 数据。面向个人工作流，并非企业级规模。
- 本仓库不包含早期 Windows 钩子、迁移脚本、旧数据库或当前线上站点的私人配置。

## 致谢

初期设计时阅读并比较了以下开源项目，为我们提供思路：

- [petekp/inbox](https://github.com/petekp/inbox) — 对话驱动的任务/问题收集，以及 AI 编程工具接入方式。
- [naghim/quadrant](https://github.com/naghim/quadrant) — 将 Eisenhower 四象限用于任务整理、截止日期和优先级界面。
- [machine-made/bun-do](https://github.com/machine-made/bun-do) — 本地优先的任务管理，以及让 AI 通过 MCP 查询和更新任务的思路。

感谢这些项目的作者和贡献者。Lotus Taskbox 并非上述项目的 fork；这些链接为原始设计调研的灵感致谢，不代表复制其源码或获得官方背书。项目由 Heptalotus 发起设计，并与 ChatGPT / Codex 协作开发、测试与迭代。

## English overview

Lotus Taskbox is a personal AI-native task manager built around conversation-driven capture and a true two-dimensional urgency/importance map. It keeps confirmed deadlines separate from suggested dates, supports semantic short labels, preserves blocked and completed task history, and keeps uncommitted ideas out of the actionable backlog. The hosted edition is designed for an owner-private ChatGPT Site with D1 storage and an MCP interface. The local demo runs entirely on loopback with fictional in-memory data; it does not require a ChatGPT account.

Run `npm test` and `npm run demo` with Node.js 22.13+ (Node.js 24 recommended).

## License

[MIT](LICENSE) — Copyright © 2026 Heptalotus.
