// 生成作业用的 10 张界面截图（真实 Chromium，独立测试数据库，虚构数据）。
// 运行：node tests/make-screenshots.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startAppServer, createApi, loginUi, launchBrowser, makePage } from "./lib/harness.mjs";

const outDir = path.resolve("docs/screenshots");
fs.mkdirSync(outDir, { recursive: true });

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const stub = JSON.stringify({
  is_exercise_record: true,
  exercise_type: "run",
  record_date: "2020-04-01",
  duration_minutes: 32,
  distance_km: 5.2,
  missing_fields: [],
  warnings: ["日期来自图片"]
});

const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-shot-")), "shots.db");
const server = await startAppServer(dbPath, { env: { HR_AI_STUB_JSON: stub } });
const base = server.url;
const api = createApi(base);

const browser = await launchBrowser();
const page = makePage(browser);

const dateOf = (daysAgo) =>
  page.eval(`(() => {
    const d = new Date(Date.now() + 8 * 3600 * 1000 - ${daysAgo} * 86400000);
    const p = (n) => String(n).padStart(2, "0");
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
  })()`);

async function shot(name, opts = {}) {
  await new Promise((r) => setTimeout(r, 2900)); // 等提示条消失
  if (opts.scrollTo) {
    await page.eval(`document.querySelector(${JSON.stringify(opts.scrollTo)}).scrollIntoView({ block: "start" })`);
    if (opts.scrollOffset) {
      const delta = opts.scrollOffset;
      await page.eval(`window.scrollBy(0, ${delta})`);
    }
  } else {
    await page.eval("window.scrollTo(0, 0)");
  }
  await new Promise((r) => setTimeout(r, 500));
  await page.setViewport(390, opts.height || 900, true);
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot(path.join(outDir, name));
  console.log("saved", name);
}

const today = await dateOf(0);
const yesterday = await dateOf(1);

// 准备数据：第一个注册的账号是管理员；昵称改成“张骞”。
await api.post("/api/register", { username: "张骞", password: "pass1234" });
await api.post("/api/nickname", { nickname: "张骞" });
await api.post("/api/water", { date: today, id: "shot_w1", ml: 250 });
await api.post("/api/water", { date: today, id: "shot_w2", ml: 250 });
await api.post("/api/water", { date: today, id: "shot_w3", ml: 250 });
await api.post("/api/exercise", {
  date: today,
  id: "shot_e1",
  type: "run",
  km: 3.5,
  minutes: 30
});
await api.post("/api/water", { date: yesterday, id: "shot_y1", ml: 250 });
await api.post("/api/water", { date: yesterday, id: "shot_y2", ml: 250 });
await api.post("/api/exercise", {
  date: yesterday,
  id: "shot_y3",
  type: "run",
  km: 2,
  minutes: 15
});

await loginUi(page, base, "张骞", "pass1234");
await page.goto(base + "/index.html?date=" + today);
await page.waitFor("document.querySelector('#waterTotal').textContent === '750 ml'");

// 1. 首页
await shot("01-home.png", { height: 1300 });

// 2. 历史补记：昨天
await page.click("#dateYesterday");
await page.waitFor("document.querySelector('#waterTotal').textContent === '500 ml'");
await shot("02-history.png", { scrollTo: "#waterTitle", height: 980 });

// 3. 每日目标：今天再加 200 与 300，把目标改为 1000
await page.click("#dateToday");
await page.waitFor("document.querySelector('#waterTotal').textContent === '750 ml'");
await page.fill("#waterMl", "200");
await page.click("#waterForm button[type=submit]");
await page.waitFor("document.querySelector('#waterTotal').textContent === '950 ml'");
await page.fill("#waterMl", "300");
await page.click("#waterForm button[type=submit]");
await page.waitFor("document.querySelector('#waterTotal').textContent === '1250 ml'");
await page.fill("#goalInput", "1000");
await page.click("#saveGoal");
await page.waitFor("document.querySelector('#waterPercent').textContent === '125%'");
await shot("03-daily-goal.png", { scrollTo: "#waterTitle", height: 1000 });

// 4. 最近 7 天统计
await shot("04-seven-day-stats.png", { scrollTo: "#statsCard", height: 1250 });

// 5. PWA 离线提示：先确认 service worker 已接管页面，再断网刷新
await page.eval("navigator.serviceWorker.ready.then(() => true)");
await page.reload();
await page.waitFor("document.querySelector('#waterTotal').textContent === '1250 ml'", 10000);
await page.session.send("Network.emulateNetworkConditions", {
  offline: true,
  latency: 0,
  downloadThroughput: 0,
  uploadThroughput: 0
});
await page.reload();
await page.waitFor(
  "document.querySelector('#netStatus') && document.querySelector('#netStatus').textContent.includes('当前离线')",
  15000
);
await shot("05-pwa-offline.png", { height: 1450 });
await page.session.send("Network.emulateNetworkConditions", {
  offline: false,
  latency: 0,
  downloadThroughput: -1,
  uploadThroughput: -1
});
await page.eval("window.dispatchEvent(new Event('online'))");
await page.waitFor("document.querySelector('#waterTotal').textContent === '1250 ml'", 10000);

// 6. 登录页
await page.click("#logoutBtn");
await page.waitFor("!document.querySelector('#authCard').hidden");
await shot("06-login.png", { height: 900 });

// 重新登录
await page.fill("#authUsername", "张骞");
await page.fill("#authPassword", "pass1234");
await page.click("#loginBtn");
await page.waitFor("!document.querySelector('#appContent').hidden", 10000);
await page.waitFor("document.querySelector('#waterTotal').textContent === '1250 ml'", 10000);

// 7. 图片录入草稿
await page.eval("document.querySelector('#aiBox').open = true");
await page.eval(`(() => {
  const bin = atob(${JSON.stringify(PNG)});
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const file = new File([bytes], "run.png", { type: "image/png" });
  const dt = new DataTransfer();
  dt.items.add(file);
  const input = document.querySelector("#imageInput");
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
})()`);
await page.waitFor("!document.querySelector('#recognizeBtn').disabled");
await page.click("#recognizeBtn");
await page.waitFor("!document.querySelector('#aiDraft').hidden", 15000);
await shot("07-image-draft.png", { scrollTo: "#aiBox", height: 1250 });
await page.click("#cancelDraft");
await page.eval("document.querySelector('#aiBox').open = false");

// 8. 运动计划：本周今天安排 40 分钟跑步，已有 30 分钟实际记录
await page.click("#planThisWeek");
await page.waitFor("document.querySelector('#planRange').textContent.length > 0");
await page.fill("#planDate", today);
await page.fill("#planType", "run", "change");
await page.fill("#planMinutes", "40");
await page.click("#planAdd");
await page.waitFor("!document.querySelector('#planPreview').hidden");
await page.click("#planSave");
await page.waitFor(
  "document.querySelector('#planList').textContent.includes('计划 40 分钟')",
  10000
);
await shot("08-exercise-plan.png", { scrollTo: "#planCard", height: 1100 });

// 9. 修改时长（产生反馈编号）后再次进入编辑态
await page.eval("document.querySelector('#exerciseList button[data-action=edit-exercise]').click()");
await page.fill("#exerciseList input[type=number]", "25");
await page.click("#exerciseList button[data-action='save-edit']");
await page.waitFor("document.querySelector('#exerciseDuration').textContent === '25 分钟'");
await page.waitFor("!document.querySelector('#attemptInfo').hidden");
await page.eval("document.querySelector('#exerciseList button[data-action=edit-exercise]').click()");
await shot("09-edit-duration.png", { scrollTo: "#exerciseList", scrollOffset: -170, height: 900 });

// 10. 管理员诊断
const attemptId = (await page.text("#attemptIdText")).trim();
await page.fill("#diagInput", attemptId);
await page.click("#diagBtn");
await page.waitFor("document.querySelector('#diagResult').children.length > 0", 10000);
await shot("10-diagnostics.png", { scrollTo: "#diagnosticsCard", height: 1200 });

console.log("attemptId", attemptId);
const events = await page.eval(
  "[...document.querySelectorAll('#diagResult li')].map(li => li.textContent).join(' | ')"
);
console.log("events", events);
await browser.close();
await server.stop();
