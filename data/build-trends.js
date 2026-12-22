// Offline analysis of public Sendou builds. The input stores no author identifiers.
(() => {
  'use strict';
  const C=CALC, D=window.SENDOU_BUILDS, root=document.querySelector('#view-calc-trends');
  const weapon=id=>C.G.weapons.find(w=>w.id===Number(id));
  const canonical=id=>D.aliases[id]??Number(id);
  const en=()=>window.I18N?.lang==='en';
  const t=(cn,eng)=>en()?eng:cn;
  const label=i=>C.skillFullName(keys[i]);
  const icon=(i,size=22)=>C.skillIcon(keys[i],size);
  const keys=[...C.G.wheel,'StartAllUp','EndAllUp','MinorityUp','ComeBack',
    'SquidMoveSpatter_Reduction','DeathMarking','ThermalInk','Exorcist',
    'SuperJumpSign_Hide','ObjectEffect_Up','SomersaultLanding'];
  const types=[[14,15,16,17],[18,19,20,21],[22,23,24]];
  const slots=()=>en()?['Head','Clothing','Shoes']:['头','身','脚'];
  const fmt=n=>n.toLocaleString('en-US');
  const pct=(n,total)=>!total?'—':n>0&&n*1000<total?'&lt;0.1%':(100*n/total).toFixed(1)+'%';
  const signed=n=>(n>0?'+':'')+n.toFixed(1);
  const opt=(value,title,current)=>'<option value="'+value+'"'+(value===current?' selected':'')+'>'+esc(title)+'</option>';
  const state={tab:'popular',id:'',mode:0,patch:0,players:'all',size:3,filter:-1,skill:-1,diff:false,limit:9};
  const analyzerWeapon=()=>localStorage.getItem('splat3_build_weapon')||String(C.G.weapons[0].id);
  let decoded, current, ranked;

  function decode([weapons,patch,mode,packed,top=0,tier=0]) {
    const list=Array.from(packed,c=>c.charCodeAt(0)-65);
    const mains=list.slice(0,3), subs=list.slice(3).sort((a,b)=>a-b);
    const ap=new Uint8Array(keys.length), counts=new Uint8Array(14);
    for(const k of mains) ap[k]+=10;
    for(const k of subs){ counts[k]++; ap[k]+=3; }
    // Count equal loadouts once per signature, irrespective of slot permutations.
    const signature=mains.slice().sort((a,b)=>a-b).join(',')+'|'+subs.join(',');
    return {weapons,patch,mode,mains,counts,ap,signature,top,tier};
  }

  // A candidate is counted once per upload. Three copies are grouped before two.
  const supports=(b,k,size)=>size===3?b.counts[k]>=3:b.counts[k]%3===2;
  function concentrate(b,preferred) {
    const groups=[], pairs=[], rest=[];
    b.counts.forEach((num,i)=>{
      while(num>=3){groups.push([i,i,i]);num-=3;}
      if(num===2)pairs.push(i);
      if(num===1)rest.push(i);
    });
    pairs.sort((a,b)=>Number(b===preferred)-Number(a===preferred));
    for(const k of pairs){
      if(groups.length<b.mains.length)groups.push([k,k]);
      else rest.push(k,k);
    }
    while(groups.length<b.mains.length)groups.push([]);
    for(const group of groups)while(group.length<3)group.push(rest.shift());
    // Leave slot-specific mains in place, align free mains to matching groups where possible.
    const mains=b.mains.slice();
    const arranged=Array(mains.length);
    for(let i=0;i<mains.length;i++){
      const idx=groups.findIndex(g=>g[0]===mains[i] && g[1]===mains[i]);
      if(idx>=0)arranged[i]=groups.splice(idx,1)[0];
    }
    return mains.map((m,i)=>[m,...(arranged[i]||groups.shift())].map(k=>keys[k]));
  }

  const modes=()=>en()?['All modes','Splat Zones','Tower Control','Rainmaker','Clam Blitz']:['全部模式','真格区域','真格塔楼','真格鱼虎','真格蛤蜊'];
  const badges=['Var','Vlf','Vgl','Vcl'];
  function addModes(counts,mode){
    for(let i=0;i<4;i++)if(mode & (1<<i))counts[i]++;
  }
  function modeIcons(counts,total){
    const labels=modes();
    return '<span class="bt-modes">'+badges.map((id,i)=>{
      if(!counts[i])return '';
      const text=labels[i+1]+' · '+fmt(counts[i])+' / '+fmt(total);
      return '<img src="'+assetUrl('badge','Badge_WinCount_'+id+'_Lv00.png')+'" alt="'+labels[i+1]+'" title="'+text+'">';
    }).join('')+'</span>';
  }
  function matchesPlayer(b){
    if(state.players==='all')return true;
    if(state.players==='top')return b.top!==0;
    return state.players==='plus'?b.tier>0:b.tier===Number(state.players);
  }
  function matchesKit(b,id){
    const pos=b.weapons.indexOf(id);
    return pos>=0 && (state.players!=='top'||(b.top & (1<<pos)));
  }
  function dataForFilters() {
    decoded??=D.rows.map(decode);
    const all=decoded.filter(b=>b.patch>=state.patch && (!state.mode || (b.mode & state.mode)) && matchesPlayer(b));
    const id=canonical(state.id);
    const rows=state.id===''?all:all.filter(b=>matchesKit(b,id));
    return {all,rows};
  }
  function openStats(id) {
    Object.assign(state,{tab:'stats',id:String(id),skill:-1,filter:-1,patch:0,mode:0,players:'all',limit:9});
    $('.nav[data-view="calc-trends"]').click();
    window.scrollTo(0,0);
  }
  function switchFilters(patch) {
    Object.assign(query,{third:ANY,piece:'',slot:-1,limit:12});
    Object.assign(state,{skill:-1,filter:-1,limit:9},patch);
    render();
  }
  function render() {
    if(!D){root.innerHTML='<h2>'+t('配装数据未加载，请检查 data/sendou-builds.js','Missing data/sendou-builds.js')+'</h2>';return;}
    const stats=state.tab==='stats';
    if(stats && state.id==='')state.id=analyzerWeapon();
    const players=[['all',t('全部玩家','All players')],['top',t('武器 Top 500','Weapon Top 500')],['plus',t('全部 Plus','All Plus')],['1','Plus +1'],['2','Plus +2'],['3','Plus +3']];
    current=dataForFilters();
    const source='https://sendou.ink/builds'+(state.id!==''?'/'+D.slugs[canonical(state.id)]+(stats?'/stats':''):'');
    root.innerHTML='<div class="bt-title"><h2>'+t('热门配装','Popular builds')+'</h2>'+
      '<a href="'+source+'" target="_blank" rel="noopener noreferrer">Sendou.ink ↗</a></div>'+
      '<div class="seg bt-tabs"><button data-bt="popular" class="'+(!stats?'on':'')+'">'+t('配装排行','Build rankings')+'</button>'+
      '<button data-bt="stats" class="'+(stats?'on':'')+'">'+t('装备能力数据','Ability stats')+'</button></div>'+
      '<div class="bar bt-controls">'+C.wselHtml('btWeapon',state.id,!stats,t('全部武器','All weapons'))+
      '<select id="btMode" aria-label="'+t('对战模式','Mode')+'">'+modes().map((m,i)=>opt(i?1<<(i-1):0,m,state.mode)).join('')+'</select>'+
      '<select id="btPlayers" aria-label="'+t('玩家分组','Player group')+'">'+players.map(([v,name])=>opt(v,name,state.players)).join('')+'</select>'+
      '<select id="btPatch" aria-label="'+t('更新版本','Since patch')+'">'+opt(0,t('全部版本','All patches'),state.patch)+
      D.patches.slice(1).map((p,i)=>opt(i+1,t(p+' 起更新','Since '+p),state.patch)).reverse().join('')+'</select>'+
      '<span class="bt-count"><strong>'+fmt(current.rows.length)+'</strong> '+t('份配装','builds')+' · '+D.asOf+' '+t('快照','snapshot')+'</span></div>'+
      '<div id="btOutput"></div>'+
      '<details class="bt-note"><summary>'+t('统计口径与数据来源','Method and source')+'</summary><p>'+
      t('数据来自 Sendou.ink 的公开配装列表。按上传记录去重，不按玩家去重。同一条记录可适用多把武器，全武器合计只计一次。换肤武器合并，副武器和大招不同的配置分开统计。按最后更新时间筛选，排除技能不完整或含装备能力倍增的 '+D.excluded+' 份配装。快照不自动联网更新。组合搜索从三个主技能中选一个，再从九个小技能中取三个。两个小勾要求两个相同、第三格不同，允许拆三同。第三格的分母为能凑出对应 0.2 的配装份数。悬停查看有多少套能保留第三格技能的全部三同和成对技能。',
        'Public Sendou.ink builds, deduplicated by upload, not player. Multi-weapon builds count once overall. Cosmetic variants are combined. Filtered by last update. Excludes '+D.excluded+' incomplete or Ability Doubler builds. Offline snapshot. Search selects one of three mains and three of nine subs. Two checked subs allow splitting triples to make a pair with a different third. Third-sub coverage uses the matching pair as its denominator.')+
      '</p><p>'+t('武器 Top 500 使用 Sendou 的作者武器标记。选定武器时仅统计该武器有标记的配装，全部武器时至少一把有标记即可。标记不说明作者用这套配装打上榜。Plus 按作者分组。模式图标汇总上传者标注的四种真格模式，悬停查看份数，可多选。',
        'Weapon Top 500 requires a Sendou flag for the selected kit, or any listed kit when viewing all weapons. It does not verify the build used to rank. Plus uses author tiers. Hover over each ranked mode for tag counts. Multiple tags are possible.')+
      '</p><p>'+t('能力点数按主技能 10 AP、小技能 3 AP 计算。均值包含没有携带该技能的配装。全武器基准使用相同版本、玩家分组和模式范围。常用配装按主技能集合及小技能数量合并，装备部位为重新分配示例。不同技能的 0.2 和 0.3 分别统计可行性，不代表所有组合都能同时穿在身上。',
      'Each main gives 10 AP, each sub 3 AP. Averages include zeroes. The baseline uses the same date and mode. Builds are grouped by main and sub counts. Slot assignments are examples. Different pairs and triples are counted independently.')+'</p></details>';
    C.bindWsel('btWeapon',id=>switchFilters({id}));
    $('#btMode').onchange=e=>switchFilters({mode:+e.target.value});
    $('#btPlayers').onchange=e=>switchFilters({players:e.target.value});
    $('#btPatch').onchange=e=>switchFilters({patch:+e.target.value});
    root.querySelectorAll('[data-bt]').forEach(el=>el.onclick=()=>switchFilters({tab:el.dataset.bt}));
    if(!current.rows.length){
      $('#btOutput').innerHTML='<div class="bt-panel">'+t('没有匹配的配装，请调整玩家分组、版本或模式。','No builds. Try another player group, patch or mode.')+'</div>';
    }else if(stats)renderStats();
    else renderPopular();
  }

  const ANY=-1, SAME=-2;
  const defPattern=()=>[ANY,SAME,SAME,ANY];
  const query={open:false,pattern:defPattern(),slot:-1,piece:'',third:ANY,limit:12};
  const code=i=>String.fromCharCode(65+i);
  const number=c=>c.charCodeAt(0)-65;
  const pieceKeys=k=>Array.from(k,c=>c==='?'?null:keys[number(c)]);

  // Index uploads, not displayed gear slots. Intersecting a main and up to
  // three sub requirements counts even repeated mains only once per upload.
  function buildIndex(rows){
    const words=Math.ceil(rows.length/32);
    const masks=n=>Array.from({length:n},()=>new Uint32Array(words));
    const mains=masks(keys.length), single=masks(14), pair=masks(14), triple=masks(14), mixed=masks(14);
    rows.forEach((b,i)=>{
      const word=i>>>5, bit=1<<(i&31);
      for(const m of b.mains)mains[m][word]|=bit;
      for(let s=0;s<14;s++){
        const n=b.counts[s];
        if(n>=1)single[s][word]|=bit;
        if(n>=2)pair[s][word]|=bit;
        if(n>=3)triple[s][word]|=bit;
        if(n>=2 && n<9)mixed[s][word]|=bit;
      }
    });
    return {words,mains,single,pair,triple,mixed};
  }
  function requirements(index,k){
    const {mains,single,pair,triple,mixed}=index;
    const [m,a,b,c]=Array.from(k,number);
    const main=mains[m];
    if(k[3]==='?')return [main,mixed[a]];
    if(a===c)return [main,triple[a]];
    if(a===b)return [main,pair[a],single[c]];
    return [main,single[a],single[b],single[c]];
  }
  function popcount(n){
    n-=(n>>>1)&0x55555555;
    n=(n&0x33333333)+((n>>>2)&0x33333333);
    return (((n+(n>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
  }
  function countMatches([a,b,c=a,d=a],union){
    let n=0;
    for(let i=0;i<a.length;i++){
      const hit=a[i]&b[i]&c[i]&d[i];
      union[i]|=hit;
      n+=popcount(hit);
    }
    return n;
  }
  const contains=(mask,i)=>!!(mask[i>>>5]&(1<<(i&31)));
  function fits(need,i){
    const word=i>>>5, bit=1<<(i&31);
    return need.every(mask=>mask[word]&bit);
  }
  // One key per unordered triple. Keep the pair first, e.g. ABB -> BBA.
  const triples=[];
  for(let a=0;a<14;a++)for(let b=a;b<14;b++)for(let c=b;c<14;c++){
    triples.push((b===c?[b,c,a]:[a,b,c]).map(code).join(''));
  }
  const pairs=C.G.wheel.map((_,s)=>code(s)+code(s)+'?');
  function distribution(){
    const pattern=query.pattern;
    if(current.search?.pattern===pattern)return current.search;
    const index=current.index??=buildIndex(current.rows);
    const union=new Uint32Array(index.words),list=[];
    const groupPairs=pattern.slice(1).filter(v=>v===SAME).length===2 && pattern.slice(1).includes(ANY);
    for(let m=0;m<keys.length;m++){
      if(pattern[0]>=0 && pattern[0]!==m)continue;
      for(const sub of groupPairs?pairs:triples){
        const key=code(m)+sub;
        if(!matches(key,pattern))continue;
        const need=requirements(index,key);
        const n=countMatches(need,union);
        if(n)list.push({key,n,need});
      }
    }
    list.sort((a,b)=>b.n-a.n||a.key.localeCompare(b.key));
    const total=union.reduce((sum,word)=>sum+popcount(word),0);
    return current.search={pattern,union,list,total};
  }
  function comboModes(item){
    if(!item.tags){
      item.tags=[0,0,0,0];
      current.rows.forEach((b,i)=>{if(fits(item.need,i))addModes(item.tags,b.mode);});
    }
    return modeIcons(item.tags,item.n);
  }
  function matches(k,pattern){
    const main=number(k[0]);
    if(pattern[0]>=0 && main!==pattern[0])return false;
    const subs=k.slice(1);
    let checked=0, free=subs;
    for(let i=1;i<4;i++){
      const s=pattern[i];
      if(s===SAME)checked++;
      if(s<0)continue;
      const at=free.indexOf(code(s));
      if(at===-1)return false;
      free=free.slice(0,at)+free.slice(at+1);
    }
    if(checked===0)return true;
    if(checked===1)return pattern[0]!==SAME||free.includes(k[0]);
    if(pattern[0]===SAME && k[0]!==subs[0])return false;
    // Two checked subs mean 0.2 + a different third. Three mean 0.3.
    return subs[0]===subs[1] && (checked===3?subs[1]===subs[2]:subs[1]!==subs[2]&&free.startsWith(subs[0]+subs[0]));
  }
  const skillTitleFor=i=>i===ANY?t('任意','Any'):i===SAME?t('打勾的槽位相同','Match checked slots'):label(i);
  const symbol=(i,size)=>i===SAME?'✓':i===ANY?'?':icon(i,size);
  function queryControls(){
    const active=query.slot;
    const cells=query.pattern.map((i,j)=>{
      const desc=(j===0?t('主技能','Main'):t('小技能 ','Sub ')+j)+' · '+skillTitleFor(i);
      return '<button class="sc '+(j?'small':'big')+'" data-slot="'+j+'" aria-label="'+esc(desc)+'" title="'+esc(desc)+
        '" aria-pressed="'+(active===j)+'">'+symbol(i,j?27:34)+'</button>';
    }).join('');
    const choice=i=>'<button data-choice="'+i+'" aria-label="'+esc(skillTitleFor(i))+'" title="'+esc(skillTitleFor(i))+
      '" aria-pressed="'+(query.pattern[active]===i)+'">'+symbol(i,24)+'</button>';
    return '<div class="bt-query">'+cells+'<button class="ghost" id="btReset">'+t('重置','Reset')+'</button></div>'+
      (active<0?'':'<div class="bt-picker"><div class="bt-options">'+[SAME,ANY].map(choice).join('')+
      '<button class="ghost" id="btDone">'+t('收起','Done')+'</button></div>'+
      '<div class="bt-choices">'+C.G.wheel.map((_,i)=>choice(i)).join('')+'</div>'+
      (active===0?types.map((ids,j)=>'<div class="bt-options"><small>'+slots()[j]+'</small>'+ids.map(choice).join('')+'</div>').join(''):'')+'</div>')+
      '<p class="bt-muted">'+t('✓ 之间相同，? 任意。两个小勾查 0.2（可拆三同），三个查 0.3。',
        'Checks match each other. ? is any. Two checked subs mean a pair, three a triple. Sub order is ignored.')+'</p>';
  }
  function comboResults(){
    const {list,total}=distribution();
    return '<div class="bt-head bt-subtitle"><b>'+fmt(total)+t(' 份配装匹配',' matching builds')+'</b><small>'+fmt(list.length)+t(' 种组合',' combinations')+'</small></div>'+
      '<p class="bt-muted">'+t('占比按匹配的整套配装计算，一套可满足多种组合。','Share of matching builds. A build can support several combinations.')+
      (list[0]?.key.endsWith('?')?t('点开 0.2 查看第三格。',' Select a pair to explore third subs.'):'')+'</p>'+
      list.slice(0,query.limit).map(item=>{
        const {key:k,n,need}=item, [m,...s]=pieceKeys(k), selected=query.piece===k;
        return '<button class="bt-rank bt-combo" data-piece="'+k+'" aria-pressed="'+selected+'">'+
          comboHtml(m,s)+comboModes(item)+'<b>'+fmt(n)+'</b><span class="bt-share">'+pct(n,total)+'</span><span class="bt-track"><i style="width:'+100*n/list[0].n+'%"></i></span></button>'+
          (selected && k.endsWith('?')?pairDetails(number(k[1]),n,need):'');
      }).join('')+(query.limit<list.length?'<button class="ghost" id="btShow">'+t('显示更多组合','More combinations')+'</button>':'')+
      (total?'':'<p>'+t('没有匹配的组合，试试将一个槽位改为 ?。','No matches. Try a wildcard.')+'</p>');
  }
  function pairDetails(skill,total,need){
    // Each distinct third gets one vote per eligible build, even with repeated copies.
    const counts=C.G.wheel.map((_,i)=>({i,n:0,spare:0}));
    current.rows.forEach((b,i)=>{
      if(need?!fits(need,i):!supports(b,skill,2))return;
      for(const c of counts){
        const n=b.counts[c.i];
        if(c.i===skill||!n)continue;
        c.n++;
        if(n%3===1)c.spare++;
      }
    });
    counts.sort((a,b)=>b.n-a.n || b.spare-a.spare || a.i-b.i);
    return '<div class="bt-pairs"><div class="bt-head"><b>'+t('第三个小技能','Third sub')+'</b><small>'+
      fmt(total)+t(' 份配装',' builds')+'</small></div>'+
      '<small>'+t('每种技能每套只计一次，比例可重叠。','Once per skill per build. Shares overlap.')+'</small>'+
      counts.filter(c=>c.n).map(({i,n,spare})=>'<button data-third="'+i+'" aria-pressed="'+(query.third===i)+
        '" title="'+t('其中 '+fmt(spare)+' 份能单独留出这一格，不拆该技能的 0.2 或 0.3。',fmt(spare)+' builds can spare this sub without splitting its pairs or triples.')+'">'+
        icon(i,20)+'<span>'+esc(en()?label(i):C.skillName(keys[i]))+'</span><b>'+fmt(n)+'</b><span>'+pct(n,total)+'</span></button>').join('')+'</div>';
  }
  function rankPanel(){
    const {rows}=current, size=state.size, filter=state.filter;
    const order=C.G.wheel.map((_,i)=>({i,n:0}));
    for(const b of rows)for(const c of order)if(supports(b,c.i,size))c.n++;
    order.sort((a,b)=>b.n-a.n || a.i-b.i);
    return '<div class="bt-head bt-subtitle"><b>'+t('小技能集中排行','Grouped subs')+'</b>'+
      '<div class="seg">'+[3,2].map(n=>'<button data-size="'+n+'" class="'+(size===n?'on':'')+'">0.'+n+'</button>').join('')+'</div></div>'+
      '<p class="bt-muted">'+(size===3?t('九个小技能中至少三个相同。点技能筛选整套配装。','At least three copies among nine subs. Select to filter builds.'):
        t('先凑三同，剩下两个相同。点开查看第三个小技能。','Pairs left after grouping triples. Select to see the third sub.'))+'</p>'+
      order.filter(c=>c.n>0).map(({i,n})=>'<button class="bt-rank" data-rank="'+i+'" aria-pressed="'+(i===filter)+'">'+
        '<span class="bt-set">'+[0,1,2].map(j=>j<size?icon(i):C.skillIcon('Unknown',22)).join('')+'</span>'+
        '<span class="bt-rank-label">'+esc(en()?label(i):C.skillName(keys[i]))+(size===2?(filter===i?' ▴':' ▾'):'')+'</span><b>'+fmt(n)+'</b><span>'+pct(n,rows.length)+'</span>'+
        '<span class="bt-track"><i style="width:'+100*n/order[0].n+'%"></i></span></button>'+
        (size===2 && filter===i?pairDetails(i,n):'')).join('')+
      (!order[0].n?'<p>'+t('没有符合的组合','No matches')+'</p>':'');
  }
  function renderPopular(){
    $('#btOutput').innerHTML='<div class="bt-layout bt-pop"><div class="bt-panel">'+
      '<div class="seg bt-switch"><button data-panel="rank" class="'+(!query.open?'on':'')+'">'+t('集中排行','Ranking')+
      '</button><button data-panel="query" class="'+(query.open?'on':'')+'">'+t('组合搜索','Search combos')+'</button></div>'+
      '<div id="btLeft"></div></div><div id="btFull"></div></div>';
    root.querySelectorAll('[data-panel]').forEach(btn=>btn.onclick=()=>{
      if(query.open===(btn.dataset.panel==='query'))return;
      Object.assign(query,{open:!query.open,slot:-1,piece:'',third:ANY,limit:12});
      state.filter=-1;
      renderPopular();
    });
    leftPanel();
    fullBuilds();
  }
  function leftPanel(){
    $('#btLeft').innerHTML=query.open?queryControls()+comboResults():rankPanel();
    const bind=(attr,fn)=>root.querySelectorAll('[data-'+attr+']').forEach(btn=>btn.onclick=()=>fn(btn.dataset[attr]));
    const update=()=>{leftPanel();fullBuilds();};
    bind('size',s=>{state.size=+s;state.filter=-1;query.third=ANY;update();});
    bind('rank',i=>{state.filter=state.filter===+i?-1:+i;query.third=ANY;update();});
    bind('third',i=>{query.third=query.third===+i?ANY:+i;update();});
    bind('piece',k=>{query.piece=query.piece===k?'':k;query.third=ANY;update();});
    bind('slot',j=>{query.slot=query.slot===+j?-1:+j;leftPanel();});
    function setPattern(pattern,slot){
      Object.assign(query,{pattern,slot,piece:'',third:ANY,limit:12});
      update();
    }
    bind('choice',v=>{
      const pattern=query.pattern.slice();
      pattern[query.slot]=+v;
      setPattern(pattern,query.slot===3?-1:query.slot+1);
    });
    if($('#btReset'))$('#btReset').onclick=()=>setPattern([ANY,ANY,ANY,ANY],-1);
    if($('#btDone'))$('#btDone').onclick=()=>{query.slot=-1;leftPanel();};
    if($('#btShow'))$('#btShow').onclick=()=>{query.limit+=20;leftPanel();};
  }
  function fullBuilds(){
    const {rows}=current, {filter,size}=state;
    const grouped=new Map();
    const search=query.open?distribution():null;
    const selected=query.piece?requirements(current.index,query.piece):null;
    let total=0;
    for(let i=0;i<rows.length;i++){
      const b=rows[i];
      if(search&&!contains(search.union,i))continue;
      if(selected&&!fits(selected,i))continue;
      if(filter>=0&&!supports(b,filter,size))continue;
      if(query.third!==ANY&&!b.counts[query.third])continue;
      if(!grouped.has(b.signature))grouped.set(b.signature,{build:b,index:i,n:0,tags:[0,0,0,0]});
      const item=grouped.get(b.signature);
      item.n++;
      addModes(item.tags,b.mode);
      total++;
    }
    ranked=[...grouped.values()].sort((a,b)=>b.n-a.n);
    state.limit=9;
    const target=query.piece?query.piece.replace('?',query.third===ANY?'?':code(query.third)):'';
    const active=target?Array.from(target,c=>c==='?'?C.skillIcon('Unknown',18):icon(number(c),18)).join(''):
      filter<0?'':icon(filter,18)+' 0.'+size+(query.third===ANY?'':' + '+icon(query.third,18));
    $('#btFull').innerHTML='<div class="bt-head"><h3>'+t('整套配装','Full builds')+' <small>'+fmt(total)+t(' 份 · ',' builds · ')+
      fmt(ranked.length)+t(' 种',' unique')+'</small></h3>'+
      (!active?'':'<div class="frow"><button class="ghost" id="btClear" aria-label="'+t('清除选择','Clear selection')+'">'+active+
        ' ×</button><button class="primary" id="btFind">'+t('筛选我的装备','Find my gear')+'</button></div>')+
      '</div><p class="bt-muted">'+(query.open?t('按整套重排，高亮显示一种可行搭配。','One possible rearrangement highlighted per build.'):
        t('相同技能总量合并，优先集中小技能。','Same totals grouped, subs concentrated.'))+
        t('占比以当前武器、模式和版本的全部配装为准。',' Shares use all builds in the selected kit, mode and patch.')+'</p>'+
      '<div id="btCards"></div>';
    if($('#btClear'))$('#btClear').onclick=()=>{state.filter=-1;query.third=ANY;query.piece='';leftPanel();fullBuilds();};
    if($('#btFind'))$('#btFind').onclick=()=>{
      const [main,...subs]=query.piece?pieceKeys(query.piece):[null,...Array(size).fill(keys[filter])];
      if(query.third!==ANY)subs.push(keys[query.third]);
      C.filterPopularGear(main,subs.filter(Boolean));
    };
    cards();
  }
  // Pin the selected combination to an existing main. Repack only the
  // remaining six subs so that preview and "use build" keep the same totals.
  function cardRows(item){
    const b=item.build;
    if(!query.open && query.third===ANY)return {rows:concentrate(b,state.filter)};
    const k=query.open?query.piece||distribution().list.find(c=>fits(c.need,item.index)).key:'';
    const main=k?number(k[0]):state.filter;
    const slot=Math.max(0,b.mains.indexOf(main));
    const subs=k?Array.from(k.slice(1),number):[state.filter,state.filter,query.third];
    if(k.endsWith('?')){
      // Prefer a spare singleton, then break a pair before a triple.
      const spare=[1,2,0].map(r=>b.counts.findIndex((n,i)=>i!==subs[0] && n && n%3===r)).find(i=>i>=0);
      subs[2]=query.third===ANY?spare:query.third;
    }
    const counts=b.counts.slice(), mains=b.mains.slice();
    for(const s of subs)counts[s]--;
    mains.splice(slot,1);
    const rows=concentrate({counts,mains},ANY);
    rows.splice(slot,0,[b.mains[slot],...subs].map(i=>keys[i]));
    return {rows,slot};
  }
  function cards(){
    const html=ranked.slice(0,state.limit).map((item,i)=>{
      const {n,tags}=item, {rows,slot}=cardRows(item);
      return '<article class="bt-panel bt-card"><div class="bt-head"><b>#'+(i+1)+'</b>'+modeIcons(tags,n)+'<span>'+fmt(n)+t(' 份',' builds')+' · '+pct(n,current.rows.length)+'</span></div>'+
        rows.map(([m,...s],j)=>'<div class="bt-piece'+((slot!=null?slot===j:state.filter>=0 && s.filter(id=>id===keys[state.filter]).length===state.size)?' match':'')+
          '"><span>'+slots()[j]+'</span>'+comboHtml(m,s)+'</div>').join('')+
        '<div class="bt-use">'+[1,2].map(n=>'<button class="ghost" data-build="'+i+'" data-to="'+(n===1?'a':'b')+'">'+t('带入配装 ','Use build ')+n+'</button>').join('')+'</div></article>';
    }).join('');
    $('#btCards').innerHTML=html+(state.limit<ranked.length?'<button id="btMore" class="ghost">'+t('显示更多','More builds')+'</button>':'');
    if($('#btMore'))$('#btMore').onclick=()=>{state.limit+=12;cards();};
    root.querySelectorAll('[data-build]').forEach(b=>b.onclick=()=>{
      const rows=cardRows(ranked[+b.dataset.build]).rows;
      C.usePopularBuild(rows,b.dataset.to,state.id===''?null:state.id);
    });
  }

  function totals(rows) {
    const sums=keys.map(()=>0), uses=keys.map(()=>0);
    for(const {ap} of rows)for(let i=0;i<ap.length;i++){
      sums[i]+=ap[i];if(ap[i])uses[i]++;
    }
    return keys.map((_,i)=>({avg:sums[i]/rows.length,rate:100*uses[i]/rows.length}));
  }
  function renderStats() {
    const {rows,all}=current, global=totals(all), local=totals(rows);
    const stats=local.map(({avg,rate},i)=>({i,avg,rate,ref:global[i].avg,base:global[i].rate,
      delta:avg-global[i].avg,gap:rate-global[i].rate}));
    const stack=stats.slice(0,14).sort((a,b)=>b.avg-a.avg);
    const main=stats.slice(14);
    const byDelta=stack.slice().sort((a,b)=>b.delta-a.delta);
    if(state.skill<0)state.skill=stack[0].i;
    const top=(heading,record,value)=>'<div class="bt-panel bt-kpi"><small>'+heading+'</small><div>'+
      icon(record.i,30)+'<span><b>'+esc(label(record.i))+'</b><strong>'+value+'</strong></span></div></div>';
    const most=stack.reduce((a,b)=>a.rate>=b.rate?a:b);
    const special=main.reduce((a,b)=>a.gap>=b.gap?a:b);
    const w=weapon(state.id);
    const diff=state.diff, sorted=diff?byDelta:stack;
    const max=Math.max(1,...stack.flatMap(s=>[s.avg,s.ref]));
    const spread=Math.max(1,...stack.map(s=>Math.abs(s.delta)));
    const meter=(value,base,cap)=>'<div class="bt-track"><i style="width:'+value/cap*100+
      '%"></i><em style="left:'+base/cap*100+'%"></em></div>';
    const bars=sorted.map(s=>{
      const {i,avg,rate,delta}=s;
      const bar=diff?'<div class="bt-track is-diff"><i style="width:'+50*Math.abs(delta)/spread+
        '%;left:'+(50+50*Math.min(0,delta)/spread)+'%"></i><em style="left:50%"></em></div>':meter(avg,s.ref,max);
      return '<button class="bt-ap" data-ap="'+i+'" aria-pressed="'+(state.skill===i)+'" title="'+
        esc(t('全武器平均 ','All weapons ')+s.ref.toFixed(1)+' AP')+'">'+icon(i,25)+
        '<span><span class="bt-head"><b>'+esc(label(i))+'</b><small>'+rate.toFixed(1)+'%</small></span>'+bar+'</span>'+
        '<span class="bt-value"><b>'+avg.toFixed(1)+' AP</b><small class="'+(delta>=0?'positive':'negative')+'">'+signed(delta)+'</small></span></button>';
    }).join('');
    const mainPanels=types.map((ids,slot)=>{
      const list=ids.map(i=>stats[i]).sort((a,b)=>b.rate-a.rate);
      return '<div class="bt-panel"><div class="bt-head"><h3>'+slots()[slot]+'</h3><small>'+
        list.reduce((sum,v)=>sum+v.rate,0).toFixed(1)+'%</small></div>'+
        list.map(s=>'<div class="bt-main">'+icon(s.i)+'<div><div class="bt-head"><b>'+esc(label(s.i))+
          '</b><span>'+s.rate.toFixed(1)+'% <small> / '+s.base.toFixed(1)+'%</small></span></div>'+
          meter(s.rate,s.base,100)+'</div></div>').join('')+'</div>';
    }).join('');
    $('#btOutput').innerHTML='<div class="bt-highlights">'+
      top(t('携带率最高','Most used'),most,most.rate.toFixed(1)+'%')+
      top(t('比全武器投入更多','Most above average'),byDelta[0],signed(byDelta[0].delta)+' AP')+
      top(t('比全武器投入更少','Most below average'),byDelta.at(-1),signed(byDelta.at(-1).delta)+' AP')+
      top(t('部位限定技能携带率差距','Main-only favorite'),special,special.rate.toFixed(1)+'% ('+signed(special.gap)+t(' 个百分点',' pp')+')')+
      '</div><div class="bt-layout bt-stats"><div class="bt-panel"><div class="bt-head"><h3>'+
      t('平均能力点数','Average ability points')+'</h3><div class="seg"><button data-chart="avg" class="'+(!diff?'on':'')+'">'+
      t('平均','Average')+'</button><button data-chart="diff" class="'+(diff?'on':'')+'">'+t('差值','Difference')+'</button></div></div>'+
      '<div class="bt-legend">'+C.mainWeaponIcon(w,27)+esc(C.weaponDisplayName(w))+'<span></span>'+
      t('全武器平均','All weapons')+'<small>'+t('携带率 / 平均 AP','Usage / mean AP')+'</small></div>'+
      bars+'</div><div class="bt-right"><div id="btDist" class="bt-panel"></div>'+
      '<div id="btPeers" class="bt-panel"></div></div></div>'+
      '<div class="bt-head bt-main-title"><h3>'+t('部位限定技能出现率','Main-only abilities')+'</h3><small>'+
      t('当前武器 / 全武器','Weapon / All weapons')+'</small></div><div class="bt-main-grid">'+mainPanels+'</div>';
    root.querySelectorAll('[data-chart]').forEach(b=>b.onclick=()=>{state.diff=b.dataset.chart==='diff';renderStats();});
    root.querySelectorAll('[data-ap]').forEach(b=>b.onclick=()=>selectSkill(+b.dataset.ap));
    selectSkill(state.skill);
  }
  function distributionSelect(i){
    const rich=CSS.supports('appearance','base-select');
    const options=C.G.wheel.map((_,k)=>rich?
      '<option value="'+k+'"'+(i===k?' selected':'')+'>'+icon(k,21)+'<span>'+esc(label(k))+'</span></option>':
      opt(k,label(k),i));
    return '<label>'+(rich?'':icon(i,24))+'<select id="btSkill" aria-label="'+t('技能','Ability')+'">'+
      (rich?'<button type="button"><selectedcontent></selectedcontent></button>':'')+options.join('')+'</select></label>';
  }
  function selectSkill(i) {
    state.skill=i;
    root.querySelectorAll('[data-ap]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.ap===i));
    const {rows,all}=current;
    const bins=[0,0,0,0,0,0],titles=['0','3','6–9','10–19','20–29','30+'];
    for(const b of rows){
      const v=b.ap[i];
      bins[v===0?0:v===3?1:v<10?2:v<20?3:v<30?4:5]++;
    }
    const max=Math.max(...bins);
    $('#btDist').innerHTML='<h3>'+t('投入点数分布','AP distribution')+'</h3>'+
      distributionSelect(i)+'<div class="bt-hist">'+
      bins.map((n,j)=>'<div title="'+fmt(n)+t(' 份',' builds')+'"><b>'+pct(n,rows.length)+
        '</b><i class="'+(n===max?'peak':'')+'" style="height:'+Math.round(105*n/max)+'px"></i><span>'+titles[j]+'</span></div>').join('')+
      '</div><div class="bt-muted">'+t('横轴为 AP，0 表示未携带。','AP per build. Zero means unused.')+'</div>';
    $('#btSkill').onchange=e=>{selectSkill(+e.target.value);$('#btSkill').focus({preventScroll:true});};
    const currentId=canonical(state.id), w=weapon(currentId);
    const peers=new Map(C.G.weapons.filter(v=>v.cat===w.cat && canonical(v.id)===v.id).map(v=>[v.id,{w:v,count:0,sum:0}]));
    for(const b of all) for(const id of b.weapons){
      const item=peers.get(id);
      if(item && matchesKit(b,id)){item.count++;item.sum+=b.ap[i];}
    }
    const eligible=[...peers.values()].filter(p=>p.count>=10 || p.w.id===currentId)
      .map(p=>({...p,avg:p.sum/p.count})).sort((a,b)=>b.avg-a.avg);
    const shown=eligible.filter((p,j)=>j<5||p.w.id===currentId);
    $('#btPeers').innerHTML='<h3>'+C.typeIcon(w.cat,22)+t(esc(w.type)+'对比','Class comparison')+'</h3>'+
      '<p class="bt-muted">'+esc(label(i))+t(' · 平均 AP',' · Average AP')+'</p>'+
      shown.map(p=>'<button class="bt-peer '+(p.w.id===currentId?'current':'')+'" data-peer="'+p.w.id+
        '" title="'+fmt(p.count)+t(' 份',' builds')+'">'+C.mainWeaponIcon(p.w,28)+'<span>'+esc(C.weaponDisplayName(p.w))+
        '</span><span class="bt-track"><i style="width:'+100*p.avg/(shown[0].avg||1)+'%"></i></span><b>'+
        p.avg.toFixed(1)+'</b></button>').join('')+
      '<small>'+t('其他武器至少 10 份，列出前五及当前武器。','Top five with 10+ builds, plus this weapon.')+'</small>';
    root.querySelectorAll('[data-peer]').forEach(b=>b.onclick=()=>switchFilters({id:b.dataset.peer,skill:i}));
  }
  C.register('calc-trends',render);
  window.BuildTrends={openStats};
})();
