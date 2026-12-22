/* 收藏保留保存时的装备与技能快照，避免清单排序、重命名或删除改变已存配装。 */
(() => {
  const C=CALC, key='splat3_favorite_builds', slots=['头','身','脚'];
  const skills=new Set();
  let query='';
  const load=()=>JSON.parse(localStorage.getItem(key)||'[]').map(f=>({
    ...f,tags:f.tags.filter(id=>id!=='mode:turf')
  }));
  function save(list) {
    try { localStorage.setItem(key,JSON.stringify(list)); return true; }
    catch { alert('保存失败，请检查本地存储空间。'); return false; }
  }
  // 保留模式标签的固定 ID，更换徽章不会改变原有收藏。
  const modes=[
    ['zones','真格区域','区域 控区 zones area エリア','Var'],
    ['tower','真格塔楼','塔楼 推塔 tower ヤグラ','Vlf'],
    ['rain','真格鱼虎对战','鱼虎 抢鱼 rainmaker ホコ','Vgl'],
    ['clam','真格蛤蜊','蛤蜊 蛤蜊球 clam blitz アサリ','Vcl'],
    ['tri','三色夺宝对战','三色 三色夺宝 tricolor','Tcl_Def']
  ];
  function catalog(){
    const tags=new Map();
    for(const [id,name,aliases,badge] of modes){
      const icon='<img class="mode-badge" width="26" height="26" src="'+assetUrl('badge','Badge_WinCount_'+badge+'_Lv00.png')+'" alt="">';
      tags.set('mode:'+id,{group:'对战模式',name,aliases,icon});
    }
    for(const w of C.G.weapons){
      for(const [prefix,k,group,name,icon,cn] of [
        ['main',w.row,'主武器',C.weaponDisplayName,C.mainWeaponIcon,w.name],
        ['sub',w.sub?.key,'副武器',C.subDisplayName,C.subWeaponIcon,w.sub?.name],
        ['special',w.special?.key,'特殊武器',C.specialDisplayName,C.specialWeaponIcon,w.special?.name]
      ]){
        if(!k || tags.has(prefix+':'+k))continue;
        const aliases=[cn,k,cn?.includes('快速炸弹')?'水球 burst bomb':''].join(' ');
        tags.set(prefix+':'+k,{group,name:name(w),aliases,icon:icon(w,25)});
      }
    }
    return tags;
  }
  const normal=s=>String(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const terms=t=>[t.name,t.aliases,t.group].join(' ');
  function tag(id,tags,remove=false){
    const t=tags.get(id);
    return '<span class="fav-tag">'+(t?.icon||'')+esc(t?.name || id.replace(/^text:/,''))+
      (remove?'<button type="button" data-remove="'+esc(id)+'" aria-label="移除标签">×</button>':'')+'</span>';
  }
  function snapshot(g){
    return {slot:g.slot,name:g.name,file:g.file,id:g.id,main:g.main||g.plan?.main||'',subs:(g.subs||g.plan?.subs||[]).slice()};
  }
  function line(g){
    return gearImg(g)+'<span>'+esc(g.slot)+' · '+esc(I18N.nGear(g.name))+'</span>'+comboHtml(g.main,g.subs);
  }
  function matches(f,tags){
    const ids=f.gear.flatMap(g=>[g.main,...[0,1,2].map(i=>g.subs[i]||'Unknown')]);
    if(skills.size && ![...skills].some(id=>ids.includes(id)))return false;
    const text=normal([f.name,...f.gear.map(g=>g.name),...f.tags.map(id=>tags.has(id)?terms(tags.get(id)):id.slice(5))].join(' '));
    return query.trim().split(/\s+/).every(word=>text.includes(normal(word)));
  }
  function edit(tags,old){
    const modal=document.createElement('dialog');
    modal.id='favEditor'; modal.className='work-dialog';
    const picked=old ? old.gear.slice() : [null,null,null];
    const chosen=new Set(old?.tags||[]);
    modal.innerHTML=`<div class="gl-heading"><h2>${old?'编辑':'添加'}配装</h2><form method="dialog"><button class="ghost">取消</button></form></div>
      <input id="favName" placeholder="配装名称（可选）" maxlength="60" aria-label="配装名称">
      <div id="favGear"></div><div id="favOptions" hidden><input id="favGearSearch" type="search" placeholder="搜索已完成装备"><div></div></div>
      <div id="favTags" class="frow"></div>
      <div class="frow"><input id="favTagSearch" placeholder="搜索图标或输入文字标签" maxlength="50">
        <button class="ghost" id="favText">添加文字标签</button></div>
      <div class="seg" id="favGroups">${['对战模式','主武器','副武器','特殊武器'].map(x=>'<button>'+x+'</button>').join('')}</div>
      <div id="favIcons"></div><div class="frow fav-footer"><span class="hint" id="favMsg" role="status"></span><button class="primary" id="favSave">保存配装</button></div>`;
    document.body.append(modal);
    modal.onclose=()=>modal.remove();
    modal.showModal();
    $('#favName').value=old?.name||'';
    const options=$('#favOptions'),tagInput=$('#favTagSearch');
    let part=-1, group='对战模式';
    function drawPicked(){
      $('#favGear').innerHTML=slots.map((s,i)=>'<button class="work-gear ghost" data-part="'+i+'">'+
        (picked[i]?line(picked[i]):s+' · 从已完成装备选择')+'</button>').join('');
    }
    function drawOptions(){
      const q=normal($('#favGearSearch').value);
      options.lastElementChild.innerHTML=DONE.map((g,i)=>g.slot===slots[part] && normal(g.name).includes(q)?
        '<button class="work-gear ghost" data-pick="'+i+'">'+line(snapshot(g))+'</button>':'').join('') ||
        '<div class="hint">没有匹配的已完成装备</div>';
    }
    $('#favGear').onclick=e=>{
      const btn=e.target.closest('[data-part]'); if(!btn)return;
      const i=+btn.dataset.part;
      options.hidden=!options.hidden && part===i;
      part=i;
      $('#favGearSearch').value='';
      drawOptions();
      if(!options.hidden)$('#favGearSearch').focus();
    };
    $('#favGearSearch').oninput=drawOptions;
    options.onclick=e=>{
      const btn=e.target.closest('[data-pick]'); if(!btn)return;
      picked[part]=snapshot(DONE[+btn.dataset.pick]);
      options.hidden=true;
      $('#favMsg').textContent='';
      drawPicked();
    };
    function drawTags(){
      $('#favTags').innerHTML=[...chosen].map(id=>tag(id,tags,true)).join('');
      const q=normal(tagInput.value);
      for(const b of modal.querySelectorAll('#favGroups button'))b.classList.toggle('on',!q && b.dataset.groupName===group);
      $('#favIcons').innerHTML=[...tags].filter(([,t])=>q?normal(terms(t)).includes(q):t.group===group)
        .map(([id,t])=>'<button data-icon="'+esc(id)+'" class="ghost" aria-pressed="'+chosen.has(id)+'" title="'+esc(t.name)+'" aria-label="'+esc(t.name)+'">'+t.icon+(t.group==='对战模式'?esc(t.name):'')+'</button>').join('') || '<span class="hint">没有匹配图标，可以添加文字标签。</span>';
    }
    for(const b of modal.querySelectorAll('#favGroups button')){
      b.dataset.groupName=b.textContent;
      b.onclick=()=>{group=b.dataset.groupName;tagInput.value='';drawTags();};
    }
    $('#favIcons').onclick=e=>{
      const id=e.target.closest('[data-icon]')?.dataset.icon;
      if(!id)return;
      if(chosen.has(id))chosen.delete(id);else chosen.add(id);
      drawTags();
    };
    $('#favTags').onclick=e=>{if(e.target.dataset.remove){chosen.delete(e.target.dataset.remove);drawTags();}};
    tagInput.oninput=drawTags;
    tagInput.onkeydown=e=>{if(!e.isComposing && e.key==='Enter')$('#favText').click();};
    $('#favText').onclick=()=>{
      if(tagInput.value.trim())chosen.add('text:'+tagInput.value.trim());
      tagInput.value='';drawTags();
    };
    $('#favSave').onclick=()=>{
      if(picked.some(x=>!x))return $('#favMsg').textContent='请选齐头、身、脚三件装备。';
      const name=$('#favName').value.trim() || picked.map(g=>g.name).join(' / ');
      const entry={id:old?.id||crypto.randomUUID?.()||Date.now().toString(36),name,gear:picked,tags:[...chosen]};
      if(!save([entry,...load().filter(f=>f.id!==entry.id)]))return;
      modal.close();skills.clear();query='';renderFavorites();
    };
    drawPicked();drawTags();
  }
  function renderFavorites(){
    const root=$('#view-favorites'),tags=catalog();
    root.innerHTML=`<div class="gl-heading"><h2>配装收藏夹 <span class="hint" id="favCount"></span></h2><button id="favAdd" class="primary">添加配装</button></div>
      <div class="bar col"><div class="frow"><input id="favSearch" type="search" placeholder="搜索配装、装备或标签"><button class="ghost" id="favClear">重置条件</button></div>
      <div class="frow fskill"><label class="flabel">技能</label><div id="favSkills" class="grp grow"></div></div></div><div id="favGrid"></div>`;
    const search=$('#favSearch'),grid=$('#favGrid');
    function draw(){
      const list=load().filter(f=>matches(f,tags));
      $('#favCount').textContent='共 '+list.length+' 套';
      grid.innerHTML=list.map((f,i)=>'<article class="card"><div class="gl-heading"><strong>'+esc(f.name)+'</strong><div class="frow"><button class="ghost" data-edit="'+i+'">编辑</button><button class="ghost" data-delete="'+i+'">删除</button></div></div>'+
        f.gear.map(g=>'<div class="work-gear">'+line(g)+'</div>').join('')+'<div class="frow">'+f.tags.map(id=>tag(id,tags)).join('')+'</div></article>').join('') ||
        '<div class="emptyhint">'+(load().length?'没有匹配的配装':'从已完成装备中选择头、身、脚，收藏第一套配装。')+'</div>';
      grid.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.dataset.edit!=null)edit(tags,list[+b.dataset.edit]);
        if(b.dataset.delete!=null){
          const f=list[+b.dataset.delete];
          if(confirm('从收藏夹删除「'+f.name+'」？已完成装备会保留。') && save(load().filter(x=>x.id!==f.id)))draw();
        }
      };
    }
    function filters(){renderSkillChips($('#favSkills'),skills,'favskill');draw();}
    search.value=query;
    search.oninput=()=>{query=search.value;draw();};
    $('#favAdd').onclick=()=>edit(tags);
    $('#favClear').onclick=()=>{skills.clear();query=search.value='';filters();};
    $('#favSkills').onclick=e=>{
      const id=e.target.closest('[data-favskill]')?.dataset.favskill;
      if(id){skills.has(id)?skills.delete(id):skills.add(id);filters();}
    };
    filters();
  }
  const symbols={
    gear:'M8 3 3 5 1 10l4 2 1-2v11h12V10l1 2 4-2-2-5-5-2a4 4 0 0 1-8 0Z',
    pending:'M6 4H4a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h16V4h-3M8 2h8v5H8zM7 12h10M7 16h7',
    done:'M21 12a9 9 0 1 1-3-6.7M8 11l4 4 10-11',
    saved:'M6 3h12v18l-6-4-6 4z',
    upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
    build:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m-6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    predict:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-2 4 7 7M7 10h6m-3-3v6',
    steps:'M9 5h12M9 12h12M9 19h12M2 5l1.5 1.5L6 3m-4 9 1.5 1.5L6 10m-4 9 1.5 1.5L6 17'
  };
  function symbol(name){
    return '<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+symbols[name]+'"/></svg>';
  }
  function home(){
    const root=$('#view-home'),db=GEAR_DATA.load();
    const node=(view,label,icon)=>'<button class="map-stop" data-go="'+view+'">'+symbol(icon)+'<span>'+label+'</span></button>';
    const arrow=msg=>'<span class="map-arrow"><span>'+msg.split('|').map(part=>'<i>'+part+'</i>').join('')+'</span></span>';
    const fork=(view,title,icon,msg)=>'<div class="map-path">'+arrow(msg)+node(view,title,icon)+arrow('查看单件|制作步骤')+'</div>';
    const stats=[
      ['gearlib','装备库',Object.keys(db.gear).length,'件','gear'],
      ['library','待完成装备',GEARS.length,'件','pending'],
      ['done','已完成装备',DONE.length,'件','done'],
      ['favorites','配装收藏夹',load().length,'套','saved']
    ];
    root.innerHTML='<h2>首页</h2><div class="home-links">'+stats.map(([view,label,n,unit,icon])=>
      '<button class="card" data-go="'+view+'">'+symbol(icon)+'<span>'+label+'</span><b>'+n+' <small>'+unit+'</small></b></button>'
    ).join('')+'</div>'+
      '<section class="gear-map"><h3>装备制作路线图</h3><div class="map-flow">'+
        node('settings','导入 JSON','upload')+
        '<div class="map-fork">'+
          fork('calc-build','配装','build','用配装分析器|搭配技能')+
          fork('calc-seed','预测装备','predict','按装备或|技能组合筛选')+
        '</div>'+
        node('library','待完成装备','pending')+
        arrow('按顺序制作|全部装备')+node('todo','装备制作步骤','steps')+
        arrow('查看成品装备')+node('done','已完成装备','done')+
        arrow('搭配成套|并收藏')+node('favorites','配装收藏夹','saved')+
      '</div></section>';
    root.onclick=e=>{
      const view=e.target.closest('[data-go]')?.dataset.go;
      if(!view)return;
      if(view==='calc-build' && !$('#subnav-tools').classList.contains('open'))$('.nav[data-group="tools"]').click();
      $('.nav[data-view="'+view+'"]').click();
      if(view==='settings')$('#btnGearImport').focus({preventScroll:true});
      window.scrollTo(0,0);
    };
  }
  C.register('favorites',renderFavorites);
  C.register('home',home);
  if(S.view==='home' || S.view==='favorites')window.addEventListener('DOMContentLoaded',()=>C.render(S.view));
})();