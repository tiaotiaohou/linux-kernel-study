// 03 每日目标与自填水量检查（对应 spec.md 的 A1–A8）。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startAppServer, createApi, loginUi } from "../lib/harness.mjs";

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
    return client.del(urlPath);
  };

  const seed = async (date, items) => {
    for (const item of items) {
      await api("POST", "/api/water", { date, id: item.id, ml: item.ml });
    }
  };

  await t("A1 起始 700 ml，新增 200 与 300 后为 1200", async () => {
    const reg = await api("POST", "/api/register", { username: "目标测试", password: "pass1234" });
    ctx.assertEqual(reg.status, 200, "注册");
    await seed("2020-03-01", [
      { id: "w_a", ml: 250 },
      { id: "w_b", ml: 250 },
      { id: "w_c", ml: 200 }
    ]);
    const day = await api("GET", "/api/day?date=2020-03-01");
    ctx.assertEqual(day.body.data.water.reduce((s, r) => s + r.ml, 0), 700, "起始合计");
    ctx.assertEqual(day.body.data.goal, 2000, "默认目标 2000");

    await loginUi(page, base, "目标测试", "pass1234");
    await page.goto(base + "/index.html?date=2020-03-01");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '700 ml'");
    await page.fill("#waterMl", "200");
    await page.click("#waterForm button[type=submit]");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '900 ml'");
    await page.fill("#waterMl", "300");
    await page.click("#waterForm button[type=submit]");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '1200 ml'");
  });

  await t("A2 目标改为 1000 后为 120%、已达成、进度条 100%", async () => {
    await page.fill("#goalInput", "1000");
    await page.click("#saveGoal");
    await page.waitFor("document.querySelector('#waterPercent').textContent === '120%'");
    ctx.assertEqual(await page.text("#waterRemain"), "已达成", "剩余文案");
    ctx.assertEqual(await page.eval("document.querySelector('#waterBar').style.width"), "100%", "进度条");
    ctx.assertEqual(await page.count("#waterList li"), 5, "记录条数不变");
  });

  await t("A3 撤销 200 与 300 后回到 700 ml（按 1000 为 70%）", async () => {
    await page.click("#waterList li button");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '900 ml'");
    await page.click("#waterList li button");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '700 ml'");
    ctx.assertEqual(await page.text("#waterPercent"), "70%", "70%");
    ctx.assertEqual(await page.text("#waterRemain"), "300 ml", "还差 300");
  });

  await t("A4 非法目标被拒绝并说明原因", async () => {
    const before = await api("GET", "/api/day?date=2020-03-01");
    const cases = ["", "0", "-100", "12.5", "5001", "abc"];
    for (const value of cases) {
      await page.fill("#goalInput", value);
      await page.click("#saveGoal");
      const hidden = await page.eval("document.querySelector('#waterError').hidden");
      ctx.assert(!hidden, `目标 ${JSON.stringify(value)} 应被拒绝`);
    }
    const after = await api("GET", "/api/day?date=2020-03-01");
    ctx.assertEqual(after.body.data.goal, before.body.data.goal, "目标未被改动");
  });

  await t("A5 非法水量被拒绝且不新增记录", async () => {
    const before = await page.count("#waterList li");
    const cases = ["", "0", "-1", "12.5", "2001"];
    for (const value of cases) {
      await page.fill("#waterMl", value);
      await page.click("#waterForm button[type=submit]");
      const hidden = await page.eval("document.querySelector('#waterError').hidden");
      ctx.assert(!hidden, `水量 ${JSON.stringify(value)} 应被拒绝`);
    }
    ctx.assertEqual(await page.count("#waterList li"), before, "记录数未变");
  });

  await t("A6 修改昨天目标只影响昨天", async () => {
    const put = await api("PUT", "/api/goal", { date: "2020-02-29", goal: 1500 });
    ctx.assertEqual(put.status, 200, "保存昨天目标");
    const yesterday = await api("GET", "/api/day?date=2020-02-29");
    ctx.assertEqual(yesterday.body.data.goal, 1500, "昨天目标 1500");
    const today = await api("GET", "/api/day?date=2020-03-01");
    ctx.assertEqual(today.body.data.goal, 1000, "今天目标仍 1000");
  });

  await t("A7 未设置目标的日期沿用最近一次设置", async () => {
    const next = await api("GET", "/api/day?date=2020-03-02");
    ctx.assertEqual(next.body.data.goal, 1000, "沿用 03-01 的 1000");
    const earlier = await api("GET", "/api/day?date=2020-02-01");
    ctx.assertEqual(earlier.body.data.goal, 2000, "更早的日期用默认 2000");
  });

  await t("A8 刷新后目标与记录一致", async () => {
    await page.reload();
    await page.waitFor("document.querySelector('#waterTotal').textContent === '700 ml'");
    ctx.assertEqual(await page.value("#goalInput"), "1000", "刷新后目标");
    ctx.assertEqual(await page.text("#waterPercent"), "70%", "刷新后完成度");
  });

  await t("服务端同样拒绝非法目标与非法水量", async () => {
    const badGoal = await api("PUT", "/api/goal", { date: "2020-03-01", goal: 5001 });
    ctx.assertEqual(badGoal.status, 400, "5001 被拒绝");
    const zero = await api("PUT", "/api/goal", { date: "2020-03-01", goal: 0 });
    ctx.assertEqual(zero.status, 400, "0 被拒绝");
    const badMl = await api("POST", "/api/water", { date: "2020-03-01", id: "w_badml", ml: 2001 });
    ctx.assertEqual(badMl.status, 400, "2001 被拒绝");
    const okMl = await api("POST", "/api/water", { date: "2020-03-01", id: "w_okml", ml: 300 });
    ctx.assertEqual(okMl.status, 200, "300 正常");
    const day = await api("GET", "/api/day?date=2020-03-01");
    ctx.assertEqual(day.body.data.water.reduce((s, r) => s + r.ml, 0), 1000, "合计 1000");
  });

  await server.stop();
}
