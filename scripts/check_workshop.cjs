// 在隔离的浏览器上下文使用合成装备，不读取或修改实际玩家存档。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
async function test(p){
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  p.setDefaultTimeout(5000);
  const click=sel=>p.locator(sel).first().click();
  const nav=v=>click('[data-view="'+v+'"]');
  await p.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
  assert.equal(await p.locator('.view.active').getAttribute('id'),'view-home');
  await p.evaluate(()=>{
    const [a,b,c,d]=GAME_DATA.wheel;
    const w='HumanMove_Up';
    const root={gear:{data:{headGears:{nodes:[{name:'样本',stats:{exp:1999},additionalGearPowers:[{gearPowerId:-1}]}]}}}};
    const g=GEAR_DATA.parse(root).gear[0];
    if(g.exp!==1999 || GEAR_DATA.threshold(g,0)!==2000 || GEAR_DATA.threshold(g,1)!==28000)throw Error('exp import');
    localStorage.setItem('splat3_exp_per_match','1000');
    const total=(steps,item)=>[...estimateBattles({steps},item).values()].reduce((x,y)=>x+y,0);
    const drink={t:'drink',d:w};
    if(total([drink,{...drink},{...drink}])!==18 || total([{t:'level',x:1},{t:'no_drink'}])!==2 ||
       total([{t:'no_drink'}],g)!==1 || total([{t:'chunk'},drink])!==6)throw Error('XP');
    const options=[];
    const route=CALC.searchRoute(7,'B17',[w,w,w],true,0,GAME_DATA.wheel,false,[w,w],null,null,options);
    if(!route || options.some(r=>r.steps.slice(2).some(s=>s.t==='chunk_replace')) || route.fragments!==10)
      throw Error('first slot '+JSON.stringify(route));
    const all=[];
    CALC.searchRoute(7,'B17',[w,w,w],'all',0,GAME_DATA.wheel,false,[],null,null,all);
    if(!all.some(r=>r.steps.length===4 && r.steps[0].skill===w && r.steps[1].skill===w &&
       r.steps[2].t==='draw' && r.steps[3].t==='chunk_replace' && r.fragments===30 && r.cost===18))throw Error('30 chunks');
    const sample=[[a,a,b,c],[b,a,c,d],[c,a,b,d]];
    localStorage.setItem('splat3_build_v3',JSON.stringify({a:sample,b:[[a,a,b,c],['ExSkillDouble',a,c,d],[c,a,b,d]]}));
    GEARS=[];
    DONE=sample.map((r,i)=>({slot:['头','身','脚'][i],name:'成品'+i,main:r[0],subs:r.slice(1)}));
    rekey();saveStore();
    const db={gear:{}};
    for(const [i,slot] of ['head','clothes','shoes'].entries()){
      const name='新装备'+i;
      db.gear[slot+':'+name]={name,slot,gearId:i+1,brand:'B17',subSlots:3,subs:[null,null,null],main:[b,c,a][i],seed:7,exp:1234};
    }
    GEAR_DATA.save(db);
    const id='test-id',h=SEEDKEY.murmur3(id,0);
    localStorage.setItem('splat3_seedkey',JSON.stringify({h,key:btoa([...id].map(ch=>String.fromCharCode(ch.charCodeAt(0)^(h&255))).join(''))}));
  });
  await p.reload();
  await nav('settings');
  const fields=()=>p.evaluate(()=>['#skKey','#skH'].map(s=>$(s).type));
  const masked=async()=>{
    assert.deepEqual(await fields(),['password','password']);
    assert.equal(await p.getAttribute('#skEye','aria-pressed'),'false');
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.sk-field')].every(el=>
      getComputedStyle(el,'::after').content.includes('********'))));
  };
  await masked();
  await click('#skEye');
  assert.deepEqual(await fields(),['text','text']);
  assert.equal(await p.getAttribute('#skEye','aria-pressed'),'true');
  assert.ok(await p.evaluate(()=>SEEDKEY.decode($('#skKey').value,Number($('#skH').value))==='test-id'));
  await click('#skEye');
  await masked();
  await click('#skEye');
  await nav('gearlib');
  await masked();
  assert.equal(await p.locator('.gear-xp').first().innerText(),'1234/2000');
  await nav('calc-seed');await click('[data-smode=recover]');
  await p.fill('#rcSearch','新备0');
  assert.equal(await p.locator('#rcGearList [role=option]').count(),1);
  await click('#rcGearList [data-key="head:新装备0"]');
  assert.equal(await p.inputValue('#rcSearch'),'新装备0');
  assert.equal(await p.getAttribute('#rcSearch','aria-expanded'),'false');
  const result=await p.evaluate(()=>{
    const initial=SEEDKEY.derive('test-id','head',1);
    if(Number($('#rcSeed').value)!==initial)throw Error('initial');
    let seed=initial,distance=0;
    for(;distance<12;distance++)seed=CALC.advance(seed);
    const rows=[];
    for(const drink of [null,...GAME_DATA.wheel.slice(0,6)]){
      const r=CALC.nextRoll(seed,'B17',drink);
      rows.push({drink,skill:r.skill});
      distance+=r.steps;seed=r.seed;
    }
    return {rows,distance,seed};
  });
  for(const [i,r] of result.rows.entries()){
    if(i)await click('#rcAdd');
    await p.locator('.rc-drink').nth(i).selectOption(r.drink||'');
    await p.locator('.rc-skill').nth(i).selectOption(r.skill);
  }
  assert.ok(await p.locator('#rcTable option img').count()>0);
  await click('#rcFind');
  const candidate=p.locator('tr[data-result]').filter({hasText:'+'+result.distance}).first();
  await candidate.click();
  assert.equal(await p.locator('.rc-detail [data-position]').count(),11);
  await click('.rc-detail button');
  assert.deepEqual(await p.evaluate(()=>[GEAR_DATA.load().gear['head:新装备0'].seed,GEAR_DATA.load().seedHistory.at(-1).kind]),[result.seed,'recover']);
  await click('#rcTable .ghost');
  assert.equal(await p.locator('#rcTable tbody tr').count(),6);
  await click('[data-group=tools]');await nav('calc-build');
  assert.equal(await p.locator('#cbPicker [data-skill=ExSkillDouble]').count(),0);
  assert.ok(await p.evaluate(()=>$('#cbTac').closest('label').offsetTop<$('#cbAura').closest('label').offsetTop));
  await click('[data-btab=b]');
  assert.ok(await p.evaluate(()=>$('#cbSlots .ba-row:nth-child(2) .ba-cell img').src.includes('Unknown') &&
    $('#cbSlots .ba-row:nth-child(2) .ba-cell:nth-of-type(2) img').src.includes(GAME_DATA.wheel[0])));
  await click('[data-btab=a]');
  await p.evaluate(async()=>{
    const [a,b,c,d]=GAME_DATA.wheel;
    const build=[[a,a,b,c],[b,a,c,d],[c,a,b,d]];
    const best=await AutoBuild.solve(build,true);
    if(best?.focus!==6 || best.items[0].gear.main!==b || best.items[1].gear.main!==c || best.items[2].gear.main!==a)
      throw Error('focus '+JSON.stringify(best));
    const alt=await AutoBuild.solve(build,false);
    if(alt.cost!==0 || alt.make!==0)throw Error('reuse');
    const h=DONE[0].main,f=DONE[2].main;
    DONE[0].main='ComeBack';DONE[2].main='SuperJumpSign_Hide';
    build[0][0]='ComeBack';build[2][0]='SuperJumpSign_Hide';
    const fixed=await AutoBuild.solve(build,false);
    if(!fixed || fixed.items[1].gear.main!==b)throw Error('slot limit');
    DONE[0].main=h;DONE[2].main=f;
  });
  await click('#cbAuto');
  await click('.auto-item summary');
  assert.ok(await p.locator('.auto-item[open] li').count()>=4);
  await click('[data-queue-one="0"]');
  assert.equal(await p.evaluate(()=>GEARS.length),1);
  assert.ok(await p.locator('[data-queue-one="0"]').isDisabled());
  assert.match(await p.innerText('#autoQueue'),/剩余 2 件/);
  await click('#autoQueue');
  assert.equal(await p.evaluate(()=>new Set(GEARS.map(g=>g.name)).size),3);
  assert.equal(await p.evaluate(()=>GEARS.filter(g=>g.plan.subs.length===3 && g.steps.length).length),3);
  await nav('favorites');await click('#favAdd');
  for(let i=0;i<3;i++){await click('[data-part="'+i+'"]');await click('[data-pick]');}
  assert.equal(await p.locator('[data-icon="mode:turf"]').count(),0);
  assert.equal(await p.locator('#favIcons .mode-badge').count(),5);
  for(const [mode,file] of Object.entries({zones:'Var',tower:'Vlf',rain:'Vgl',clam:'Vcl',tri:'Tcl_Def'})){
    const btn=p.locator('[data-icon="mode:'+mode+'"]');
    const icon=btn.locator('img');
    assert.ok((await icon.getAttribute('src')).endsWith('/Badge_WinCount_'+file+'_Lv00.png'));
    assert.ok(await icon.evaluate(async el=>{await el.decode();return el.naturalWidth>0;}));
    await btn.click();
  }
  await p.fill('#favTagSearch','快速炸弹');await click('#favIcons button');
  await p.fill('#favTagSearch','常用');await click('#favText');await click('#favSave');
  await p.reload();await nav('favorites');
  for(const q of ['区域','塔楼','蛤蜊','鱼虎','三色夺宝','快速炸弹','常用','不存在的标签']){
    await p.fill('#favSearch',q);
    assert.equal(await p.locator('#favGrid article').count(),q==='不存在的标签'?0:1);
  }
  await click('#favClear');
  const pair=await p.evaluate(()=>[GAME_DATA.wheel[0],GAME_DATA.wheel[8]]);
  for(const id of pair){
    await click('[data-favskill="'+id+'"]');
    assert.equal(await p.locator('#favGrid article').count(),id===pair[0]?1:0);
    await click('[data-favskill="'+id+'"]');
  }
  assert.equal(await p.evaluate(()=>JSON.parse(collectAllData().data.splat3_favorite_builds)[0].gear.length),3);
  await click('[data-delete]');
  assert.equal(await p.locator('#favGrid article').count(),0);
  await nav('home');
  assert.equal(await p.locator('.gear-map .map-arrow').count(),7);
  for(const width of [1950,1280,790]){
    await p.setViewportSize({width,height:880});
    assert.equal(await p.evaluate(()=>$('#view-home').scrollWidth<=$('#view-home').clientWidth+1),true);
  }
  await p.setViewportSize({width:1510,height:880});
  for(const view of ['settings','calc-build','calc-seed','library','todo','done','favorites']){
    await click('.map-stop[data-go="'+view+'"]');
    assert.equal(await p.getAttribute('.view.active','id'),'view-'+view);
    if(view==='settings')assert.deepEqual(await p.locator('#view-settings h3').allTextContents(),
      ['观星数据','数据备份','对局经验','路线偏好','主题 / Theme','SeedKey（自动计算新装备种子）','装备数量']);
    if(view==='library'||view==='done'){
      assert.ok(await p.evaluate(()=>{
        const block=$('.view.active .bar'),button=block.querySelector('.filter-actions>button');
        return Math.abs(block.getBoundingClientRect().right-button.getBoundingClientRect().right-13)<1 &&
          Math.abs(button.getBoundingClientRect().top-block.getBoundingClientRect().top-13)<1;
      }));
    }
    await nav('home');
  }
  assert.deepEqual(errors,[]);
}
(async()=>{
  const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try {await test(await b.newPage({locale:'zh-CN'}));console.log('经验、碎片、种子找回、技能重排、部位限制和配装收藏通过');}
  finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});