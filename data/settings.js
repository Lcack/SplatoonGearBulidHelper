/* 设置页：装备数据导入导出 + 观星 gear json 导入 + 部位数量统计 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  var D = window.GEAR_DATA;
  if (!G || !D) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ---- SeedKey ---- */
  /* 用 SeedKey 给库里所有「还没有种子」的装备算初始种子。key/h 只留在本机 localStorage。 */
  function fillSeedsFromKey(key, h, label, automatic) {
    var msg = $('#skMsg');
    if (!window.SEEDKEY) return { ok: false, reason: 'seedkey 模块未加载' };
    var id = SEEDKEY.decode(key, h);
    if (!id) return { ok: false, reason: 'UserKey 与 H 不匹配（校验失败）' };
    var db = D.load();
    var keepEmpty = automatic && D.restoredEmptySeeds(db);
    var changed = 0, skipped = 0, missing = 0;
    Object.keys(db.gear).forEach(function (k) {
      var g = db.gear[k];
      if (!g || !g.gearId) { missing++; return; }
      if (g.seed || (keepEmpty && keepEmpty.has(k))) { skipped++; return; }
      g.seed = SEEDKEY.derive(id, g.slot, g.gearId);
      changed++;
    });
    SEED_SYNC.saveExternal(db, 'derive');
    try { localStorage.setItem('splat3_seedkey', JSON.stringify({ key: key, h: h })); } catch (e) {}
    if (msg) {
      var en = window.I18N && I18N.lang !== 'zh';
      msg.className = 'hint';
      msg.textContent = en
        ? ((label || 'SeedKey saved') + ': filled ' + changed + ', skipped ' + skipped +
           (missing ? ', missing gearId ' + missing : ''))
        : ((label || '已保存 SeedKey') + '：填充 ' + changed + ' 件，跳过已有种子 ' + skipped + ' 件' +
           (missing ? '，缺 gearId ' + missing + ' 件' : ''));
    }
    return { ok: true, filled: changed, skipped: skipped, missing: missing };
  }

  function applySeedKey() {
    var msg = $('#skMsg');
    if (!window.SEEDKEY) { msg.textContent = 'seedkey 模块未加载'; return; }
    var key = ($('#skKey').value || '').trim();
    var hRaw = ($('#skH').value || '').trim();
    if (!key || !hRaw) { msg.textContent = '请填写 UserKey 和 H'; return; }
    var h = /^0x/i.test(hRaw) ? parseInt(hRaw, 16) : parseInt(hRaw, 10);
    if (!isFinite(h)) { msg.textContent = 'H 不是有效数字'; return; }
    var r = fillSeedsFromKey(key, h, '已保存 SeedKey');
    if (!r.ok) { msg.textContent = r.reason; }
  }

  function readFile(input, cb) {
    var f = input.files && input.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () { cb(r.result, f.name); };
    r.readAsText(f);
    input.value = '';
  }

  function importGearJson(text) {
    var msg = $('#gearMsg');
    try {
      var json = JSON.parse(text);
      // seedchecker 导出的数据库：直接带种子
      if (json.GearDB) {
        var seeds = D.parseSeedDb(json);
        var store = D.load();
        var r = D.mergeSeeds(store, seeds);
        SEED_SYNC.saveExternal(store, 'import');
        msg.className = 'hint';
        msg.style.color = '';
        msg.textContent = '导入 seedchecker 数据库：回填种子 ' + r.filled + ' 件，种子为 0 的 ' + r.zero +
          ' 件，装备库里没有的 ' + r.missing + ' 件，补回副技能 ' + r.skills + ' 件';
        render();
        if (window.GEARLIB) window.GEARLIB.render();
        return;
      }
      var parsed = D.parse(json);
      obscure();
      var res = D.merge(D.load(), parsed);
      D.save(res.db);
      msg.className = 'hint';
      msg.style.color = '';
      msg.textContent = '导入成功：新增 ' + res.added + ' 件，更新 ' + res.updated + ' 件';

      /* nxapi 的 splatoon3-seed 导出里带 key / h，直接拿来算种子 */
      var seedNote = '';
      if (json.key && json.h != null && window.SEEDKEY) {
        var skKey = String(json.key);
        var skH = json.h;
        var skId = SEEDKEY.decode(skKey, skH);
        if (skId) {
          if ($('#skKey')) $('#skKey').value = skKey;
          if ($('#skH')) $('#skH').value = skH;
          var r2 = fillSeedsFromKey(skKey, skH, '已从 gear json 读取 SeedKey', true);
          if (r2.ok) {
            seedNote = ' · SeedKey 已保存，自动填充 ' + r2.filled + ' 件种子' +
              (r2.skipped ? '（跳过已有 ' + r2.skipped + ' 件）' : '');
          } else {
            seedNote = ' · SeedKey 解析失败：' + r2.reason;
          }
        } else {
          seedNote = ' · json 里的 key 与 h 校验不通过，未填充种子';
        }
      } else if (!json.key || json.h == null) {
        seedNote = ' · json 里没有 key / h，无法自动算种子';
      }
      msg.textContent += seedNote;

      render();
      if (window.GEARLIB) window.GEARLIB.render();
    } catch (e) {
      msg.className = 'hint';
      msg.style.color = '#e06767';
      msg.textContent = '导入失败：' + e.message;
    }
  }

  function render() {
    var db = D.load();
    var c = D.counts(db);
    var counts = $('#gearCounts');
    if (counts) {
      counts.innerHTML =
        '<div class="statcard"><div class="k">头部</div><div class="v">' + c.head + '</div></div>' +
        '<div class="statcard"><div class="k">身体</div><div class="v">' + c.clothes + '</div></div>' +
        '<div class="statcard"><div class="k">鞋子</div><div class="v">' + c.shoes + '</div></div>' +
        '<div class="statcard"><div class="k">合计</div><div class="v">' + c.total + '</div></div>' +
        '<div class="statcard"><div class="k">导入次数</div><div class="v">' + (db.imports || 0) + '</div></div>';
    }
    var player = $('#gearPlayer');
    if (player) {
      player.innerHTML = db.playerId
        ? '玩家 ID：<b class="mono">' + ($('#skEye').getAttribute('aria-pressed')==='true'?esc(db.playerId):'********') + '</b> · 最近导入 ' +
          (db.lastImport ? new Date(db.lastImport * 1000).toLocaleString('zh-CN') : '—') +
          '<br><span class="hint">这个 ID 来自 JSON 的 key 字段（NPLN 用户 ID），JSON 本身不含装备种子。</span>'
        : '还没有导入观星数据。在 nxapi 里用 <code>splatoon3-seed</code> 生成 json，然后在这里导入。';
    }
  }

  function bind() {
    var btn = $('#btnGearImport'), file = $('#gearFile');
    if (btn && file) {
      btn.addEventListener('click', function () { file.click(); });
      file.addEventListener('change', function () { readFile(file, importGearJson); });
    }
    var clr = $('#btnGearClear');
    if (clr) clr.addEventListener('click', function () {
      if (!confirm('清除全部观星装备数据？装备库和种子变更记录会一起清空。')) return;
      D.clear();
      var msg = $('#gearMsg');
      if (msg) { msg.textContent = '已清除'; }
      render();
      if (window.GEARLIB) window.GEARLIB.render();
    });
    render();
  }

  window.SETTINGS = { render: render };
  if (window.CALC) window.CALC.register('settings', render);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
  render();
  /* 每局经验 */
  (function () {
    var inp = $('#expPerMatch');
    if (!inp) return;
    var cur = 1000;
    try { cur = parseInt(localStorage.getItem('splat3_exp_per_match') || '1000', 10) || 1000; } catch (e) {}
    inp.value = cur;
    inp.addEventListener('change', function () {
      var v = parseInt(inp.value, 10);
      if (!isFinite(v) || v < 100) { v = 1000; }
      inp.value = v;
      try { localStorage.setItem('splat3_exp_per_match', v); } catch (e) {}
      if (typeof renderTodo === 'function') renderTodo();
    });
  })();

  /* 主题切换 */
  (function () {
    var sel = $('#themeSelect');
    if (!sel) return;
    var cur = 'dark';
    try { cur = localStorage.getItem('splat3_theme') || 'dark'; } catch (e) {}
    try {
      var qt = new URLSearchParams(location.search).get('theme');
      if (qt === 'light' || qt === 'dark') cur = qt;
    } catch (e) {}
    sel.value = cur;
    document.documentElement.dataset.theme = cur;
    sel.addEventListener('change', function () {
      document.documentElement.dataset.theme = sel.value;
      try { localStorage.setItem('splat3_theme', sel.value); } catch (e) {}
    });
  })();

  const eye=$('#skEye');
  function setVisible(show) {
    for(const field of [$('#skKey'),$('#skH')])field.type=show?'text':'password';
    const label=show?'隐藏 SeedKey':'显示 SeedKey';
    eye.setAttribute('aria-pressed',String(show));
    eye.title=T(label);
    eye.setAttribute('aria-label',eye.title);
    render();
  }
  eye.onclick=()=>setVisible(eye.getAttribute('aria-pressed')!=='true');
  function obscure(){
    if(eye.getAttribute('aria-pressed')==='true')setVisible(false);
  }
  document.addEventListener('click',e=>{if(e.target.closest('.nav[data-view]'))obscure();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)obscure();});
  window.addEventListener('pagehide',obscure);
  window.addEventListener('hashchange',obscure);
  var skBtn = $('#skApply');
  if (skBtn) {
    skBtn.addEventListener('click', applySeedKey);
    try {
      var saved = JSON.parse(localStorage.getItem('splat3_seedkey') || 'null');
      var boot = saved || window.__SEEDKEY;
      if (boot && boot.key) {
        $('#skKey').value = boot.key;
        $('#skH').value = boot.h;
      }
    } catch (e) {}
  }
  if (window.GEARLIB) window.GEARLIB.render();

  // 优先使用导入或手动设置的玩家资料，避免重启覆盖找回功能所需的起点。
  try {
    var bootKey = JSON.parse(localStorage.getItem('splat3_seedkey') || 'null') || window.__SEEDKEY;
    if (bootKey && window.SEEDKEY) {
      fillSeedsFromKey(bootKey.key, bootKey.h,
        (window.I18N && I18N.lang !== 'zh') ? 'Auto-filled from local SeedKey' : '已从本机 SeedKey 自动填充', true);
    }
  } catch (e) {}
})();
