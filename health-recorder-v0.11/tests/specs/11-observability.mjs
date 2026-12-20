// 11 反馈编号、日志与乐观锁：旧页面覆盖被拒绝，管理员可查诊断。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startAppServer, createApi } from "../lib/harness.mjs";

export default async function (page, ctx) {
  const t = ctx.test;
  const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "obs.db");
  const server = await startAppServer(dbPath);
  const base = server.url;
  const admin = createApi(base);
  const date = "2020-08-01";

  await t("第一个注册的账号成为管理员", async () => {
    const reg = await admin.post("/api/register", { username: "诊断管理员", password: "pass1234" });
    ctx.assertEqual(reg.status, 200, "注册");
    ctx.assertEqual(reg.body.data.user.is_admin, true, "是管理员");
    const me = await admin.get("/api/me");
    ctx.assertEqual(me.body.data.user.is_admin, true, "me 里也是管理员");
  });

  await t("正常修改：版本 +1，反馈编号可查到 received 与 saved", async () => {
    await admin.post("/api/exercise", {
      date,
      id: "obs_b",
      type: "run",
      km: 6,
      minutes: 30
    });
    const res = await admin.patch("/api/exercise/obs_b", {
      minutes: 15,
      baseVersion: 0,
      attemptId: "att_obs_001"
    });
    ctx.assertEqual(res.status, 200, "修改成功");
    ctx.assertEqual(res.body.data.record.version, 1, "版本 1");
    ctx.assertEqual(res.body.data.attemptId, "att_obs_001", "返回反馈编号");

    const diag = await admin.get("/api/diagnostics/att_obs_001");
    ctx.assertEqual(diag.status, 200, "管理员可查");
    const results = diag.body.data.events.map((event) => event.result);
    ctx.assertEqual(results.join(","), "received,saved", "两段事件");
    ctx.assertEqual(diag.body.data.events[1].recordVersion, 1, "保存版本");
    ctx.assert(diag.body.data.events[1].durationMs !== null, "有耗时");
    const keys = Object.keys(diag.body.data.events[0]).sort().join(",");
    ctx.assertEqual(
      keys,
      "action,at,durationMs,errorCode,recordVersion,result",
      "日志不含健康内容字段"
    );
  });

  await t("旧页面用旧版本保存：409、记录保持 15、最新值可读", async () => {
    const conflict = await admin.patch("/api/exercise/obs_b", {
      minutes: 25,
      baseVersion: 0,
      attemptId: "att_obs_002"
    });
    ctx.assertEqual(conflict.status, 409, "冲突 409");
    ctx.assertEqual(conflict.body.latest.minutes, 15, "最新 15 分钟");
    ctx.assertEqual(conflict.body.latest.version, 1, "最新版本 1");
    const day = await admin.get("/api/day?date=" + date);
    ctx.assertEqual(day.body.data.exercise[0].minutes, 15, "记录未被覆盖");

    const diag = await admin.get("/api/diagnostics/att_obs_002");
    const results = diag.body.data.events.map((event) => event.result);
    ctx.assertEqual(results.join(","), "received,conflict", "冲突事件");
    ctx.assertEqual(diag.body.data.events[1].errorCode, "version_mismatch", "错误码");
  });

  await t("用户看到最新值后主动再改：成功且版本为 2", async () => {
    const retry = await admin.patch("/api/exercise/obs_b", {
      minutes: 25,
      baseVersion: 1,
      attemptId: "att_obs_003"
    });
    ctx.assertEqual(retry.status, 200, "重试成功");
    ctx.assertEqual(retry.body.data.record.version, 2, "版本 2");
    const day = await admin.get("/api/day?date=" + date);
    ctx.assertEqual(day.body.data.exercise[0].minutes, 25, "记录 25");
  });

  await t("普通账号与未登录不能查诊断", async () => {
    const normal = createApi(base);
    await normal.post("/api/register", { username: "普通用户", password: "pass1234" });
    const forbidden = await normal.get("/api/diagnostics/att_obs_001");
    ctx.assertEqual(forbidden.status, 403, "普通账号 403");
    const anonymous = createApi(base);
    const unauthorized = await anonymous.get("/api/diagnostics/att_obs_001");
    ctx.assertEqual(unauthorized.status, 401, "未登录 401");
  });

  await t("未知编号返回空事件，非法编号 400", async () => {
    const empty = await admin.get("/api/diagnostics/att_not_exist_9");
    ctx.assertEqual(empty.status, 200, "200");
    ctx.assertEqual(empty.body.data.events.length, 0, "没有事件");
    const bad = await admin.get("/api/diagnostics/bad id!");
    ctx.assertEqual(bad.status, 400, "非法编号 400");
  });

  await t("服务端拒绝缺少反馈编号的修改", async () => {
    const res = await admin.patch("/api/exercise/obs_b", { minutes: 10, baseVersion: 2 });
    ctx.assertEqual(res.status, 400, "缺少 attemptId 400");
  });

  await server.stop();
}
