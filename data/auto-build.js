/* 各部位独立求最优路线，再按主技能排列与小技能多重集合合并。 */
(() => {
  const C=CALC, parts=['head','clothes','shoes'], names=['头','身','脚'];
  const clean=id=>id && id!=='Unknown' && id!=='ExSkillDouble' ? id : '';
  function subsets(list,n) {
    const out=[];
    function choose(from,taken,rest) {
      if(taken.length===n){out.push([taken,rest.concat(list.slice(from))]);return;}
      for(let i=from;i<=list.length-n+taken.length;i++){
        if(i!==from && list[i]===list[i-1]) continue;
        choose(i+1,taken.concat(list[i]),rest.concat(list.slice(from,i)));
      }
    }
    choose(0,[],[]);
    return out;
  }
  function packs(list) {
    const out=[];
    for(const [a,bc] of subsets(list,3)) for(const [b,c] of subsets(bc,3)){
      const groups=[a,b,c].map(x=>x.filter(Boolean));
      // 4 的权重保证一件三连优先于三件双连。
      const focus=groups.reduce((n,g)=>n+(g.length-new Set(g).size===2?4:g.length>new Set(g).size?1:0),0);
      out.push({groups,focus});
    }
    return out.sort((a,b)=>b.focus-a.focus);
  }
  function legal(main,i){
    return !main || C.G.wheel.includes(main) || [HEAD_ONLY,BODY_ONLY,FEET_ONLY][i].includes(main);
  }
  function includesAll(have,need) {
    const pool=have.slice();
    return need.every(id=>{
      const i=pool.indexOf(id);
      if(i<0)return false;
      pool.splice(i,1);
      return true;
    });
  }
  function compare(a,b,focus) {
    return (focus && b.focus-a.focus) || a.cost-b.cost || a.make-b.make ||
      a.advance-b.advance || a.drinks-b.drinks || b.focus-a.focus;
  }
  async function solve(build,focus,alive=()=>true) {
    const mains=build.map(r=>clean(r[0])).sort();
    const subs=build.flatMap(r=>[1,2,3].map(j=>clean(r[j]))).sort();
    if(!mains.some(Boolean) && !subs.some(Boolean)) throw Error('请先在配装分析中选择技能。');
    const arrangements=[];
    for(const [a,bc] of subsets(mains,1)) for(const [b,c] of subsets(bc,1)){
      const order=[...a,...b,...c];
      if(order.every(legal))arrangements.push(order);
    }
    if(!arrangements.length) throw Error('主技能的部位限制冲突。');
    const db=GEAR_DATA.load(), free=[[],[],[]], craft=[[],[],[]];
    const occupied=new Set([...GEARS,...DONE].map(g=>g.slot+':'+g.name));
    for(const d of DONE) {
      const i=names.indexOf(d.slot);
      if(i>=0)free[i].push({name:d.name,slot:parts[i],main:d.main||d.plan?.main,subs:d.subs||d.plan?.subs||[],done:true});
    }
    for(const g of Object.values(db.gear)){
      const i=parts.indexOf(g.slot);
      if(i<0 || occupied.has(names[i]+':'+g.name)) continue;
      if(g.main && g.subs)free[i].push(g);
      if(g.seed && g.brand && g.main)craft[i].push(g);
    }
    const memo=new Map(), rolls=new Map(),penalty=chunkPenalty();
    function bestItem(i,main,group) {
      const key=[i,main,...group].join('|');
      if(memo.has(key))return memo.get(key);
      const fits=g=>main?g.main===main:g.main!=='ExSkillDouble' && legal(g.main,i);
      const existing=free[i].find(g=>fits(g)&&includesAll(g.subs,group));
      let best=existing ? {gear:existing,existing:true,targetSubs:existing.subs,cost:0,advance:0,drinks:0} : null;
      if(!best)for(const g of craft[i]) {
        if(!fits(g) || (g.subSlots??g.subs?.length??3)<group.length) continue;
        if(!rolls.has(g))rolls.set(g,new Map());
        const shared={rolls:rolls.get(g),best,penalty,fest:GEAR_DATA.isFest(g)};
        const r=C.searchRoute(g.seed,g.brand,group,true,30,C.G.wheel,false,[],shared);
        if(!r)continue;
        best={...r,gear:g,targetSubs:group};
        if(r.cost===group.length && !r.drinks && !r.advance && !r.chunks && penalty>=4)break;
      }
      memo.set(key,best);
      return best;
    }
    let best=null,last=performance.now();
    for(const pack of packs(subs)){
      if(focus && best && pack.focus<best.focus)break;
      for(const order of arrangements){
        if(performance.now()-last>25) {
          await new Promise(resolve=>setTimeout(resolve,0));
          if(!alive())return null;
          last=performance.now();
        }
        const items=[];
        let cost=0,make=0,advance=0,drinks=0;
        for(let i=0;i<3;i++){
          const item=bestItem(i,order[i],pack.groups[i]);
          if(!item)break;
          items.push(item);
          cost+=item.cost; advance+=item.advance; drinks+=item.drinks;
          if(!item.existing)make++;
          if(best && cost>best.cost)break;
        }
        if(items.length!==3)continue;
        const option={items,cost,make,advance,drinks,focus:pack.focus};
        if(!best || compare(option,best,focus)<0)best=option;
      }
    }
    return best;
  }
  function operationList(r,i) {
    if(r.existing)return '<div class="auto-steps hint">已有所需技能，可直接使用。</div>';
    const skill=id=>C.skillIcon(id,20)+'<span>'+esc(I18N.skill(id)||C.skillName(id))+'</span>';
    const actions=[];
    if(r.advance)actions.push('先推进 '+r.advance+' 步种子');
    actions.push('从 <span class="mono">0x'+r.seedAfter.toString(16).toUpperCase()+'</span> 开始，确保小技能槽为空');
    for(const st of r.steps){
      if(st.t==='draw'){
        actions.push((st.drink?'喝 '+skill(st.drink)+' 饮料':'不喝饮料')+' → 获得 '+skill(st.skill));
      } else if(st.t==='chunk_replace'){
        actions.push('用 '+r.fragments+' 个碎片将 '+skill(st.replace)+' 替换为 '+skill(st.skill));
      } else {
        actions.push('用 '+r.fragments+' 个碎片安装 '+skill(st.skill));
      }
    }
    return '<div class="auto-steps"><ol>'+actions.map(text=>'<li>'+text+'</li>').join('')+
      '</ol><button class="ghost" data-queue-one="'+i+'">仅将这件加入待完成</button></div>';
  }
  function open(build){
    const dialog=document.createElement('dialog');
    dialog.className='work-dialog';
    dialog.id='autoBuild';
    dialog.innerHTML=`<div class="gl-heading"><h2>自动配装器</h2><form method="dialog"><button class="ghost">关闭</button></form></div>
      <div class="seg"><button data-pref="focus">集中技能</button><button data-pref="cost">最低成本</button></div>
      <div id="autoResult" aria-live="polite"></div>
      <div class="hint">已完成和现有技能匹配的装备代价为 0。新制作按空槽起步，最多预推进 30 步，仅首槽允许碎片。未选技能不限。</div>`;
    document.body.append(dialog);
    dialog.showModal();
    dialog.onclose=()=>dialog.remove();
    const box=$('#autoResult');
    let generation=0;
    for(const btn of dialog.querySelectorAll('[data-pref]'))btn.onclick=async()=>{
      const id=++generation,active=()=>dialog.open && generation===id;
      for(const b of dialog.querySelectorAll('[data-pref]'))b.classList.toggle('on',b===btn);
      box.textContent='正在匹配装备…';
      try {
        const result=await solve(build,btn.dataset.pref==='focus',active);
        if(!active())return;
        if(!result){box.textContent='没有可用的完整组合。请检查主技能、已开放槽数和装备种子，或调整技能目标。';return;}
        const {items,make,cost}=result;
        const pending=new Set(items.filter(r=>!r.existing));
        box.innerHTML='<div class="hint">总代价 '+cost+' · 直接使用 '+(3-make)+' 件 · 新制作 '+make+' 件</div>'+
          items.map((r,i)=>{
            const {gear:g,existing,targetSubs,advance,fragments,drinks}=r;
            return '<details class="auto-item"><summary class="work-gear">'+gearImg({...g,slot:names[i]})+
              '<div><b>'+names[i]+' · '+esc(I18N.nGear(g.name))+'</b><div class="hint">'+
              (existing?(g.done?'已完成':'装备库可用'):'预推进 '+advance+' · 饮料抽取 '+drinks+' · 碎片 '+fragments)+
              '</div></div>'+comboHtml(g.main,targetSubs)+'</summary>'+operationList(r,i)+'</details>';
          }).join('')+
          '<div class="frow"><button id="autoApply" class="ghost">应用到配装分析</button>'+
          (make?'<button class="primary" id="autoQueue">加入待完成（'+make+' 件）</button>':'')+'</div>';
        $('#autoApply').onclick=()=>{C.applyBuild(items.map(r=>[r.gear.main,...r.targetSubs]));dialog.close();};
        const batch=$('#autoQueue');
        for(const single of box.querySelectorAll('[data-queue-one]'))single.onclick=()=>{
          const r=items[+single.dataset.queueOne];
          if(!pending.has(r))return;
          try {C.addRoutes([r]);} catch(e){alert(e.message);return;}
          pending.delete(r);
          single.disabled=true;
          single.textContent='已加入待完成';
          single.closest('details').querySelector('.hint').textContent='已加入待完成';
          batch.textContent=pending.size?'加入剩余 '+pending.size+' 件':'查看待完成装备';
        };
        if(batch)batch.onclick=()=>{
          try {if(pending.size)C.addRoutes([...pending]);}
          catch(e){alert(e.message);return;}
          dialog.close();
          $('.nav[data-view="library"]').click();
          $('#btnClearFilter').click();
        };
      } catch(e){box.textContent=e.message;}
    };
    dialog.querySelector('[data-pref]').click();
  }
  window.AutoBuild={open,solve};
})();