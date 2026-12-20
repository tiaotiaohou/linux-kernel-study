// 10 修改运动时长：取消不保存、保存后列表与统计更新、刷新与删除。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startAppServer, createApi, loginUi } from "../lib/harness.mjs";

export default async function (page, ctx) {
  const t = ctx.test;
  const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "edit.db");
  const server = await startAppServer(dbPath);
  const base = server.url;
  const api = createApi(base);
  const date = "2020-07-01";

  let recordB = null;

  await t("准备两条散步：4 公里 20 分钟、6 公里 30 分钟", async () => {
    await api.post("/api/register", { username: "编辑测试", password: "pass1234" });
    const a = await api.post("/api/exercise", {
      date,
      id: "edit_a",
      type: "walk",
      km: 4,
      minutes: 20
    });
    const b = await api.post("/api/exercise", {
      date,
      id: "edit_b",
      type: "walk",
      km: 6,
      minutes: 30
    });
    ctx.assertEqual(a.status, 200, "A 创建");
    ctx.assertEqual(b.status, 200, "B 创建");
    recordB = b.body.data.record;
    await loginUi(page, base, "编辑测试", "pass1234");
    await page.goto(base + "/index.html?date=" + date);
    await page.waitFor("document.querySelector('#exerciseDuration').textContent === '50 分钟'");
  });

  await t("改成 15 分钟后取消：合计仍 50，记录仍两条", async () => {
    await page.click("#exerciseList li:first-child button[data-action='edit-exercise']");
    await page.fill("#exerciseList input[type=number]", "15");
    await page.click("#exerciseList button[data-action='cancel-edit']");
    ctx.assertEqual(await page.text("#exerciseDuration"), "50 分钟", "取消后合计不变");
    const day = await api.get("/api/day?date=" + date);
    ctx.assertEqual(day.body.data.exercise.length, 2, "两条记录");
    ctx.assertEqual(
      day.body.data.exercise.reduce((s, r) => s + r.minutes, 0),
      50,
      "API 合计 50"
    );
  });

  await t("保存 15 分钟：合计 35，距离仍 10 公里，A 不变", async () => {
    await page.click("#exerciseList li:first-child button[data-action='edit-exercise']");
    await page.fill("#exerciseList input[type=number]", "15");
    await page.click("#exerciseList button[data-action='save-edit']");
    await page.waitFor("document.querySelector('#exerciseDuration').textContent === '35 分钟'");
    const day = await api.get("/api/day?date=" + date);
    const totalKm = day.body.data.exercise.reduce((s, r) => s + r.km, 0);
    ctx.assertEqual(totalKm, 10, "距离合计仍是 10 公里");
    const a = day.body.data.exercise.find((r) => r.id === "edit_a");
    ctx.assertEqual(a.minutes, 20, "A 保持 20 分钟");
    const b = day.body.data.exercise.find((r) => r.id === "edit_b");
    ctx.assertEqual(b.minutes, 15, "B 改为 15 分钟");
    ctx.assertEqual(b.version, 1, "B 版本 +1");
  });

  await t("该日统计为 35 分钟", async () => {
    const stats = await api.get(`/api/stats?days=1&end=${date}`);
    ctx.assertEqual(stats.body.data.days[0].exercise_minutes, 35, "统计 35");
  });

  await t("刷新后仍为 35", async () => {
    await page.reload();
    await page.waitFor("document.querySelector('#exerciseDuration').textContent === '35 分钟'");
    ctx.assertEqual(await page.text("#exerciseDuration"), "35 分钟", "刷新保持");
  });

  await t("删除 B 后只剩 20 分钟，刷新仍 20", async () => {
    await page.click("#exerciseList li:first-child button[data-action='undo-exercise']");
    await page.waitFor("document.querySelector('#exerciseDuration').textContent === '20 分钟'");
    await page.reload();
    await page.waitFor("document.querySelector('#exerciseDuration').textContent === '20 分钟'");
    ctx.assertEqual(await page.text("#exerciseDuration"), "20 分钟", "删除后 20");
    const day = await api.get("/api/day?date=" + date);
    ctx.assertEqual(day.body.data.exercise.length, 1, "剩一条");
  });

  await t("服务端拒绝非法分钟与缺失版本号", async () => {
    const bad = await api.patch("/api/exercise/" + recordB.id, {
      minutes: 0,
      baseVersion: 1,
      attemptId: "att_bad_001"
    });
    ctx.assertEqual(bad.status, 400, "0 分钟被拒绝");
    const noVersion = await api.patch("/api/exercise/" + recordB.id, {
      minutes: 10,
      baseVersion: -1,
      attemptId: "att_bad_002"
    });
    ctx.assertEqual(noVersion.status, 400, "非法版本号被拒绝");
  });

  await server.stop();
}
