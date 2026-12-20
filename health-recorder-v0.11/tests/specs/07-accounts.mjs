// 06 多账号：注册登录、按账号隔离、越权拒绝、退出清理、旧记录不分配。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startAppServer, createApi, loginUi } from "../lib/harness.mjs";

export default async function (page, ctx) {
  const t = ctx.test;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hr-accounts-"));
  const dbPath = path.join(tmpDir, "legacy.db");

  // 先造一个 02/03 版的旧数据库：旧表、旧目标、一条没有归属的旧记录。
  const legacyScript = `
import sqlite3, sys
conn = sqlite3.connect(sys.argv[1])
conn.executescript('''
CREATE TABLE IF NOT EXISTS water (id TEXT PRIMARY KEY, date TEXT NOT NULL, ts INTEGER NOT NULL, ml INTEGER NOT NULL DEFAULT 250, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS exercise (id TEXT PRIMARY KEY, date TEXT NOT NULL, ts INTEGER NOT NULL, type TEXT NOT NULL, km REAL, minutes INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS daily_goal (date TEXT PRIMARY KEY, goal INTEGER NOT NULL, updated_at INTEGER NOT NULL);
''')
conn.execute("INSERT INTO water(id, date, ts, ml, created_at) VALUES('legacy1','2020-01-01',1577836800000,250,1)")
conn.execute("INSERT INTO daily_goal(date, goal, updated_at) VALUES('2020-01-01',1500,1)")
conn.commit()
`;
  const py = process.env.PYTHON || "python";
  const seeded = spawnSync(py, ["-c", legacyScript, dbPath], { encoding: "utf8" });
  ctx.assertEqual(seeded.status, 0, "旧数据库准备失败: " + (seeded.stderr || ""));

  const server = await startAppServer(dbPath);
  const base = server.url;
  const zhou = createApi(base);
  const lin = createApi(base);

  await t("注册两个账号，用户名重复被拒绝", async () => {
    const a = await zhou.post("/api/register", { username: "小周", password: "pass1234" });
    ctx.assertEqual(a.status, 200, "小周注册");
    const b = await lin.post("/api/register", { username: "小林", password: "pass1234" });
    ctx.assertEqual(b.status, 200, "小林注册");
    const dup = await createApi(base).post("/api/register", { username: "小周", password: "pass1234" });
    ctx.assertEqual(dup.status, 409, "重复用户名 409");
  });

  await t("密码错误被拒绝", async () => {
    const bad = await createApi(base).post("/api/login", { username: "小周", password: "wrongpass" });
    ctx.assertEqual(bad.status, 401, "错误密码 401");
    ctx.assert(!bad.body.data, "不返回用户信息");
  });

  await t("两个账号的记录互相不可见", async () => {
    await zhou.post("/api/water", { date: "2020-06-01", id: "zhou_w1", ml: 250 });
    await lin.post("/api/water", { date: "2020-06-01", id: "lin_w1", ml: 500 });
    const z = await zhou.get("/api/day?date=2020-06-01");
    const l = await lin.get("/api/day?date=2020-06-01");
    ctx.assertEqual(z.body.data.water.length, 1, "小周 1 条");
    ctx.assertEqual(l.body.data.water.length, 1, "小林 1 条");
    ctx.assertEqual(z.body.data.water[0].ml, 250, "小周的是自己的 250");
    ctx.assertEqual(l.body.data.water[0].ml, 500, "小林的是自己的 500");
  });

  await t("越权删除：小林删不掉小周的记录", async () => {
    const del = await lin.del("/api/water/zhou_w1");
    ctx.assertEqual(del.status, 404, "返回 404");
    const z = await zhou.get("/api/day?date=2020-06-01");
    ctx.assertEqual(z.body.data.water.length, 1, "小周记录仍在");
  });

  await t("昵称与每日目标按账号分别保存", async () => {
    await zhou.post("/api/nickname", { nickname: "周周" });
    await zhou.put("/api/goal", { date: "2020-06-01", goal: 1200 });
    const z = await zhou.get("/api/day?date=2020-06-01");
    const l = await lin.get("/api/day?date=2020-06-01");
    ctx.assertEqual(z.body.data.nickname, "周周", "小周昵称");
    ctx.assertEqual(l.body.data.nickname, "朋友", "小林仍是默认昵称");
    ctx.assertEqual(z.body.data.goal, 1200, "小周目标 1200");
    ctx.assertEqual(l.body.data.goal, 2000, "小林目标 2000");
  });

  await t("统计只计算当前账号", async () => {
    const z = await zhou.get("/api/stats?days=7&end=2020-06-01");
    const l = await lin.get("/api/stats?days=7&end=2020-06-01");
    ctx.assertEqual(z.body.data.summary.water_total, 250, "小周 250");
    ctx.assertEqual(l.body.data.summary.water_total, 500, "小林 500");
  });

  await t("退出后会话失效，未登录不能读取", async () => {
    const out = await zhou.post("/api/logout", {});
    ctx.assertEqual(out.status, 200, "退出成功");
    const me = await zhou.get("/api/me");
    ctx.assertEqual(me.body.data.authenticated, false, "会话已失效");
    const day = await zhou.get("/api/day?date=2020-06-01");
    ctx.assertEqual(day.status, 401, "退出后读记录 401");
  });

  await t("旧记录保持未归属：任何账号都看不到，也不被删除", async () => {
    const z = await createApi(base);
    await z.post("/api/login", { username: "小周", password: "pass1234" });
    const day = await z.get("/api/day?date=2020-01-01");
    ctx.assertEqual(day.body.data.water.length, 0, "旧记录不可见");
    ctx.assertEqual(day.body.data.goal, 2000, "旧目标不生效");
    const check = spawnSync(
      py,
      [
        "-c",
        "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); print(c.execute(\"select count(*) from water where user_id is null\").fetchone()[0], c.execute(\"select count(*) from daily_goal_legacy\").fetchone()[0])",
        dbPath
      ],
      { encoding: "utf8" }
    );
    ctx.assertEqual(check.stdout.trim(), "1 1", "未归属数据仍在: " + check.stdout);
  });

  await t("Bearer 令牌可访问接口（供小程序使用，不依赖 Cookie）", async () => {
    const c = createApi(base);
    const login = await c.post("/api/login", { username: "小林", password: "pass1234" });
    const token = login.body.data.token;
    ctx.assert(typeof token === "string" && token.length > 20, "登录返回 token");
    const res = await fetch(base + "/api/day?date=2020-06-01", {
      headers: { Authorization: "Bearer " + token }
    });
    const body = await res.json();
    ctx.assertEqual(res.status, 200, "Bearer 可读取");
    ctx.assertEqual(body.data.water[0].ml, 500, "读到小林自己的 500");
    const bad = await fetch(base + "/api/day?date=2020-06-01", {
      headers: { Authorization: "Bearer wrong-token" }
    });
    ctx.assertEqual(bad.status, 401, "错误令牌 401");
  });

  await t("小程序入口文件齐全且复用同一接口", async () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
    for (const file of [
      "miniprogram/app.js",
      "miniprogram/app.json",
      "miniprogram/app.wxss",
      "miniprogram/project.config.json",
      "miniprogram/utils/api.js",
      "miniprogram/pages/index/index.js",
      "miniprogram/pages/index/index.wxml",
      "miniprogram/pages/login/login.js",
      "miniprogram/pages/login/login.wxml"
    ]) {
      ctx.assert(fs.existsSync(path.join(root, file)), "缺少 " + file);
    }
    const appJson = JSON.parse(fs.readFileSync(path.join(root, "miniprogram/app.json"), "utf8"));
    ctx.assertEqual(appJson.pages.length, 2, "两个页面");
    const apiFile = fs.readFileSync(path.join(root, "miniprogram/utils/api.js"), "utf8");
    ctx.assert(apiFile.includes("wx.request") && apiFile.includes("Bearer"), "使用 wx.request 与 Bearer");
    ctx.assert(!apiFile.includes("DEEPSEEK") && !apiFile.includes("AppSecret"), "小程序不含密钥");
  });

  await t("浏览器：两个账号分别登录，界面数据不串", async () => {
    await loginUi(page, base, "小周", "pass1234");
    await page.goto(base + "/index.html?date=2020-06-01");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '250 ml'");
    ctx.assert((await page.text("#accountLabel")).includes("小周"), "显示账号名");
    ctx.assertEqual(await page.text("#greeting"), "你好，周周", "小周昵称");

    await page.click("#logoutBtn");
    await page.waitFor("!document.querySelector('#authCard').hidden");
    ctx.assert(await page.eval("document.querySelector('#appContent').hidden"), "退出后隐藏应用");

    await page.fill("#authUsername", "小林");
    await page.fill("#authPassword", "pass1234");
    await page.click("#loginBtn");
    await page.waitFor("!document.querySelector('#appContent').hidden");
    await page.goto(base + "/index.html?date=2020-06-01");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '500 ml'");
    ctx.assertEqual(await page.text("#greeting"), "你好，朋友", "小林看不到小周的昵称");
  });

  await server.stop();
}
