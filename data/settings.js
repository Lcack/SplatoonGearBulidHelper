/* 设置页：装备数据导入导出 + 观星 gear json 导入 + 部位数量统计 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  var D = window.GEAR_DATA;
  if (!G || !D) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };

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
        D.save(store);
        msg.className = 'hint';
        msg.style.color = '';
        msg.textContent = '导入 seedchecker 数据库：回填种子 ' + r.filled + ' 件，种子为 0 的 ' + r.zero +
          ' 件，装备库里没有的 ' + r.missing + ' 件，补回副技能 ' + r.skills + ' 件';
        render();
        if (window.GEARLIB) window.GEARLIB.render();
        return;
      }
      var parsed = D.parse(json);
      var res = D.merge(D.load(), parsed);
      D.save(res.db);
      msg.className = 'hint';
      msg.textContent = '导入成功：新增 ' + res.added + ' 件，更新 ' + res.updated + ' 件';
      render();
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
        ? '玩家 ID：<b class="mono">' + db.playerId + '</b> · 最近导入 ' +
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
      if (!confirm('清除全部观星装备数据？装备库里导入的记录会一起清空。')) return;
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
})();
