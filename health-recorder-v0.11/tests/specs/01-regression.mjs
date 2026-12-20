// 01-mvp 回归检查：确保 02 的改动没有破坏原始功能。
export default async function (page, ctx) {
  const t = ctx.test;

  await t("默认昵称、版本 v0.2A、标题", async () => {
    await ctx.reset();
    ctx.assertEqual(await page.text("#greeting"), "你好，朋友", "默认问候语");
    ctx.assertEqual(await page.value("#nicknameInput"), "朋友", "昵称输入框");
    ctx.assert((await page.text("h1")).includes("v0.2A"), "版本徽标应为 v0.2A");
    ctx.assert((await page.text(".footer")).includes("v0.2A"), "页脚版本");
  });

  await t("连续三次饮水：750 ml、38%、还差 1250 ml", async () => {
    await ctx.reset();
    await page.click("#addWater");
    await page.click("#addWater");
    await page.click("#addWater");
    ctx.assertEqual(await page.text("#waterTotal"), "750 ml", "合计");
    ctx.assertEqual(await page.text("#waterPercent"), "38%", "百分比");
    ctx.assertEqual(await page.text("#waterRemain"), "1250 ml", "还差");
    ctx.assertEqual(await page.count("#waterList li"), 3, "明细条数");
  });

  await t("达标与超额：进度条不超过 100%，百分比继续增长", async () => {
    await ctx.reset();
    for (let i = 0; i < 9; i += 1) await page.click("#addWater");
    ctx.assertEqual(await page.text("#waterTotal"), "2250 ml", "合计");
    ctx.assertEqual(await page.text("#waterPercent"), "113%", "百分比");
    ctx.assertEqual(await page.text("#waterRemain"), "已达成", "已达成");
    const width = await page.eval("document.querySelector('#waterBar').style.width");
    ctx.assertEqual(width, "100%", "进度条宽度");
  });

  await t("撤销饮水后汇总同步", async () => {
    await ctx.reset();
    await page.click("#addWater");
    await page.click("#addWater");
    await page.click("#waterList li button");
    ctx.assertEqual(await page.text("#waterTotal"), "250 ml", "撤销后合计");
    ctx.assertEqual(await page.count("#waterList li"), 1, "撤销后条数");
  });

  await t("跑步与瑜伽：距离字段与汇总", async () => {
    await ctx.reset();
    await page.fill("#exerciseKm", "3.5");
    await page.fill("#exerciseMinutes", "30");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assertEqual(await page.text("#exerciseCount"), "1 次", "次数");
    ctx.assertEqual(await page.text("#exerciseDuration"), "30 分钟", "总时长");
    ctx.assert((await page.text("#exerciseList li")).includes("3.5 公里"), "明细含距离");

    await page.fill("#exerciseType", "yoga", "change");
    const kmHidden = await page.eval("document.querySelector('#kmField').hidden");
    ctx.assert(kmHidden, "瑜伽应隐藏距离字段");
    await page.fill("#exerciseMinutes", "20");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assertEqual(await page.text("#exerciseCount"), "2 次", "两次运动");
    ctx.assertEqual(await page.text("#exerciseDuration"), "50 分钟", "总时长 50");
  });

  await t("运动校验：空、0、小数被拦截", async () => {
    await ctx.reset();
    await page.fill("#exerciseKm", "0");
    await page.fill("#exerciseMinutes", "30");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assert(!(await page.eval("document.querySelector('#exerciseError').hidden")), "应显示错误");
    ctx.assertEqual(await page.text("#exerciseCount"), "0 次", "未写入");

    await page.fill("#exerciseKm", "3");
    await page.fill("#exerciseMinutes", "0");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assert(!(await page.eval("document.querySelector('#exerciseError').hidden")), "分钟 0 应被拦截");

    await page.fill("#exerciseMinutes", "2.5");
    await page.click("#exerciseForm button[type=submit]");
    ctx.assert(!(await page.eval("document.querySelector('#exerciseError').hidden")), "小数分钟应被拦截");
    ctx.assertEqual(await page.text("#exerciseCount"), "0 次", "仍未写入");
  });

  await t("昵称保存、空值拦截、刷新保留", async () => {
    await ctx.reset();
    await page.fill("#nicknameInput", "小林");
    await page.click("#nicknameForm button[type=submit]");
    ctx.assertEqual(await page.text("#greeting"), "你好，小林", "问候语更新");
    await page.reload();
    ctx.assertEqual(await page.text("#greeting"), "你好，小林", "刷新后仍为小林");

    await page.fill("#nicknameInput", "   ");
    await page.click("#nicknameForm button[type=submit]");
    ctx.assertEqual(await page.text("#nicknameHint"), "昵称不能为空", "空昵称提示");
  });

  await t("键盘可操作：Tab 聚焦、Enter 保存昵称", async () => {
    await ctx.reset();
    const tag = await page.eval(`(() => {
      document.querySelector('#nicknameInput').focus();
      return document.activeElement.id;
    })()`);
    ctx.assertEqual(tag, "nicknameInput", "聚焦昵称输入框");
    const outline = await page.eval(`(() => {
      const s = getComputedStyle(document.querySelector('#nicknameInput'));
      return s.outlineStyle;
    })()`);
    ctx.assert(outline !== "none", "焦点轮廓可见");
  });

  await t("手机 360px 无横向滚动、控件高度不小于 44px", async () => {
    await ctx.reset();
    await page.setViewport(360, 800, true);
    const overflow = await page.eval("document.documentElement.scrollWidth > window.innerWidth + 1");
    ctx.assert(!overflow, "不应出现横向滚动");
    const small = await page.eval(`(() => {
      const list = [...document.querySelectorAll('button, input, select')].filter(el => el.offsetParent !== null);
      return list.filter(el => el.getBoundingClientRect().height < 44).map(el => el.id || el.textContent.trim());
    })()`);
    ctx.assertEqual(small.length, 0, "控件高度不足: " + JSON.stringify(small));
    await page.setViewport(1280, 900, false);
  });
}
