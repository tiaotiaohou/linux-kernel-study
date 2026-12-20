# 05-pwa 规格说明

## PWA
- F1 manifest：`web/manifest.webmanifest`，`name`/`short_name` 为“健康记录”，`display: standalone`，
  `start_url: ./index.html`，`theme_color: #2563eb`，`background_color: #eef4ff`，`lang: zh-CN`。
- F2 图标：180×180、192×192、512×512 PNG；192/512 标注 `purpose: any maskable`；图案无水印文字。
- F3 service worker：`web/sw.js` 预缓存壳资源（index.html、app.js、styles.css、manifest、图标）；
  `/api/` 请求不缓存；导航请求失败时回退到缓存的 index.html。
- F4 版本：缓存名带版本号，activate 时删除旧缓存；页面版本 v0.5。
- F5 离线：页面识别 `navigator.onLine === false` 或请求失败，显示“当前离线，暂时看不到记录”，
  汇总与统计显示“—”，绝不显示 0；不提示保存成功；恢复联网后自动重新读取。

## 文档
- F6 README.md：用途、启动、目录、测试入口、数据备份、发布排除项、已知限制。
- F7 AGENTS.md：一页以内的长期规则（开工、改动流程、证据、数据安全、版本）。

## Skill
- F8 `.opencode/skills/version-release/SKILL.md`：包含输入、只保存、发布、输出四部分；
  保存与发布分开；排除数据库、密钥、备份、依赖。

## 验收
- P1 `GET /manifest.webmanifest` 返回 200 且可解析，字段符合 F1。
- P2 三个图标可访问，PNG 尺寸与文件名一致。
- P3 页面加载后 service worker 注册成功，缓存中存在壳资源。
- P4 缓存中不存在 `/api/` 响应。
- P5 断网刷新时页面仍能打开（来自缓存），并显示“当前离线，暂时看不到记录”，汇总为“—”。
- P6 恢复网络后页面自动重新读取，数字恢复。
- P7 `releases/v0.5.1.zip` 含源码/文档/测试/Skill，不含数据库、备份与密钥；解压到 `restore-check/` 核对。
- P8 主屏幕安装、独立窗口、真机断网：**待检查**（需要真实手机）。

## 不改动
- 记录、目标、统计、日期口径与接口行为。
