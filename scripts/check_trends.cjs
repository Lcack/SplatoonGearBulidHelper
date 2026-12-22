// Check offline public-build data, aggregation, filtering, navigation and gear reordering.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  const p=await b.newPage({locale:'zh-CN',viewport:{width:1440,height:900}});
  const errors=[];
  p.setDefaultTimeout(5000);
  p.setDefaultNavigationTimeout(30000);
  p.on('dialog',d=>d.accept());
  p.on('pageerror',e=>errors.push(e.message));
  const click=s=>p.locator(s).first().click();
  await p.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
  await click('[data-group=tools]');
  await click('[data-view=calc-trends]');
  const check=await p.evaluate(()=>{
    const {rows,slugs,aliases}=SENDOU_BUILDS,ids=new Set(rows.flatMap(r=>r[0]));
    if(!GAME_DATA.weapons.every(w=>ids.has(aliases[w.id]??w.id)))throw Error('missing weapon');
    if(!rows.every(r=>/^[A-R][A-NS-V][A-NW-Y][A-N]{9}$/.test(r[3]) &&
      r[0].every(id=>id in slugs) && Number.isInteger(r[2]) && SENDOU_BUILDS.patches[r[1]] &&
      (r.length===4||(r.length===6 && r[4]>=0 && r[4]<(1<<r[0].length) && [0,1,2,3].includes(r[5])))))throw Error('corrupt data');
    return [rows.length,ids.size];
  });
  console.log(check[0]+' builds, '+check[1]+' kits');
  for(const size of [3,2]){
    await click('[data-size="'+size+'"]');
    await p.evaluate(size=>{
      const list=SENDOU_BUILDS.rows;
      for(const btn of document.querySelectorAll('[data-rank]')){
        const i=Number(btn.dataset.rank);
        const expected=list.filter(row=>{
          const n=row[3].slice(3).split(String.fromCharCode(i+65)).length-1;
          return size===3?n>=3:n===2||n===5||n===8;
        }).length;
        if(Number(btn.querySelector('b').innerText.replaceAll(',',''))!==expected)throw Error('wrong count');
      }
    },size);
    await click('[data-rank]');
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.bt-card')].every(el=>el.querySelector('.bt-piece.match'))));
    if(size===3){
      const ids=await p.locator('.bt-card').first().locator('.sc img').evaluateAll(imgs=>imgs.map(img=>img.src.split('/').pop().slice(0,-4)));
      await click('[data-build="0"][data-to="b"]');
      assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.splat3_build_v3).b.flat()),ids);
      await click('[data-view=calc-trends]');
    }
  }
  await click('#btFind');
  assert.equal(await p.locator('#view-calc-seed.active').count(),1);
  assert.equal(await p.locator('[data-fc^=sub] img:not([src*=Unknown])').count(),2);
  await click('[data-view=calc-build]');
  await click('#cbWeapon .wsel-btn');
  await click('#cbWeapon [data-id="0"]');
  await click('#cbStats');
  assert.equal(await p.getAttribute('#btWeapon','data-value'),'0');
  assert.equal(await p.locator('.bt-ap').count(),14);
  assert.equal(await p.locator('.bt-main').count(),11);
  await click('[data-ap="4"]');
  assert.equal(await p.inputValue('#btSkill'),'4');
  if(await p.evaluate(()=>CSS.supports('appearance','base-select'))){
    assert.equal(await p.locator('#btSkill option img').count(),14);
    await p.locator('#btSkill option img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    await click('#btSkill');
    await click('#btSkill option[value="5"]');
    assert.equal(await p.inputValue('#btSkill'),'5');
    assert.equal(await p.getAttribute('#btSkill selectedcontent img','src'),await p.getAttribute('#btSkill option[value="5"] img','src'));
    await p.selectOption('#btSkill','4');
  }
  const verify=()=>p.evaluate(()=>{
    const rows=SENDOU_BUILDS.rows.filter(r=>r[0].includes(0) && r[1]>=+$('#btPatch').value &&
      (!+$('#btMode').value || (r[2]&+$('#btMode').value)));
    if(!rows.length)throw Error('No builds');
    const ap=rows.map(r=>[...r[3]].reduce((s,c,i)=>s+(c==='E'?(i<3?10:3):0),0));
    const target=$('[data-ap="4"]');
    if(parseFloat(target.querySelector('.bt-value b').innerText)!==+(ap.reduce((a,b)=>a+b)/rows.length).toFixed(1))
      throw Error('bad AP');
    if(+$('.bt-count strong').textContent.replaceAll(',','')!==rows.length)throw Error('bad filter');
    if([...document.querySelectorAll('.bt-hist div')].reduce((n,x)=>n+parseInt(x.title.replaceAll(',','')),0)!==rows.length)
      throw Error('bad histogram');
  });
  await verify();
  await p.selectOption('#btPatch','2');await p.selectOption('#btMode','1');await verify();
  await click('[data-chart=diff]');
  assert.equal(await p.locator('.bt-ap .is-diff').count(),14);
  for(const width of [1440,1060,780]){
    await p.setViewportSize({width,height:870});
    assert.ok(await p.evaluate(()=>$('#view-calc-trends').scrollWidth<=$('#view-calc-trends').clientWidth+1));
  }
  await click('#btWeapon .wsel-btn');await click('#btWeapon [data-id="45"]');
  assert.ok((await p.getAttribute('.bt-title a','href')).includes('splattershot/stats'));
  assert.deepEqual(errors,[]);
  console.log('Popular builds, AP, grouping, modes, patches and analyzer integration OK');
  await click('[data-bt="popular"]');
  await p.selectOption('#btPatch','0');
  await p.selectOption('#btMode','0');
  await p.selectOption('#btPlayers','top');
  await p.evaluate(()=>{
    const rows=SENDOU_BUILDS.rows.filter(([weapons,,,,mask])=>weapons.some((w,j)=>w===40 && (mask & (1<<j))));
    if(+$('.bt-count strong').textContent.replaceAll(',','')!==rows.length)throw Error('wrong Top 500 count');
  });
  await p.selectOption('#btPlayers','all');
  await click('[data-panel=query]');
  await click('[data-slot="0"]');
  await click('[data-choice="0"]');
  await p.evaluate(()=>{
    const combos=new Map();
    let n=0;
    for(const [weapons,,,packed] of SENDOU_BUILDS.rows){
      if(!weapons.includes(40)||!packed.slice(0,3).includes('A'))continue;
      const subs=packed.slice(3);
      if(new Set(subs).size<2)continue;
      let matched=false;
      for(const s of new Set(subs)){
        if(subs.indexOf(s)===subs.lastIndexOf(s))continue;
        const key='A'+s+s+'?';
        combos.set(key,(combos.get(key)||0)+1);
        matched=true;
      }
      if(matched)n++;
    }
    if(parseInt($('.bt-subtitle b').textContent.replaceAll(',',''))!==n)throw Error('bad piece total');
    for(const row of document.querySelectorAll('[data-piece]')){
      const amount=combos.get(row.dataset.piece);
      if(+row.querySelector('b').textContent.replaceAll(',','')!==amount)throw Error('bad combo');
      if(row.querySelector('.bt-share').textContent!==(100*amount/n).toFixed(1)+'%')throw Error('bad share');
    }
  });
  // A pair can span pieces. Duplicate copies and different layouts count once per upload.
  await p.reload();
  await p.evaluate(()=>{
    SENDOU_BUILDS.rows=[
      [[0,1],0,1,'ABCABCABCABC',1,2], // 3 x abc can be concentrated into aaa/bbb/ccc
      [[0],0,2,'ABCBBCAAAEEE',1,0],
      [[1],0,4,'ABCCBBAAAEEE',1,1],   // same unordered pair and skill totals as the previous one
      [[0],0,8,'ABCAABAABCCD'],
      [[0],0,0,'ABCAAABBBCCC'],
      [[0],0,0,'ABCAABCCBDDE'],       // B pair split across two pieces
    ];
  });
  if(!await p.locator('[data-view=calc-trends]').isVisible())await click('[data-group=tools]');
  await click('[data-view=calc-trends]');
  const by=(key,i)=>'[data-'+key+'="'+i+'"]';
  const choose=async items=>{
    await click(by('slot',0));
    for(const i of items)await click(by('choice',i));
  };
  const count=async()=>Number((await p.innerText('.bt-count strong')).replaceAll(',',''));
  assert.equal(await count(),6);
  for(const i of [0,1,2])assert.ok(Number(await p.innerText(by('rank',i)+' b'))>=2);
  await click(by('size',2));
  await click(by('rank',1));
  assert.equal(await p.innerText(by('rank',1)+' b'),'4');
  assert.equal(await p.innerText(by('third',2)+' b'),'4');
  assert.equal(await p.innerText(by('third',2)+' span:last-child'),'100.0%');
  await click(by('third',2));
  assert.equal(await p.locator('.bt-card').count(),3);
  assert.equal(await p.locator('.bt-card .bt-modes img').count(),3);
  await click('#btFind');
  assert.equal(await p.locator('[data-fc^=sub] img:not([src*=Unknown])').count(),3);
  await click('[data-view=calc-trends]');
  await click('[data-panel=query]');
  await choose([0,-2,-2,-1]);
  const pieces=()=>p.locator('[data-piece]').evaluateAll(els=>Object.fromEntries(els.map(el=>[el.dataset.piece,[el.querySelector('b').innerText,el.querySelector('.bt-share').innerText]])));
  assert.deepEqual(await pieces(),{'AAA?':['6','100.0%'],'ABB?':['6','100.0%'],'ACC?':['4','66.7%'],'ADD?':['1','16.7%'],'AEE?':['2','33.3%']});
  await click(by('piece','ABB?'));
  assert.equal(await p.innerText(by('third',2)+' b'),'6');
  assert.equal(await p.innerText(by('third',4)+' b'),'3');
  await click(by('third',4));
  assert.equal(await p.locator('.bt-card').count(),2);
  assert.equal(await p.locator('.bt-piece.match').count(),2);
  assert.deepEqual(await p.locator('.bt-piece.match').first().locator('img').evaluateAll(imgs=>imgs.map(img=>img.src.split('/').pop().slice(0,-4))),await p.evaluate(()=>[0,1,1,4].map(i=>GAME_DATA.wheel[i])));
  await click('#btFind');
  assert.equal(await p.locator('[data-fc] img:not([src*=Unknown])').count(),4);
  await click('[data-view=calc-trends]');
  await choose([-1,0,0,0]);
  assert.deepEqual(await pieces(),{BAAA:['5','100.0%'],AAAA:['5','100.0%'],CAAA:['5','100.0%']});
  await choose([-2,-2,-2,-2]);
  assert.deepEqual(await pieces(),{AAAA:['5','100.0%'],BBBB:['2','40.0%'],CCCC:['2','40.0%']});
  await choose([-1,2,1,1]);
  assert.deepEqual(await pieces(),{ABBC:['6','100.0%'],BBBC:['6','100.0%'],CBBC:['6','100.0%']});
  await click('#btReset');
  assert.equal(await p.innerText('.bt-subtitle b'),'6 份配装匹配');
  for(const width of [1440,1180,1050,780]){
    await p.setViewportSize({width,height:880});
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#btLeft,.bt-card,.bt-combo')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  }
  await p.selectOption('#btPlayers','top');
  assert.equal(await count(),3);
  await click('#btWeapon .wsel-btn');await click('#btWeapon [data-id="1"]');
  assert.equal(await count(),1); // the multi-kit upload is flagged only for 0
  await p.selectOption('#btPlayers','plus');
  assert.equal(await count(),2);
  await p.selectOption('#btPlayers','2');
  assert.equal(await count(),1);
  await p.selectOption('#btMode','4');
  assert.equal(await count(),0);
  assert.deepEqual(errors,[]);
  console.log('Four-slot search, third-sub shares, mode badges and per-kit player groups OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
