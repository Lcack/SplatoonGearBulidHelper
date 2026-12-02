/* 种子页扩展：时间线图 + 目标技能路线规划 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  if (!G) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var C = window.CALC || {};
  function skillName(id) { var s = G.skills && G.skills[id]; return s ? s.short : (id || ''); }
  function skillIcon(id, size) {
    var s = G.skills && G.skills[id];
    if (!s || !s.file) return '?';
    return '<img class="skico" src="assets/skills/' + encodeURIComponent(s.file) + '" title="' + esc(s.name) + '" style="width:' + (size || 20) + 'px;height:' + (size || 20) + 'px">';
  }
  function hex(n) { return '0x' + (n >>> 0).toString(16); }

  /* ---------- 时间线 ---------- */
  // 每个节点：一次操作后的结果。操作分「升级」和「饮料」两类。
  function childrenOf(seed, brandId, drink) {
    var out = [];
    var r1 = C.nextRoll(seed, brandId, null);
    out.push({ kind: 'level', label: '不喝', seed: r1.seed, skill: r1.skill, drink: null });
    var list = Array.isArray(drink) ? drink.slice(0, 2) : (drink ? [drink] : []);
    list.forEach(function (d) {
      var r2 = C.nextRoll(seed, brandId, d);
      out.push({
        kind: 'drink', label: skillName(d) + '券', seed: r2.seed, skill: r2.skill,
        drink: d, viaDrink: r2.viaDrink
      });
    });
    return out;
  }

  /* 时间线：横向节点塔，每个节点是一颗种子，塔内逐行列出各饮料券会滚出什么。
     点某一行的「展开」会在右侧追加下一层节点（gear seed checker 那种树的简化版）。 */
  var TL_STATE = { path: [] };

  function tlDrinks(st) {
    var list = (st.drinks && st.drinks.length) ? st.drinks.slice(0, 6) : (st.drink ? [st.drink] : []);
    return [null].concat(list);
  }

  function tlRoll(seed, brandId, drink) {
    return C.nextRoll(seed, brandId, drink);
  }

  /* 时间线：种子是一条线性序列 s0 → s1 → s2 …
     不喝饮料：走一步（s_i → s_i+1）
     喝饮料：跳一步（s_i → s_i+2）
     所以所有路线最终都落在同一条序列上，不会分叉成树。 */
  /* 时间线：种子序列是一条直线，14 种饮料券各对应一次「跳过一格」。
     不喝 = 蓝色实线，连到下一个矩形左侧的连接点；
     喝 = 14 条红色细线，从矩形内部出发、被矩形遮挡，收束到再下一个矩形的连接点。 */
  function renderTimeline(container, st) {
    if (!st || st.seed == null || !st.brandId) {
      container.innerHTML = '<div class="hint">先填种子和装备。</div>';
      return;
    }
    var drinks = (C.G && C.G.wheel) ? C.G.wheel.slice() : [];
    /* 展示的步数跟随「技能槽数量」设置 */
    var N = Math.max(1, Math.min(20, Number(st.slots) || 10));
    var seeds = [st.seed >>> 0];
    for (var i = 1; i <= N + 2; i++) seeds.push(C.advance(seeds[i - 1]));

    function rollAt(seed, drink) {
      return C.nextRoll(seed, st.brandId, drink);
    }

    var nodeW = 208, gapX = 74, headH = 30, rowH = 22;
    var rows = 1 + drinks.length;
    var colH = headH + rows * rowH + 10;
    var top = 22;
    var W = 40 + (N + 1) * (nodeW + gapX);
    var H = top * 2 + colH;

    function nodeX(k) { return 40 + k * (nodeW + gapX); }
    function connY() { return top + headH / 2; }              // 连接点 = 标题行中线
    function noDrinkY() { return top + headH + rowH / 2; }
    function drinkY(j) { return top + headH + (j + 1) * rowH + rowH / 2; }

    var lines = '', boxes = '';

    // 先画线（会被后面的矩形盖住）
    for (var k = 0; k <= N; k++) {
      var x1 = nodeX(k);
      // 不喝：连到下一个矩形的连接点
      if (k + 1 <= N) {
        var cx = nodeX(k + 1);
        lines += '<path d="M' + (x1 + nodeW) + ' ' + noDrinkY() +
          ' C' + (x1 + nodeW + 34) + ' ' + noDrinkY() + ' ' + (cx - 34) + ' ' + connY() + ' ' + cx + ' ' + connY() +
          '" fill="none" stroke="#6f9bff" stroke-width="1.8"/>';
      }
      // 喝：每行的目标节点由命中结果决定 —— 命中走 1 步，未命中走 2 步
      for (var j = 0; j < drinks.length; j++) {
        var rj = rollAt(seeds[k], drinks[j]);
        var step = rj.viaDrink ? 1 : 2;
        var tgt = k + step;
        if (tgt > N) continue;
        var sy = drinkY(j);
        var tx = nodeX(tgt);
        lines += '<path d="M' + (x1 + 26) + ' ' + sy +
          ' C' + (x1 + nodeW + 90 * step) + ' ' + sy + ' ' + (tx - 60) + ' ' + connY() + ' ' + tx + ' ' + connY() +
          '" fill="none" stroke="#e06767" stroke-width="' + (rj.viaDrink ? 1.4 : 0.85) +
          '" opacity="' + (rj.viaDrink ? 0.75 : 0.4) + '"/>';
      }
    }

    // 再画矩形（不透明，遮住穿过的线）
    for (var m = 0; m <= N; m++) {
      var x = nodeX(m);
      boxes += '<rect x="' + x + '" y="' + top + '" width="' + nodeW + '" height="' + colH +
        '" rx="10" fill="var(--panel)" stroke="' + (m === 0 ? 'var(--accent)' : 'var(--border)') + '"/>';
      // 连接点
      boxes += '<circle cx="' + x + '" cy="' + connY() + '" r="3.4" fill="' + (m === 0 ? 'var(--accent)' : '#6f9bff') + '"/>';
      boxes += '<text x="' + (x + 12) + '" y="' + (top + 19) + '" fill="var(--muted)" font-size="10.5">' +
        (m === 0 ? '起始 ' : '第 ' + m + ' 步 ') + '0x' + (seeds[m] >>> 0).toString(16) + '</text>';

      // 不喝
      var noD = rollAt(seeds[m], null);
      var y0 = top + headH;
      boxes += '<rect x="' + (x + 8) + '" y="' + (y0 + 1) + '" width="' + (nodeW - 16) + '" height="' + (rowH - 3) +
        '" rx="5" fill="rgba(111,155,255,.12)"/>';
      boxes += '<text x="' + (x + 14) + '" y="' + (y0 + 15) + '" fill="var(--muted)" font-size="10">不喝</text>';
      boxes += '<image x="' + (x + 50) + '" y="' + (y0 + 3) + '" width="13" height="13" href="./assets/skill-icons/' +
        encodeURIComponent(noD.skill || 'Unknown') + '.png"/>';
      boxes += '<text x="' + (x + 67) + '" y="' + (y0 + 15) + '" fill="var(--text)" font-size="10.5">' +
        esc(skillShort(noD.skill)) + '</text>';

      // 14 种饮料
      drinks.forEach(function (dr, j) {
        var y = top + headH + (j + 1) * rowH;
        var g = rollAt(seeds[m], dr);
        boxes += '<rect x="' + (x + 8) + '" y="' + (y + 1) + '" width="' + (nodeW - 16) + '" height="' + (rowH - 3) +
          '" rx="5" fill="rgba(224,103,103,.10)"/>';
        boxes += '<image x="' + (x + 13) + '" y="' + (y + 3) + '" width="14" height="14" href="' +
          BASE_SHIM() + 'skill-icons/' + encodeURIComponent(dr) + '.png"/>';
        boxes += '<text x="' + (x + 32) + '" y="' + (y + 15) + '" fill="var(--muted)" font-size="10">' +
          esc(skillShort(dr)) + '券</text>';
        boxes += '<image x="' + (x + 96) + '" y="' + (y + 3) + '" width="13" height="13" href="./assets/skill-icons/' +
          encodeURIComponent(g.skill || 'Unknown') + '.png"/>';
        boxes += '<text x="' + (x + 113) + '" y="' + (y + 15) + '" fill="' + (g.viaDrink ? '#e06767' : 'var(--text)') +
          '" font-size="10.5">' + esc(skillShort(g.skill)) + '</text>';
      });
    }

    container.innerHTML =
      
      '<div class="tl-scroll"><svg viewBox="0 0 ' + W + ' ' + H + '" class="tl-svg" style="width:' + W + 'px;height:' + H + 'px">' +
      lines + boxes + '</svg></div>';
  }

  function BASE_SHIM() { return './assets/'; }

  function skillShort(id) {
    if (!id) return '—';
    var s = (window.GAME_DATA && GAME_DATA.skills && GAME_DATA.skills[id]) || null;
    return s ? (s.short || s.name || id) : id;
  }

  function findRoute(st, target, allowChunks, gear) {
    var brandId = st.brandId;
    var drink = st.drink;
    var maxScan = 40;
    var results = [];
    var curSubs = (gear && gear.subs) || [];
    var baseSeed = st.seed >>> 0;
    for (var start = 0; start <= maxScan; start++) {
      /* 「更新 start 次」= 不喝推进 start 步，之后才连续执行操作 */
      if (start > 0) baseSeed = C.advance(baseSeed);
      var seq = C.rollSequence(baseSeed, brandId, drink, target.length);
      var ok = true, hits = 0, chunks = 0;
      var steps = [];
      for (var i = 0; i < target.length; i++) {
        if (!target[i]) continue;
        var got = seq[i];
        if (got.skill === target[i]) {
          hits++;
          steps.push({ t: got.viaDrink ? 'drink' : 'no_drink', skill: got.skill, viaDrink: got.viaDrink });
        } else if (allowChunks) {
          chunks++;
          var cur = curSubs[start + i] || null;
          steps.push({ t: cur ? 'chunk_replace' : 'chunk', skill: target[i], replace: cur });
        } else {
          ok = false; break;
        }
      }
      if (!ok) continue;
      if (!allowChunks && hits !== target.filter(Boolean).length) continue;
      if (allowChunks && hits < 1) continue;
      results.push({
        advance: start,
        seedAfter: baseSeed,
        steps: steps,
        chunks: chunks,
        hits: hits
      });
      if (results.length >= 8) break;
    }
    return results;
  }

  function renderPlanner(container, st) {
    if (!st || st.seed == null || !st.brandId) {
      container.innerHTML = '<div class="hint">先在「显示所有结果」里填好种子和装备。</div>';
      return;
    }
    if (!plannerState) plannerState = { subs: [null, null, null] };
    function circ(i) {
      var v = plannerState.subs[i];
      var key = (v && G.skills[v]) ? v : 'Unknown';
      return '<button class="ba-cell" data-plc="' + i + '" title="' + esc(v ? skillName(v) : '不限') + '">' +
        '<img src="assets/skill-icons/' + encodeURIComponent(key) + '.png"></button>';
    }
    container.innerHTML =
      '<div class="frow" style="margin-bottom:10px">' +
      '<label>目标技能组合</label>' +
      '<div class="filt-circles">' + circ(0) + circ(1) + circ(2) + '</div>' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px">' +
      '<span class="sw"><input type="checkbox" id="plChunks"' + (plannerChunks ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>允许使用碎片</label>' +
      '<button class="primary" id="plGo">查询结果</button>' +
      '</div><div id="plOut"></div>';
    $$('[data-plc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.dataset.plc;
        if (window.CALC && CALC.pickSkill) {
          CALC.pickSkill(G.wheel.slice(), plannerState.subs[i], function (v) {
            plannerState.subs[i] = v;
            renderPlanner(container, st);
          });
        }
      });
    });
    var pc = $('#plChunks');
    if (pc) pc.addEventListener('change', function () { plannerChunks = pc.checked; });
    $('#plGo').addEventListener('click', function () {
      var target = plannerState.subs.slice();
      if (!target.filter(Boolean).length) {
        $('#plOut').innerHTML = '<div class="hint">至少选一个目标技能。</div>';
        return;
      }
      var gear = null;
      if (window.GEAR_DATA) {
        var db0 = window.GEAR_DATA.load();
        gear = db0.gear[st.gearKey];
      }
      var routes = findRoute(st, target, plannerChunks, gear);
      if (!routes.length) {
        $('#plOut').innerHTML = '<div class="hint">40 步内没有匹配的路线。可以放宽目标或换个起点种子。</div>';
        return;
      }
      $('#plOut').innerHTML = '<div class="calc-note">可用路线（共 ' + routes.length + ' 条）：</div>' +
        routes.map(function (r, i) {
          var n = 1;
          var lines = [];
          if (r.advance > 0) {
            lines.push(n + '. 更新 ' + r.advance + ' 次种子，从 <span class="mono">' + hex(r.seedAfter) +
              '</span> 开始（确保此时没有附加技能）');
          } else {
            lines.push(n + '. 从当前种子 <span class="mono">' + hex(r.seedAfter) +
              '</span> 直接开始（确保此时没有附加技能）');
          }
          n++;
          r.steps.forEach(function (s) {
            var text;
            if (s.t === 'chunk') {
              text = '使用' + skillIcon(s.skill, 18) + '碎片 获得' + skillIcon(s.skill, 18) + '技能';
            } else if (s.t === 'chunk_replace') {
              text = '使用' + skillIcon(s.skill, 18) + '碎片 替代' + skillIcon(s.replace, 18) + '技能';
            } else if (s.t === 'drink' || s.viaDrink) {
              text = '使用' + skillIcon(st.drink || '', 18) + '饮料券 获得' + skillIcon(s.skill, 18) + '技能';
            } else {
              text = '不使用饮料券 获得' + skillIcon(s.skill, 18) + '技能';
            }
            lines.push(n + '. ' + text);
            n++;
          });
          var body = lines.map(function (t) { return '<div class="calc-note">' + t + '</div>'; }).join('');
          return '<div class="route">' +
            '<div class="calc-note" style="margin-bottom:6px"><b>路线 ' + (i + 1) + '</b>' +
            (r.chunks ? ' <span class="calc-rate">碎片</span>' : '') + '</div>' +
            body +
            '<div style="margin-top:8px"><button class="primary" data-route="' + i + '">编辑并加入待完成</button></div></div>';
        }).join('');
      $$('#plOut button[data-route]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.GEAR_DATA) { alert('装备库未加载'); return; }
          var db = window.GEAR_DATA.load();
          var g = db.gear[st.gearKey];
          if (!g) { alert('找不到装备'); return; }
          var route = routes[+b.dataset.route];
          CALC.showAddTodo({
            gear: g, advance: route.advance, drink: st.drink, mainOnly: false,
            targetSubs: target.filter(Boolean),
            steps: route.steps.map(function (s) {
              return { t: s.t, skill: s.skill, replace: s.replace || null };
            })
          });
        });
      });
    });
  }

  var plannerState = null;
  var plannerChunks = true;
  window.SEED_TIMELINE = { render: renderTimeline };
  window.SEED_PLANNER = { render: renderPlanner };
})();
