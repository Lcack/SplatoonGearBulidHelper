// 浏览器回归检查。需 Node、Playwright 和 Chrome，使用临时浏览器上下文及合成装备。
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

// 用无饮料的实际抽取序列穷举起点，独立核对四个圆圈的 3⁴ 种状态。
async function checkPatterns(page){
  await page.evaluate(()=>{
    document.querySelectorAll('#flSkills .on').forEach(b=>{
      if(b.dataset.flskill!=='HumanMove_Up')b.click();
    });
    document.querySelectorAll('#csFilter .drinkchip.on').forEach(b=>b.click());
    $('#flCount').value='100';
    const ref='HumanMove_Up';
    const gear=GEAR_DATA.list();
    for(let n=0;n<81;n++){
      const marks=[...document.querySelectorAll('#flPattern button')].map((button,index)=>{
        const mark=['?','✓','✕'][Math.floor(n/3**index)%3];
        for(let i=0;i<2 && button.textContent!==mark;i++)button.click();
        return mark;
      });
      $('#flGo').click();
      const same=marks.slice(1).filter(m=>m==='✓').length;
      const length=marks.slice(1).filter(m=>m!=='?').length;
      const expected=new Map();
      for(const g of gear){
        if(marks[0]!=='?' && (marks[0]==='✓')!==(g.main===ref))continue;
        let seed=g.seed;
        for(let adv=0;adv<=30;adv++){
          const subs=CALC.rollSequence(seed,g.brand,null,length).map(r=>r.skill);
          if(subs.filter(id=>id===ref).length===same){
            expected.set(g.name,{cost:length?String(adv+length):'—',subs});
            break;
          }
          seed=CALC.advance(seed);
        }
      }
      for(const row of document.querySelectorAll('#flOut .fl-row')){
        const name=row.querySelector('.fl-item-name').textContent;
        const actual=[...row.querySelectorAll('.sc.small:not(.empty) img')].map(img=>img.src.split('/').pop().slice(0,-4));
        const match=expected.get(name);
        if(!match || match.cost!==row.querySelector('.fl-cost').textContent || actual.join()!==match.subs.join())
          throw Error('组合结果不符 '+marks.join('')+' '+name);
        expected.delete(name);
      }
      if(expected.size)throw Error('组合漏项 '+marks.join(''));
    }
    $('#flReset').click();
  });
}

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
  const checkSlotBadges = async () => {
    const widths = await page.locator('.fl-table th').evaluateAll(ths=>ths.map(th=>th.offsetWidth));
    const [,,cost,brand,,advance,tickets,chunks] = widths;
    assert.ok(cost < brand && advance < tickets && chunks < tickets, '筛选列宽不符合预期 '+widths.join(','));
    const rows = await page.locator('.fl-name').evaluateAll(items=>items.map(el=>({
      n:Number(el.querySelector('.fl-item-name').textContent.match(/\d+$/)[0]),
      badge:el.querySelector('.fl-slots')?.textContent || '',
      slot:el.querySelector('.calc-ap').getBoundingClientRect().left,
      badges:[...el.querySelectorAll('.calc-rate')].map(b=>b.getBoundingClientRect().left),
      nameRight:el.querySelector('.fl-item-name').getBoundingClientRect().right
    })));
    assert.equal(new Set(rows.map(r=>r.slot)).size,1);
    assert.equal(new Set(rows.flatMap(r=>r.badges)).size,1);
    assert.ok(rows.every(r=>r.nameRight<r.slot));
    assert.ok(rows.some(r=>r.n%3===1) && rows.some(r=>r.n%3===2) && rows.some(r=>r.n%3===0));
    for(const {n,badge} of rows)assert.equal(badge,n%3 ? '仅'+(n%3)+'个小技能槽' : '');
  };
  const lastPlan = () => page.evaluate(() => GEARS.at(-1).plan);

  await page.goto(pathToFileURL(resolve(__dirname, '../index.html')).href);
  assert.equal(await page.locator('#view-gearlib input[type=file],#btnGlImport').count(),0);
  await page.evaluate(() => GEAR_DATA.clear());
  await visit('gearlib');
  await click('#glMissing');
  assert.deepEqual(await page.locator('#glColumns section').evaluateAll(cols=>cols.map(c=>c.querySelectorAll('li').length)),[266,356,247]);
  await click('#glTemporary');
  assert.equal(await page.locator('#glColumns li').count(),870);
  assert.match(await page.innerText('#glColumns'),/祭典T恤/);
  assert.doesNotMatch(await page.innerText('#glColumns'),/获取方式待核实|undefined/);
  assert.ok(await page.locator('#glColumns img').evaluateAll(async imgs=>{
    await Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();}));
    return imgs.length===870;
  }));
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{
    const items=Object.values(GAME_DATA.gear).filter(g=>g.source!=='Impossible');
    const g=items.find(g=>g.slot==='clothes' && items.some(x=>x.slot==='head' && x.id===g.id));
    const city=items.find(x=>x.slot==='shoes');
    GEAR_DATA.save({gear:{
      one:{slot:g.slot,name:'旧名',gearId:g.id},
      two:{slot:g.slot,name:g.name,gearId:g.id},
      three:{slot:city.slot,name:city.name}
    }});
    GEARLIB.render();
  });
  await page.fill('#glSearch','不存在');
  await click('#glMissing');
  assert.deepEqual(await page.locator('#glColumns section').evaluateAll(cols=>cols.map(c=>c.querySelectorAll('li').length)),[266,355,246]);
  await click('#gearCollection button');
  await click('#btnGlClear');
  await page.evaluate(()=>GEAR_DATA.clear());
  await visit('settings');
  const upload = async (json, message) => {
    const chooser = page.waitForEvent('filechooser');
    await click('#btnGearImport');
    await (await chooser).setFiles({
      name:'test.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(json))
    });
    await page.waitForFunction(msg => document.querySelector('#gearMsg').textContent.includes(msg), message);
  };
  await upload({gear:{data:{headGears:{nodes:[{name:'导入测试帽',headGearId:101,additionalGearPowers:[null,null]}]}}}},'新增 1 件');
  await upload({GearDB:{HaveGearHeadMap:{101:{RandomContext:12345,ExSkillArray:[1,2,3]}}}},'回填种子 1 件');
  await visit('gearlib');
  assert.match(await page.innerText('#glGrid'),/导入测试帽/);
  const imported=await page.evaluate(()=>Object.values(GEAR_DATA.load().gear)[0]);
  assert.equal(imported.seed,12345);
  assert.equal(imported.subSlots,2);
  assert.equal(imported.subs.length,3);

  await visit('library');
  await click('#btnAdd');
  await page.fill('#addSearch',await page.evaluate(()=>GEAR_INDEX.find(g=>g.slot==='头').id));
  await click('#addResults .pick');
  const selects=page.locator('#planRow select');
  assert.equal(await selects.count(),4);
  const chosen=['ComeBack',run,swim,run];
  for(const [i,value] of chosen.entries()){
    const sel=selects.nth(i);
    await sel.click();
    assert.ok(await sel.evaluate(s=>s.matches(':open')));
    assert.ok(await sel.evaluate(s=>[...s.options].every(o=>o.firstElementChild?.tagName==='IMG' &&
      o.firstElementChild.src.endsWith('/'+(o.value||'Unknown')+'.png'))));
    await sel.locator('option img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    await page.keyboard.press('Escape');
    await sel.selectOption(value);
    assert.ok((await sel.locator('selectedcontent img').getAttribute('src')).endsWith('/'+value+'.png'));
  }
  await click('#btnAddStep');
  assert.deepEqual(await selects.evaluateAll(items=>items.map(s=>s.value)),chosen);
  await click('#btnSave');
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>GEARS[0].plan),{main:'ComeBack',subs:[run,swim,run]});
  await page.evaluate(() => {
    GEARS = [];
    DONE = [];
    saveStore();
    const gear = {};
    for (let i = 1; i <= 12; i++) {
      const name = (i%2 ? '测试' : '测试用特别长的装备名称换行后仍应对齐') + i;
      const slot = ['head','clothes','shoes'][i%3];
      gear[slot+':'+name] = {
        slot, name, brand: 'B17', seed: i * 1234567,
        main: 'HumanMove_Up', subs: ['Action_Up', null, null].slice(0,i%3 || 3)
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
  const heading = page.locator('#memoView h2');
  assert.equal(await heading.innerText(), '备忘录');
  await memo.press('Control+Home');
  await heading.waitFor({state:'hidden'});
  await memo.press('ArrowDown');
  await heading.waitFor({state:'visible'});
  await memo.press('Control+End');
  await page.keyboard.insertText('\n- **测试**');
  assert.equal(await page.locator('#memoView b').isVisible(),false);
  await memo.press('ArrowUp');
  await page.locator('#memoView .md-li b').waitFor({state:'visible'});
  await memo.press('Control+a');
  await heading.waitFor({state:'hidden'});
  await page.keyboard.insertText('跨行替换');
  assert.equal(await memo.inputValue(),'跨行替换');
  await memo.press('Control+z');
  assert.match(await memo.inputValue(),/第三行\n- \*\*测试\*\*$/);
  await memo.press('Control+End');
  await memo.press('Shift+Home');
  await memo.press('Backspace');
  await memo.press('Backspace');
  await memo.press('Control+Home');
  await click('#view-plan .memo-head h2');
  await heading.waitFor({state:'visible'});
  await page.reload();
  await visit('plan');
  assert.equal(await memo.inputValue(), '## 备忘录\n第一行\n第二行\n第三行');

  const note = ('## ' + '中文长标题'.repeat(35) + '\n> 引用\n\n**粗体**\n').repeat(10);
  await memo.fill(note);
  await memo.press('Control+End');
  await page.waitForFunction(()=>{
    const editor=document.querySelector('#memoEditor'),view=document.querySelector('#memoView');
    return editor.scrollTop>0 && editor.scrollTop===view.scrollTop;
  });
  assert.ok(await page.evaluate(()=>{
    const view=document.querySelector('#memoView');
    return view.scrollHeight===document.querySelector('#memoEditor').scrollHeight &&
      [...view.querySelectorAll('.md-render')].every(el=>el.scrollHeight<=el.clientHeight);
  }));
  await memo.press('Control+Home');
  await click('#view-plan .memo-head h2');
  await memo.click({position:{x:1,y:14}});
  assert.equal(await memo.evaluate(el=>el.selectionStart),3);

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
  const checkFilterMode = async mode => {
    assert.equal(await page.locator('#flModes.seg button.on[aria-pressed="true"]').getAttribute('data-filter-mode'),mode);
    const gap = await page.locator('#flModes button').evaluateAll(([a,b])=>
      b.getBoundingClientRect().left-a.getBoundingClientRect().right);
    assert.equal(gap,0);
  };
  await checkFilterMode('target');
  await chooseRun('[data-fc=main]', 4);
  await click('#flGo');
  await checkSlotBadges();
  await addResult();
  assert.deepEqual(await lastPlan(), { main: run, subs: [run, run, run] });

  await click('[data-filter-mode=quick]');
  await checkFilterMode('quick');
  await click('#flGo');
  await checkSlotBadges();
  const costs = await page.locator('.fl-cost').evaluateAll(nodes => nodes.map(n => +n.textContent));
  assert.equal(costs.length, 10);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  await addResult();
  const triple = (await lastPlan()).subs;
  assert.ok(triple[0] && triple.length === 3 && new Set(triple).size === 1);
  await checkPatterns(page);
  const twoMatching = async()=>{
    assert.deepEqual(await page.locator('#flPattern button').allTextContents(),['?','✓','✓','✓']);
    await click('[data-pattern="3"]');
    await click('[data-pattern="3"]');
    assert.deepEqual(await page.locator('#flPattern button').allTextContents(),['?','✓','✓','?']);
  };
  await twoMatching();
  assert.equal(await page.locator('#flSkills .on').count(), 14);
  assert.deepEqual(await page.locator('#csFilter .bar > .frow > label:first-child')
    .evaluateAll(labels => labels.slice(0,4).map(x => x.textContent)), ['目标组合','部位','小技能','饮料券']);
  await click('[data-flskill="HumanMove_Up"]');
  await click('#flReset');
  assert.equal(await page.locator('#flSkills .on').count(),14);
  await twoMatching();
  await page.locator('[data-flskill]').evaluateAll(chips => chips.forEach(c => {
    if(!['HumanMove_Up','SquidMove_Up'].includes(c.dataset.flskill))c.click();
  }));
  await click('#flGo');
  assert.equal(await page.locator('#flSkills .on').count(), 2);
  await click('[data-flskill="HumanMove_Up"]');
  await click('#flGo');
  await addResult();
  assert.deepEqual((await lastPlan()).subs, [swim, swim, '']);
  await checkSlotBadges();

  await click('[data-pattern="3"]');
  await click('[data-pattern="3"]');
  await click('[data-pattern="0"]');
  await click('#flGo');
  assert.equal(await page.locator('.fl-row').count(),0); // All synthetic gear has Run Speed as main.
  await click('[data-pattern="0"]');
  await click('#flGo');
  await addResult();
  const mixed=(await lastPlan()).subs;
  assert.equal(mixed.filter(x=>x===swim).length,2);
  assert.equal(mixed.filter(x=>x && x!==swim && x!=='*').length,1);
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
    console.log('设置页导入、装备图鉴、技能图标、槽数标记、备忘录、种子筛选及分部位局数检查通过');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
