# 02-history-sync 规格说明（v0.2B 同步版）

## 目标
保留 v0.2A 本地版不动，另建 v0.2B：页面 → Python 3 标准库服务端 → SQLite，电脑与手机访问同一服务端时共用一份数据。

## 结构
```
server/app.py        服务端（http.server + sqlite3，无第三方依赖）
server/data/health.db SQLite 数据库（不发布）
web/                 前端（index.html、app.js、styles.css）
```

## 规则
- R1 启动：`python server/app.py` 默认 `127.0.0.1:8000`；`--port`、`--db` 可覆盖。
- R2 日期：一律 Asia/Shanghai；服务端保存 `date` 字段，页面按日期查询；不接受未来日期。
- R3 接口：
  - `GET /api/health` → 版本、今天、时间、数据库文件名。
  - `GET /api/day?date=YYYY-MM-DD` → `{date, nickname, water[], exercise[]}`。
  - `POST /api/water` `{date, id}` → 幂等新增；`DELETE /api/water/{id}`。
  - `POST /api/exercise` `{date, id, type, km, minutes}` → 幂等新增；`DELETE /api/exercise/{id}`。
  - `POST /api/nickname` `{nickname}` → 保存昵称。
- R4 幂等：记录 ID 由页面生成，服务端以主键去重；重复提交返回 `created:false`，不产生第二条。
- R5 校验：分钟 1–1440 整数；需距离的运动公里 > 0；未知运动类型、非法日期、非法 ID 返回 400。
- R6 失败语义：保存成功只在服务端返回 `ok:true` 时提示；网络失败提示“保存结果未知”，页面显示“—”，不显示 0。
- R7 数据隔离：数据库、备份、测试库不进静态目录。

## 验收（实际执行见 plan.md）
- B1 健康检查返回版本与数据库名。
- B2 空日期返回空列表。
- B3 同一 ID 重复提交只保留一条；删除后消失。
- B4 未来/非法日期、非法 ID 返回 400。
- B5 运动分钟 0、缺距离、未知类型返回 400；瑜伽距离为 null。
- B6 昵称保存并可从 day 接口读回；空昵称 400。
- B7 浏览器新增饮水/运动后刷新仍在。
- B8 浏览器切到另一天看不到上面的记录。
- B9 浏览器撤销后服务端也为空。
- B10 接口不可用时页面显示“—/连接失败”，不显示 0。

## 检查方式
`node tests/run.mjs --spec=03`：启动独立测试数据库与真实 Chromium，逐条执行 B1–B10。
