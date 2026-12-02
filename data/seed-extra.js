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

  function renderTimeline(container, st) {
    if (!st || st.seed == null || !st.brandId) {
      container.innerHTML = '<div class="hint">先填种子和装备。</div>';
      return;
    }
    var depth = 2;
    var levels = [[{ seed: st.seed, skill: null, label: '起始' }]];
    for (var d = 0; d < depth; d++) {
      var prev = levels[levels.length - 1];
      var next = [];
      prev.forEach(function (node) {
        childrenOf(node.seed, st.brandId, st.drinks || st.drink).forEach(function (c) {
          next.push(c);
        });
      });
      levels.push(next);
    }

    var colW = 230, rowH = 46, padX = 24, padY = 20;
    var maxRows = Math.max.apply(null, levels.map(function (l) { return l.length; }));
    var W = padX * 2 + colW * levels.length;
    var H = padY * 2 + maxRows * rowH;

    function nodeXY(ci, ri, total) {
      var x = padX + ci * colW;
      var y = padY + (H - padY * 2) / 2 - (total * rowH) / 2 + ri * rowH + rowH / 2;
      return { x: x, y: y };
    }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="timeline-svg">';
    // 先算坐标
    var pos = levels.map(function (l, ci) { return l.map(function (n, ri) { return nodeXY(ci, ri, l.length); }); });
    // 连线
    for (var ci = 0; ci < levels.length - 1; ci++) {
      levels[ci].forEach(function (node, ri) {
        var a = pos[ci][ri];
        // 该节点的孩子区间：上一层每个节点扩展出 k 个
        var k = childrenOf(node.seed, st.brandId, st.drinks || st.drink).length;
        for (var j = 0; j < k; j++) {
          var idx = ri * k + j;
          if (!pos[ci + 1][idx]) continue;
          var b = pos[ci + 1][idx];
          var cls = levels[ci + 1][idx].kind === 'drink' ? 'edge drink' : 'edge';
          var mx = (a.x + 130 + b.x) / 2;
          svg += '<path class="' + cls + '" d="M' + (a.x + 128) + ',' + a.y +
            ' C' + mx + ',' + a.y + ' ' + mx + ',' + b.y + ' ' + b.x + ',' + b.y + '"/>';
        }
      });
    }
    // 节点
    levels.forEach(function (l, ci) {
      l.forEach(function (n, ri) {
        var p = pos[ci][ri];
        var label = n.label;
        if (n.kind === 'level') label = '升级';
        if (n.kind === 'drink') label = n.viaDrink ? '饮料命中' : '饮料未中';
        svg += '<g class="tnode' + (n.kind === 'drink' ? ' drink' : '') + '">' +
          '<rect x="' + p.x + '" y="' + (p.y - 13) + '" width="128" height="26" rx="6"/>' +
          '<text x="' + (p.x + 8) + '" y="' + (p.y + 4) + '">' + esc(hex(n.seed)) + '</text>' +
          (n.skill ? '<foreignObject x="' + (p.x + 76) + '" y="' + (p.y - 11) + '" width="22" height="22">' +
            '<div xmlns="http://www.w3.org/1999/xhtml">' + skillIcon(n.skill, 20) + '</div></foreignObject>' : '') +
          '<text class="tlabel" x="' + (p.x + 4) + '" y="' + (p.y - 17) + '">' + esc(label) + '</text>' +
          '</g>';
      });
    });
    svg += '</svg>';

    container.innerHTML = '<div class="calc-note">时间线：每个节点是一次操作后的种子。蓝线 = 升级，红线 = 用饮料券。</div>' + svg +
      '<div class="calc-note">展开 ' + depth + ' 层；选了饮料券时每个节点会分叉成「升级」和「饮料」两条路。</div>';
  }

  /* ---------- 路线规划 ---------- */
  function findRoute(st, target, allowChunks, gear) {
    var brandId = st.brandId;
    var drink = st.drink;
    var maxScan = 40;
    var results = [];
    var curSubs = (gear && gear.subs) || [];
    for (var start = 0; start <= maxScan; start++) {
      var seq = C.rollSequence(st.seed, brandId, drink, start + target.length);
      var ok = true, hits = 0, chunks = 0;
      var steps = [];
      for (var i = 0; i < target.length; i++) {
        if (!target[i]) continue;
        var got = seq[start + i];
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
        seedAfter: seq[start - 1] ? seq[start - 1].seed : st.seed,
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
          var steps = r.steps.map(function (s, j) {
            var action = s.t === 'chunk' ? '碎片获得'
              : s.t === 'chunk_replace' ? ('碎片替代 ' + skillName(s.replace))
              : (s.viaDrink ? '升级获得（饮料命中）' : '升级获得');
            return '<div class="calc-note">' + (j + 2) + '. ' + action + ' ' +
              skillIcon(s.skill, 20) + ' ' + esc(skillName(s.skill)) + '</div>';
          }).join('');
          return '<div class="route">' +
            '<div class="calc-note"><b>路线 ' + (i + 1) + '</b>：' +
            (r.advance === 0 ? '从当前种子直接开始' :
              '更新 ' + r.advance + ' 次种子后从种子 <span class="mono">' + hex(r.seedAfter) + '</span> 开始') +
            (r.chunks ? '（碎片 ' + r.chunks + ' 个）' : '') +
            '。请确保装备此时没有附加技能。</div>' +
            '<div class="calc-note">1. 当前种子 <span class="mono">' + hex(r.seedAfter) + '</span>，起始槽位 ' + r.advance + '</div>' +
            steps +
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
  var plannerChunks = false;
  window.SEED_TIMELINE = { render: renderTimeline };
  window.SEED_PLANNER = { render: renderPlanner };
})();
