/* 对枪分析。相同的武器可以占用不同队员位置。 */
(() => {
  'use strict';
  const data=window.ANALYZER_DATA;
  const weapons=new Map(GAME_DATA.weapons.map(w=>[w.id,w]));
  const root=document.getElementById('calcCompBody');
  const tr=(cn,en)=>window.I18N?.lang==='en'?en:cn;
  const name=w=>I18N.nWeapon(w.row,w.name);
  const colors=['#a882ff','#2ac6af','#ee9b45','#ef759c'];
  const fmt=n=>+n.toFixed(2);
  const key='splat3_comp_v1';
  const slots=[null,null,null,null];
  try {
    JSON.parse(localStorage.getItem(key)||'[]').slice(0,4).forEach((id,i)=>{
      if(weapons.has(id))slots[i]=id;
    });
  }catch{}
  const state={editing:slots.every(id=>id==null)?0:-1,query:'',cat:'',group:'MAIN',def:0,res:0,single:false,limit:10};
  const excluded=new Set();
  const variants=slots.map(()=>new Set());
  const modes={ground:'地面',jump:'跳跃',charged:'蓄满',tap:'点射',standard:'常态',turret:'滑行后',
    vertical:'竖向',horizontal:'横向',hold:'持续',long:'长射程',short:'短射程',partialCharge:'部分蓄力'};
  const mode=k=>k?tr(modes[k],k):tr('常态','Default');
  const kit=w=>data.weapons[w.id];
  const team=()=>slots.flatMap((id,i)=>id==null?[]:[{w:weapons.get(id),i}]);
  function icon(w,kind='MAIN',size=28,tooltip=true){
    const sub=kind==='SUB',main=kind==='MAIN';
    const path=main?assetUrl('weapon_flat','Path_Wst_'+w.row+'.png')
      :assetUrl('weapon',(sub?'Wsb_'+w.sub.key:'Wsp_'+w.special.key)+'00.png');
    const title=main?name(w):sub?I18N.subWeapon(w.sub.key)||w.sub.name:I18N.specialWeapon(w.special.key)||w.special.name;
    return '<img class="wico" width="'+size+'" height="'+size+'" src="'+path+'" '+(tooltip?'title="'+esc(title)+'" ':'')+'alt="'+esc(title)+'">';
  }
  function optionsFor(w,i,ap){
    return kit(w).sources.map(s=>({
      ...s,i,w,damage:s.curve==null?s.value:data.curves[s.curve][ap],
      key:[w.id,s.weaponType,s.type].join('-')
    }));
  }

  // 按命中次数与伤害类型构造候选。移除任一击仍可击倒的组合不再扩展。
  function calculate(entries,ap,single,blocked){
    const options=entries.flatMap(({w,i})=>optionsFor(w,i,ap))
      .filter(x=>x.damage>0 && x.damage<100 && !blocked.has(x.key));
    const unique=new Map();
    function visit(start,parts,total,hits,smallest){
      if(total>=80 && (single || parts.some(p=>p.i!==parts[0].i))){
        const amounts={};
        for(const p of parts){
          const k=p.type+'/'+p.damage;
          amounts[k]=(amounts[k]||0)+p.count;
        }
        const signature=Object.keys(amounts).sort().map(k=>k+'/'+amounts[k]).join(',');
        if(!unique.has(signature)||unique.get(signature).parts.length>parts.length)
          unique.set(signature,{total,hits,parts});
      }
      if(total>=100)return;
      const types=new Set(parts.map(p=>p.type));
      if(types.size>=3 && total>=80)return;
      for(let j=start;j<options.length;j++){
        const hit=options[j];
        if(types.size>=3&&!types.has(hit.type))continue;
        if(parts.some(p=>p.i===hit.i&&(!single||p.weaponType===hit.weaponType)&&p.type!==hit.type))continue;
        const used=parts.reduce((n,p)=>n+(p.type===hit.type?p.count:0),0);
        const min=Math.min(smallest,hit.damage);
        for(let count=1;count+used<=2;count++){
          const next=total+count*hit.damage;
          if(next-min>=100)break;
          visit(j+1,[...parts,{...hit,count}],next,hits+count,min);
        }
      }
    }
    if(single||entries.length>=2)visit(0,[],0,0,Infinity);
    return [...unique.values()].sort((a,b)=>Math.abs(a.total-100)-Math.abs(b.total-100)||a.hits-b.hits).slice(0,50);
  }
  function inkFrames(total,ap){
    const stats=data.weapons[20].stats;
    const get=k=>data.curves[stats[k].curve][ap];
    const missing=100-total;
    if(missing<=0||missing>get('enemyInkDamageLimit'))return null;
    return Math.ceil(get('framesBeforeTakingDamageInEnemyInk')+missing/(get('damageTakenInEnemyInkPerSecond')/60));
  }
  const classOrder=CALC.weaponClasses;
  const groupModes={MAIN:'主要武器',SUB:'次要武器',SPECIAL:'特殊武器'};
  function categories(){
    const groups=new Map();
    const main=state.group==='MAIN',sub=state.group==='SUB';
    for(const w of GAME_DATA.weapons){
      const id=main?w.cat:sub?w.sub.key:w.special.key;
      if(!groups.has(id)){
        const title=main?T(w.type):sub?I18N.subWeapon(id)||w.sub.name:I18N.specialWeapon(id)||w.special.name;
        groups.set(id,{id,title,order:main?classOrder.indexOf(id):sub?kit(w).sub:kit(w).sp,
          image:main?CALC.typeIcon(id,23):icon(w,state.group,23),items:[]});
      }
      groups.get(id).items.push(w);
    }
    return [...groups.values()].sort((a,b)=>a.order-b.order);
  }
  function renderGrid(){
    const q=state.query.toLowerCase().trim();
    const grid=$('#compGrid');
    grid.innerHTML=categories().filter(g=>!state.cat||state.cat===g.id).map(g=>{
      const items=g.items.filter(w=>[name(w),w.name,w.type,T(w.type),w.sub.name,w.special.name,
        I18N.subWeapon(w.sub.key),I18N.specialWeapon(w.special.key)].join(' ').toLowerCase().includes(q));
      if(!items.length)return '';
      const buttons=items.sort((a,b)=>a.id-b.id).map(w=>{
        const label=[name(w),I18N.subWeapon(w.sub.key)||w.sub.name,I18N.specialWeapon(w.special.key)||w.special.name].join(' · ');
        return '<button data-weapon="'+w.id+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+
          icon(w,'MAIN',42,false)+'</button>';
      }).join('');
      return '<section class="comp-category"><h4>'+g.image+esc(g.title)+'</h4><div class="comp-icons">'+buttons+'</div></section>';
    }).join('')||'<span class="hint">'+tr('无匹配武器','No matches')+'</span>';
    grid.scrollTop=0;
  }
  function categoryOptions(){
    return '<option value="">'+tr('全部分组','All groups')+'</option>'+categories().map(g=>
      '<option value="'+esc(g.id)+'" '+(g.id===state.cat?'selected':'')+'>'+esc(g.title)+'</option>').join('');
  }
  function picker(){
    if(state.editing<0)return '';
    return '<div class="bar comp-picker"><div class="frow"><b>'+tr('选择武器','Choose weapon')+' · '+(state.editing+1)+'</b>'+
      '<button class="ghost" data-collapse>'+tr('收起','Close')+'</button></div>'+
      '<div class="frow comp-grouping"><span class="hint">'+tr('分组方式','Group by')+'</span>'+
      Object.entries(groupModes).map(([k,title])=>'<label><input type="radio" name="compGrouping" value="'+k+'" '+
        (state.group===k?'checked':'')+'>'+T(title)+'</label>').join('')+
      '<select id="compClass" aria-label="'+tr('筛选分组','Filter groups')+'">'+categoryOptions()+'</select></div>'+
      '<div id="compGrid"></div></div>';
  }
  function slotHtml(id,i){
    const w=weapons.get(id);
    const search=tr('搜索主武器、副武器或大招','Search kits');
    return '<div class="comp-slot '+(i===state.editing?'selected':'')+'" style="--team:'+colors[i]+'">'+
      (i===state.editing?
        '<label class="comp-search-line"><span class="comp-index">'+(i+1)+'</span><input id="compSearch" type="search" autocomplete="off" aria-controls="compGrid" aria-label="'+search+
        '" placeholder="'+esc(w?name(w):search)+'" value="'+esc(state.query)+'"></label>':
        '<button data-position="'+i+'"><span class="comp-index">'+(i+1)+'</span>'+
        (w?icon(w,'MAIN',44)+'<b>'+esc(name(w))+'</b>':'<b>＋ '+tr('选择武器','Add weapon')+'</b>')+'</button>')+
      (w?'<button class="comp-remove" data-remove="'+i+'" aria-label="'+tr('移除','Remove')+'">×</button>'+
        '<div>'+icon(w,'SUB',22)+icon(w,'SPECIAL',22)+'</div>':'')+'</div>';
  }
  function chart(entries){
    const show=entries.flatMap(({w,i})=>kit(w).ranges.filter(r=>variants[i].size?variants[i].has(r.key):r.isDefault)
      .map(r=>({...r,w,i})));
    const specials=entries.map(({w})=>kit(w).specialRange).filter(Boolean);
    const extent=r=>r.range+(r.blastRadius||0);
    const max=Math.ceil(Math.max(35,...show.map(extent),...specials.map(extent))/5)*5;
    // Keep both axes at the same scale so that the blast circle matches the distance ticks.
    const scale=830/max;
    const x=z=>+(36+z*scale).toFixed(2),y=h=>+(151-scale*h).toFixed(2);
    const blastLabel=r=>tr('爆风半径 ','Blast radius ')+r.blastRadius+tr(' · 水平覆盖 ',' · Horizontal span ')+
      fmt(Math.max(0,r.range-r.blastRadius))+' – '+fmt(extent(r));
    let svg='<svg viewBox="0 0 900 185" class="comp-path" role="img" aria-label="'+tr('射程轨迹','Trajectories')+'">'+
      '<defs><clipPath id="aboveGround"><rect width="900" height="151"/></clipPath></defs>';
    for(let n=0;n<=max;n+=5)svg+='<path d="M'+x(n)+' 10V151" stroke="var(--border)"/><text x="'+x(n)+'" y="173">'+n+'</text>';
    svg+='<path d="M36 151H866" stroke="var(--muted)"/>';
    for(const r of show.filter(r=>r.blastRadius)){
      const color=colors[r.i],height=Math.max(0,r.path.at(-1)[1]);
      svg+='<circle class="blast-zone" cx="'+x(r.range)+'" cy="'+y(height)+'" r="'+r.blastRadius*scale+
        '" clip-path="url(#aboveGround)" fill="'+color+'" fill-opacity=".16" stroke="'+color+'" stroke-width="1.8" stroke-dasharray="5 3">'+
        '<title>'+esc(name(r.w))+' · '+mode(r.key)+' · '+blastLabel(r)+'</title></circle>';
    }
    for(const r of show){
      const points=[];
      for(const [z,h] of r.path){
        if(h<0)break;
        points.push(x(z)+','+y(h));
      }
      if(r.path.at(-1)[1]<0)points.push(x(r.range)+',151');
      svg+='<polyline points="'+points.join(' ')+'" stroke="'+colors[r.i]+'" stroke-width="2.8" fill="none" '+
        (r.isDefault?'':'stroke-dasharray="7 4"')+'><title>'+esc(name(r.w))+' · '+mode(r.key)+' '+fmt(r.range)+'</title></polyline>'+
        '<circle cx="'+x(r.range)+'" cy="'+y(Math.max(0,r.path.at(-1)[1]))+'" r="4" fill="'+colors[r.i]+'"/>';
    }
    const bar=(r,i,caption,ico)=>'<div class="reach">'+ico+'<span>'+caption+'</span><div><b style="width:'+r.range/max*100+'%;background:'+colors[i]+'"></b>'+
      (r.blastRadius?'<i style="width:'+r.blastRadius/max*100+'%;background:'+colors[i]+'"></i>':'')+
      '</div><strong>'+fmt(r.range)+(r.blastRadius?' + '+r.blastRadius:'')+'</strong>'+
      (r.path&&r.blastRadius?'<span class="blast-note">'+blastLabel(r)+'</span>':'')+'</div>';
    const rows=show.map(r=>bar(r,r.i,mode(r.key)+(r.lethal?' · '+r.lethal.shots+tr(' 确至 ',' hits to ')+fmt(r.lethal.distance):''),icon(r.w))).join('');
    const sp=entries.map(({w,i})=>{
      const s=kit(w).specialRange;
      return s?bar(s,i,s.rangeType==='radius'?tr('作用半径','Radius'):tr('大招射程','Special range'),icon(w,'SPECIAL')):'';
    }).join('');
    const switches=entries.filter(({w})=>kit(w).ranges.length>1).map(({w,i})=>
      '<div class="frow">'+icon(w)+kit(w).ranges.map(r=>'<button class="chip '+
        ((variants[i].size?variants[i].has(r.key):r.isDefault)?'on':'')+'" data-variant="'+i+'" data-key="'+r.key+'">'+mode(r.key)+'</button>').join('')+'</div>').join('');
    return '<div class="block"><h3>'+tr('射程与弹道','Range and trajectories')+'</h3>'+switches+svg+'</svg>'+rows+
      (sp?'<hr>'+sp:'')+'<div class="hint">'+tr('横轴为游戏距离单位。虚线圆表示爆风范围，浅色段表示向前延伸的爆风半径。平地弹道仅供比较。','Game units on level ground. Dashed circles show the blast area. Faded bars show the forward blast radius.')+'</div></div>';
  }
  function updateCombos(){
    const entries=team();
    const list=calculate(entries,state.def,state.single||entries.length===1,excluded);
    const info=entries.map(({w,i})=>{
      const grouped=new Map();
      for(const o of optionsFor(w,i,state.def)){
        if(!grouped.has(o.key))grouped.set(o.key,{...o,values:[]});
        grouped.get(o.key).values.push(o.damage);
      }
      return '<div class="comp-options"><b style="color:'+colors[i]+'">'+esc(name(w))+'</b>'+
        [...grouped.values()].map(o=>'<label><input type="checkbox" data-damage="'+o.key+'" '+
          (excluded.has(o.key)?'':'checked')+'>'+icon(w,o.weaponType,22)+GearAnalysis.damageLabel(o.type)+' · '+
          o.values.map(fmt).join(' / ')+'</label>').join('')+'</div>';
    }).join('');
    $('#compOptions').innerHTML=info;
    $('#compResults').innerHTML=list.slice(0,state.limit).map(c=>{
      const frames=inkFrames(c.total,state.res);
      const pieces=c.parts.map(p=>'<span>'+icon(p.w,p.weaponType,26)+'<b style="color:'+colors[p.i]+'">'+(p.i+1)+'</b> '+
        GearAnalysis.damageLabel(p.type)+' '+fmt(p.damage)+(p.count>1?'×'+p.count:'')+'</span>').join(' + ');
      const bar=c.parts.map(p=>'<i style="background:'+colors[p.i]+';width:'+p.damage*p.count/Math.max(100,c.total)*100+'%"></i>').join('');
      return '<div class="comp-result"><div>'+pieces+'<div class="comp-meter">'+bar+'</div></div><div><b class="'+(c.total>=100?'lethal':'')+'">'+fmt(c.total)+'</b> '+
        (c.total>=100?tr('击倒','Splat'):frames?tr('敌墨补伤 ','Ink ')+frames+'f':tr('不足','Short'))+'</div></div>';
    }).join('') || '<p class="hint">'+tr('当前没有达到 80 伤害的组合。','No combinations reach 80 damage.')+'</p>';
    if(list.length>state.limit)$('#compResults').innerHTML+='<button class="ghost" data-more>'+tr('显示全部','Show all')+' ('+list.length+')</button>';
  }
  function render(){
    const entries=team();
    root.innerHTML='<div class="frow comp-top"><span class="hint">'+tr('最多四人，可选重复武器。点击已有武器可以替换。','Pick up to four kits, including duplicates. Click a slot to replace it.')+
      '</span><button class="ghost" data-clear>'+tr('清空阵容','Clear team')+'</button></div><div class="comp-slots">'+slots.map(slotHtml).join('')+'</div>'+picker()+
      (!entries.length?'':chart(entries)+'<div class="block"><h3>'+tr('伤害组合','Damage combos')+'</h3><div class="frow">'+
        '<label>'+CALC.skillIcon('SubEffect_Reduction',22)+tr(' 对手防爆 AP',' Sub Defense AP')+' <input type="number" min="0" max="57" id="compDef" value="'+state.def+'"></label>'+
        '<label>'+CALC.skillIcon('OpInkEffect_Reduction',22)+tr(' 对手安全鞋 AP',' Ink Resistance AP')+' <input type="number" min="0" max="57" id="compRes" value="'+state.res+'"></label>'+
        '<label><input type="checkbox" id="compSingle" '+(state.single||entries.length===1?'checked':'')+(entries.length===1?' disabled':'')+'>'+tr('包含单人组合','Include solo combos')+'</label></div>'+
        '<details><summary>'+tr('各武器伤害与参与计算的攻击','Damage sources and filters')+'</summary><div id="compOptions"></div></details>'+
        '<p class="hint">'+tr('按接近 100 伤害排序，最低 80。排除单次击倒和多余命中。编号对应上方位置，f 表示敌墨补足伤害所需帧数。','Closest to 100 first, minimum 80. Excludes one-shots and redundant hits. Numbers identify slots. f = enemy ink frames.')+'</p>'+
        '<div id="compResults"></div></div>');
    if(state.editing>=0)renderGrid();
    if(entries.length)updateCombos();
  }
  function changeSlot(i,id){
    const scroll=state.query?0:$('#compGrid')?.scrollTop||0;
    state.query='';
    slots[i]=id;
    variants[i].clear();
    excluded.clear();
    state.editing=id==null?i:slots.findIndex(v=>v==null);
    localStorage.setItem(key,JSON.stringify(slots));
    render();
    if(id!=null&&$('#compGrid'))$('#compGrid').scrollTop=scroll;
  }
  root.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if('weapon'in d)return changeSlot(state.editing,+d.weapon);
    if('remove'in d)return changeSlot(+d.remove,null);
    if('position'in d){state.editing=+d.position;state.query='';}
    else if('collapse'in d){state.editing=-1;state.query='';}
    else if('clear'in d){slots.fill(null);variants.forEach(s=>s.clear());state.query=state.cat='';return changeSlot(0,null);}
    else if('variant'in d){
      const selected=variants[+d.variant];
      if(!selected.size)selected.add(data.weapons[slots[d.variant]].ranges.find(r=>r.isDefault).key);
      if(selected.has(d.key))selected.delete(d.key);else selected.add(d.key);
    }else if('more'in d){state.limit=50;updateCombos();return;}
    else return;
    render();
    if('position'in d)$('#compSearch').focus({preventScroll:true});
  };
  root.onkeydown=e=>{
    if(e.target.id!=='compSearch'||e.isComposing)return;
    if(e.key==='Escape'){
      e.preventDefault();
      const i=state.editing;
      root.querySelector('[data-collapse]').click();
      root.querySelector('[data-position="'+i+'"]').focus({preventScroll:true});
    }
    if(e.key==='Enter')root.querySelector('#compGrid [data-weapon]')?.click();
  };
  root.oninput=e=>{
    const t=e.target;
    if(t.id==='compSearch'){state.query=t.value;renderGrid();}
    if(t.id==='compDef'||t.id==='compRes'){
      state[t.id==='compDef'?'def':'res']=Math.max(0,Math.min(57,Math.floor(+t.value||0)));
      updateCombos();
    }
  };
  root.onchange=e=>{
    const t=e.target;
    if(t.name==='compGrouping'){
      state.group=t.value;
      state.cat='';
      $('#compClass').innerHTML=categoryOptions();
      renderGrid();
      return;
    }
    if(t.id==='compClass'){state.cat=t.value;renderGrid();return;}
    if(t.id==='compSingle')state.single=t.checked;
    if(t.type==='number')t.value=t.id==='compDef'?state.def:state.res;
    if(t.dataset.damage){
      if(t.checked)excluded.delete(t.dataset.damage);else excluded.add(t.dataset.damage);
    }
    updateCombos();
  };
  CALC.register('calc-comp',render);
})();
