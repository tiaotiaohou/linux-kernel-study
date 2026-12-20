// 统一测试入口：node tests/run.mjs [--spec=02]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startStaticServer, launchBrowser, makePage } from "./lib/harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const only = process.argv.find((a) => a.startsWith("--spec="))?.split("=")[1];

const specFiles = fs
  .readdirSync(path.join(__dirname, "specs"))
  .filter((f) => f.endsWith(".mjs"))
  .sort()
  .filter((f) => !only || f.startsWith(only));

const results = [];
let currentSpec = "";

async function run() {
  const server = await startStaticServer(root);
  const browser = await launchBrowser();
  const page = makePage(browser);

  const ctx = {
    url: server.url,
    async reset() {
      await page.goto(server.url + "/index.html");
      await page.eval("localStorage.clear(); sessionStorage.clear();");
      await page.reload();
    },
    test(name, fn) {
      results.push({ spec: currentSpec, name, status: "running" });
      return (async () => {
        const started = Date.now();
        try {
          await fn();
          results[results.length - 1].status = "pass";
        } catch (error) {
          results[results.length - 1].status = "fail";
          results[results.length - 1].error = String(error && error.stack ? error.stack : error);
        }
        results[results.length - 1].ms = Date.now() - started;
      })();
    },
    assert(condition, message) {
      if (!condition) throw new Error("断言失败: " + message);
    },
    assertEqual(actual, expected, message) {
      if (actual !== expected) {
        throw new Error(`断言失败: ${message}（期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}）`);
      }
    }
  };

  for (const file of specFiles) {
    currentSpec = file.replace(/\.mjs$/, "");
    const mod = await import(pathToFileURL(path.join(__dirname, "specs", file)).href);
    console.log(`\n=== ${currentSpec} ===`);
    try {
      await mod.default(page, ctx);
    } catch (error) {
      results.push({ spec: currentSpec, name: "<spec 执行>", status: "fail", error: String(error) });
    }
  }

  await page.screenshot(path.join(root, "tests", "screenshots", "last.png")).catch(() => {});
  const counts = results.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});
  console.log("\n=== 结果 ===");
  for (const r of results) {
    const mark = r.status === "pass" ? "PASS" : r.status === "fail" ? "FAIL" : "....";
    console.log(`${mark}  ${r.spec}  ${r.name}${r.status === "fail" ? "\n      " + r.error.split("\n")[0] : ""}`);
  }
  console.log(`\n通过 ${counts.pass || 0} 项，失败 ${counts.fail || 0} 项，共 ${results.length} 项`);
  fs.mkdirSync(path.join(root, "tests"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "tests", "last-run.json"),
    JSON.stringify({ at: new Date().toISOString(), counts, results }, null, 2)
  );

  await browser.close();
  await server.close();
  process.exit(counts.fail ? 1 : 0);
}

run().catch((error) => {
  console.error(error);
  process.exit(2);
});
