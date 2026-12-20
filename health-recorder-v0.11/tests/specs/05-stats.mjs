// 04 最近 7 天统计检查（对应 spec.md 的 S1–S6）。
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

  const dateOf = (daysAgo) =>
    page.eval(`(() => {
      const d = new Date(Date.now() + 8 * 3600 * 1000 - ${daysAgo} * 86400000);
      const p = (n) => String(n).padStart(2, "0");
      return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
    })()`);

  const today = await dateOf(0);
  const threeDaysAgo = await dateOf(3);
  const eightDaysAgo = await dateOf(8);

  await t("S1 固定样本的统计数字可推算", async () => {
    const reg = await api("POST", "/api/register", { username: "统计测试", password: "pass1234" });
    ctx.assertEqual(reg.status, 200, "注册");
    await api("POST", "/api/water", { date: today, id: "s_today_1", ml: 500 });
    await api("PUT", "/api/goal", { date: today, goal: 1000 });
    await api("POST", "/api/exercise", {
      date: threeDaysAgo,
      id: "s_run_1",
      type: "run",
      km: 2,
      minutes: 20
    });
    await api("POST", "/api/exercise", {
      date: threeDaysAgo,
      id: "s_yoga_1",
      type: "yoga",
      minutes: 30
    });
    await api("POST", "/api/water", { date: eightDaysAgo, id: "s_old_1", ml: 2000 });

    const { body } = await api("GET", "/api/stats?days=7");
    ctx.assertEqual(body.data.days.length, 7, "7 天");
    ctx.assertEqual(body.data.end, today, "窗口结束为今天");
    const todayRow = body.data.days[6];
    ctx.assertEqual(todayRow.water_total, 500, "今天 500 ml");
    ctx.assertEqual(todayRow.goal, 1000, "今天目标 1000");
    ctx.assertEqual(todayRow.percent, 50, "今天完成度 50%");
    const threeRow = body.data.days[3];
    ctx.assertEqual(threeRow.date, threeDaysAgo, "第 4 行是三天前");
    ctx.assertEqual(threeRow.exercise_minutes, 50, "三天前运动 50 分钟");
    ctx.assertEqual(threeRow.exercise_count, 2, "两条运动");
    ctx.assertEqual(threeRow.distances.run, 2, "跑步距离 2 公里");
    ctx.assertEqual(threeRow.distances.cycle, null, "没有骑行距离");
    ctx.assertEqual(body.data.summary.exercise_days, 1, "有运动天数 1");
    ctx.assertEqual(body.data.summary.water_total, 500, "7 天饮水合计不含 8 天前");
  });

  await t("S1b 页面显示汇总、图表与逐日明细", async () => {
    await loginUi(page, base, "统计测试", "pass1234");
    await page.goto(base + "/index.html");
    await page.waitFor("document.querySelector('#statsTable').children.length === 7", 10000);
    ctx.assert((await page.text("#statsRange")).includes(today), "范围文案含今天");
    ctx.assertEqual(await page.text("#statGoalDays"), "0 天", "达标天数：500/1000 未达标");
    ctx.assertEqual(await page.text("#statExerciseDays"), "1 天", "运动天数");
    ctx.assertEqual(await page.text("#statWaterTotal"), "500 ml", "7 天饮水");
    ctx.assertEqual(await page.text("#statExerciseMinutes"), "50 分钟", "7 天运动");
    ctx.assertEqual(await page.count("#waterChart svg rect"), 1, "只有今天有饮水柱");
    ctx.assertEqual(await page.count("#exerciseChart svg rect"), 1, "只有三天前有运动柱");
    const rows = await page.eval(
      "[...document.querySelectorAll('#statsTable tr')].map(tr => [...tr.children].map(td => td.textContent))"
    );
    const three = rows.find((r) => r[0].startsWith(threeDaysAgo.slice(5)));
    ctx.assert(three[4] === "50 分钟", "明细表运动时长 50 分钟");
    ctx.assert(three[5].includes("跑步 2 公里"), "明细表距离");
  });

  await t("S2 今天新增 200 与 300 后，当日柱与完成度更新", async () => {
    await page.fill("#waterMl", "200");
    await page.click("#waterForm button[type=submit]");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '700 ml'");
    await page.fill("#waterMl", "300");
    await page.click("#waterForm button[type=submit]");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '1000 ml'");
    await page.waitFor(
      "document.querySelector('#statsTable tr:last-child td:nth-child(4)').textContent === '100%'"
    );
    ctx.assertEqual(await page.text("#statWaterTotal"), "1000 ml", "7 天饮水 1000");
    ctx.assertEqual(await page.text("#statGoalDays"), "1 天", "达标天数仍为 1");
  });

  await t("S4 给 8 天前补 2000 ml，7 天统计不变", async () => {
    const before = (await api("GET", "/api/stats?days=7")).body.data;
    const add = await api("POST", "/api/water", { date: eightDaysAgo, id: "s_old_2", ml: 2000 });
    ctx.assertEqual(add.status, 200, "写入 8 天前");
    const after = (await api("GET", "/api/stats?days=7")).body.data;
    ctx.assertEqual(JSON.stringify(before), JSON.stringify(after), "统计完全不变");
    const oldDay = await api("GET", "/api/day?date=" + eightDaysAgo);
    ctx.assertEqual(
      oldDay.body.data.water.reduce((s, r) => s + r.ml, 0),
      4000,
      "8 天前记录保留"
    );
  });

  await t("S5 修改三天前目标：该日目标与完成度变化，饮水不变", async () => {
    const before = (await api("GET", "/api/stats?days=7")).body.data;
    await api("PUT", "/api/goal", { date: threeDaysAgo, goal: 3000 });
    const after = (await api("GET", "/api/stats?days=7")).body.data;
    ctx.assertEqual(after.days[3].goal, 3000, "三天前目标 3000");
    ctx.assertEqual(after.days[3].water_total, before.days[3].water_total, "水量不变");
    ctx.assertEqual(after.days[6].goal, before.days[6].goal, "今天目标不变");
  });

  await t("S6 撤销测试记录后回到起始数字", async () => {
    await page.click("#waterList li button");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '700 ml'");
    await page.click("#waterList li button");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '500 ml'");
    await page.waitFor("document.querySelector('#statWaterTotal').textContent === '500 ml'");
    ctx.assertEqual(await page.text("#statWaterTotal"), "500 ml", "7 天饮水回到 500");
  });

  await server.stop();
}
