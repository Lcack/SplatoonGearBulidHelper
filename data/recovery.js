/* 从初始种子起，枚举第一条观测之前的非负偏移，返回最后一次抽取后的状态。 */
(() => {
  const C=CALC, D=GEAR_DATA;
  const hex=n=>'0x'+(n>>>0).toString(16).padStart(8,'0').toUpperCase();
  function initial(g) {
    if(g?.gearId==null) return null;
    try {
      const sk=JSON.parse(localStorage.getItem('splat3_seedkey')||'null') || window.__SEEDKEY;
      const id=sk && SEEDKEY.decode(sk.key,sk.h);
      return id ? SEEDKEY.derive(id,g.slot,g.gearId) : null;
    } catch { return null; }
  }
  function find(seed,brand,records,max) {
    const results=new Map();
    if(!records.length || !seed || !brand) return [];
    for(let start=0,base=seed;start<max;start++,base=C.advance(base)) {
      let current=base, distance=start, match=true;
      for(const {drink,skill} of records) {
        const r=C.nextRoll(current,brand,drink);
        distance+=r.steps;
        if(r.skill!==skill || distance>max){match=false;break;}
        current=r.seed;
      }
      if(match && !results.has(distance)) results.set(distance,{seed:current,distance});
    }
    return [...results.values()];
  }
  function mount(root,choices,key) {
    if(root.childElementCount) return;
    root.innerHTML=`<div class="bar col">
      <div class="frow"><label for="rcSearch">装备</label><span id="rcGearImg" class="cs-gearimg"></span>
      <div class="gsearch" id="rcPicker">
        <input id="rcSearch" type="text" placeholder="搜索装备名" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="rcGearList" aria-expanded="false">
        <span class="rc-chevron" aria-hidden="true">▾</span>
        <div class="gsearch-list" role="listbox" id="rcGearList" aria-label="选择装备" hidden></div>
      </div>
      <label>初始种子 <input id="rcSeed" class="mono" size="12" placeholder="0x00000000"></label>
      <label>查找范围 <input id="rcMax" type="number" min="1" max="100000" value="1000"> 步</label></div>
      <div id="rcHint" class="hint"></div>
      <table class="calc-table" id="rcTable"><thead><tr><th>饮料</th><th>实际获得的小技能</th></tr></thead><tbody></tbody></table>
      <div class="frow"><button class="ghost" id="rcAdd">＋ 添加一行</button>
      <button class="primary" id="rcFind">查找种子</button><span id="rcCount" aria-live="polite" class="hint"></span></div>
      </div><div id="rcOut"></div>`;
    const input=$('#rcSeed'), body=$('#rcTable tbody'), out=$('#rcOut'), count=$('#rcCount');
    let gear,selected;
    const search=$('#rcSearch'),list=$('#rcGearList');
    const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·・._-]/g,'');
    const catalog=choices.filter(c=>c.imported).map(c=>{
      const name=I18N.nGear(c.label);
      const slot=({head:'头',clothes:'身',shoes:'脚'})[c.slot];
      const file=C.gearImageFile(c.slot,c.label);
      return {...c,name,slot,src:file?img(file):null,terms:[name,c.label,slot+c.label].map(normalize)};
    });
    function clear(){out.replaceChildren(); count.textContent='';}
    function changeGear(c){
      selected=c;
      gear=c && D.load().gear[c.key];
      search.value=c?.name||'';
      $('#rcGearImg').innerHTML=c?.src?'<img src="'+esc(c.src)+'" alt="">':'<span class="cs-gearimg-ph">?</span>';
      const n=initial(gear);
      input.value=n==null?'':hex(n);
      $('#rcHint').textContent=!gear ? '请从装备库选择装备。' : n==null ?
        '无法推导初始种子，请在设置中填写 SeedKey 或手动输入初始种子。' :
        '按获得顺序填写连续抽取记录。结果为最后一次抽取后的种子。';
      clear();
    }
    let hits=[],active=-1;
    function score(text,q){
      if(text===q)return 0;
      if(text.startsWith(q))return 1;
      if(text.includes(q))return 2;
      let at=0;
      for(const ch of q){
        at=text.indexOf(ch,at);
        if(at<0)return Infinity;
        at++;
      }
      return 3;
    }
    function highlight(i){
      list.children[active]?.setAttribute('aria-selected','false');
      active=i;
      const option=list.children[i];
      if(!option || !hits.length){search.removeAttribute('aria-activedescendant');return;}
      option.setAttribute('aria-selected','true');
      search.setAttribute('aria-activedescendant',option.id);
      list.scrollTop=Math.max(0,Math.min(option.offsetTop,Math.max(list.scrollTop,option.offsetTop+option.offsetHeight-list.clientHeight)));
    }
    function show(query){
      const q=normalize(query);
      hits=q ? catalog.map(c=>[c,Math.min(...c.terms.map(t=>score(t,q)))])
        .filter(([,n])=>Number.isFinite(n)).sort((a,b)=>a[1]-b[1]).map(([c])=>c) : catalog;
      list.innerHTML=hits.map((c,i)=>'<div role="option" class="gsearch-item" id="rcOption'+i+'" data-index="'+i+'" data-key="'+esc(c.key)+'">'+
        (c.src?'<img class="gs-ico" loading="lazy" src="'+esc(c.src)+'" alt="">':'<span class="gs-ico ph">?</span>')+
        '<span class="gs-name">'+esc(c.name)+'</span><span class="hint">'+c.slot+'</span></div>').join('')||
        '<div class="hint" style="padding:10px">没有匹配的装备</div>';
      list.hidden=false;
      search.setAttribute('aria-expanded','true');
      list.scrollTop=0;
      highlight(q ? 0 : Math.max(0,hits.indexOf(selected)));
    }
    function close(){
      list.hidden=true;
      search.setAttribute('aria-expanded','false');
      search.removeAttribute('aria-activedescendant');
    }
    function pick(c){
      if(c!==selected)changeGear(c);
      else search.value=c?.name||'';
      close();
    }
    search.onfocus=()=>{search.select();show('');};
    search.onclick=()=>{if(list.hidden){search.select();show('');}};
    search.oninput=()=>show(search.value);
    search.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){pick(selected);return;}
      if(e.key==='Enter' && !list.hidden){
        e.preventDefault();
        if(hits[active])pick(hits[active]);
      }
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();
        if(list.hidden)show('');
        else if(hits.length)highlight((active+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length);
      }
    };
    search.onblur=()=>{
      if(list.hidden)return;
      if(search.value===selected?.name)pick(selected);
      else pick(hits.length===1 || hits[0]?.name===search.value ? hits[0] : null);
    };
    list.onmousedown=e=>e.preventDefault();
    list.onclick=e=>{
      const option=e.target.closest('[data-index]');
      if(option)pick(hits[+option.dataset.index]);
    };
    function add(){
      const row=body.insertRow();
      row.innerHTML='<td><div class="frow">'+skillSelect('','rc-drink',C.G.wheel,'饮料').replace('未选择','不喝饮料').replace('Unselected','No drink')+'</div></td>'+
        '<td><div class="frow">'+skillSelect('','rc-skill',C.G.wheel,'技能')+'<button class="ghost" aria-label="删除此行">−</button></div></td>';
      row.querySelector('button.ghost').onclick=()=>{
        if(body.rows.length>1) row.remove();
        else for(const sel of row.querySelectorAll('select')) sel.value='';
        clear();
      };
      clear();
    }
    root.oninput=e=>{if(e.target!==search)clear();};
    $('#rcAdd').onclick=add;
    $('#rcFind').onclick=()=>{
      clear();
      const start=Number(input.value),max=Number($('#rcMax').value);
      if(!gear?.brand) return count.textContent='请选择有品牌信息的装备。';
      if(!Number.isInteger(start)||start<=0||start>0xffffffff) return count.textContent='请填写有效的初始种子。';
      if(!Number.isInteger(max)||max<1||max>100000) return count.textContent='范围为 1 至 100000 步。';
      const records=[...body.rows].map(row=>({drink:row.querySelector('.rc-drink').value||null,skill:row.querySelector('.rc-skill').value}));
      if(records.some(r=>!r.skill)) return count.textContent='请选择每一行实际获得的小技能。';
      const results=find(start,gear.brand,records,max);
      count.textContent=results.length?'找到 '+results.length+' 个候选'+(results.length>1?'，可追加记录缩小范围。':''):'范围内没有匹配，检查记录或扩大范围。';
      if(!results.length) return;
      out.innerHTML='<table class="calc-table rc-results"><thead><tr><th>种子</th><th>距离初始种子（步）</th></tr></thead><tbody></tbody></table><button class="ghost">加载更多</button>';
      const rows=out.querySelector('tbody'), more=out.lastElementChild;
      let shown=0;
      more.onclick=()=>{
        const batch=results.slice(shown,shown+80);
        rows.insertAdjacentHTML('beforeend',batch.map(({seed,distance})=>
          '<tr data-result="'+(shown++)+'"><td><button class="ghost mono" aria-expanded="false">'+hex(seed)+'</button></td><td>+'+distance+'</td></tr>').join(''));
        more.hidden=shown===results.length;
      };
      more.click();
      rows.onclick=e=>{
        const row=e.target.closest('tr[data-result]');
        if(!row)return;
        const last=rows.querySelector('.rc-detail'), close=last && last===row.nextElementSibling;
        if(last){last.previousElementSibling.querySelector('button').setAttribute('aria-expanded','false');last.remove();}
        if(close)return;
        const {seed,distance}=results[+row.dataset.result];
        const anchor=Math.min(5,distance), windowSeeds=[seed];
        for(let i=0;i<anchor;i++)windowSeeds.unshift(C.previousSeed(windowSeeds[0]));
        for(let i=0;i<5;i++)windowSeeds.push(C.advance(windowSeeds.at(-1)));
        row.querySelector('button').setAttribute('aria-expanded','true');
        row.insertAdjacentHTML('afterend','<tr class="rc-detail"><td colspan="2"><div></div><button class="primary">保存装备种子</button></td></tr>');
        const detail=row.nextElementSibling;
        SEED_TIMELINE.render(detail.querySelector('div'),{seed,brandId:gear.brand,window:windowSeeds,anchor,distance});
        detail.querySelector('button').onclick=()=>{
          const db=D.load(),g=db.gear[selected.key];
          if(!g || g.brand!==gear.brand)return alert('装备信息已变更，请重新选择。');
          if(!confirm('将「'+g.name+'」的种子从 '+(g.seed==null?'未设置':hex(g.seed))+' 更新为 '+hex(seed)+'？'))return;
          g.seed=seed;
          try { SEED_SYNC.saveExternal(db,'recover'); }
          catch(err){alert('保存失败，'+err.message);return;}
          detail.querySelector('button').textContent='已保存';
        };
      };
    };
    changeGear(catalog.find(c=>c.key===key)||catalog[0]);
    add();
  }
  window.SeedRecovery={mount,find,initial};
})();