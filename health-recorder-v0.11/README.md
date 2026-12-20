# 健康记录（health-recorder）

手机优先的健康记录应用：记录每日饮水与运动、按日期补记、设置每日饮水目标、查看最近 7 天统计、安排运动计划、用图片生成运动草稿，并支持账号隔离、PWA 安装与微信小程序入口。

当前版本：**v0.11**（页面与服务端）。每次迭代的意图、规格、计划与真实检查记录在 `docs/changes/`。

## 作品报告

- [作品报告.docx](docs/report/作品报告.docx)、[作品报告.pdf](docs/report/作品报告.pdf)、[作品报告.md](docs/report/作品报告.md)
- 截图 21 张（开发过程 11 + 运行结果 10）：`docs/screenshots/`，打包在 `releases/homework-screenshots.zip`

## 快速开始

只需要 Python 3（只用标准库，不需要 pip 安装依赖）。

```bash
cd health-recorder
python server/app.py --port 8000
```

浏览器打开 <http://127.0.0.1:8000/>，先注册一个账号（**第一个注册的账号是管理员**，可在页面上使用“操作诊断”）。

- 数据库：`server/data/health.db`（首次启动自动创建）。
- 换端口：`python server/app.py --port 8010`。
- 独立测试库：`python server/app.py --db D:/tmp/test.db`。
- 局域网内手机访问：`python server/app.py --host 0.0.0.0`，手机打开 `http://电脑局域网IP:8000/`。

### 可选：图片录入与 AI 计划

```bash
# macOS / Linux
export DEEPSEEK_API_KEY=你的Key
# Windows PowerShell
$env:DEEPSEEK_API_KEY = "你的Key"

python server/app.py --port 8000
```

未配置 Key 时，图片识别与 AI 计划会明确提示“服务端未配置 DEEPSEEK_API_KEY”，手动录入不受影响。

### 只开本地版（v0.2A，数据存浏览器）

项目根目录的 `index.html` 是早期的本地版，不需要服务端：

```bash
python -m http.server 4173 --bind 127.0.0.1
# 打开 http://127.0.0.1:4173/index.html
```

### 微信小程序

用微信开发者工具导入 `miniprogram/`，把 `miniprogram/app.js` 里的 `apiBase` 改成电脑局域网地址，并勾选“不校验合法域名”。详见 `docs/changes/07-miniapp/`。

## 目录

```
index.html                    v0.2A 本地版（localStorage）
web/                          v0.11 前端（server 直接提供）
  index.html app.js styles.css manifest.webmanifest sw.js icons/
server/app.py                 Python 标准库 + SQLite 服务端
server/data/health.db         数据库（不发布、不提交）
miniprogram/                  微信小程序入口（未发布）
docs/changes/01-mvp … 12      每次改动的 intent / spec / plan 与检查记录
docs/next-project-card.md     下一个项目的开工卡
tests/run.mjs                 真实 Chromium 检查入口
tests/restore-drill.mjs       备份恢复演练
tests/specs/                  各讲检查用例
tests/lib/harness.mjs         Chrome DevTools 协议测试工具
.opencode/skills/version-release/SKILL.md  版本保存/发布流程
backups/ releases/            本地备份与版本包（不发布）
```

## 测试

需要本机 Chrome（默认 `C:\Program Files\Google\Chrome\Application\chrome.exe`，可用 `CHROME_PATH` 覆盖）：

```bash
node tests/run.mjs             # 全部（90 项）
node tests/run.mjs --spec=10   # 只跑 10 开头（修改时长）的用例
node tests/restore-drill.mjs   # 备份恢复演练
```

测试会启动独立临时数据库与无头 Chrome，不读写真实数据；结果同时写入 `tests/last-run.json`。

## 数据与备份

- 数据备份 = 停止服务后复制 `server/data/health.db`（若存在 `-wal` 文件一并复制，或先做一次 WAL 检查点）。
- 恢复 = 停止服务 → 用备份覆盖 `health.db` → 重新启动 → 用账号核对记录。
- 代码备份与数据备份分开；恢复办法已用 `tests/restore-drill.mjs` 实际演练（见 `docs/changes/12-retrospective/`）。
- 不发布：`.env`、密钥、`server/data/`、`backups/`、`releases/`、`node_modules/`、私人截图。

## 已知限制

- 日期统一按 Asia/Shanghai（UTC+8）。
- 教学账号体系：用户名 + 密码，未接入手机号/微信正式登录；公网部署前需要 HTTPS、限流、验证码与找回密码。
- 第一个注册的账号是管理员；没有管理员移交界面。
- 离线只显示“当前离线，暂时看不到记录”，不提供离线记账与自动补传。
- 小程序、真机 PWA、真实 DeepSeek 调用尚未在真实设备/真实 Key 上验证，详见各讲 plan 的“待检查”。
