# 07-miniapp 规格说明

## 结构
```
miniprogram/
  app.js app.json app.wxss project.config.json sitemap.json
  utils/api.js
  pages/login/login.{js,json,wxml}
  pages/index/index.{js,json,wxml}
```

## 规则
- M1 登录：调用 `POST /api/login` 或 `/api/register`，成功后保存服务端返回的 `token` 与用户信息到本地存储。
- M2 鉴权：所有请求带 `Authorization: Bearer <token>`；服务端同时支持 Cookie（网页）与 Bearer（小程序）。
- M3 复用接口：`/api/day`、`/api/water`、`/api/exercise`、`/api/plan`、`/api/stats` 与网站一致；不新增小程序专用规则。
- M4 记录：可切换日期、按水量记录、撤销饮水、按类型/公里/分钟保存运动并撤销。
- M5 版本与数据：服务端仍按账号隔离；小程序不保存数据库，不写入任何密钥。
- M6 失败：保存失败保留输入并提示；不把网络失败显示成 0。

## 配置
- `app.js` 的 `apiBase` 默认 `http://127.0.0.1:8000`；真机调试改为电脑局域网地址。
- 开发者工具需勾选“不校验合法域名”（本地练习）。

## 验收
- P1 服务端 Bearer 令牌可读取本人记录，错误令牌 401。
- P2 小程序文件齐全，`app.json` 两个页面，`utils/api.js` 使用 `wx.request` 且带 Bearer。
- P3 小程序目录不含 `DEEPSEEK`/`AppSecret`/数据库文件。
- P4 与网站同账号的数据一致：**待检查**（需微信开发者工具或真机）。
- P5 开发者工具预览、真机预览、体验版与正式发布：**待检查**。

## 不改动
- 网站、PWA、服务端业务规则；服务端只新增 Bearer 解析与登录返回 token。
