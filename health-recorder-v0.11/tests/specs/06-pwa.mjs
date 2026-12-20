// 05 PWA 检查：manifest、图标、service worker、离线壳页面、文档与 Skill。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startAppServer, registerUi } from "../lib/harness.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function pngSize(buffer) {
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

export default async function (page, ctx) {
  const t = ctx.test;
  const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hr-db-")), "test.db");
  const server = await startAppServer(dbPath);
  const base = server.url;

  await t("P1 manifest 可解析且字段正确", async () => {
    const res = await fetch(base + "/manifest.webmanifest");
    ctx.assertEqual(res.status, 200, "状态码");
    ctx.assert((res.headers.get("content-type") || "").includes("manifest"), "content-type");
    const manifest = await res.json();
    ctx.assertEqual(manifest.name, "健康记录", "name");
    ctx.assertEqual(manifest.short_name, "健康记录", "short_name");
    ctx.assertEqual(manifest.display, "standalone", "display");
    ctx.assertEqual(manifest.start_url, "./index.html", "start_url");
    ctx.assertEqual(manifest.theme_color, "#2563eb", "theme_color");
    ctx.assertEqual(manifest.icons.length, 3, "图标数量");
  });

  await t("P2 三个图标尺寸正确", async () => {
    for (const size of [180, 192, 512]) {
      const res = await fetch(`${base}/icons/icon-${size}.png`);
      ctx.assertEqual(res.status, 200, `icon-${size} 状态`);
      const buf = Buffer.from(await res.arrayBuffer());
      const actual = pngSize(buf);
      ctx.assertEqual(actual.width, size, `icon-${size} 宽`);
      ctx.assertEqual(actual.height, size, `icon-${size} 高`);
    }
  });

  await t("P3 service worker 注册并缓存壳资源", async () => {
    await registerUi(page, base, "PWA测试", "pass1234");
    await page.waitFor("navigator.serviceWorker.ready.then(() => true)", 15000);
    const keys = await page.eval(`caches.keys().then(keys => keys)`);
    ctx.assertEqual(keys.length >= 1, true, "存在缓存: " + JSON.stringify(keys));
    const cached = await page.eval(`(async () => {
      const names = await caches.keys();
      const cache = await caches.open(names[0]);
      const list = await cache.keys();
      return list.map((req) => new URL(req.url).pathname);
    })()`);
    for (const asset of ["/index.html", "/app.js", "/styles.css", "/manifest.webmanifest", "/icons/icon-192.png"]) {
      ctx.assert(cached.includes(asset), `缓存包含 ${asset}，实际 ${cached.join(",")}`);
    }
  });

  await t("P4 业务接口不进入缓存", async () => {
    await page.eval("fetch('/api/day?date=2020-01-01').then(r => r.json())");
    const hit = await page.eval(`(async () => {
      const names = await caches.keys();
      for (const name of names) {
        const cache = await caches.open(name);
        const match = await cache.match('/api/day?date=2020-01-01');
        if (match) return true;
      }
      return false;
    })()`);
    ctx.assertEqual(hit, false, "API 未被缓存");
  });

  await t("P5 离线刷新仍能打开页面并提示，不显示 0", async () => {
    await page.session.send("Network.emulateNetworkConditions", {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0
    });
    await page.reload();
    await page.waitFor(
      "document.body && document.querySelector('#netStatus') && document.querySelector('#netStatus').textContent.includes('当前离线')",
      15000
    );
    ctx.assertEqual(await page.text("#waterTotal"), "—", "饮水不显示 0");
    ctx.assertEqual(await page.text("#exerciseCount"), "—", "运动不显示 0");
    ctx.assert((await page.text("#statsRange")).includes("暂时读不到统计"), "统计提示");
    ctx.assertEqual(await page.eval("navigator.onLine"), false, "navigator.onLine 为 false");
  });

  await t("P6 恢复网络后自动重新读取", async () => {
    await page.session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    await page.eval("window.dispatchEvent(new Event('online'))");
    await page.waitFor("document.querySelector('#waterTotal').textContent === '0 ml'", 10000);
    ctx.assertEqual(await page.text("#waterTotal"), "0 ml", "恢复后显示 0");
  });

  await t("P7 文档与 Skill 存在且包含关键内容", async () => {
    const readme = fs.readFileSync(path.join(projectRoot, "README.md"), "utf8");
    ctx.assert(readme.includes("python server/app.py"), "README 启动命令");
    ctx.assert(readme.includes("node tests/run.mjs"), "README 测试入口");
    const agents = fs.readFileSync(path.join(projectRoot, "AGENTS.md"), "utf8");
    ctx.assert(agents.includes("已验证"), "AGENTS 含证据规则");
    const skill = fs.readFileSync(
      path.join(projectRoot, ".opencode/skills/version-release/SKILL.md"),
      "utf8"
    );
    ctx.assert(skill.includes("只保存") && skill.includes("发布"), "Skill 含保存与发布");
    ctx.assert(skill.includes("backups/") && skill.includes("releases/"), "Skill 含排除项");
  });

  await server.stop();
}
