/* 制作进度与种子联动。历史按实际勾选顺序追加，撤销不删除原记录。 */
(() => {
  'use strict';
  const D = window.GEAR_DATA;
  const slots = {头:'head',身:'clothes',脚:'shoes'};
  const tr = (zh,en) => window.I18N?.lang === 'en' ? en : zh;
  const hex = n => n == null ? '—' : '0x'+(n>>>0).toString(16).toUpperCase().padStart(8,'0');
  const uid = () => Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  let timer;
  function notify(text) {
    clearTimeout(timer);
    $('#seedNotice').textContent = text;
    timer = setTimeout(()=>$('#seedNotice').textContent='',4500);
  }

  function findKey(db, gear) {
    const slot = slots[gear.slot] || gear.slot;
    const id = gear.gearId ?? GAME_DATA.gear[gear.id]?.id;
    const key = slot+':'+gear.name;
    const item = db.gear[key];
    if (item && (id == null || item.gearId == null || item.gearId === id)) return key;
    if (id != null) return Object.keys(db.gear).find(k=>
      db.gear[k].slot === slot && db.gear[k].gearId === id);
  }

  // 升至即将升级、使用碎片、替换和备注均不产生新的抽取。
  function advance(seed, brand, op) {
    if (op.type === 'seed') {
      let n = seed;
      for (let i=0; i<op.count; i++) n = CALC.advance(n);
      return {after:n, count:op.count};
    }
    const roll = CALC.nextRoll(seed, brand, op.type === 'drink' ? op.drink : null);
    return {after:roll.seed, count:roll.steps,
      hit:roll.viaDrink, skill:roll.skill};
  }

  function write(db, keys) {
    D.save(db);
    // 预测页面缓存失败不应回滚已经写入的装备和进度。
    try { CALC.seedsChanged(db,keys); }
    catch (e) { console.warn('预测缓存未更新',e); }
  }

  // 手动设种、预测页保存、导入或补种建立新的起点，旧步骤不能覆盖新起点。
  function saveExternal(db, kind) {
    const old = D.load();
    const keys = new Set();
    const time = Date.now();
    for (const [key,item] of Object.entries(db.gear)) {
      const before = old.gear[key]?.seed ?? null;
      const after = item.seed ?? null;
      if (before === after) continue;
      (db.seedHistory ||= []).push({key,time,kind,before,after});
      keys.add(key);
    }
    if (keys.size) write(db,keys);
    else D.save(db);
  }

  function undo(history, key, item, id) {
    const active = new Map();
    let base, latest;
    for (const row of history) {
      if (row.key !== key) continue;
      if (row.kind === 'apply') {
        if (!active.size) base = row.before;
        active.set(row.id,row);
      } else if (row.kind === 'undo') active.delete(row.id);
      else active.clear();
      latest = row.after;
    }
    const original = active.get(id);
    if (!original || latest !== item.seed) return null;
    // 取消中间一步时，后续饮料的命中判定也可能变化，不能直接减去原步数。
    let after = base, replayed = 0, later = false;
    for (const row of active.values()) {
      if (row.id === id) { later = true; continue; }
      if (later) replayed++;
      after = advance(after,item.brand,row).after;
    }
    return {type:original.type,drink:original.drink,count:original.count,after,replayed};
  }

  function sync(db, gear, step, checked, index) {
    if (!step.seedSync && !['seed','drink','no_drink'].includes(step.t)) return {};
    const id = checked ? uid() : step.seedSync;
    delete step.seedSync;
    if (!id) return {message:tr('这一步没有同步记录，种子未变','No tracked change for this step. Seed unchanged.')};
    if (checked && step.t === 'seed' && !step.x) return {};
    const key = findKey(db,gear);
    const item = db.gear[key];
    if (!item?.seed) return {message:tr('装备库中没有对应的有效种子，仅更新制作进度','No matching seed. Only progress updated.')};
    const history = db.seedHistory ||= [];
    const row = {time:Date.now(),kind:checked?'apply':'undo',key,id,index,before:item.seed};
    if (checked) {
      if (step.t === 'seed' && (!Number.isSafeInteger(step.x) || step.x<0 || step.x>1000000))
        throw Error(tr('请核对更新种子的次数','Check the seed advance count.'));
      row.type = step.t;
      if (step.t === 'drink') row.drink = step.d || 'Unknown';
      if (step.t === 'seed') row.count = step.x;
      Object.assign(row,advance(item.seed,item.brand,row));
      step.seedSync = id;
    } else {
      const result = undo(history,key,item,id);
      if (!result) return {message:tr('种子已另行修改或记录缺失，仅撤销进度，保留当前种子',
        'Seed changed separately or history missing. Only progress reverted.')};
      Object.assign(row,result);
    }
    history.push(row);
    item.seed = row.after;
    return {key,message:describe(row)+' · '+hex(row.before)+' → '+hex(row.after)};
  }

  function toggle(gear, index, checked, reopen=false) {
    const current = gear.steps[index];
    if (!current || !!current.ok === checked) return;
    const oldGears = GEARS, oldDone = DONE;
    let saved = false, previous, result;
    try {
      previous = localStorage.getItem(STORE_KEY);
      const db = D.load();
      const step = {...current,ok:checked?1:0};
      const next = {...gear,steps:gear.steps.slice()};
      next.steps[index] = step;
      result = sync(db,next,step,checked,index);
      if (reopen) {
        delete next.finishIndex;
        next._k = 'reopen_'+uid();
        DONE = DONE.filter(d=>d!==gear);
        GEARS = [next,...GEARS];
      } else if (allDone(next)) {
        GEARS = GEARS.filter(g=>g!==gear);
        DONE = [{...next,finishIndex:index,main:next.plan?.main||'',subs:next.plan?.subs||[],
          _k:'done_'+uid()},...DONE];
      } else {
        GEARS = GEARS.map(g=>g===gear?next:g);
      }
      // 进度与装备库分别保存。第二次写入失败时还原第一份，避免留下半次勾选。
      if (!saveStore()) throw Error(tr('进度保存失败，请检查本地存储空间','Unable to save progress. Check browser storage.'));
      saved = true;
      if (result.key) write(db,new Set([result.key]));
    } catch (e) {
      GEARS = oldGears;
      DONE = oldDone;
      if (saved) {
        if (previous == null) localStorage.removeItem(STORE_KEY);
        else localStorage.setItem(STORE_KEY,previous);
      }
      render();
      alert(tr('操作未保存，','Could not save. ')+e.message);
      return;
    }
    render();
    if (result.message || reopen) notify(gear.name+' · '+(result.message || tr('已退回待完成','Returned to pending')));
  }

  function describe(row) {
    const sources = {
      predict:tr('预测页保存','Saved prediction'), manual:tr('手动修改','Manual edit'),
      rewind:tr('预测页回退','Rolled back in predictor'),
      derive:tr('补全初始种子','Initial seed'), import:tr('导入种子库','Seed import')
    };
    if (sources[row.kind]) return sources[row.kind];
    const label = row.type === 'drink' ? (row.drink==='Unknown'?tr('喝饮料','Drink'):CALC.skillName(row.drink)+tr('饮料',' ticket'))
      : row.type === 'no_drink' ? tr('不喝饮料','No drink') : tr('更新种子','Advance');
    if (row.kind === 'undo') return tr('撤销 · ','Undo · ')+label+
      (row.replayed ? tr(' · 重算后续 '+row.replayed+' 步',' · Replayed '+row.replayed) : '');
    const hit = row.type==='drink' ? row.hit ? tr('命中','Hit') : tr('未命中','Miss') : '';
    return [label,hit,'+'+row.count].filter(Boolean).join(' · ');
  }


  const dialog = $('#seedHistory');
  const search = $('#seedLogSearch');
  let limit = 60, focusedKey = null, currentKey = null;
  function showHistory() {
    const db = D.load();
    const title = focusedKey ? (db.gear[focusedKey]?.name || focusedKey)+' · ' : '';
    $('#seedLogTitle').textContent = title+tr('种子变更记录','Seed history');
    const query = search.value.trim().toLowerCase();
    const names = {head:tr('头','Head'),clothes:tr('身','Body'),shoes:tr('脚','Shoes')};
    const rows = (db.seedHistory || []).slice().reverse().filter(r=>
      (!focusedKey || r.key===focusedKey) &&
      (!query || [r.key,hex(r.before),hex(r.after)].join(' ').toLowerCase().includes(query)));
    $('#seedLogCount').textContent = tr('共 '+rows.length+' 条',rows.length+' records');
    $('#seedLogRows').innerHTML = rows.slice(0,limit).map(r=>{
      const item = db.gear[r.key];
      const name = item ? names[item.slot]+' · '+item.name : r.key;
      const time = new Date(r.time);
      const detail = r.index == null ? '' : tr('第 '+(r.index+1)+' 步','Step '+(r.index+1));
      return '<tr><td><time>'+esc(time.toLocaleDateString())+'<small>'+esc(time.toLocaleTimeString())+
        '</small></time></td><td>'+esc(name)+'</td><td>'+esc(describe(r))+'<small>'+esc(detail)+
        '</small></td><td class="mono">'+hex(r.before)+'</td><td class="mono seed-result">'+hex(r.after)+'</td></tr>';
    }).join('') || '<tr><td colspan="5" class="hint">'+tr('暂无匹配的种子变更记录','No matching changes')+'</td></tr>';
    $('#seedLogMore').hidden = rows.length<=limit;
  }
  function setScope(current) {
    focusedKey = current ? currentKey : null;
    for (const button of document.querySelectorAll('#seedLogScope button')) {
      const active = (button.dataset.scope==='current') === !!focusedKey;
      button.classList.toggle('on',active);
      button.setAttribute('aria-pressed',String(active));
    }
    limit = 60;
    showHistory();
    $('#seedLogScroll').scrollTop = 0;
  }
  function openHistory(gear) {
    currentKey = typeof gear==='string' ? gear : gear && (findKey(D.load(),gear) || (slots[gear.slot]||gear.slot)+':'+gear.name);
    $('#seedLogScope').hidden = !currentKey;
    search.value = '';
    setScope(!!currentKey);
    dialog.showModal();
  }
  for (const button of document.querySelectorAll('#seedLogScope button')) {
    button.onclick = ()=>setScope(button.dataset.scope==='current');
  }
  for (const button of document.querySelectorAll('[data-seed-log]')) button.onclick = ()=>openHistory();
  dialog.onclick = e=>{ if(e.target === dialog) dialog.close(); };
  search.oninput = ()=>{ limit = 60; showHistory(); $('#seedLogScroll').scrollTop = 0; };
  $('#seedLogMore').onclick = ()=>{ limit += 60; showHistory(); };
  window.SEED_SYNC = {toggle,saveExternal,openHistory};
})();
