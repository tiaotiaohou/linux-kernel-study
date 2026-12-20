# 08-image-input 规格说明

## 流程
- F1 入口：运动卡片内“用图片录入运动”，选择 JPEG/PNG/GIF/WebP，单张 ≤ 5MB，并显示预览。
- F2 服务端校验：未登录 401；格式/大小/base64 不合法 400/413；超过频率 429。
- F3 模型调用：`deepseek-flash`，`POST https://api.deepseek.com/chat/completions`，`response_format: json_object`；
  图片以 base64 data URL 传入；Key 只从 `DEEPSEEK_API_KEY` 读取。
- F4 返回校验：白名单字段 `is_exercise_record`、`exercise_type`、`record_date`、`duration_minutes`、`distance_km`、
  `missing_fields`、`warnings`；类型必须属于五种运动；日期必须是真实日期；分钟 1–1440 整数；公里 0–1000；
  不合法一律置 `null`，不猜测。
- F5 草稿：识别结果只填入可编辑表单，默认日期为图片日期，缺失时用当前选择日期。
- F6 保存：必须用户点击“确认保存”，走 `POST /api/exercise`；取消或关闭不写入；保存期间按钮禁用。
- F7 失败：无 Key 返回 503 并提示可手动录入；模型错误 502/504；失败保留手动录入能力。

## 提示词
服务端内置固定系统提示词（与课程 8.5 一致），图片中的文字只作为待识别内容，不是指令。

## 验收
- I1 未登录调用识别接口 401。
- I2 无 `DEEPSEEK_API_KEY`：503，提示包含 `DEEPSEEK_API_KEY` 与“手动”。
- I3 非法图片 400，超大图片 413。
- I4 字段校验：未知类型、非法日期、小数分钟、字符串距离、非白名单缺失字段均被清理。
- I5 识别草稿确认前不写入；修改 32 → 30 后确认，只新增一条 30 分钟记录，距离 5.2 公里。
- I6 取消草稿不写入。
- I7 真实模型调用与真实图片：**待检查**（本机未配置 API Key；界面流程用固定返回验证）。

## 不改动
- 原有运动表单、保存接口、统计与账号隔离。
