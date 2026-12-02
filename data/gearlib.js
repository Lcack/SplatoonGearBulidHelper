/* 装备库：展示观星 json 导入的装备（累积），按部位/名称筛选，填种子 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  var D = window.GEAR_DATA;
  if (!G || !D) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var state = { slots: new Set(), skills: new Set(), q: '' };
  var SLOTS = [['all', '全部'], ['head', '头部'], ['clothes', '身体'], ['shoes', '鞋子']];

  // 装备图片：data.js 的 GEAR_INDEX 里按 部位+名称 索引
  var GEAR_IMG = {};
  (function () {
    if (typeof GEAR_INDEX === 'undefined' || !Array.isArray(GEAR_INDEX)) return;
    GEAR_INDEX.forEach(function (g) {
      var slot = g.slot === '头' ? 'head' : g.slot === '身' ? 'clothes' : g.slot === '脚' ? 'shoes' : null;
      if (slot) GEAR_IMG[slot + ':' + g.name] = g.file;
    });
  })();

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function skillCir(id, big) {
    var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
    var title = key === 'Unknown' ? '未解锁' : (G.skills[key] ? G.skills[key].name : key);
    return '<span class="gl-circle' + (big ? ' big' : '') + '">' +
      '<img src="assets/skill-icons/' + encodeURIComponent(key) + '.png" title="' + esc(title) + '"></span>';
  }
  function short(id) { var s = G.skills && G.skills[id]; return s ? s.short : ''; }
  function brandName(id, fallback) {
    var b = id && G.brands[id];
    return b ? b.name : (fallback || '');
  }
  function slotCn(slot) { return { head: '头', clothes: '身', shoes: '脚' }[slot] || ''; }

  function filtered() {
    var db = D.load();
    return D.list(db).filter(function (g) {
      if (state.slots.size && !state.slots.has(g.slot)) return false;
      if (state.q && String(g.name).indexOf(state.q) < 0) return false;
      if (state.skills.size) {
        var ids = [g.main].concat(g.subs || []).filter(Boolean);
        var hit = ids.some(function (id) { return state.skills.has(id); });
        if (!hit) return false;
      }
      return true;
    });
  }

  function render() {
    var grid = $('#glGrid');
    if (!grid) return;
    var db = D.load();
    var c = D.counts(db);
    var cnt = $('#glCount');
    if (cnt) cnt.textContent = c.total ? ('共 ' + c.total + ' 件（头 ' + c.head + ' / 身 ' + c.clothes + ' / 脚 ' + c.shoes + '）') : '还没有数据';
    renderSlotChips();
    renderSkillChips();

    var arr = filtered();
    if (!arr.length) {
      grid.innerHTML = '<div class="emptyhint">' +
        (c.total ? '没有符合条件的装备。' : '还没有导入观星数据。去「设置 → 观星数据」导入 gear json，或点右上角的导入按钮。') +
        '</div>';
      return;
    }
    grid.innerHTML = arr.map(function (g) {
      var imgFile = GEAR_IMG[g.slot + ':' + g.name];
      var known = (g.subs || []).filter(Boolean).length;
      var allUnknown = known === 0;
      var subsHtml = (g.subs || []).map(function (s) { return skillCir(s); }).join('');
      return '<div class="card gl-card">' +
        '<div class="gl-head">' +
        (imgFile
          ? '<img class="gl-gearimg" src="assets/gear/' + encodeURIComponent(imgFile) + '" alt="">'
          : '<span class="gl-gearimg placeholder"></span>') +
        '<div class="gl-title">' +
        '<div class="name">' + esc(g.name) + '</div>' +
        '<div class="sub">' + esc(brandName(g.brand, g.brandName)) + ' · ' + slotCn(g.slot) +
        (allUnknown ? ' · <span class="gl-new">新装备</span>' : ' · ' + known + '/3') +
        '</div></div></div>' +
        '<div class="gl-slots">' + skillCir(g.main, true) + subsHtml + '</div>' +
        '<div class="gl-foot">' +
        '<label class="hint">种子</label>' +
        '<input type="text" class="glSeed mono" data-key="' + esc(g.slot + ':' + g.name) + '" ' +
        'value="' + (g.seed != null ? '0x' + g.seed.toString(16) : '') + '" placeholder="0x…" style="width:110px">' +
        (allUnknown && g.seed == null ? '<span class="hint">无副技能，无法反推</span>' : '') +
        '</div></div>';
    }).join('');

    $$('input.glSeed').forEach(function (el) {
      el.addEventListener('change', function () {
        var db2 = D.load();
        var g = db2.gear[el.dataset.key];
        if (!g) return;
        var v = String(el.value || '').trim();
        var n = v ? (/^0x/i.test(v) ? parseInt(v, 16) : parseInt(v, 10)) : null;
        g.seed = (n == null || isNaN(n)) ? null : (n >>> 0);
        D.save(db2);
      });
    });
  }

  function renderSkillChips() {
    var el = $('#glSkillFilter');
    if (!el) return;
    el.querySelectorAll('.chip').forEach(function (c) { c.remove(); });
    Object.keys(G.skills).forEach(function (id) {
      var on = state.skills.has(id);
      el.insertAdjacentHTML('beforeend',
        '<div class="chip ' + (on ? 'on' : '') + '" data-glskill="' + id + '" title="' + esc(G.skills[id].name) + '">' +
        '<img src="assets/skill-icons/' + encodeURIComponent(id) + '.png">' + esc(G.skills[id].short || id) + '</div>');
    });
  }

  function renderSlotChips() {
    var el = $('#glSlotFilter');
    if (!el) return;
    el.querySelectorAll('.chip').forEach(function (c) { c.remove(); });
    [['head', '头'], ['clothes', '身'], ['shoes', '脚']].forEach(function (pair) {
      var on = state.slots.has(pair[0]);
      el.insertAdjacentHTML('beforeend',
        '<div class="chip ' + (on ? 'on' : '') + '" data-glslot="' + pair[0] + '">' + pair[1] + '</div>');
    });
  }

  function bind() {
    var btn = $('#btnGlImport'), file = $('#gearFileLib');
    if (btn && file) {
      btn.addEventListener('click', function () { file.click(); });
      file.addEventListener('change', function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          try {
            var json = JSON.parse(r.result);
            if (json.GearDB) {
              var seeds = D.parseSeedDb(json);
              var store = D.load();
              var rr = D.mergeSeeds(store, seeds);
              D.save(store);
              alert('导入 seedchecker 数据库：回填种子 ' + rr.filled + ' 件，种子为 0 的 ' + rr.zero +
                ' 件，装备库里没有的 ' + rr.missing + ' 件');
            } else {
              var parsed = D.parse(json);
              var res = D.merge(D.load(), parsed);
              D.save(res.db);
              alert('导入成功：新增 ' + res.added + ' 件，更新 ' + res.updated + ' 件');
            }
            render();
            if (window.SETTINGS) window.SETTINGS.render();
          } catch (e) { alert('导入失败：' + e.message); }
        };
        r.readAsText(f);
        file.value = '';
      });
    }
    var search = $('#glSearch');
    if (search) search.addEventListener('input', function () { state.q = search.value.trim(); render(); });
    var clr = $('#btnGlClear');
    if (clr) clr.addEventListener('click', function () {
      state.slots.clear(); state.skills.clear(); state.q = '';
      if (search) search.value = '';
      render();
    });
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('[data-glslot]');
      if (chip) {
        var v = chip.dataset.glslot;
        state.slots.has(v) ? state.slots.delete(v) : state.slots.add(v);
        render();
        return;
      }
      var schip = e.target.closest && e.target.closest('[data-glskill]');
      if (schip) {
        var sid = schip.dataset.glskill;
        state.skills.has(sid) ? state.skills.delete(sid) : state.skills.add(sid);
        render();
      }
    });
    render();
  }

  window.GEARLIB = { render: render };
  if (window.CALC) window.CALC.register('gearlib', render);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
