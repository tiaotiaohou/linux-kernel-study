// 备份恢复演练：真实复制数据库、删除原库、从备份恢复并核对记录。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { startAppServer, createApi } from "./lib/harness.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hr-restore-"));
const dbPath = path.join(dir, "health.db");
const backupPath = path.join(dir, "health.db.bak");

const first = await startAppServer(dbPath);
const api = createApi(first.url);
await api.post("/api/register", { username: "恢复测试", password: "pass1234" });
await api.post("/api/water", { date: "2020-09-01", id: "restore_w1", ml: 250 });
await api.post("/api/exercise", {
  date: "2020-09-01",
  id: "restore_e1",
  type: "run",
  km: 3,
  minutes: 20
});
const before = await api.get("/api/day?date=2020-09-01");
await first.stop();

// 停止服务后做一次 WAL 检查点，再复制 .db；这是“先停服务、再复制数据库”的真实做法。
const py = process.env.PYTHON || "python";
const checkpoint = spawnSync(
  py,
  ["-c", "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute('PRAGMA wal_checkpoint(TRUNCATE)'); c.close()", dbPath],
  { encoding: "utf8" }
);
if (checkpoint.status !== 0) {
  console.error("checkpoint failed", checkpoint.stderr);
  process.exit(1);
}

fs.copyFileSync(dbPath, backupPath);
fs.rmSync(dbPath, { force: true });
fs.rmSync(dbPath + "-wal", { force: true });
fs.rmSync(dbPath + "-shm", { force: true });

// 从备份恢复：把备份文件复制回原位置。
fs.copyFileSync(backupPath, dbPath);

const second = await startAppServer(dbPath);
const restored = createApi(second.url);
await restored.post("/api/login", { username: "恢复测试", password: "pass1234" });
const after = await restored.get("/api/day?date=2020-09-01");

const ok =
  before.body.data.water.length === after.body.data.water.length &&
  before.body.data.exercise.length === after.body.data.exercise.length &&
  after.body.data.water[0].ml === 250 &&
  after.body.data.exercise[0].minutes === 20;

await second.stop();
console.log(
  JSON.stringify(
    {
      ok,
      before: { water: before.body.data.water.length, exercise: before.body.data.exercise.length },
      after: { water: after.body.data.water.length, exercise: after.body.data.exercise.length },
      dbBytes: fs.statSync(backupPath).size
    },
    null,
    2
  )
);
process.exit(ok ? 0 : 1);
