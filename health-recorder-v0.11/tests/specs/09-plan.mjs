// 09 运动计划：手动预览、保存、进度来自实际记录、AI 结果确认后才写入。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startAppServer, createApi, registerUi } from "../lib/harness.mjs";

function keyOf(ts) {
  return new Date(ts + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function mondayOf(offsetWeeks) {
  const shifted = new Date(Date.now() + 8 * 3600 * 1000);
  const dow = (shifted.getUTCDay() + 6) % 7;
  const base = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate()
  );
  return keyOf(base - dow * 86400000 + offsetWeeks * 7 * 86400000);
}

export default async function (page, ctx) {
  const t = ctx.test;
  const today = keyOf(Date.now());
  const nextMonday = mondayOf(1);
  const nextWednesday = keyOf(Date.parse(nextMonday + "T00:00:00+08:00") + 2 * 86400000);
  const thisMonday = mondayOf(0);
  const stub = JSON.stringify({
    action: "propose",
    items: [
      { date: nextMonday, exercise_type: "run", target_minutes: 20 },
      { date: nextWednesday, exercise_type: "stretch", target_minutes: 10 }
    ],
    questions: [],
    warnings: []
  });

  const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "plan.db");
  const server = await startAppServer(dbPath, { env: { HR_AI_STUB_JSON: stub } });
  const base = server.url;
  const api = createApi(base);

  const login = async () => {
    await api.post("/api/login", { username: "计划测试", password: "pass1234" });
    return api;
  };

  await t("手动加入预览并保存计划（下周）", async () => {
    await registerUi(page, base, "计划测试", "pass1234");
    await page.click("#planNextWeek");
    await page.waitFor(
      `document.querySelector('#planRange').textContent.includes(${JSON.stringify(nextMonday)})`
    );
    await page.fill("#planDate", nextMonday);
    await page.fill("#planType", "run", "change");
    await page.fill("#planMinutes", "20");
    await page.click("#planAdd");
    ctx.assert(!(await page.eval("document.querySelector('#planPreview').hidden")), "预览应显示");
    ctx.assert((await page.text("#planPreviewList")).includes("改为 20 分钟"), "预览文案");
    await page.click("#planSave");
    await page.waitFor("document.querySelector('#planList').textContent.includes('计划 20 分钟')");

    await login();
    const plan = await api.get(`/api/plan?start=${nextMonday}&end=${nextWednesday}`);
    ctx.assertEqual(plan.body.data.items.length, 1, "服务端只有一条计划");
    ctx.assertEqual(plan.body.data.items[0].target_minutes, 20, "目标 20 分钟");
  });

  await t("保存计划不产生实际运动记录，也不改变统计", async () => {
    const stats = await api.get("/api/stats?days=7");
    ctx.assertEqual(stats.body.data.summary.exercise_minutes, 0, "统计为 0");
    const day = await api.get("/api/day?date=" + today);
    ctx.assertEqual(day.body.data.exercise.length, 0, "今天没有实际运动");
  });

  await t("实际记录带动计划进度", async () => {
    await api.put("/api/plan", {
      items: [{ date: today, exercise_type: "run", target_minutes: 20 }]
    });
    await api.post("/api/exercise", {
      date: today,
      id: "plan_run_today",
      type: "run",
      km: 2,
      minutes: 20
    });
    await page.click("#planThisWeek");
    await page.reload();
    await page.waitFor(
      "document.querySelector('#planList').textContent.includes('已完成 20 分钟')",
      10000
    );
    ctx.assert((await page.text("#planList")).includes("计划 20 分钟"), "显示计划目标");
  });

  await t("取消预览不改变已保存计划", async () => {
    await page.click("#planNextWeek");
    await page.waitFor(
      `document.querySelector('#planRange').textContent.includes(${JSON.stringify(nextMonday)})`
    );
    await page.fill("#planDate", nextWednesday);
    await page.fill("#planType", "yoga", "change");
    await page.fill("#planMinutes", "15");
    await page.click("#planAdd");
    ctx.assert(!(await page.eval("document.querySelector('#planPreview').hidden")), "预览显示");
    await page.click("#planCancel");
    ctx.assert(await page.eval("document.querySelector('#planPreview').hidden"), "预览关闭");
    const plan = await api.get(`/api/plan?start=${nextMonday}&end=${nextWednesday}`);
    ctx.assertEqual(plan.body.data.items.length, 1, "计划数量不变");
    ctx.assert(!JSON.stringify(plan.body.data.items).includes("yoga"), "没有写入瑜伽");
  });

  await t("取消已有安排：预览确认后才删除", async () => {
    await page.click("#planThisWeek");
    await page.waitFor("document.querySelector('#planList').textContent.includes('计划 20 分钟')");
    await page.click("#planList button[data-date]");
    ctx.assert(!(await page.eval("document.querySelector('#planPreview').hidden")), "预览显示取消项");
    await page.click("#planSave");
    await page.waitFor("document.querySelector('#planList').textContent.includes('这一周还没有计划')");
    const plan = await api.get(`/api/plan?start=${thisMonday}&end=${today}`);
    ctx.assertEqual(plan.body.data.items.length, 0, "今天的计划已删除");
  });

  await t("AI 解析结果只进入预览，确认后才保存", async () => {
    await page.click("#planNextWeek");
    await page.fill("#planText", "下周一三五跑步 20 分钟，周二四拉伸 10 分钟。");
    await page.click("#planAiBtn");
    await page.waitFor("!document.querySelector('#planPreview').hidden", 15000);
    const preview = await page.text("#planPreviewList");
    ctx.assert(preview.includes(nextMonday.slice(5)), "预览包含下周一的日期");

    await page.click("#planSave");
    await page.waitFor("document.querySelector('#planList').textContent.includes('计划 20 分钟')");
    const plan = await api.get(`/api/plan?start=${nextMonday}&end=${nextWednesday}`);
    ctx.assertEqual(plan.body.data.items.length, 2, "保存两条安排");
    ctx.assert(JSON.stringify(plan.body.data.items).includes("stretch"), "包含拉伸");
  });

  await t("另一个账号看不到这份计划", async () => {
    const other = createApi(base);
    await other.post("/api/register", { username: "计划旁观", password: "pass1234" });
    const plan = await other.get(`/api/plan?start=${nextMonday}&end=${nextWednesday}`);
    ctx.assertEqual(plan.body.data.items.length, 0, "别人看不到");
  });

  await server.stop();
}
