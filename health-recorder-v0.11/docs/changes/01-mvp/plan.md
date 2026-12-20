# 01-mvp 实施计划

## 步骤
1. 阅读 AGENTS.md 与仓库现状，确认无 README.md，记录以 AGENTS.md 为准。
2. 编写 `intent.md`、`spec.md`、本计划。
3. 创建单文件 `index.html`：页面结构、蓝白卡片样式、昵称、饮水、运动、版本号。
4. 实现 localStorage 读写、今日过滤、汇总计算、表单校验与撤销。
5. 执行 JavaScript 语法检查。
6. 视环境可用性执行浏览器行为检查；记录真实执行结果。
7. 更新文档中的实际检查结果与启动方式。

## 状态
- [x] 步骤 1：已读取 AGENTS.md、.gitignore、opencode.jsonc，确认项目为空。
- [x] 步骤 2：intent.md、spec.md、plan.md 已创建。
- [x] 步骤 3：`index.html` 已完成，单文件、无框架、无外部资源。
- [x] 步骤 4：昵称/饮水/运动/localStorage/今日过滤/校验/撤销均已实现。
- [x] 步骤 5：JavaScript 语法检查已执行，结果见下。
- [x] 步骤 6：已执行 DOM 行为检查与真实 Chromium 无头浏览器检查，结果见下。
- [x] 步骤 7：本文档已补充真实结果与启动方式。

## 实际检查结果

检查日期：2026-11-29。环境：Node.js v24.22.2（Linux/WSL），项目目录 `/mnt/e/healthy/health-recorder`。

### 1. JavaScript 语法检查（已执行）
- 方式：用 Node 的 `vm.Script` 编译 `index.html` 中的内联脚本。
- 结果：`JS syntax OK`，无语法错误。

### 2. DOM 行为检查（已执行）
- 方式：在 `/tmp/opencode/hr-check/` 临时安装 jsdom 26，加载 `index.html` 并模拟点击、表单提交、刷新、损坏数据和存储失败；测试依赖不进入项目。
- 结果：**86 项通过，0 项失败**。
- 覆盖：默认昵称、饮水 250 ml 累加、百分比/差额、达标与超额、饮水撤销、跑步/瑜伽切换、运动汇总、表单校验、昵称保存与空值拦截、localStorage 刷新持久化、昨日记录过滤、损坏 JSON 回退、存储失败提示、label/按钮 type 等静态结构检查。

### 3. 真实浏览器行为检查（已执行）
- 方式：Playwright + Chromium Headless Shell 159.0.8154.6，通过 `http://127.0.0.1:4173/` 加载页面；所需系统库和中文字体临时解压到 `/tmp`，未修改系统安装，测试依赖不进入项目。
- 结果：**60 项通过，0 项失败**。
- 覆盖：
  - 360×800 手机视口与 1024×900 桌面视口均无横向滚动；桌面内容最大宽度 640px 且保持单列卡片。
  - 所有可见按钮、输入框高度不小于 44px。
  - 键盘 Tab 可聚焦昵称输入框，焦点轮廓可见；Enter 可保存昵称、撤销记录。
  - 饮水记录、百分比、差额、达标/超额、进度条、撤销。
  - 跑步（公里+分钟）、瑜伽（仅分钟）、骑行校验错误与修正后提交。
  - 昵称和记录在真实刷新后保留；昨日记录不计入今日。
  - 整个流程无页面脚本错误，无外部网络请求。
- 过程中发现并修复：360px 下饮水合计因同时显示“/ 2000”被截断为“2250 m...”。已移除合计格内的目标重复展示（目标仍在卡片副标题中显示），修复后重新执行上述 60 项检查全部通过。
- 临时截图（仅本机检查证据，不在交付代码内）：
  - `/tmp/opencode/hr-check/mobile-initial.png`
  - `/tmp/opencode/hr-check/mobile-populated.png`
  - `/tmp/opencode/hr-check/desktop.png`

### 4. 尚未验证
- 未在真实 iOS/Android 手机、Safari、Firefox 或实体触控设备上检查。
- 未使用真实读屏软件检查。
- 直接以 `file://` 打开时各浏览器对 localStorage 的策略不同，未逐一验证；建议使用本地 HTTP 服务打开。

## 启动方式
无需安装依赖或构建，任选其一：

1. 直接打开 `index.html`（部分浏览器对 `file://` 的 localStorage 有限制）。
2. 推荐本地静态服务：

```bash
cd /mnt/e/healthy/health-recorder
python3 -m http.server 4173 --bind 127.0.0.1
```

然后浏览器访问 `http://127.0.0.1:4173/`，按 `Ctrl+C` 停止。

数据保存在当前浏览器的 localStorage，键为 `health-recorder:v0.1`；清除该键即可重置本地数据。

## 说明
- 未创建 README.md，符合本次任务“课程第 5 讲才写 README”的要求。
- 未接入云端、登录、发布、支付、AI 或第三方服务。
