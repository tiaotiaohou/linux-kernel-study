# 11-observability 实施计划与检查记录

## 步骤
- [x] 起草 intent/spec。
- [x] 数据：`exercise.version`、`users.is_admin`、`logs` 表；启动迁移自动补列。
- [x] 服务端：`PATCH` 带 `baseVersion` 与 `attemptId`，原子更新；409 返回最新值；
      事件日志与 `GET /api/diagnostics/{attemptId}`（仅管理员）。
- [x] 前端：每条运动“修改/保存/取消”、反馈编号展示与复制、冲突提示与保留输入、管理员诊断卡片。
- [x] 真实接口检查 7 项；全量回归 90 项。

## 实际检查结果（2026-12-14）
命令：`node tests/run.mjs --spec=11`
- 通过 7 项，失败 0 项。
- 覆盖：首个账号成为管理员；正常修改版本 0→1 且事件 `received,saved`；旧版本保存 409、记录仍 15、
  事件 `received,conflict`、错误码 `version_mismatch`；看到最新值后重试成功版本 2；
  普通账号 403、未登录 401；未知编号空事件、非法编号 400；缺少反馈编号 400。
- 日志字段断言：仅 `action,at,durationMs,errorCode,recordVersion,result`，不含健康内容。

## 尚未验证
- 两个真实页面同时打开的人工演练（当前用两次 API 请求模拟同一账号不同版本）。
- 公网环境日志保留、清理与告警。
- 管理员移交与多管理员管理。
