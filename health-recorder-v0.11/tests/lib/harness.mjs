// 真实 Chromium 检查工具：Node 标准库 + Chrome DevTools Protocol。
// 不依赖 Playwright/jsdom；每个测试用独立的临时用户目录，互不影响 localStorage。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const CHROME =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

export function startStaticServer(root) {  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    let filePath = path.join(root, urlPath === "/" ? "index.html" : urlPath);
    if (!filePath.startsWith(root)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    fs.readFile(filePath, (err, buf) => {
      if (err) {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "content-type": MIME[ext] || "application/octet-stream",
        "cache-control": "no-store"
      });
      res.end(buf);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}`,
        port,
        close: () => new Promise((r) => server.close(r))
      });
    });
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

async function waitForDevTools(port, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return res.json();
    } catch {
      // Chrome 还没启动好，继续等。
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("等待 Chrome DevTools 端口超时");
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method) {
        const list = this.listeners.get(msg.method) || [];
        list.forEach((fn) => fn(msg.params, msg.sessionId));
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP 超时: ${method}`));
        }
      }, 30000);
    });
  }
}

export async function launchBrowser() {
  if (!fs.existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}`);
  }
  const port = await freePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hr-chrome-"));
  const proc = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--disable-extensions",
      "--no-sandbox",
      "--hide-scrollbars",
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  const info = await waitForDevTools(port);
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  const cdp = new CDP(ws);

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });

  const session = {
    cdp,
    sessionId,
    async send(method, params = {}) {
      return cdp.send(method, params, sessionId);
    },
    async close() {
      try {
        ws.close();
      } catch {
        /* 忽略 */
      }
      proc.kill();
      await new Promise((r) => setTimeout(r, 300));
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        /* 临时目录可能被占用，忽略 */
      }
    }
  };

  await session.send("Page.enable");
  await session.send("Runtime.enable");
  await session.send("Network.enable");
  return session;
}

export function makePage(session) {
  const page = {
    session,
    async goto(url) {
      const loaded = new Promise((resolve) => {
        const handler = (params, sid) => {
          if (sid === session.sessionId) resolve();
        };
        session.cdp.on("Page.loadEventFired", handler);
        setTimeout(resolve, 8000);
      });
      await session.send("Page.navigate", { url });
      await loaded;
      await new Promise((r) => setTimeout(r, 120));
    },
    async reload() {
      const loaded = new Promise((resolve) => {
        session.cdp.on("Page.loadEventFired", () => resolve());
        setTimeout(resolve, 8000);
      });
      await session.send("Page.reload", { ignoreCache: true });
      await loaded;
      await new Promise((r) => setTimeout(r, 120));
    },
    async eval(expression) {
      const result = await session.send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true
      });
      if (result.exceptionDetails) {
        const text =
          result.exceptionDetails.exception?.description ||
          result.exceptionDetails.text ||
          "脚本执行失败";
        throw new Error(text);
      }
      return result.result.value;
    },
    async click(selector) {
      const ok = await page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        el.click();
        return true;
      })()`);
      if (!ok) throw new Error(`找不到可点击元素: ${selector}`);
      await new Promise((r) => setTimeout(r, 60));
    },
    async text(selector) {
      return page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        return el ? el.textContent.trim() : null;
      })()`);
    },
    async value(selector) {
      return page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        return el ? el.value : null;
      })()`);
    },
    async fill(selector, value, eventName = "input") {
      const ok = await page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        el.value = ${JSON.stringify(String(value))};
        el.dispatchEvent(new Event(${JSON.stringify(eventName)}, { bubbles: true }));
        return true;
      })()`);
      if (!ok) throw new Error(`找不到输入元素: ${selector}`);
      await new Promise((r) => setTimeout(r, 60));
    },
    async count(selector) {
      return page.eval(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
    },
    async waitFor(expression, timeoutMs = 5000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await page.eval(expression)) return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error(`等待条件超时: ${expression}`);
    },
    async setViewport(width, height, mobile = false) {
      await session.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile
      });
    },
    async screenshot(file) {
      const { data } = await session.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false
      });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data, "base64"));
      return file;
    }
  };
  return page;
}

// 带 Cookie 的 API 客户端，用于登录后调用受保护接口。
export function createApi(base) {
  let cookie = "";
  async function request(method, urlPath, body) {
    const headers = {};
    if (body) headers["content-type"] = "application/json";
    if (cookie) headers.cookie = cookie;
    const res = await fetch(base + urlPath, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const setCookies =
      typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const item of setCookies) {
      const pair = item.split(";")[0];
      if (pair.startsWith("hr_session=")) cookie = pair;
    }
    return { status: res.status, body: await res.json() };
  }
  return {
    get: (p) => request("GET", p),
    post: (p, b) => request("POST", p, b),
    put: (p, b) => request("PUT", p, b),
    patch: (p, b) => request("PATCH", p, b),
    del: (p) => request("DELETE", p),
    cookie: () => cookie
  };
}

export async function waitForAuthCard(page) {
  await page.waitFor(
    "document.querySelector('#authCard') && !document.querySelector('#authCard').hidden",
    10000
  );
}

export async function registerUi(page, base, username, password) {
  await page.goto(base + "/index.html");
  await waitForAuthCard(page);
  await page.fill("#authUsername", username);
  await page.fill("#authPassword", password);
  await page.click("#registerBtn");
  await page.waitFor(
    "document.querySelector('#appContent') && !document.querySelector('#appContent').hidden",
    10000
  );
}

export async function loginUi(page, base, username, password) {
  await page.goto(base + "/index.html");
  await waitForAuthCard(page);
  await page.fill("#authUsername", username);
  await page.fill("#authPassword", password);
  await page.click("#loginBtn");
  await page.waitFor(
    "document.querySelector('#appContent') && !document.querySelector('#appContent').hidden",
    10000
  );
}

// 启动 Python 同步版服务端（使用独立测试数据库），返回 URL 与停止函数。
export async function startAppServer(dbPath, options = {}) {
  const python = process.env.PYTHON || "python";
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const port = options.port || (await freePort());
  const proc = spawn(python, ["server/app.py", "--port", String(port), "--db", dbPath], {
    cwd: projectRoot,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...(options.env || {}) }
  });
  let stderr = "";
  proc.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) {
        return {
          url: `http://127.0.0.1:${port}`,
          port,
          stop: async () => {
            proc.kill();
            await new Promise((r) => setTimeout(r, 400));
          },
          stderr: () => stderr
        };
      }
    } catch {
      // 等待启动
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill();
  throw new Error("Python 服务端启动超时：" + stderr);
}
