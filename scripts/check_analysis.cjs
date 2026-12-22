// Run with Node and Playwright. Isolated temporary profile, no changes to saved user builds.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');

async function check(page){
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const click=s=>page.locator(s).first().click();
  await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
  await click('[data-group=tools]');
  await click('[data-view=calc-build]');
  const count=await page.evaluate(()=>{
    const all=window.ANALYZER_DATA.weapons;
    for(const w of GAME_DATA.weapons){
      document.querySelector('#cbWeapon [data-id="'+w.id+'"]').click();
      const expected=Object.keys(all[w.id].stats).sort();
      const shown=[...document.querySelectorAll('#cbOut [data-stat]')].map(e=>e.dataset.stat).filter(s=>s in all[w.id].stats).sort();
      if(shown.join()!==expected.join()||/NaN|undefined|Infinity/.test($('#cbOut').textContent))throw Error('Build fields '+w.id);
    }
    return GAME_DATA.weapons.length;
  });
  console.log(count,'weapon builds rendered');
  await page.evaluate(()=>document.querySelector('#cbWeapon [data-id="7022"]').click());
  const table=group=>page.locator('[data-group="'+group+'"] + .stat-wrap');
  assert.match(await table('主要武器伤害').innerText(),/45 \+ 45 \+ 45/);
  assert.match(await table('特殊武器伤害').innerText(),/3\.3/);
  assert.deepEqual(await table('墨汁效率').locator('td').allInnerTexts(),['×0','28.57','15.38','×1','10','5.38']);
  await click('#inkGridOpen');
  assert.equal(await page.innerText('.ink-view tbody tr:first-child td:first-of-type'),'5');
  await page.selectOption('#inkAction','TAP_SHOT');
  assert.equal(await page.innerText('.ink-view tbody tr:first-child td:first-of-type'),'10');
  await page.keyboard.press('Escape');
  const defense=table('次要武器伤害抗性');
  assert.equal(await defense.locator('tbody tr').count(),20);
  assert.equal(await defense.locator('.curvebtn').count(),9);
  assert.match(await defense.innerText(),/鱼雷（溅射）/);
  await defense.locator('.curvebtn').nth(2).click();
  assert.equal(await page.locator('.curve-options button').count(),3);
  await click('.curve-options button:last-child');
  assert.match(await page.innerText('#curveOverlay .rawhead'),/距离 4/);
  await click('#curveClose');
  await click('#cbSlots [data-cell="0-1"]');
  await click('#cbPicker [data-skill="SubEffect_Reduction"]');
  assert.equal(await defense.locator('.reduced').count(),16);
  await click('#cbWeapon button');
  await page.fill('#cbWeapon input','墨瀑淋');
  await click('#cbWeapon [data-id="3050"]');
  assert.match(await page.innerText('#cbOut'),/48 \+ 42/);
  await click('#cbSlots [data-cell="0-0"]');
  await click('#cbPicker [data-skill="HumanMove_Up"]');
  await click('#cbSlots [data-cell="1-0"]');
  await click('#cbPicker [data-skill="HumanMove_Up"]');
  assert.match(await page.innerText('[data-stat="runSpeed"]'),/AP 20/);
  assert.equal((await page.innerText('.tacline')).trim(),'鱿鱼心流');
  await click('#cbAura + .sl');
  assert.match(await page.innerText('[data-stat="runSpeed"]'),/AP 50/);
  await click('#cbAura + .sl');
  await click('#cbTac + .sl');
  assert.match(await page.innerText('[data-stat="runSpeed"]'),/AP 29/);
  await click('.curvebtn');
  await click('#curveClose');
  await click('#cbRaw');
  await click('#rawClose');
  await click('[data-btab=b]');
  assert.equal(await page.isChecked('#cbTac'),false);
  await click('[data-btab=compare]');
  assert.match(await page.innerText('#cbOut'),/48 \+ 42/);
  assert.equal(await page.innerText('[data-view=calc-object]'),'对物分析');
  assert.match(await page.innerText('#cbOut'),/配装1 \/ 配装2/);
  await click('[data-view=calc-object]');
  const canopies=page.locator('[data-target^=BulletShelterCanopyFocus] td:first-child');
  assert.deepEqual(await canopies.allInnerTexts(),['24式可替换伞 · 伞面','24式可替换伞 · 伞面发射后']);
  assert.equal(await page.locator('#coWeapon [data-id="6030"]').count(),1);
  assert.equal(await page.locator('#coWeapon [data-id="6031"]').count(),1);
  const original=await page.getAttribute('#coWeapon','data-value');
  const before=await page.locator('#coWeapon .wsel-btn').boundingBox();
  await click('#coWeapon .wsel-btn');
  const search=page.locator('#coWeapon .wsel-query');
  assert.deepEqual(await search.boundingBox(),before);
  assert.equal(await page.locator('#coWeapon .wsel-heading img').count(),11);
  await page.locator('#coWeapon .wsel-heading img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
  await search.fill('找不到的武器');
  assert.equal(await page.locator('#coWeapon .wsel-heading:visible').count(),0);
  await search.press('Escape');
  assert.equal(await page.getAttribute('#coWeapon','data-value'),original);
  await click('#coWeapon .wsel-btn');
  await search.fill('广域标记枪');
  assert.equal(await page.locator('#coWeapon .wsel-heading:visible').count(),1);
  await search.press('ArrowDown');
  await search.press('Enter');
  assert.equal(await page.getAttribute('#coWeapon','data-value'),'0');
  const result=await page.evaluate(async()=>{
    let n=0;
    const icons=new Set();
    for(const w of GAME_DATA.weapons){
      document.querySelector('#coWeapon [data-id="'+w.id+'"]').click();
      for(const b of [...document.querySelectorAll('#coSources button')]){
        b.click();
        const sel=$('#coMode');
        for(const option of [...sel.options]){
          sel.value=option.value;
          sel.dispatchEvent(new Event('change'));
          if(document.querySelectorAll('#coOut tbody tr').length!==20 || /NaN|undefined|Infinity/.test($('#coOut').textContent))
            throw Error(w.id+' '+b.dataset.source+' '+option.textContent);
          n++;
        }
      }
      document.querySelectorAll('#calcObjectBody img').forEach(img=>icons.add(img.src));
    }
    const bad=[];
    await Promise.all([...icons].map(async url=>{
      const img=new Image();
      img.src=url;
      try{await img.decode();}catch{bad.push(url);}
    }));
    return {n,bad};
  });
  assert.deepEqual(result.bad,[]);
  console.log(result.n,'damage profiles and all target icons rendered');
  assert.equal(await page.innerText('[data-target=Wsb_Shield] td:nth-child(2)'),'800');
  await page.fill('#coSubAp','16');
  assert.notEqual(await page.innerText('[data-target=Wsb_Shield] td:nth-child(2)'),'800');
  assert.equal(await page.innerText('[data-target=GreatBarrier_Barrier] td:nth-child(2)'),'2400');
  await page.fill('#coEnemyAp','20');
  assert.notEqual(await page.innerText('[data-target=GreatBarrier_Barrier] td:nth-child(2)'),'2400');
  assert.equal(await page.innerText('[data-view=calc-comp]'),'对枪分析');
  await click('[data-view=calc-comp]');
  for(const [kind,key] of [['SUB','Bomb_Torpedo'],['SPECIAL','SpNiceBall'],['MAIN','Stringer']]){
    await click('[name=compGrouping][value="'+kind+'"]');
    assert.equal(await page.locator('#compGrid [data-weapon]').count(),count);
    assert.equal(await page.locator('#compGrid [data-weapon] span').count(),0);
    await page.locator('#compGrid img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    await page.selectOption('#compClass',key);
    assert.equal(await page.locator('.comp-category').count(),1);
    assert.equal(await page.locator('#compGrid [data-weapon="7022"]').count(),1);
    await page.selectOption('#compClass','');
  }
  await page.fill('#compSearch','火热爆破枪');
  assert.equal(await page.locator('#compGrid [data-weapon="210"]').count(),1);
  await page.fill('#compSearch','');
  await click('#compGrid [data-weapon="260"]');
  const kitInfo=page.locator('.comp-slot').first().locator(':scope > div');
  assert.equal(await kitInfo.locator('img[title]').count(),2);
  assert.equal((await kitInfo.innerText()).trim(),'');
  assert.equal(await page.locator('.blast-zone').count(),1);
  await click('[data-key=jump]');
  const radii=await page.locator('.blast-zone').evaluateAll(circles=>circles.map(c=>+c.getAttribute('r')));
  assert.equal(radii.length,2);
  assert.ok(radii[1]>radii[0]);
  await click('[data-key=ground]');
  assert.match(await page.innerText('.blast-note'),/爆风半径 3.635 · 水平覆盖 4.14 – 11.41/);
  await click('[data-clear]');
  for(const id of [40,7010,3050,6000])await click('#compGrid [data-weapon="'+id+'"]');
  assert.equal(await page.locator('.comp-path polyline').count(),4);
  await click('[data-key=partialCharge]');
  assert.equal(await page.locator('.comp-path polyline').count(),5);
  assert.match(await page.innerText('#compResults'),/100 击倒/);
  await page.fill('#compDef','10');
  await page.fill('#compRes','16');
  await click('#compSingle');
  await click('#calcCompBody summary');
  await click('[data-damage]');
  await click('[data-position="3"]');
  assert.equal(await page.locator('.comp-slot.selected #compSearch:focus').count(),1);
  assert.equal(await page.locator('.comp-picker input[type=search]').count(),0);
  await page.fill('#compSearch','广域标记枪');
  assert.equal(await page.locator('#compGrid .comp-category').count(),1);
  await page.press('#compSearch','Escape');
  assert.equal(await page.locator('#compGrid').count(),0);
  await click('[data-position="3"]');
  await click('#compGrid [data-weapon="40"]');
  await page.reload();
  await click('[data-group=tools]');
  await click('[data-view=calc-comp]');
  assert.equal(await page.locator('.comp-slot .comp-remove').count(),4);
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try{
    const p=await browser.newPage({locale:'zh-CN'});
    p.setDefaultTimeout(6000);
    await check(p);
    console.log('配装、对物、对枪分析检查通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
