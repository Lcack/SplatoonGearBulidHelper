// 浏览器回归检查。需 Node、Playwright 和 Chrome，使用临时浏览器上下文及合成装备。
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

async function check(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  const click = selector => page.locator(selector).first().click();
  const visit = view => click('[data-view="' + view + '"]');
  const run = 'HumanMove_Up';
  const swim = 'SquidMove_Up';
  const chooseRun = async (selector, count) => {
    await click(selector);
    for (let i = 0; i < count; i++) await click('.inline-skillbar [data-isb="HumanMove_Up"]');
  };
  const addResult = async () => {
    await click('.fl-name');
    await click('[data-addtodo]');
    await click('#atAlternatives summary');
    await click('#atGo');
  };
  const lastPlan = () => page.evaluate(() => GEARS.at(-1).plan);

  await page.goto(pathToFileURL(resolve(__dirname, '../index.html')).href);
  await page.evaluate(() => {
    GEARS = [];
    DONE = [];
    saveStore();
    const gear = {};
    for (let i = 1; i <= 12; i++) {
      const name = '测试' + i;
      gear['head:' + name] = {
        slot: 'head', name, brand: 'B17', seed: i * 1234567,
        main: 'HumanMove_Up', subs: ['Action_Up', null, null]
      };
    }
    GEAR_DATA.save({ gear });
    localStorage.setItem('splat3_gear_plan', '## 备忘录\n第一行');
  });
  await page.reload();
  await visit('plan');
  const memo = page.locator('#memoEditor');
  await memo.press('Control+End');
  await memo.press('Enter');
  await page.keyboard.insertText('第二行\n第三行');
  await click('#memoPreview');
  assert.equal(await page.locator('#memoView h2').innerText(), '备忘录');
  await page.reload();
  await visit('plan');
  assert.equal(await memo.inputValue(), '## 备忘录\n第一行\n第二行\n第三行');

  const bothOrders = await page.evaluate(() => {
    const target = ['SpecialIncrease_Up', 'MainInk_Save'];
    return [target, target.slice().reverse()].map(skills =>
      CALC.searchRoute(200, 'B17', skills, true, 0, [], false, []));
  });
  assert.equal(bothOrders[0].chunks, 1);
  assert.equal(bothOrders[0].steps[1].skill, 'MainInk_Save');
  assert.deepEqual(bothOrders[0], bothOrders[1]);

  await visit('calc-seed');
  await click('[data-smode=filter]');
  await chooseRun('[data-fc=main]', 4);
  await click('#flGo');
  await addResult();
  assert.deepEqual(await lastPlan(), { main: run, subs: [run, run, run] });

  await click('[data-filter-mode=quick]');
  await click('#flGo');
  const costs = await page.locator('.fl-cost').evaluateAll(nodes => nodes.map(n => +n.textContent));
  assert.equal(costs.length, 10);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  await addResult();
  const triple = (await lastPlan()).subs;
  assert.ok(triple[0] && triple.length === 3 && new Set(triple).size === 1);
  await click('[data-flsize="2"]');
  assert.equal(await page.locator('#flSkills .on').count(), 14);
  assert.deepEqual(await page.locator('#csFilter .bar > .frow > label:first-child')
    .evaluateAll(labels => labels.slice(0,4).map(x => x.textContent)), ['目标组合','部位','小技能','饮料券']);
  await click('[data-flskill="HumanMove_Up"]');
  await click('#flReset');
  assert.equal(await page.locator('#flSkills .on').count(),14);
  await click('[data-flsize="2"]');
  await page.locator('[data-flskill]').evaluateAll(chips => chips.forEach(c => {
    if(!['HumanMove_Up','SquidMove_Up'].includes(c.dataset.flskill))c.click();
  }));
  await click('#flGo');
  assert.equal(await page.locator('#flSkills .on').count(), 2);
  await click('[data-flskill="HumanMove_Up"]');
  await click('#flGo');
  await addResult();
  assert.deepEqual((await lastPlan()).subs, [swim, swim, '']);

  await click('[data-use2]');
  await page.fill('#csSeed', '0x12345678');
  await visit('library');
  await visit('calc-seed');
  assert.equal(await page.inputValue('#csSeed'), '0x12345678');
  await click('[data-stab=plan]');
  await chooseRun('[data-plc="0"]', 3);
  await click('#plGo');
  await click('[data-route]');
  await click('#atGo');
  await page.reload();
  assert.deepEqual((await lastPlan()).subs, [run, run, run]);

  await page.evaluate(() => {
    const d = 'HumanMove_Up';
    GEARS = [
      { name: '甲', slot: '头', steps: [
        { t: 'drink', d, g: d }, { t: 'level', d, x: 2 },
        { t: 'drink', d: 'SquidMove_Up', g: d }, { t: 'drink', d, g: d, ok: 1 }
      ] },
      { name: '乙', slot: '身', steps: [{ t: 'drink', d, g: d }, { t: 'no_drink' }] },
      { name: '丙', slot: '脚', steps: [{ t: 'chunk' }, { t: 'level', d, x: 1 }] }
    ];
    rekey();
    localStorage.setItem('splat3_exp_per_match', '1500');
  });
  const totals = () => page.locator('.view.active .statscard')
    .evaluateAll(nodes => nodes.map(n => +n.innerText.match(/\d+/)[0]));
  await visit('library');
  await click('#btnLibLayout');
  await click('[data-libdrink="HumanMove_Up"]');
  assert.deepEqual(await totals(), [7, 1, 2]);
  await click('#libGrid .step input');
  assert.deepEqual(await totals(), [6, 1, 2]);
  await click('#libStats .statscard');
  assert.equal(await page.locator('#statsDetail .row').count(), 1);
  await click('#statsClose');
  await visit('todo');
  await click('[data-tab=act]');
  await click('[data-layout=columns]');
  await click('#todoDrinkFilter [data-drink="HumanMove_Up"]');
  assert.deepEqual(await totals(), [6, 1, 2]);
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage({ locale: 'zh-CN' });
    page.setDefaultTimeout(6000);
    await check(page);
    console.log('备忘录、目标技能、种子筛选及分部位局数检查通过');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
