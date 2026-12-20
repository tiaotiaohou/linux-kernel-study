// 08 图片录入：无 Key 降级、字段校验、识别草稿确认后才保存。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startAppServer, createApi, registerUi } from "../lib/harness.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const draftStub = JSON.stringify({
  is_exercise_record: true,
  exercise_type: "run",
  record_date: "2020-04-01",
  duration_minutes: 32,
  distance_km: 5.2,
  missing_fields: [],
  warnings: ["日期来自图片"]
});

export default async function (page, ctx) {
  const t = ctx.test;
  const py = process.env.PYTHON || "python";

  const serverA = await startAppServer(
    path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "a.db")
  );
  const baseA = serverA.url;
  const apiA = createApi(baseA);

  await t("未登录不能调用识别接口", async () => {
    const anonymous = createApi(baseA);
    const res = await anonymous.post("/api/ai/image", { image: "data:image/png;base64," + PNG });
    ctx.assertEqual(res.status, 401, "未登录 401");
  });

  await t("没有 DEEPSEEK_API_KEY 时明确降级为 503", async () => {
    await apiA.post("/api/register", { username: "图片测试", password: "pass1234" });
    const res = await apiA.post("/api/ai/image", { image: "data:image/png;base64," + PNG });
    ctx.assertEqual(res.status, 503, "未配置 Key 返回 503");
    ctx.assert(res.body.error.includes("DEEPSEEK_API_KEY"), "提示缺少 Key");
    ctx.assert(res.body.error.includes("手动"), "提示仍可手动录入");
  });

  await t("非法图片格式与超大内容被拒绝", async () => {
    const bad = await apiA.post("/api/ai/image", { image: "not-an-image" });
    ctx.assertEqual(bad.status, 400, "非法格式 400");
    const big = await apiA.post("/api/ai/image", {
      image: "data:image/png;base64," + "A".repeat(7 * 1024 * 1024)
    });
    ctx.assertEqual(big.status, 413, "超大图片 413");
  });

  await t("识别结果字段校验：类型/日期/单位/范围不合法时置空", async () => {
    const code = `
import json, sys
sys.path.insert(0, "server")
import app
sample = {
  "is_exercise_record": True,
  "exercise_type": "swim",
  "record_date": "2020-13-01",
  "duration_minutes": 32.5,
  "distance_km": "5.2",
  "missing_fields": ["exercise_type", "hack"],
  "warnings": ["a", 3]
}
out = app.validate_image_draft(json.dumps(sample))
print(json.dumps(out, ensure_ascii=False))
`;
    const run = spawnSync(py, ["-c", code], { cwd: projectRoot, encoding: "utf8" });
    ctx.assertEqual(run.status, 0, "脚本执行失败: " + run.stderr);
    const out = JSON.parse(run.stdout.trim());
    ctx.assertEqual(out.exercise_type, null, "未知类型置空");
    ctx.assertEqual(out.record_date, null, "非法日期置空");
    ctx.assertEqual(out.duration_minutes, null, "小数分钟置空");
    ctx.assertEqual(out.distance_km, null, "字符串距离置空");
    ctx.assertEqual(JSON.stringify(out.missing_fields), JSON.stringify(["exercise_type"]), "缺失字段白名单");
    ctx.assertEqual(JSON.stringify(out.warnings), JSON.stringify(["a"]), "警告只保留文字");
  });

  await t("计划草稿校验：把“下周一三五跑步”展开为 5 条", async () => {
    const code = `
import json, sys
sys.path.insert(0, "server")
import app
from datetime import datetime, timedelta
start = datetime.now(app.SHANGHAI) + timedelta(days=1)
def d(offset):
    return (start + timedelta(days=offset)).strftime("%Y-%m-%d")
items = [
  {"date": d(0), "exercise_type": "run", "target_minutes": 20},
  {"date": d(2), "exercise_type": "run", "target_minutes": 20},
  {"date": d(4), "exercise_type": "run", "target_minutes": 20},
  {"date": d(1), "exercise_type": "stretch", "target_minutes": 10},
  {"date": d(3), "exercise_type": "stretch", "target_minutes": 10},
  {"date": "bad", "exercise_type": "run", "target_minutes": 20}
]
out = app.validate_plan_draft(json.dumps({"action": "propose", "items": items, "questions": [], "warnings": []}))
print(json.dumps(out, ensure_ascii=False))
`;
    const run = spawnSync(py, ["-c", code], { cwd: projectRoot, encoding: "utf8" });
    ctx.assertEqual(run.status, 0, "脚本执行失败: " + run.stderr);
    const out = JSON.parse(run.stdout.trim());
    ctx.assertEqual(out.items.length, 5, "保留 5 条合法安排");
    ctx.assertEqual(out.action, "propose", "动作");
  });

  await t("识别草稿只在确认后写入，且保存的是修改后的值", async () => {
    const serverB = await startAppServer(
      path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "b.db"),
      { env: { HR_AI_STUB_JSON: draftStub } }
    );
    const baseB = serverB.url;
    try {
      await registerUi(page, baseB, "识别测试", "pass1234");
      const apiB = createApi(baseB);
      await apiB.post("/api/login", { username: "识别测试", password: "pass1234" });

      await page.goto(baseB + "/index.html?date=2020-04-01");
      await page.waitFor("document.querySelector('#waterTotal').textContent === '0 ml'");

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
      ctx.assertEqual(await page.value("#draftKm"), "5.2", "距离 5.2");
      ctx.assertEqual(await page.value("#draftMinutes"), "32", "时长 32");
      ctx.assertEqual(await page.value("#draftDate"), "2020-04-01", "日期");

      const before = await apiB.get("/api/day?date=2020-04-01");
      ctx.assertEqual(before.body.data.exercise.length, 0, "确认前没有写入");

      await page.fill("#draftMinutes", "30");
      await page.click("#confirmDraft");
      await page.waitFor("document.querySelector('#exerciseCount').textContent === '1 次'");
      const after = await apiB.get("/api/day?date=2020-04-01");
      ctx.assertEqual(after.body.data.exercise.length, 1, "确认后一条");
      ctx.assertEqual(after.body.data.exercise[0].minutes, 30, "保存修改后的 30 分钟");
      ctx.assertEqual(after.body.data.exercise[0].km, 5.2, "距离 5.2");
    } finally {
      await serverB.stop();
    }
  });

  await t("取消识别草稿不写入记录", async () => {
    const serverC = await startAppServer(
      path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "c.db"),
      { env: { HR_AI_STUB_JSON: draftStub } }
    );
    const baseC = serverC.url;
    try {
      await registerUi(page, baseC, "取消测试", "pass1234");
      const apiC = createApi(baseC);
      await apiC.post("/api/login", { username: "取消测试", password: "pass1234" });
      await page.goto(baseC + "/index.html?date=2020-04-02");
      await page.waitFor("document.querySelector('#waterTotal').textContent === '0 ml'");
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
      await page.click("#cancelDraft");
      ctx.assert(await page.eval("document.querySelector('#aiDraft').hidden"), "草稿已关闭");
      const day = await apiC.get("/api/day?date=2020-04-02");
      ctx.assertEqual(day.body.data.exercise.length, 0, "取消未写入");
    } finally {
      await serverC.stop();
    }
  });

  await serverA.stop();
}
