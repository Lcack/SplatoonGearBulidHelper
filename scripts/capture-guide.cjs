// Run from project root with Playwright and the local gear catalog.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
const dir='screenshots/guide-work/';
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try{
const p=await browser.newPage({viewport:{width:1710,height:1420},deviceScaleFactor:2,locale:'zh-CN'});
p.setDefaultTimeout(3800);
p.on('dialog',d=>d.accept());p.on('pageerror',e=>console.error(e.message));
const el=s=>p.locator(s).first(),click=s=>el(s).click(),nav=v=>click('[data-view="'+v+'"]'),size=width=>p.setViewportSize({width,height:1420});
const meta={};
async function shot(id,s,h,marks=[],w,offset=0){
  await p.mouse.move(5,5);
  await p.evaluate(async()=>{window.scrollTo(0,0);await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  const box=await el(s).boundingBox();
  if(!box)throw Error(id+' missing');
  const x=Math.floor(box.x),y=Math.floor(box.y)+offset;
  const width=Math.min(Math.ceil(w||box.width),p.viewportSize().width-x),height=Math.min(Math.ceil(h||box.height),1420-y);
  const rects=[];
  for(const m of marks){
    const b=await el(m).boundingBox();
    if(b)rects.push([b.x-x,b.y-y,b.width,b.height]);
  }
  meta[id]={width,height,rects};
  await p.screenshot({clip:{x,y,width,height},path:dir+id+'.png',animations:'disabled'});
  fs.writeFileSync(dir+'shots.json',JSON.stringify(meta,null,1));
  console.log(id,width,height);
}
await p.route('**/personal/*',async r=>{
 const url=r.request().url();
 if(url.endsWith('/data.js')){
   const idx=fs.readFileSync('personal/data.js','utf8').split(/\r?\n/).find(s=>s.startsWith('let GEAR_INDEX ='));
   return r.fulfill({contentType:'text/javascript',body:idx});
 }
 if(url.endsWith('baked-gear.js'))return r.continue();
 return r.fulfill({contentType:'text/javascript',body:''});
});
await p.goto(pathToFileURL(path.resolve('index.html')).href);
await p.evaluate(()=>{
 const list=Object.values(GEAR_DATA.load().gear);
 const db={gear:{},imports:1};
 GEARS=[];DONE=[];
 const [a,b,c,d,e,f]=GAME_DATA.wheel;
 for(const [i,slot] of ['head','clothes','shoes'].entries()){
   let items=list.filter(g=>g.slot===slot&&GEAR_INDEX.some(t=>t.name===g.name));
   if(!items.length)throw Error('local catalog unavailable');
   const chosen=['五分割帽','薄荷绿T恤','海马鞋 黄色'][i];
   items=[items.find(g=>g.name===chosen),...items.filter(g=>g.name!==chosen)];
   for(let j=0;j<21;j++){
    const {name,gearId,brand,brandName}=items[j],ref=GEAR_INDEX.find(t=>t.name===name);
    const main=[a,b,c,d,e,f][(i+j)%6];
    const subs=[d,d,[d,e,c][i]];
    const g=db.gear[slot+':'+name]={name,slot,gearId,brand,brandName,main,seed:0x12345678+113*i+51*j,subSlots:3,rarity:2,exp:780+33*j,subs:[null,null,null]};
    if(j>=1&&j<=3){
      g.subs=j===1?subs:[main,[c,d,e][i],f];g.exp=8170+j*2673;
      DONE.push({...ref,main,subs:g.subs});
    }
    if(j===4||j===5){
      const skill=j===4?d:e;
      GEARS.push({...ref,plan:{main,subs:[skill,skill,skill]},steps:[{t:'drink',d:skill,g:skill},{t:i===1?'drink':'no_drink',d:i===1?skill:undefined,g:skill},{t:i===2?'no_drink':'drink',d:i===2?undefined:skill,g:skill}]});
    }
   }
 }
 localStorage.removeItem('splat3_seedkey');window.__SEEDKEY=null;
 $('#skKey').value='';$('#skH').value='';
 GEAR_DATA.save(db);rekey();saveStore();
 localStorage.setItem('splat3_exp_per_match','1000');
});
await nav('home');
await shot('home','#view-home',0,['.map-stop[data-go=settings]']);
await size(930);
await nav('settings');
await shot('settings','#view-settings',305,['#btnGearImport','#btnExport']);
await p.fill('#skKey','manual-example');await p.fill('#skH','1234567890');
await shot('masked','.block:has(#skEye)',0,['#skEye']);
await p.fill('#skKey','');await p.fill('#skH','');
await shot('xp','.block:has(#expPerMatch)',0,['#expPerMatch']);
await nav('gearlib');
await shot('gears','#view-gearlib',420,['#glMissing','#glSearch']);
await shot('card','.gl-card',0,['.gear-xp']);await click('.gl-card');await shot('edit','#gearDialog .rawbox',0);await p.mouse.click(15,15);
await click('#glMissing');await shot('missing','#gearCollection',300);await p.keyboard.press('Escape');
await size(1190);await click('[data-group=tools]');await nav('calc-build');
await p.evaluate(()=>{const x=GAME_DATA.wheel;CALC.applyBuild([[x[0],x[1],x[2],x[3]],[x[1],x[1],x[3],x[4]],[x[2],x[1],x[2],x[4]]])});
await shot('build','#view-calc-build',605,['#cbAuto','#cbSlots']);
await click('#cbAuto');await click('.auto-item summary');await shot('auto','#autoBuild',0,['[data-queue-one="0"]','#autoQueue']);
await p.keyboard.press('Escape');
await size(1030);await nav('calc-object');await shot('object','#view-calc-object',530);
await nav('calc-comp');for(const id of [260,40])await click('#compGrid [data-weapon="'+id+'"]');
await click('[data-collapse]');await shot('comp','#view-calc-comp',710);
await size(1070);await nav('calc-seed');
await p.fill('#csGearSearch','五分割帽');await click('#csGearList .gsearch-item');
await click('[data-stab=timeline]');await click('#csDrinkNone');await click('[data-sdrink=HumanMove_Up]');
await shot('timeline','#view-calc-seed',525,['[data-stab=timeline]','#csGearSearch']);
const choose=async s=>{await click(s);for(let i=0;i<3;i++)await click('.inline-skillbar [data-isb="HumanMove_Up"]')};
await click('[data-stab=plan]');await click('#csDrinkNone');await click('[data-sdrink=HumanMove_Up]');await choose('[data-plc="0"]');await click('#plGo');
await shot('plan','#csOut',500,['#plGo','[data-route]']);
await click('[data-smode=filter]');await choose('[data-fc=sub0]');await click('#flGo');await click('.fl-name');
await shot('target','#csFilter',650,['.filt-circles','#flGo']);
await click('[data-filter-mode=quick]');await click('#flGo');
await shot('same','#flPattern');await shot('quick','#csFilter',642,['#flPattern']);
await p.evaluate(()=>{const id='manual-example',h=SEEDKEY.murmur3(id,0);window.__SEEDKEY={h,key:btoa([...id].map(ch=>String.fromCharCode(ch.charCodeAt(0)^(h&255))).join(''))}});
await click('[data-pattern="3"]');await shot('diff','#flPattern');
await click('[data-pattern="3"]');await shot('any','#flPattern');
await click('[data-smode=recover]');await p.fill('#rcSearch','五分割帽');await click('#rcGearList [role=option]');

const rows=await p.evaluate(()=>{
 let seed=Number($('#rcSeed').value);for(let i=0;i<7;i++)seed=CALC.advance(seed);
 return [null,'HumanMove_Up','HumanMove_Up',null].map(drink=>{
 const r=CALC.nextRoll(seed,GEAR_DATA.load().gear['head:五分割帽'].brand,drink);seed=r.seed;return [drink||'',r.skill];});
});
for(const [i,r] of rows.entries()){if(i)await click('#rcAdd');await p.locator('.rc-drink').nth(i).selectOption(r[0]);await p.locator('.rc-skill').nth(i).selectOption(r[1]);}
await click('#rcFind');await click('tr[data-result]');await shot('recover','#csRecover',650,['#rcFind']);
await size(1140);await nav('library');await shot('pending','#view-library',670,['#btnLibLayout']);
await nav('todo');await click('[data-tab=act]');await click('[data-layout=columns]');await click('#todoDrinkFilter [data-drink="HumanMove_Up"]');
await shot('todo','#view-todo',825,['[data-tab=act]','[data-layout=columns]','#todoDrinkFilter [data-drink="HumanMove_Up"]']);
await shot('stats','#todoStats');await click('#todoStats .statscard');await shot('detail','#statsDetail .rawbox');await click('#statsClose');
await nav('done');await shot('done','#view-done',586);
await nav('favorites');await shot('empty','#view-favorites',43,['#favAdd']);await click('#favAdd');await shot('pick','#favEditor');await click('[data-part="0"]');await shot('picking','#favEditor');await click('[data-pick]');
for(let i=1;i<3;i++){await click('[data-part="'+i+'"]');await click('[data-pick]');}
await p.fill('#favName','区域跑速装');await click('[data-icon="mode:zones"]');
await p.fill('#favTagSearch','快速炸弹');await click('#favIcons button');await p.fill('#favTagSearch','常用');await click('#favText');
await p.fill('#favTagSearch','快速炸弹');await shot('tags','#favEditor',0,['#favTagSearch','#favSave']);
await click('#favSave');await p.fill('#favSearch','区域');
await click('[data-favskill=HumanMove_Up]');await shot('favs','#view-favorites',595,['#favAdd','#favSearch']);
await shot('set','#favGrid article');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
