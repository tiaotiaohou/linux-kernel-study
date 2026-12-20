# 作业截图（共 21 张：开发过程 11 张 + 最终运行结果 10 张）

要求：不少于 10 张，包含开发过程与最终运行结果。这里两类都给齐，按需挑选提交即可。

- `process/`：开发过程（真实 VS Code 窗口、真实命令行输出）。
- 根目录 `01–10`：最终运行结果（真实 Chromium 浏览器截图）。

## 开发过程（11 张）

| # | 文件 | 内容 |
|---|---|---|
| 1 | `process/01-tdd-spec.png` | VS Code：`10-edit-and-tests/spec.md`，规则与先写好的检查项 |
| 2 | `process/02-tdd-test-code.png` | VS Code：`tests/specs/10-edit.mjs`，取消/保存的浏览器检查代码 |
| 3 | `process/03-tdd-plan.png` | VS Code：`10-edit-and-tests/plan.md`，实现前的失败证据与实现后结果 |
| 4 | `process/04-server-patch.png` | VS Code：`server/app.py` 的 `PATCH /api/exercise/{id}` 与校验 |
| 5 | `process/05-frontend-edit.png` | VS Code：`web/app.js` 的 `saveExerciseEdit` 与版本/反馈编号处理 |
| 6 | `process/06-acceptance.png` | VS Code：`docs/acceptance-checklist.md` 总验收表 |
| 7 | `process/07-readme.png` | VS Code：`README.md` 的启动方式与项目说明 |
| 8 | `process/08-server-health.png` | 命令行：启动服务并请求 `/api/health`（返回版本 0.11） |
| 9 | `process/09-restore-drill.png` | 命令行：备份恢复演练输出（恢复前后都是 1 水 1 运动，`ok: true`） |
| 10 | `process/10-release-package.png` | 命令行：版本包条目与“不含数据库/密钥”检查 |
| 11 | `process/11-tests-run.png` | 命令行：`node tests/run.mjs` 末尾输出“通过 90 项，失败 0 项” |

## 最终运行结果（10 张）

| # | 文件 | 内容 | 对应讲 |
|---|---|---|---|
| 1 | `01-home.png` | 首页：账号、日期、昵称、今日饮水 750 ml / 38% | 01、06 |
| 2 | `02-history.png` | 补记昨天：12 月 13 日饮水 500 ml、25%，两条明细 | 02 |
| 3 | `03-daily-goal.png` | 今日目标改为 1000 ml 后合计 1250 ml、125%、已达成 | 03 |
| 4 | `04-seven-day-stats.png` | 最近 7 天汇总、饮水/运动柱状图、逐日明细 | 04 |
| 5 | `05-pwa-offline.png` | 断网刷新：仍能打开页面，提示“当前离线”，数字显示“—”而不是 0 | 05 |
| 6 | `06-login.png` | 退出后的登录/注册页（数据按账号隔离） | 06 |
| 7 | `07-image-draft.png` | 图片录入的可编辑草稿：跑步 5.2 公里、32 分钟，确认前不保存 | 08 |
| 8 | `08-exercise-plan.png` | 运动计划：本周跑步 40 分钟，已完成 30 分钟 | 09 |
| 9 | `09-edit-duration.png` | 修改运动时长（25 分钟）与反馈编号、复制按钮 | 10、11 |
| 10 | `10-diagnostics.png` | 管理员按反馈编号查询：received → saved，版本 0 → 1 | 11 |

## 生成方式（可复现）

- 运行结果：`node tests/make-screenshots.mjs`（真实 Chromium、独立临时数据库、虚构数据，账号“张骞”，2026-12-14）。
- 开发过程：
  - VS Code 窗口：`tests/make-process-screenshots.py capture "Visual Studio Code" <输出文件>`；
  - 命令行：`.work/shot-*.cmd` + 经典控制台，再由同一脚本抓取窗口。
- 所有数据均为虚构，不含真实个人信息；VS Code 截图已裁掉系统任务栏。

## 需要如实说明

- 第 7 张的识别结果来自本地固定返回（`HR_AI_STUB_JSON`），用于展示“草稿 → 人工确认”的交互，**不是真实 DeepSeek 调用**；真实图片识别需要配置 `DEEPSEEK_API_KEY`。
- 第 5 张的离线提示来自 Service Worker 缓存的壳页面；主屏幕安装与真机离线仍属“待检查”。
- 小程序入口（07 讲）没有界面截图：本机未安装微信开发者工具，相关项在 `docs/changes/07-miniapp/plan.md` 标为待检查。
