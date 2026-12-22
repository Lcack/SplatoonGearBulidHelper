// 合成存档，独立浏览器上下文。执行 node scripts/check_seed_sync.cjs
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');
const {readFile} = require('node:fs/promises');

async function test(page) {
  const errors = [], dialogs = [];
  page.on('pageerror', e=>errors.push(e.message));
  let cancel = false;
  page.on('dialog', d=>{dialogs.push(d.message()); cancel ? d.dismiss() : d.accept();});
  const restore = async (pos=0)=>{
    await page.locator('#seedLogRows [data-restore]').nth(pos).click();
    const question = dialogs.shift();
    assert.match(question,/还原到这次变更前/);
    return question;
  };
  page.setDefaultTimeout(4500);
  const click = selector=>page.locator(selector).first().click();
  const nav = name=>click('[data-view="'+name+'"]');
  const toggle = i=>click('#libGrid input[data-si="'+i+'"]');
  const read = ()=>page.evaluate(()=>GEAR_DATA.load());
  const seed = async n=>{
    const db = await read();
    assert.equal(db.gear['head:样本'].seed,n);
    assert.equal(db.gear['shoes:样本'].seed,888);
  };
  await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
  await page.evaluate(()=>{
    const d = 'HumanMove_Up';
    const item = {name:'样本',brand:'B17',gearId:123,main:d,subs:[]};
    GEAR_DATA.save({gear:{
      'head:样本':{...item,slot:'head',seed:18},
      'shoes:样本':{...item,slot:'shoes',seed:888}
    }});
    GEARS = [{name:'样本',slot:'头',gearId:123,plan:{main:d,subs:[d]},steps:[
      {t:'seed',x:3},{t:'no_drink'},{t:'drink',d},{t:'drink',d},
      {t:'chunk'},{t:'chunk_replace'},{t:'level',d,x:2},{t:'other',text:'备注'},{t:'no_drink'}
    ]}];
    DONE = [];
    rekey();
    saveStore();
    localStorage.setItem('splat3_seed_ui',JSON.stringify({gearKey:'head:样本',seed:'0x12',start:3,tab:'list'}));
    for (const n of [0,1,0x80000000,0xffffffff,...Array.from({length:10000},(_,i)=>Math.imul(i,2654435761)>>>0)]) {
      if(CALC.previousSeed(CALC.advance(n))!==n || CALC.advance(CALC.previousSeed(n))!==n)
        throw Error('反推不匹配 '+n);
    }
  });
  await page.reload();
  await nav('library');
  await toggle(0);
  await seed(3764294230);
  await toggle(1);
  await seed(1889345756);
  await toggle(2); // 命中
  await seed(1147115903);
  await toggle(3); // 未命中
  await seed(271505119);
  assert.deepEqual((await read()).seedHistory.map(r=>r.count),[3,1,1,2]);
  await page.reload();
  await nav('library');
  await toggle(3);
  await seed(1147115903);
  await toggle(1); // 第三步的饮料由命中改为未命中
  await seed(1147115903);
  assert.equal((await read()).seedHistory.at(-1).replayed,1);
  // 即使重算后种子数值恰好没变，也要能还原勾选，再继续正常重算。
  await nav('todo');
  await click('#view-todo [data-seed-log]');
  await restore();
  assert.equal(await page.evaluate(()=>GEARS[0].steps[1].ok),1);
  await seed(1147115903);
  await restore();
  assert.equal(await page.evaluate(()=>GEARS[0].steps[1].ok),0);
  await page.keyboard.press('Escape');
  await nav('library');
  await toggle(2);
  await seed(3764294230);
  await toggle(0);
  await seed(18);
  const before = (await read()).seedHistory.length;
  for (const i of [4,5,6,7]) await toggle(i);
  await seed(18);
  assert.equal((await read()).seedHistory.length,before);
  for (const i of [0,1,2,3,8]) await toggle(i);
  await seed(2489263877);
  assert.equal(await page.evaluate(()=>GEARS.length),0);
  await page.reload();
  await nav('done');
  assert.equal(await page.locator('#doneGrid .gear-seed-log, #glGrid .gear-seed-log').count(),0);
  await click('#doneGrid .card');
  await click('#btnGearHistory');
  assert.equal(await page.locator('#seedLogRows tr').count(),15);
  assert.equal(await page.locator('#seedLogBack').count(),0);
  // 取消确认、写入失败，都不能让已完成装备或种子发生变化。
  const snapshot = ()=>page.evaluate(()=>[localStorage.getItem(STORE_KEY),localStorage.getItem(GEAR_DATA.KEY)]);
  const completed = await snapshot();
  cancel=true;
  await restore();
  cancel=false;
  assert.deepEqual(await snapshot(),completed);
  await page.evaluate(()=>{
    const save=GEAR_DATA.save;
    GEAR_DATA.save=()=>{GEAR_DATA.save=save; throw Error('restore failure');};
  });
  await restore();
  assert.match(dialogs.shift(),/restore failure/);
  assert.deepEqual(await snapshot(),completed);
  assert.match(await restore(),/取消勾选第 9 步.*\n退回待完成/);
  await seed(271505119);
  assert.equal(await page.evaluate(()=>GEARS[0].steps[8].ok),0);
  assert.equal(await page.locator('#modal.on').count(),0);
  assert.equal((await read()).seedHistory.at(-1).kind,'restore');
  await restore();
  await seed(2489263877);
  assert.equal(await page.evaluate(()=>DONE[0].finishIndex),8);
  await page.keyboard.press('Escape');
  await click('#doneGrid .card');
  await click('#btnGearHistory');
  await page.keyboard.press('Escape');
  await click('#btnCancelEdit');
  await click('.undo-finish');
  await seed(271505119);
  await nav('gearlib');
  await click('.gl-card[data-key="head:样本"]');
  await click('#gdHistory');
  assert.match(await page.innerText('#seedLogRows'),/撤销/);
  // 撤销一次取消勾选，重新完成，再从历史返回。装备详情中的种子也要同步。
  await restore();
  await seed(2489263877);
  assert.equal(Number(await page.inputValue('#gdSeed')),2489263877);
  await restore();
  await seed(271505119);
  assert.equal(Number(await page.inputValue('#gdSeed')),271505119);
  await page.keyboard.press('Escape');
  await click('#gdClose');
  await click('.gl-card[data-key="shoes:样本"]');
  await click('#gdHistory');
  assert.match(await page.innerText('#seedLogRows'),/暂无/);
  await page.keyboard.press('Escape');
  await click('#gdClose');
  await nav('calc-seed');
  assert.equal(parseInt(await page.inputValue('#csSeed'),16),271505119);
  assert.equal(await page.inputValue('#csStart'),'0');
  assert.equal(await page.locator('[data-stab=back]').count(),0);
  await click('#csDrinkNone');
  await page.fill('#csSlots','4');
  await page.press('#csSlots','Tab');
  const checkTable = async (reverse, multi=false)=>{
    const headers = await page.locator('#csOut th').allTextContents();
    assert.deepEqual(headers,[...(multi?['饮料券']:[]),'技能槽','装备能力',reverse?'反推种子':'新种子','操作']);
    const anchor = page.locator('#csOut .seed-anchor');
    assert.equal(await anchor.count(),1);
    assert.equal(await anchor.locator('td.num').first().innerText(),'0');
    assert.equal(await anchor.locator('button').count(),0);
    assert.match(await anchor.innerText(),/当前种子/);
    const rows = await page.locator('#csOut tbody tr:not(.seed-anchor)').evaluateAll(rs=>rs.map(r=>[
      r.querySelector('td.mono').textContent, r.querySelector('button').dataset.saveseed,
      r.querySelector('button').textContent,r.querySelectorAll('button').length]));
    assert.ok(rows.length && rows.every(([shown,saved,label,n])=>shown===saved && n===1 &&
      label===(reverse?'回退装备种子':'保存装备种子')));
    return page.locator('#csOut th').evaluateAll(ths=>ths.map(th=>th.offsetWidth));
  };
  const widths = await checkTable(false);
  const positions = ()=>page.locator('#csOut tbody tr').evaluateAll(rs=>rs.map(r=>[
    r.querySelector('td.num').innerText,Number(r.querySelector('.mono').innerText)]));
  assert.deepEqual(await positions(),[['0',271505119],['+1',2489263877],['+2',1732793370],['+3',3568270623],['+4',1520210873]]);
  await click('#csDirection [data-direction=reverse]');
  assert.deepEqual(await checkTable(true),widths);
  const reverseSeeds = ()=>page.locator('#csOut [data-saveseed]').evaluateAll(bs=>bs.map(b=>Number(b.dataset.saveseed)));
  const timeline = ()=>page.locator('#csOut [data-position]').evaluateAll(nodes=>
    nodes.map(n=>[Number(n.dataset.position),parseInt(n.textContent.split('0x')[1],16)]));
  assert.deepEqual(await reverseSeeds(),[1500805671,1147115903,1889345756,3764294230]);
  assert.deepEqual((await positions()).map(p=>p[0]),['0','-1','-2','-3','-4']);
  await click('#csDrinks [data-sdrink=HumanMove_Up]');
  assert.match(await page.locator('#csOut tbody tr').nth(1).innerText(),/命中/);
  await click('#csDrinks [data-sdrink=SquidMove_Up]');
  const multiWidths = await checkTable(true,true);
  await click('#csDirection [data-direction=forward]');
  assert.deepEqual(await checkTable(false,true),multiWidths);
  // 连续四抽的步长为 2、1、2、2，两种饮料分别从同一颗种子开始。
  const route = [['+2',1732793370],['+3',3568270623],['+5',3583061580],['+7',3116796551]];
  assert.deepEqual(await positions(),[['0',271505119],...route,...route]);
  await click('[data-stab=timeline]');
  await click('#csDrinkNone');
  const rowCount=async()=>page.locator('#csOut .tl-svg image').count();
  assert.equal(await rowCount(),(await timeline()).length);
  await click('[data-sdrink=HumanMove_Up]');
  const forward = await timeline();
  assert.equal(await rowCount(),forward.length*3); // 每格 1 个无饮料结果、1 张券和 1 个饮料结果
  await click('#csDrinkAll');
  for (const [pos,value] of route) assert.equal(forward[Number(pos)][1],value);
  assert.match(await page.locator('#csOut [data-position="0"]').textContent(),/^0 · 当前种子/);
  await click('#csDirection [data-direction=reverse]');
  assert.deepEqual(await timeline(),[[-4,3764294230],[-3,1889345756],[-2,1147115903],[-1,1500805671],[0,271505119]]);
  await page.fill('#csStart','2');
  await page.press('#csStart','Tab');
  assert.deepEqual(await timeline(),[[-6,4866675],[-5,1216661585],[-4,3764294230],[-3,1889345756],[-2,1147115903]]);
  await click('[data-stab=list]');
  assert.deepEqual(await reverseSeeds(),[1147115903,1889345756,3764294230,1216661585,4866675]);
  assert.deepEqual((await positions()).map(p=>p[0]),['-2','-3','-4','-5','-6']);
  await page.fill('#csStart','0');
  await page.press('#csStart','Tab');
  await click('#csOut [data-saveseed]');
  await seed(1500805671);
  assert.equal((await read()).seedHistory.at(-1).kind,'rewind');
  assert.equal(await page.locator('#csDirection button.on').getAttribute('data-direction'),'reverse');
  assert.equal(parseInt(await page.inputValue('#csSeed'),16),1500805671);
  await click('#csDirection [data-direction=forward]');
  assert.equal(await page.locator('#csOut tbody tr').count(),5);
  await click('[data-stab=timeline]');
  assert.deepEqual((await timeline()).slice(0,2),[[0,1500805671],[1,271505119]]);
  await seed(1500805671);
  await nav('gearlib');
  await click('.gl-card[data-key="head:样本"] .name');
  await page.fill('#gdSeed','0xABC');
  await click('#gdSave');
  await nav('library');
  await toggle(3); // 不得覆盖手工修正
  await seed(0xabc);
  assert.match(await page.innerText('#seedNotice'),/保留当前种子/);
  assert.equal((await read()).seedHistory.at(-1).kind,'manual');
  const backup = await page.evaluate(()=>JSON.parse(collectAllData().data[GEAR_DATA.KEY]));
  assert.deepEqual(backup.seedHistory,(await read()).seedHistory);
  await nav('todo');
  await click('#view-todo [data-seed-log]');
  await page.fill('#seedLogSearch','0x00000abc');
  assert.equal(await page.locator('#seedLogRows tr').count(),1);
  await click('#seedHistory form button');
  await click('#todoBody input[data-si="3"]');
  assert.notEqual((await read()).gear['head:样本'].seed,0xabc);
  // 模拟第二次写入失败，检查进度和种子能同时回滚。
  await nav('library');
  assert.ok(await page.evaluate(()=>{
    const snapshot = localStorage.getItem(STORE_KEY);
    const library = localStorage.getItem(GEAR_DATA.KEY);
    const save = GEAR_DATA.save;
    GEAR_DATA.save = ()=>{ throw Error('storage failure'); };
    try {
      document.querySelector('#libGrid input[data-si="3"]').click();
      return GEARS[0].steps[3].ok && localStorage.getItem(STORE_KEY)===snapshot &&
        localStorage.getItem(GEAR_DATA.KEY)===library;
    } finally { GEAR_DATA.save = save; }
  }));
  assert.match(dialogs.pop(),/storage failure/);
  // 校验种子库导入及预测页保存也有记录。
  await page.evaluate(()=>{
    const db = GEAR_DATA.load();
    GEAR_DATA.mergeSeeds(db,{head:{123:{seed:18}}});
    SEED_SYNC.saveExternal(db,'import');
  });
  await seed(18);
  assert.equal((await read()).seedHistory.at(-1).kind,'import');
  await nav('calc-seed');
  await click('[data-stab=list]');
  await click('#csOut [data-saveseed]');
  await seed(4866675);
  assert.equal((await read()).seedHistory.at(-1).kind,'predict');
  // 保存后在同一页反复搜索同名、不同部位的装备，不能重新带入页面打开时的旧种子。
  const searchGear = async (slot,expected)=>{
    await page.fill('#csGearSearch','样本');
    await click('#csGearList .gsearch-item[data-key="'+slot+':样本"]');
    assert.equal(parseInt(await page.inputValue('#csSeed'),16),expected);
  };
  await searchGear('shoes',888);
  await searchGear('head',4866675);
  const second = parseInt(await page.locator('#csOut [data-saveseed]').nth(2).getAttribute('data-saveseed'),16);
  await page.locator('#csOut [data-saveseed]').nth(2).click();
  await searchGear('shoes',888);
  await searchGear('head',second);
  await page.reload();
  await nav('calc-seed');
  await seed(second);
  assert.equal(parseInt(await page.inputValue('#csSeed'),16),second);
  // 预测面板的入口跟随当前选择。模拟另一件装备的多次变更，验证分页与导出范围。
  const headCount = (await read()).seedHistory.length;
  await page.evaluate(()=>{
    const db = GEAR_DATA.load();
    for(let i=0;i<61;i++){
      db.gear['shoes:样本'].seed += 1;
      SEED_SYNC.saveExternal(db,'manual');
    }
  });
  assert.ok(await page.locator('#csSeedHistory').evaluate(b=>{
    const button=b.getBoundingClientRect(), tabs=b.parentElement.getBoundingClientRect();
    return Math.abs(button.right-tabs.right)<1 && Math.abs(button.bottom-tabs.bottom)<1;
  }));
  await click('#csSeedHistory');
  assert.equal(await page.locator('#seedLogRows tr').count(),headCount);
  // 中间夹着另一件装备的记录。按头部历史回到第一次预测保存前，鞋不受影响。
  assert.match(await restore(1),/之后的 1 条/);
  assert.equal(Number(await page.inputValue('#csSeed')),18);
  assert.equal(Number(await page.innerText('#csOut .seed-anchor .mono')),18);
  assert.equal((await read()).gear['shoes:样本'].seed,949);
  await restore();
  assert.equal(Number(await page.inputValue('#csSeed')),second);
  await click('#seedLogScope [data-scope=all]');
  assert.equal(await page.locator('#seedLogRows tr').count(),60);
  await click('#seedLogMore');
  const history = (await read()).seedHistory;
  assert.equal(await page.locator('#seedLogRows tr').count(),history.length);
  await click('#seedHistory form button');
  await searchGear('shoes',949);
  await click('#csSeedHistory');
  assert.equal(await page.innerText('#seedLogCount'),'共 61 条');
  await page.fill('#seedLogSearch','0x000003b5');
  assert.equal(await page.locator('#seedLogRows tr').count(),1);
  await click('#seedHistory form button');
  await nav('settings');
  const [download] = await Promise.all([page.waitForEvent('download'),click('#btnExport')]);
  const file = await download.path();
  const payload = JSON.parse(await readFile(file,'utf8'));
  assert.deepEqual(JSON.parse(payload.data.splat3_gear_json_v1).seedHistory,history);
  // 在隔离测试上下文中清空装备库，然后用导出的原文件恢复。
  await page.evaluate(()=>GEAR_DATA.clear());
  await Promise.all([page.waitForEvent('load'),page.locator('#importFile').setInputFiles(file)]);
  assert.ok(dialogs.shift().includes(history.length+' 条种子变更记录'));
  assert.match(dialogs.shift(),/导入成功/);
  assert.deepEqual((await read()).seedHistory,history);
  await nav('calc-seed');
  await click('#csSeedHistory');
  assert.equal(await page.innerText('#seedLogCount'),'共 61 条');
  await restore();
  assert.equal(Number(await page.inputValue('#csSeed')),948);
  await restore();
  assert.equal(Number(await page.inputValue('#csSeed')),949);
  await click('#seedHistory form button');
  // 装备库写入失败时，还原本次导入已写入的键。
  assert.ok(await page.evaluate(()=>{
    const original = localStorage.getItem(STORE_KEY);
    const lib = localStorage.getItem(GEAR_DATA.KEY);
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value){
      if(key===GEAR_DATA.KEY) throw Error('storage failure');
      return write.call(this,key,value);
    };
    try {
      restoreBackup({data:{[STORE_KEY]:'{}',[GEAR_DATA.KEY]:lib}});
      return false;
    } catch(e) {
      return e.message==='storage failure' && localStorage.getItem(STORE_KEY)===original &&
        localStorage.getItem(GEAR_DATA.KEY)===lib;
    } finally { Storage.prototype.setItem=write; }
  }));
  assert.match(dialogs.shift(),/将覆盖/);
  // 首次录入可以撤回到未设置。刷新、内置种子自动填充不能覆盖撤销结果。
  await page.evaluate(()=>{
    const key='shoes:样本';
    const gear={...GEAR_DATA.load().gear[key],seed:null};
    const db={gear:{[key]:gear}};
    GEAR_DATA.save(db);
    gear.seed=949;
    SEED_SYNC.saveExternal(db,'derive');
  });
  await nav('calc-seed');
  await click('#csSeedHistory');
  assert.match(await restore(),/未设置种子/);
  assert.equal(await page.inputValue('#csSeed'),'');
  await page.reload();
  await page.evaluate(()=>{
    window.BAKED_SEED_DB={GearDB:{HaveGearShoesMap:{123:{RandomContext:777}}}};
    GEAR_DATA.ensureBaked();
  });
  assert.equal((await read()).gear['shoes:样本'].seed,null);
  await nav('gearlib');
  await click('.gl-card[data-key="shoes:样本"]');
  assert.equal(await page.inputValue('#gdSeed'),'');
  await click('#gdClose');
  await nav('calc-seed');
  await click('#csSeedHistory');
  await restore();
  assert.equal(Number(await page.inputValue('#csSeed')),949);
  // 旧弹窗不能覆盖刚从别处写入的新种子。
  await page.evaluate(()=>{
    const db=GEAR_DATA.load();
    db.gear['shoes:样本'].seed=950;
    SEED_SYNC.saveExternal(db,'manual');
  });
  await click('#seedLogRows [data-restore]');
  assert.match(dialogs.shift(),/已变化/);
  assert.equal((await read()).gear['shoes:样本'].seed,950);
  assert.deepEqual(errors,[]);
  assert.deepEqual(dialogs,[]);
}
(async()=>{
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try {
    await test(await browser.newPage({locale:'zh-CN'}));
    console.log('种子同步、撤销、重算、回看、历史及备份检查通过');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
