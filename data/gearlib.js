/* 装备库：展示观星 json 导入的装备（累积），按部位/名称筛选，填种子 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  var D = window.GEAR_DATA;
  if (!G || !D) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var state = { slots: new Set(), skills: new Set(), brands: new Set(), q: '' };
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
    var en = (window.I18N && I18N.lang !== 'zh');
    var title = key === 'Unknown'
      ? (en ? 'Not unlocked' : '未解锁')
      : ((window.I18N && I18N.skill(key)) || (G.skills[key] ? G.skills[key].name : key));
    return '<span class="gl-circle' + (big ? ' big' : '') + '">' +
      '<img src="' + assetUrl('skill', key + '.png') + '" title="' + esc(title) + '"></span>';
  }
  function short(id) { var s = G.skills && G.skills[id]; return s ? s.short : ''; }
  function brandName(id, fallback) {
    var b = id && G.brands[id];
    return b ? b.name : (fallback || '');
  }
  function slotCn(slot) {
    if (window.I18N && I18N.lang !== 'zh') return { head: 'Head', clothes: 'Body', shoes: 'Shoes' }[slot] || '';
    return { head: '头', clothes: '身', shoes: '脚' }[slot] || '';
  }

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
      if (state.brands.size && !state.brands.has(g.brand)) return false;
      return true;
    });
  }

  function render() {
    var grid = $('#glGrid');
    if (!grid) return;
    var db = D.load();
    var c = D.counts(db);
    var cnt = $('#glCount');
    if (cnt) {
      var en = window.I18N && I18N.lang !== 'zh';
      cnt.textContent = c.total
        ? (en ? (c.total + ' items (Head ' + c.head + ' / Body ' + c.clothes + ' / Shoes ' + c.shoes + ')')
              : ('共 ' + c.total + ' 件（头 ' + c.head + ' / 身 ' + c.clothes + ' / 脚 ' + c.shoes + '）'))
        : (en ? 'No data yet' : '还没有数据');
    }
    renderSlotChips();
    renderSkillChips();
    renderBrandChips();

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
      var en = window.I18N && I18N.lang !== 'zh';
      var bName = en ? I18N.nBrand(g.brand, brandName(g.brand, g.brandName)) : brandName(g.brand, g.brandName);
      return '<div class="card gl-card" data-key="' + esc(g.slot + ':' + g.name) + '">' +
        '<span class="brandbadge">' +
          (g.brand ? '<img src="' + assetUrl('brand', g.brand + '.png') + '" title="' + esc(bName) + '">' : '') +
          '<span>' + esc(bName) + '</span></span>' +
        '<div class="gl-head">' +
        (imgFile
          ? '<img class="gl-gearimg" src="' + img(imgFile) + '" alt="">'
          : '<span class="gl-gearimg placeholder"></span>') +
        '<div class="gl-title">' +
        '<div class="name">' + esc(window.I18N ? I18N.nGear(g.name) : g.name) + '</div>' +
        '<div class="sub">' + slotCn(g.slot) +
        (allUnknown ? ' · <span class="gl-new">' + (en ? 'New' : '新装备') + '</span>' : ' · ' + known + '/3') +
        '</div></div></div>' +
        '<div class="gl-slots">' + skillCir(g.main, true) + subsHtml + '</div>' +
        '<div class="gl-foot">' +
        '<span class="hint">种子</span>' +
        '<span class="gl-seedval mono">' + (g.seed != null ? '0x' + g.seed.toString(16) : '未设置') + '</span>' +
        '<span class="hint gl-edit">点击编辑</span>' +
        '</div></div>';
    }).join('');

    try {
      var _sq = new URLSearchParams(location.search);
      if (_sq.get('sim') === 'gd') {
        var first = document.querySelector('.gl-card');
        if (first) setTimeout(function () { openGearDialog(first.dataset.key); }, 400);
      }
    } catch (e) {}
    $$('.gl-card').forEach(function (card) {
      var key = card.dataset.key;
      card.style.cursor = 'pointer';
      card.addEventListener('click', function () { openGearDialog(key); });
    });
  }

  function openGearDialog(key) {
    var db = D.load();
    var g = db.gear[key];
    if (!g) return;
    var old = document.getElementById('gearDialog');
    if (old) old.remove();

    var imgFile = GEAR_IMG[g.slot + ':' + g.name];
    var known = (g.subs || []).filter(Boolean).length;
    var isNew = known === 0;
    var sk = null;
    try { sk = JSON.parse(localStorage.getItem('splat3_seedkey') || 'null'); } catch (e) {}

    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'gearDialog';
    overlay.innerHTML =
      '<div class="rawbox" style="width:min(520px,94vw)">' +
        '<div class="rawhead"><b>' + esc(window.I18N ? I18N.nGear(g.name) : g.name) + '</b>' +
        '<span>' + esc(slotCn(g.slot)) + ' · ' + esc(brandName(g.brand, g.brandName)) + '</span>' +
        '<button class="ghost" id="gdClose">关闭</button></div>' +
        '<div style="padding:16px">' +
          '<div class="gd-top">' +
            (imgFile ? '<img class="gd-img" src="' + img(imgFile) + '">' : '') +
            '<div class="gd-slots">' + skillCir(g.main, true) +
              (g.subs || []).map(function (x) { return skillCir(x); }).join('') + '</div>' +
          '</div>' +
          (g.seed == null
            ? '<label class="gd-check"><input type="checkbox" id="gdNew"' + (isNew ? ' checked' : '') + '>' +
              '<span>新装备（从未升级）</span></label>' +
              '<div class="gd-hint" id="gdHint">勾选后会按 SeedKey 自动计算初始种子；取消勾选可手动填写。</div>'
            : '<div class="gd-hint" id="gdHint">这件装备已经记录了种子。如果是升级过的装备，直接改下面的数值即可。</div>') +
          '<div class="frow" style="margin-top:12px"><label>种子</label>' +
            '<input type="text" id="gdSeed" class="mono" style="flex:1" placeholder="0x00000000" value="' +
              (g.seed != null ? '0x' + g.seed.toString(16) : '') + '">' +
            '<button class="ghost" id="gdCalc">用 SeedKey 计算</button></div>' +
        '</div>' +
        '<div style="padding:0 16px 16px;display:flex;gap:8px">' +
          '<button class="primary" id="gdSave">保存</button>' +
          '<button class="ghost" id="gdCancel">取消</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    function parseSeed(v) {
      v = String(v || '').trim();
      if (!v) return null;
      var n = /^0x/i.test(v) ? parseInt(v, 16) : parseInt(v, 10);
      return isNaN(n) ? null : (n >>> 0);
    }
    function calcSeed() {
      if (!window.SEEDKEY) { alert('seedkey 模块未加载'); return; }
      if (!sk || !sk.key || !sk.h) { alert('还没有设置 SeedKey，请到「设置 → SeedKey」填写一次'); return; }
      if (!g.gearId) { alert('这件装备缺少 gearId，无法计算'); return; }
      var id = SEEDKEY.decode(sk.key, sk.h);
      if (!id) { alert('SeedKey 校验失败'); return; }
      var s0 = SEEDKEY.derive(id, g.slot, g.gearId);
      document.getElementById('gdSeed').value = '0x' + s0.toString(16);
    }

    var newBox = document.getElementById('gdNew');
    if (newBox) newBox.addEventListener('change', function () {
      var on = this.checked;
      document.getElementById('gdHint').textContent = on
        ? '勾选状态下会按 SeedKey 自动计算初始种子。'
        : '这件装备已有副技能，种子是升级后的当前值，需要手动填写。';
      if (on) calcSeed();
    });
    document.getElementById('gdCalc').addEventListener('click', calcSeed);
    document.getElementById('gdClose').addEventListener('click', function () { overlay.remove(); });
    document.getElementById('gdCancel').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    document.getElementById('gdSave').addEventListener('click', function () {
      var db2 = D.load();
      var g2 = db2.gear[key];
      if (!g2) return;
      g2.seed = parseSeed(document.getElementById('gdSeed').value);
      D.save(db2);
      overlay.remove();
      render();
      if (window.GEAR_DATA) { /* 保持其他模块数据同步 */ }
    });

    // 新装备且没有种子时自动算一次
    if (isNew && g.seed == null && sk) calcSeed();
    try {
      if (new URLSearchParams(location.search).get('sim') === 'gd') {
        var box = document.getElementById('gdNew');
        window.__gdHasCheckbox = !!box;
      }
    } catch (e) {}
  }

  function renderBrandChips() {
    var el = $('#glBrandFilter');
    if (!el) return;
    el.querySelectorAll('.chip').forEach(function (c) { c.remove(); });
    Object.keys(G.brands).forEach(function (id) {
      if (id === 'None' || G.brands[id].name === 'None') return;
      var on = state.brands.has(id);
      el.insertAdjacentHTML('beforeend',
        '<div class="chip brandchip' + (on ? ' on' : '') + '" data-glbrand="' + id + '" title="' +
        esc(window.I18N && I18N.lang !== 'zh' ? I18N.nBrand(id, G.brands[id].name) : G.brands[id].name) + '">' +
        '<img src="' + assetUrl('brand', id + '.png') + '">' + esc(window.I18N && I18N.lang !== 'zh' ? I18N.nBrand(id, G.brands[id].name) : G.brands[id].name) + '</div>');
    });
  }

  function renderSkillChips() {
    var el = $('#glSkillFilter');
    if (!el) return;
    el.querySelectorAll('.chip, .chip-div, .chip-row').forEach(function (c) { c.remove(); });
    var en = window.I18N && I18N.lang !== 'zh';
    function mk(id, short) {
      var on = state.skills.has(id);
      var label = (window.I18N && I18N.skill(id)) || short || (G.skills[id] && G.skills[id].name) || id;
      return '<div class="chip ' + (on ? 'on' : '') + '" data-glskill="' + id + '" title="' + esc(label) + '">' +
        '<img src="' + assetUrl('skill', id + '.png') + '">' + esc(label) + '</div>';
    }

    var row1 = document.createElement('div');
    row1.className = 'chip-row';
    row1.innerHTML = mk('Unknown', en ? 'Unknown' : '未知');
    (typeof SKILLS !== 'undefined' ? SKILLS : []).forEach(function (x) {
      var id = x[0];
      if (id === 'Unknown') return;
      if (typeof MAIN_ONLY !== 'undefined' && MAIN_ONLY.indexOf(id) >= 0) return;
      if (!G.skills[id]) return;
      row1.insertAdjacentHTML('beforeend', mk(id, x[2]));
    });
    el.appendChild(row1);

    var row2 = document.createElement('div');
    row2.className = 'chip-row';
    (typeof MAIN_GROUPS !== 'undefined' ? MAIN_GROUPS : []).forEach(function (grp, gi) {
      if (gi) row2.insertAdjacentHTML('beforeend', '<span class="chip-div"></span>');
      grp.ids.forEach(function (id) {
        var sk = (typeof SKILLS !== 'undefined' ? SKILLS : []).filter(function (x) { return x[0] === id; })[0];
        if (sk && G.skills[id]) row2.insertAdjacentHTML('beforeend', mk(id, sk[2]));
      });
    });
    el.appendChild(row2);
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
      state.slots.clear(); state.skills.clear(); state.brands.clear(); state.q = '';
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
      var brandChip = e.target.closest && e.target.closest('[data-glbrand]');
      if (brandChip) {
        var bid = brandChip.dataset.glbrand;
        state.brands.has(bid) ? state.brands.delete(bid) : state.brands.add(bid);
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
