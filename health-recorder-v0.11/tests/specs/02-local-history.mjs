// 02 A 本地历史版检查（对应 spec.md 的 A1–A8 与 F1–F7）。
export default async function (page, ctx) {
  const t = ctx.test;

  const setDate = async (value) => {
    await page.fill("#dateInput", value, "change");
  };

  const todayKey = () =>
    page.eval(`(() => {
      const d = new Date(Date.now() + 8 * 3600 * 1000);
      const p = (n) => String(n).padStart(2, "0");
      return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
    })()`);

  const shift = (key, days) =>
    page.eval(`(() => {
      const t = Date.parse(${JSON.stringify(key)} + "T00:00:00+08:00") + ${days} * 86400000;
      const d = new Date(t + 8 * 3600 * 1000);
      const p = (n) => String(n).padStart(2, "0");
      return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
    })()`);

  await t("A1 首次打开默认今天、0 ml、v0.2A", async () => {
    await ctx.reset();
    const today = await todayKey();
    ctx.assertEqual(await page.value("#dateInput"), today, "默认日期");
    ctx.assertEqual(await page.text("#waterTotal"), "0 ml", "饮水合计");
    ctx.assertEqual(await page.text("#waterTitle"), "今日饮水", "标题");
    ctx.assert((await page.text("#todayLabel")).startsWith("今天 · "), "顶部日期标签");
  });

  await t("A2/A3 今天 250 + 昨天 500，互不混合", async () => {
    await ctx.reset();
    const today = await todayKey();
    const yesterday = await shift(today, -1);

    await page.click("#addWater");
    await page.click("#dateYesterday");
    ctx.assertEqual(await page.value("#dateInput"), yesterday, "快捷按钮切到昨天");
    await page.click("#addWater");
    await page.click("#addWater");

    ctx.assertEqual(await page.text("#waterTotal"), "500 ml", "昨天合计");
    ctx.assertEqual(await page.text("#waterPercent"), "25%", "昨天百分比");
    ctx.assertEqual(await page.text("#waterRemain"), "1500 ml", "昨天还差");
    ctx.assertEqual(await page.count("#waterList li"), 2, "昨天明细 2 条");
    ctx.assert((await page.text("#waterTitle")).includes("月"), "昨天标题显示具体日期");

    await page.click("#dateToday");
    ctx.assertEqual(await page.text("#waterTotal"), "250 ml", "今天仍是 250");
    ctx.assertEqual(await page.count("#waterList li"), 1, "今天 1 条");
  });

  await t("A4 刷新后仍停留在所选日期", async () => {
    await ctx.reset();
    const today = await todayKey();
    const yesterday = await shift(today, -1);
    await page.click("#dateYesterday");
    await page.click("#addWater");
    await page.click("#addWater");
    await page.reload();
    ctx.assertEqual(await page.value("#dateInput"), yesterday, "刷新后日期不变");
    ctx.assertEqual(await page.text("#waterTotal"), "500 ml", "刷新后昨天合计");
  });

  await t("A5 撤销只影响所选日期", async () => {
    await ctx.reset();
    await page.click("#dateYesterday");
    await page.click("#addWater");
    await page.click("#addWater");
    await page.click("#waterList li button");
    ctx.assertEqual(await page.text("#waterTotal"), "250 ml", "撤销一条后 250");
    ctx.assertEqual(await page.count("#waterList li"), 1, "剩 1 条");
  });

  await t("A6 补记运动到昨天，不影响今天", async () => {
    await ctx.reset();
    await page.click("#dateYesterday");
    await page.fill("#exerciseKm", "3.5");
    await page.fill("#exerciseMinutes", "30");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assertEqual(await page.text("#exerciseCount"), "1 次", "昨天运动次数");
    ctx.assertEqual(await page.text("#exerciseDuration"), "30 分钟", "昨天总时长");
    await page.click("#dateToday");
    ctx.assertEqual(await page.text("#exerciseCount"), "0 次", "今天不受影响");
  });

  await t("A7 未来日期回退到今天并提示", async () => {
    await ctx.reset();
    const today = await todayKey();
    const tomorrow = await shift(today, 1);
    await setDate(tomorrow);
    ctx.assertEqual(await page.value("#dateInput"), today, "回退到今天");
    ctx.assertEqual(await page.text("#toast"), "不能记录未来日期", "提示文案");
  });

  await t("F2 东八区跨日：00:30 与 23:59 归当天，前一天 23:59 不混入", async () => {
    await ctx.reset();
    const today = await todayKey();
    const yesterday = await shift(today, -1);
    const seed = await page.eval(`(() => {
      const mk = (d, h, m) => Date.parse(d + "T" + String(h).padStart(2,"0") + ":" + String(m).padStart(2,"0") + ":00+08:00");
      return {
        version: 1,
        nickname: "朋友",
        water: [
          { id: "w1", ts: mk(${JSON.stringify(today)}, 0, 30) },
          { id: "w2", ts: mk(${JSON.stringify(today)}, 23, 59) },
          { id: "w3", ts: mk(${JSON.stringify(yesterday)}, 23, 59) }
        ],
        exercise: []
      };
    })()`);
    await page.eval(`localStorage.setItem("health-recorder:v0.2", ${JSON.stringify(JSON.stringify(seed))})`);
    await page.reload();
    ctx.assertEqual(await page.text("#waterTotal"), "500 ml", "今天应为 500");
    ctx.assertEqual(await page.count("#waterList li"), 2, "今天 2 条");
    await page.click("#dateYesterday");
    ctx.assertEqual(await page.text("#waterTotal"), "250 ml", "昨天 250");
  });

  await t("F6 旧键 v0.1 数据自动读取且旧键不删除", async () => {
    await ctx.reset();
    const today = await todayKey();
    const legacy = {
      version: 1,
      nickname: "小周",
      water: [
        { id: "a", ts: Date.parse(today + "T09:00:00+08:00") },
        { id: "b", ts: Date.parse(today + "T10:00:00+08:00") }
      ],
      exercise: []
    };
    await page.eval(`(() => {
      localStorage.clear();
      localStorage.setItem("health-recorder:v0.1", ${JSON.stringify(JSON.stringify(legacy))});
    })()`);
    await page.reload();
    ctx.assertEqual(await page.text("#greeting"), "你好，小周", "读取旧昵称");
    ctx.assertEqual(await page.text("#waterTotal"), "500 ml", "读取旧记录");
    const keys = await page.eval("Object.keys(localStorage).sort()");
    ctx.assertEqual(keys.join(","), "health-recorder:v0.1,health-recorder:v0.2", "两个键都在");
  });

  await t("F1 日期写入 URL，可直接用 ?date= 打开", async () => {
    await ctx.reset();
    const today = await todayKey();
    const target = await shift(today, -2);
    await page.goto(ctx.url + "/index.html?date=" + target);
    ctx.assertEqual(await page.value("#dateInput"), target, "URL 指定日期生效");
    const current = await page.eval("location.search");
    ctx.assertEqual(current, "?date=" + target, "地址栏保留 date");
  });
}
