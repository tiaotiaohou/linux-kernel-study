# 05-pwa 实施计划与检查记录

## 步骤
- [x] 起草 intent/spec。
- [x] 生成图标：`web/icons/icon-180.png`、`icon-192.png`、`icon-512.png`（白色水滴 + 蓝底，Pillow 绘制）。
- [x] `web/manifest.webmanifest`、`web/sw.js`（壳资源预缓存、API 不缓存、导航离线回退）。
- [x] `web/index.html` 接入 manifest、apple-touch-icon、图标；页面版本 v0.5。
- [x] `web/app.js` 注册 service worker，增加离线/恢复联网处理与“当前离线，暂时看不到记录”文案。
- [x] 重写 `README.md`、`AGENTS.md`；新增 `.opencode/skills/version-release/SKILL.md`。
- [x] 保存并解压核对版本包 `releases/v0.5.1.zip`。
- [x] 真实浏览器检查 7 项。
- [ ] 主屏幕安装、独立窗口、真机断网：待检查（需要真实手机）。

## 实际检查结果（2026-12-14）
命令：`node tests/run.mjs --spec=06`
- 通过 7 项，失败 0 项。
- 覆盖：manifest 可解析且字段正确；三个图标 PNG 尺寸 180/192/512；service worker 注册成功且缓存包含
  index.html、app.js、styles.css、manifest、图 192；`/api/` 响应不进入缓存；断网刷新仍能打开页面、
  显示“当前离线，暂时看不到记录”、汇总为“—”；恢复网络并触发 online 后自动重新读取为 0 ml；
  README/AGENTS/Skill 存在且含关键内容。

## 版本包
- `releases/v0.5.1.zip`：38 个条目，92,097 字节。
- 解压到 `restore-check/v0.5.1/`，36 个文件，含 `.opencode/`、`docs/`、`server/`、`web/`、`tests/`、
  `index.html`、`README.md`、`AGENTS.md`；无 `.db`、`.env`、`backups/`、`releases/`、`node_modules/`。
- 页面版本保持 v0.5，版本包号 v0.5.1，未发布。

## 尚未验证
- iPhone Safari / Android Chrome 的“添加到主屏幕”、独立窗口、启动画面。
- 真机断网时从图标冷启动的表现。
- 从旧主屏幕图标更新到新版本的策略（当前靠缓存版本号，未在真机演练）。
