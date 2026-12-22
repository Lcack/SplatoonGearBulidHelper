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

  function write(db, keys, restored=false) {
    D.save(db);
    // 预测页面缓存失败不应回滚已经写入的装备和进度。
    try { CALC.seedsChanged(db,keys,restored); }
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
    if (keys.size) write(db,keys,kind==='recover');
    else D.save(db);
  }

  // 记录只追加。还原指向目标行之前的状态，跳过的区间只对这件装备生效。
  // 还原一条还原记录时，原先的分支也能重新生效。
  function branch(history, key, end=history.length) {
    const rows = [];
    for (let i=end-1; i>=0; i--) {
      const row = history[i];
      if (row.key !== key) continue;
      if (row.kind !== 'restore') rows.push(row);
      else {
        if (!Number.isInteger(row.target) || row.target<0 || row.target>=i ||
            history[row.target].key!==key || history[row.target].before!==row.after)
          throw Error(tr('历史记录不完整，无法还原','Incomplete history. Cannot restore.'));
        i = row.target;
      }
    }
    return rows.reverse();
  }

  function undo(history, key, item, id) {
    const active = new Map();
    let base, latest;
    for (const row of branch(history,key)) {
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
      if (step.seedTrack) row.track = step.seedTrack;
      step.seedSync = id;
    } else {
      step.seedTrack ||= id;
      const result = undo(history,key,item,id);
      if (!result) return {message:tr('种子已另行修改或记录缺失，仅撤销进度，保留当前种子',
        'Seed changed separately or history missing. Only progress reverted.')};
      Object.assign(row,result);
    }
    history.push(row);
    item.seed = row.after;
    return {key,message:describe(row)+' · '+hex(row.before)+' → '+hex(row.after)};
  }

  // 进度与装备库分别保存。第二次写入失败时还原第一份。
  function commit(db, key, gears, dones, restored=false) {
    const oldGears = GEARS, oldDone = DONE;
    const previous = localStorage.getItem(STORE_KEY);
    let saved = false;
    try {
      if (gears !== GEARS || dones !== DONE) {
        GEARS = gears;
        DONE = dones;
        if (!saveStore()) throw Error(tr('进度保存失败，请检查本地存储空间','Unable to save progress. Check browser storage.'));
        saved = true;
      }
      if (key) write(db,new Set([key]),restored);
    } catch (e) {
      GEARS = oldGears;
      DONE = oldDone;
      if (saved) {
        if (previous == null) localStorage.removeItem(STORE_KEY);
        else localStorage.setItem(STORE_KEY,previous);
      }
      throw e;
    }
  }

  function toggle(gear, index, checked, reopen=false) {
    const current = gear.steps[index];
    if (!current || !!current.ok === checked) return;
    let result;
    try {
      const db = D.load();
      const step = {...current,ok:checked?1:0};
      const next = {...gear,steps:gear.steps.slice()};
      next.steps[index] = step;
      result = sync(db,next,step,checked,index);
      if (reopen) {
        delete next.finishIndex;
        next._k = 'reopen_'+uid();
        commit(db,result.key,[next,...GEARS],DONE.filter(d=>d!==gear));
      } else if (allDone(next)) {
        commit(db,result.key,GEARS.filter(g=>g!==gear),[{...next,finishIndex:index,
          main:next.plan?.main||'',subs:next.plan?.subs||[],_k:'done_'+uid()},...DONE]);
      } else {
        commit(db,result.key,GEARS.map(g=>g===gear?next:g),DONE);
      }
    } catch (e) {
      render();
      alert(tr('操作未保存，','Could not save. ')+e.message);
      return;
    }
    render();
    if (result.message || reopen) notify(gear.name+' · '+(result.message || tr('已退回待完成','Returned to pending')));
  }

  function describe(row) {
    const sources = {
      restore:tr('历史还原','History restore'), recover:tr('找回种子','Recovered seed'),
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
  let displayed, progressSnapshot;

  // 手动改种不会取消制作勾选。比较两段历史中仍被勾选的步骤，只改动有差异的部分。
  function checkedSteps(rows) {
    const active = new Map();
    for (const r of rows) {
      if (r.kind==='apply') active.set(r.id,r);
      if (r.kind==='undo') active.delete(r.id);
    }
    return active;
  }
  function restoredProgress(db, key, target) {
    const before = checkedSteps(branch(db.seedHistory,key));
    const after = checkedSteps(branch(db.seedHistory,key,target));
    const changes = new Map(), notes = [];
    const plans = [...GEARS,...DONE].filter(g=>g.steps?.length && findKey(db,g)===key);
    let missing = 0;
    function update(g, i, step, checked) {
      if (!changes.has(g)) changes.set(g,{...g,steps:g.steps.slice()});
      const next = changes.get(g);
      next.steps[i] = step;
      if (checked) next.finishIndex = i;
      notes.push(tr((checked?'勾选':'取消勾选')+'第 '+(i+1)+' 步',
        (checked?'Check':'Uncheck')+' step '+(i+1)));
    }
    for (const [id,r] of before) {
      if (after.has(id)) continue;
      const g = plans.find(g=>g.steps.some(s=>s.seedSync===id));
      if (!g) { missing++; continue; }
      const i = g.steps.findIndex(s=>s.seedSync===id);
      const step = {...g.steps[i],ok:0,seedTrack:r.track||id};
      delete step.seedSync;
      update(g,i,step,false);
    }
    for (const [id,r] of after) {
      if (before.has(id)) continue;
      const matches = [];
      for (const g of plans) {
        const steps = (changes.get(g)||g).steps;
        steps.forEach((s,i)=>{
          if (s.ok || s.t!==r.type || (s.t==='seed' && s.x!==r.count) ||
              (s.t==='drink' && (s.d||'Unknown')!==r.drink)) return;
          // 旧版取消勾选后没有跟踪号，只匹配唯一的同部位、同序号、同操作步骤。
          if (s.seedTrack ? s.seedTrack===(r.track||id) : !r.track && i===r.index)
            matches.push({g,i,s});
        });
      }
      if (matches.length!==1) { missing++; continue; }
      const {g,i,s} = matches[0];
      update(g,i,{...s,ok:1,seedSync:id,seedTrack:r.track||id},true);
    }
    let gears = GEARS, dones = DONE;
    if (changes.size) {
      gears = [];
      dones = [];
      const completed = new Set(DONE);
      for (const g of [...GEARS,...DONE]) {
        const next = changes.get(g);
        if (!next) { (completed.has(g)?dones:gears).push(g); continue; }
        if (allDone(next)) {
          dones.push({...next,main:next.plan?.main||'',subs:next.plan?.subs||[],_k:'done_'+uid()});
          if (!completed.has(g)) notes.push(tr('移入已完成','Move to completed'));
        } else {
          delete next.finishIndex;
          gears.push(next);
          if (completed.has(g)) notes.push(tr('退回待完成','Return to pending'));
        }
      }
    }
    if (missing) notes.push(tr('有 '+missing+' 个步骤无法匹配，仅还原其种子。',
      missing+' unmatched steps. Only their seed changes will be restored.'));
    return {gears,dones,notes,changes};
  }

  function restore(target) {
    const db = D.load();
    const history = db.seedHistory || [], row = displayed[target];
    const key = row.key, item = db.gear[key];
    const latest = history.slice().reverse().find(r=>r.key===key);
    if (!item || !latest || (item.seed??null)!==latest.after ||
        JSON.stringify(displayed)!==JSON.stringify(history) || progressSnapshot!==localStorage.getItem(STORE_KEY)) {
      showHistory();
      alert(tr('装备或进度已变化，请核对最新记录后再试。','Gear or progress changed. Review the updated records and retry.'));
      return;
    }
    const progress = restoredProgress(db,key,target);
    const closeEditor = $('#modal').classList.contains('on') && progress.changes.has(S.editing?.gear);
    const later = history.slice(target+1).filter(r=>r.key===key).length;
    const message = [
      tr('将「'+item.name+'」还原到这次变更前？','Restore '+item.name+' to before this change?'),
      hex(item.seed)+' → '+(row.before==null ? tr('未设置种子','No seed') : hex(row.before)),
      later ? tr('还会撤回该装备之后的 '+later+' 条变更。','Also reverts '+later+' later changes for this gear.') : '',
      ...progress.notes,
      closeEditor ? tr('当前编辑窗口将关闭，请先保存未提交的修改。','The editor will close. Save any pending edits first.') : ''
    ].filter(Boolean).join('\n');
    if (!confirm(message)) return;
    history.push({kind:'restore',key,time:Date.now(),before:item.seed??null,after:row.before,target});
    item.seed = row.before;
    commit(db,key,progress.gears,progress.dones,true);
    if (closeEditor) $('#modal').classList.remove('on');
    if (S.view==='gearlib') GEARLIB.render();
    if (currentKey===key && $('#gearDialog')) GEARLIB.refreshDialog(key);
    render();
    search.value = '';
    showHistory();
    $('#seedLogScroll').scrollTop = 0;
  }
  $('#seedLogRows').onclick = e=>{
    const btn = e.target.closest('[data-restore]');
    if (!btn) return;
    try { restore(Number(btn.dataset.restore)); }
    catch (err) { alert(tr('无法还原，','Could not restore. ')+err.message); }
  };
  function showHistory() {
    const db = D.load();
    const title = focusedKey ? (db.gear[focusedKey]?.name || focusedKey)+' · ' : '';
    $('#seedLogTitle').textContent = title+tr('种子变更记录','Seed history');
    const query = search.value.trim().toLowerCase();
    const names = {head:tr('头','Head'),clothes:tr('身','Body'),shoes:tr('脚','Shoes')};
    displayed = db.seedHistory || [];
    progressSnapshot = localStorage.getItem(STORE_KEY);
    const latest = new Map(), positions = new Map();
    displayed.forEach((r,i)=>{ latest.set(r.key,r); positions.set(r,i); });
    const rows = displayed.slice().reverse().filter(r=>
      (!focusedKey || r.key===focusedKey) &&
      (!query || [r.key,hex(r.before),hex(r.after)].join(' ').toLowerCase().includes(query)));
    $('#seedLogCount').textContent = tr('共 '+rows.length+' 条',rows.length+' records');
    $('#seedLogRows').innerHTML = rows.slice(0,limit).map(r=>{
      const item = db.gear[r.key];
      const name = item ? names[item.slot]+' · '+item.name : r.key;
      const time = new Date(r.time);
      const detail = r.index == null ? '' : tr('第 '+(r.index+1)+' 步','Step '+(r.index+1));
      const last = latest.get(r.key);
      const action = last===r ? tr('撤销','Undo') : tr('回到变更前','Restore prior');
      const valid = r.before===null || (Number.isInteger(r.before) && r.before>=0 && r.before<=0xffffffff);
      const button = item && valid && (item.seed??null)===last.after
        ? '<button type="button" class="ghost'+(last===r?'':' earlier')+'" data-restore="'+positions.get(r)+'">'+action+'</button>' : '—';
      return '<tr><td><time>'+esc(time.toLocaleDateString())+'<small>'+esc(time.toLocaleTimeString())+
        '</small></time></td><td>'+esc(name)+'</td><td>'+esc(describe(r))+'<small>'+esc(detail)+
        '</small></td><td class="mono">'+hex(r.before)+'</td><td class="mono seed-result">'+hex(r.after)+'</td><td>'+button+'</td></tr>';
    }).join('') || '<tr><td colspan="6" class="hint">'+tr('暂无匹配的种子变更记录','No matching changes')+'</td></tr>';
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
