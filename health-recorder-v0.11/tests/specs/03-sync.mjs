// v0.2B 同步版检查（在 06 加入账号后，全部接口需要登录）。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startAppServer, createApi, registerUi } from "../lib/harness.mjs";

export default async function (page, ctx) {
  const t = ctx.test;
  const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "test.db");
  const server = await startAppServer(dbPath);
  const base = server.url;
  const client = createApi(base);

  const api = (method, urlPath, body) => {
    const m = method.toLowerCase();
    if (m === "get") return client.get(urlPath);
    if (m === "post") return client.post(urlPath, body);
    if (m === "put") return client.put(urlPath, body);
    if (m === "delete") return client.del(urlPath);
    throw new Error("不支持的方法 " + method);
  };

  const dateOf = (daysAgo) =>
    page.eval(`(() => {
      const d = new Date(Date.now() + 8 * 3600 * 1000 - ${daysAgo} * 86400000);
      const p = (n) => String(n).padStart(2, "0");
      return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
    })()`);

  await t("健康检查返回版本、时区日期与数据库名；未登录接口被拒绝", async () => {
    const { status, body } = await api("GET", "/api/health");
    ctx.assertEqual(status, 200, "状态码");
    ctx.assertEqual(body.ok, true, "ok");
    ctx.assert(/^0\.\d+$/.test(body.data.version), "版本格式: " + body.data.version);
    ctx.assert(/^\d{4}-\d{2}-\d{2}$/.test(body.data.today), "today 格式");

    const anonymous = createApi(base);
    const day = await anonymous.get("/api/day?date=2020-01-01");
    ctx.assertEqual(day.status, 401, "未登录读取记录应 401");
    const write = await anonymous.post("/api/water", { date: "2020-01-01", id: "anon_1" });
    ctx.assertEqual(write.status, 401, "未登录写入应 401");
    const list = await anonymous.get("/api/stats");
    ctx.assertEqual(list.status, 401, "未登录统计应 401");
  });

  await t("注册后可以读写自己的记录", async () => {
    const reg = await api("POST", "/api/register", { username: "同步测试", password: "pass1234" });
    ctx.assertEqual(reg.status, 200, "注册成功");
    ctx.assert(reg.body.data.user.nickname === "朋友", "默认昵称");
    const me = await api("GET", "/api/me");
    ctx.assertEqual(me.body.data.authenticated, true, "会话有效");
  });

  await t("空日期返回空列表，不混入其他日期", async () => {
    const { body } = await api("GET", "/api/day?date=2020-01-01");
    ctx.assertEqual(body.data.water.length, 0, "空饮水");
    ctx.assertEqual(body.data.exercise.length, 0, "空运动");
  });

  await t("新增饮水：幂等（同一 id 不重复），删除后消失", async () => {
    const id = "w_test_001";
    const first = await api("POST", "/api/water", { date: "2020-01-02", id });
    ctx.assertEqual(first.body.data.created, true, "首次创建");
    const second = await api("POST", "/api/water", { date: "2020-01-02", id });
    ctx.assertEqual(second.body.data.created, false, "重复提交不新增");
    const day = await api("GET", "/api/day?date=2020-01-02");
    ctx.assertEqual(day.body.data.water.length, 1, "只有一条");

    const del = await api("DELETE", "/api/water/" + id);
    ctx.assertEqual(del.body.data.deleted, true, "删除成功");
    const after = await api("GET", "/api/day?date=2020-01-02");
    ctx.assertEqual(after.body.data.water.length, 0, "删除后为空");
  });

  await t("未来日期与非法日期被拒绝", async () => {
    const future = await dateOf(-1);
    const r1 = await api("POST", "/api/water", { date: future, id: "w_future" });
    ctx.assertEqual(r1.status, 400, "未来日期 400");
    const r2 = await api("POST", "/api/water", { date: "2020-13-40", id: "w_bad" });
    ctx.assertEqual(r2.status, 400, "非法日期 400");
    const r3 = await api("POST", "/api/water", { date: "2020-01-03", id: "bad id!" });
    ctx.assertEqual(r3.status, 400, "非法编号 400");
  });

  await t("运动服务端校验：分钟、距离、类型", async () => {
    const badMinutes = await api("POST", "/api/exercise", {
      date: "2020-01-04",
      id: "e_bad1",
      type: "run",
      km: 3,
      minutes: 0
    });
    ctx.assertEqual(badMinutes.status, 400, "分钟 0 被拒绝");

    const missingKm = await api("POST", "/api/exercise", {
      date: "2020-01-04",
      id: "e_bad2",
      type: "run",
      minutes: 20
    });
    ctx.assertEqual(missingKm.status, 400, "跑步缺少距离被拒绝");

    const badType = await api("POST", "/api/exercise", {
      date: "2020-01-04",
      id: "e_bad3",
      type: "swim",
      minutes: 20
    });
    ctx.assertEqual(badType.status, 400, "未知类型被拒绝");

    const yoga = await api("POST", "/api/exercise", {
      date: "2020-01-04",
      id: "e_ok1",
      type: "yoga",
      km: 999,
      minutes: 20
    });
    ctx.assertEqual(yoga.status, 200, "瑜伽不需要距离");
    ctx.assertEqual(yoga.body.data.record.km, null, "瑜伽 km 为 null");
  });

  await t("昵称保存、空昵称被拒绝", async () => {
    const ok = await api("POST", "/api/nickname", { nickname: "小林" });
    ctx.assertEqual(ok.body.data.nickname, "小林", "保存昵称");
    const day = await api("GET", "/api/day?date=2020-01-04");
    ctx.assertEqual(day.body.data.nickname, "小林", "读取昵称");
    const empty = await api("POST", "/api/nickname", { nickname: "   " });
    ctx.assertEqual(empty.status, 400, "空昵称 400");
  });

  await t("浏览器：注册登录后新增饮水与运动，刷新后仍在", async () => {
    await registerUi(page, base, "浏览器测试", "pass1234");
    const date = "2020-01-05";
    await page.goto(base + "/index.html?date=" + date);
    await page.waitFor("document.querySelector('#waterTotal').textContent === '0 ml'");
    await page.click("#addWater");
    await page.click("#addWater");
    ctx.assertEqual(await page.text("#waterTotal"), "500 ml", "两条 500 ml");

    await page.fill("#exerciseKm", "3.5");
    await page.fill("#exerciseMinutes", "30");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assertEqual(await page.text("#exerciseCount"), "1 次", "运动 1 次");

    await page.reload();
    await page.waitFor("document.querySelector('#waterTotal').textContent === '500 ml'");
    ctx.assertEqual(await page.count("#waterList li"), 2, "刷新后两条饮水");
    ctx.assertEqual(await page.text("#exerciseDuration"), "30 分钟", "刷新后运动仍在");
  });

  await t("浏览器：切到另一天不显示上面的记录", async () => {
    await page.click("#dateYesterday");
    ctx.assertEqual(await page.text("#waterTotal"), "0 ml", "另一天为 0");
    ctx.assertEqual(await page.count("#waterList li"), 0, "另一天无明细");
  });

  await t("浏览器：撤销写入服务端", async () => {
    const date = "2020-01-06";
    await page.goto(base + "/index.html?date=" + date);
    await page.waitFor("document.querySelector('#waterTotal').textContent === '0 ml'");
    await page.click("#addWater");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '250 ml'");
    await page.click("#waterList li button");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '0 ml'");
    ctx.assertEqual(await page.count("#waterList li"), 0, "服务端撤销");
    const day = await api("GET", "/api/day?date=" + date);
    ctx.assertEqual(day.body.data.water.length, 0, "API 侧也为空");
  });

  await t("浏览器：接口不可用时刷新不显示 0，显示连接失败", async () => {
    await page.session.send("Network.setBlockedURLs", { urls: ["*/api/day*"] });
    await page.reload();
    await page.waitFor("document.querySelector('#netStatus').classList.contains('error-text')", 10000);
    ctx.assertEqual(await page.text("#waterTotal"), "—", "不显示 0");
    ctx.assert((await page.text("#netStatus")).includes("连接服务端失败"), "提示连接失败");
    await page.session.send("Network.setBlockedURLs", { urls: [] });
  });

  await server.stop();
}
