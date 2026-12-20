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
    return '<img class="skico" src="' + assetUrl('skill', id + '.png') + '" title="' + esc(s.name) + '" style="width:' + (size || 20) + 'px;height:' + (size || 20) + 'px">';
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

  /* 不喝或饮料命中时推进一格，饮料未命中时推进两格。 */
  function renderTimeline(container, st) {
    if (!st || st.seed == null || !st.brandId) {
      container.innerHTML = '<div class="hint">先填种子和装备。</div>';
      return;
    }
    var drinks = (C.G && C.G.wheel) ? C.G.wheel.slice() : [];
    // 保持连线从左到右表示真实抽取方向，反向查看时将靠近当前的节点放在右端。
    var seeds = C.seedWindow(st);
    if (st.reverse) {
      seeds.reverse();
    } else if (drinks.length) {
      // 命中判定只取决于种子。补齐连续喝饮料抽取指定次数所需的节点。
      const rolls = C.rollSequence(seeds[0],st.brandId,drinks[0],st.slots);
      const last = rolls[rolls.length-1].offset;
      while (seeds.length <= last) seeds.push(C.advance(seeds[seeds.length-1]));
    }
    const N = seeds.length-1;
    const anchor = st.reverse ? N : 0;
    const positionAt = i => st.reverse ? i-N-st.start : i+st.start;

    function rollAt(seed, drink) {
      return C.nextRoll(seed, st.brandId, drink);
    }

    var nodeW = 240, gapX = 74, headH = 30, rowH = 22;
    var rows = 1 + drinks.length;
    var colH = headH + rows * rowH + 10;
    var top = 22;
    var W = 40 + (N + 1) * (nodeW + gapX);
    var H = top * 2 + colH;

    function nodeX(k) { return 40 + k * (nodeW + gapX); }
    function connY() { return top + headH / 2; }              // 连接点 = 标题行中线
    function noDrinkY() { return top + headH + rowH / 2; }
    function drinkY(j) { return top + headH + (j + 1) * rowH + rowH / 2; }
    function destination(x,y,position) {
      return '<text x="'+(x+nodeW-14)+'" y="'+(y+15)+'" text-anchor="end" fill="var(--muted)" font-size="10.5">→ '+
        C.seedPosition(position)+'</text>';
    }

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
        var step = rj.steps;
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
        '" rx="10" fill="var(--panel)" stroke="' + (m === anchor ? 'var(--accent)' : 'var(--border)') + '"/>';
      // 连接点
      boxes += '<circle cx="' + x + '" cy="' + connY() + '" r="3.4" fill="' + (m === anchor ? 'var(--accent)' : '#6f9bff') + '"/>';
      const position = positionAt(m);
      const current = window.I18N?.lang==='en' ? 'Current seed' : '当前种子';
      boxes += '<text data-position="'+position+'" x="' + (x + 12) + '" y="' + (top + 19) + '" fill="var(--muted)" font-size="10.5">' +
        C.seedPosition(position) + (position === 0 ? ' · '+current : '') + ' · 0x' + (seeds[m] >>> 0).toString(16) + '</text>';

      // 不喝
      var noD = rollAt(seeds[m], null);
      var y0 = top + headH;
      boxes += '<rect x="' + (x + 8) + '" y="' + (y0 + 1) + '" width="' + (nodeW - 16) + '" height="' + (rowH - 3) +
        '" rx="5" fill="rgba(111,155,255,.12)"/>';
      boxes += '<text x="' + (x + 14) + '" y="' + (y0 + 15) + '" fill="var(--muted)" font-size="10">不喝</text>';
      boxes += '<image x="' + (x + 50) + '" y="' + (y0 + 3) + '" width="13" height="13" href="' + assetUrl('skill', (noD.skill || 'Unknown') + '.png') + '"/>';
      boxes += '<text x="' + (x + 67) + '" y="' + (y0 + 15) + '" fill="var(--text)" font-size="10.5">' +
        esc(skillShort(noD.skill)) + '</text>';
      boxes += destination(x,y0,position+noD.steps);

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
        boxes += '<image x="' + (x + 96) + '" y="' + (y + 3) + '" width="13" height="13" href="' + assetUrl('skill', (g.skill || 'Unknown') + '.png') + '"/>';
        boxes += '<text x="' + (x + 113) + '" y="' + (y + 15) + '" fill="' + (g.viaDrink ? '#e06767' : 'var(--text)') +
          '" font-size="10.5">' + esc(skillShort(g.skill)) + '</text>';
        boxes += destination(x,y,position+g.steps);
      });
    }

    container.innerHTML = (st.reverse ? '<div class="calc-note">'+(window.I18N?.lang==='en'
      ? 'Earlier seeds are on the left. Lines show possible rolls, not recorded actions.'
      : '左侧为更早的种子，向左滚动查看。连线表示从左往右可能的抽取结果，实际操作请查种子变更记录。')+'</div>' : '')+
      '<div class="tl-scroll"><svg viewBox="0 0 ' + W + ' ' + H + '" class="tl-svg" style="width:' + W + 'px;height:' + H + 'px">' +
      lines + boxes + '</svg></div>';
    if (st.reverse) {
      const scroll = container.querySelector('.tl-scroll');
      scroll.scrollLeft = scroll.scrollWidth;
    }
  }

  function BASE_SHIM() { return './assets/'; }

  function skillShort(id) {
    if (!id) return '—';
    var s = (window.GAME_DATA && GAME_DATA.skills && GAME_DATA.skills[id]) || null;
    return s ? (s.short || s.name || id) : id;
  }

  /* 与「最优装备筛选」完全一致的评分：代价 = 起始推进 + 抽取次数 + 碎片惩罚。
     逐槽可选饮料券，每步可以换不同的券。返回若干条候选供挑选。 */
  function findRoute(st, target, allowChunks, gear, fixedOrder) {
    /* 空位（问号）不参与计算：只按已选定的技能个数算路径 */
    target = (target || []).filter(function (x) { return x && x !== 'Unknown'; });
    if (!target.length) return [];
    var brandId = st.brandId;
    var opts = [null].concat(st.drinks && st.drinks.length ? st.drinks : []);
    var need = target.length;
    var maxScan = 40;
    /* 每个目标技能需要几个（1.3 是同一个技能三次） */
    var needCount = {};
    target.forEach(function (x) { if (x) needCount[x] = (needCount[x] || 0) + 1; });
    var found = [];
    var seen = {};
    var pen = (typeof window.chunkPenalty === 'function') ? window.chunkPenalty() : 5;
    /* 碎片消耗随装备上已有该技能的个数递增：没有 10 个，已有 1 个要 20 个 */
    var baseCount = {};
    ((gear && gear.subs) || []).forEach(function (k) {
      if (k) baseCount[k] = (baseCount[k] || 0) + 1;
    });

    function costOf(advanceN, steps) {
      var cost = advanceN, drinks = 0, chunks = 0;
      var added = {}, kinds = {};
      steps.forEach(function (x) {
        if (x.t === 'draw') {
          cost += 1;
          if (x.drink) { drinks++; kinds[x.drink] = 1; }
        } else {
          var k2 = x.skill;
          var had = (baseCount[k2] || 0) + (added[k2] || 0);
          cost += pen * (had + 1);
          added[k2] = (added[k2] || 0) + 1;
          chunks++;
        }
      });
      return { cost: cost, drinks: drinks, chunks: chunks,
        drinkKinds: Object.keys(kinds).length, drinkCount: kinds };
    }

    function dfs(i, seed, advanceN, baseSeed, steps, hits, matched) {
      if (i >= need) {
        if (!hits) return;
        var sig = advanceN + '|' + steps.filter(function (x) { return x.t === 'draw'; })
          .map(function (x) { return x.drink || '-'; }).join(',');
        if (seen[sig]) return;
        seen[sig] = 1;
        var c = costOf(advanceN, steps);
        found.push({
          advance: advanceN, seedAfter: baseSeed, steps: steps.slice(),
          hits: hits, cost: c.cost, drinks: c.drinks, chunks: c.chunks,
          drinkKinds: c.drinkKinds, drinkCount: c.drinkCount
        });
        return;
      }
      for (var k = 0; k < opts.length; k++) {
        var d = opts[k];
        var r = C.nextRoll(seed, brandId, d);
        var drawn = r.skill;

        var isHit, nextMatched = matched, needSkill = null;
        if (fixedOrder) {
          isHit = (drawn === target[i]);
          if (!isHit) needSkill = target[i];
        } else {
          /* 无序：按数量算，同一技能还缺几个就能命中几次 */
          isHit = !!(drawn && needCount[drawn] && ((matched[drawn] || 0) < needCount[drawn]));
          if (isHit) {
            nextMatched = {};
            for (var mk in matched) nextMatched[mk] = matched[mk];
            nextMatched[drawn] = (nextMatched[drawn] || 0) + 1;
          } else {
            needSkill = target.filter(function (x) {
              return x && ((matched[x] || 0) < (needCount[x] || 0));
            })[0] || target[i];
          }
        }

        var ns = steps.concat([{ t: 'draw', drink: d, skill: drawn }]);
        var nh = hits;
        if (isHit && drawn) {
          nh++;
          if (fixedOrder) nextMatched = matched;
        } else if (allowChunks && needSkill) {
          // 上一步已经抽到了技能，此处替换该槽，不再额外占用一个槽。
          ns.push({ t: 'chunk_replace', skill: needSkill, replace: drawn });
          if (!fixedOrder) {
            nextMatched = {};
            for (var mk2 in matched) nextMatched[mk2] = matched[mk2];
            nextMatched[needSkill] = (nextMatched[needSkill] || 0) + 1;
          }
        } else {
          continue;
        }
        dfs(i + 1, r.seed, advanceN, baseSeed, ns, nh, nextMatched);
      }
    }

    var seed0 = st.seed >>> 0;
    for (var adv = 0; adv <= maxScan; adv++) {
      var base = seed0;
      for (var t = 0; t < adv; t++) base = C.advance(base);
      dfs(0, base, adv, base, [], 0, {});
      /* 与「最优装备筛选」相同的剪枝：当前最优代价已等于理论下界（advance + 槽位数）就停 */
      if (found.length) {
        var minCost = found.reduce(function (m, x) { return Math.min(m, x.cost); }, Infinity);
        if (minCost <= adv + need) break;
      }
    }
    /* 与「最优装备筛选」同一套排序：
       代价 → 更新种子次数 → 使用的饮料种类 → 饮料券张数 → 碎片次数 */
    found.sort(function (a, b) {
      if (a.cost !== b.cost) return a.cost - b.cost;
      if ((a.advance || 0) !== (b.advance || 0)) return (a.advance || 0) - (b.advance || 0);
      if ((a.drinkKinds || 0) !== (b.drinkKinds || 0)) return (a.drinkKinds || 0) - (b.drinkKinds || 0);
      if ((a.drinks || 0) !== (b.drinks || 0)) return (a.drinks || 0) - (b.drinks || 0);
      if ((a.chunks || 0) !== (b.chunks || 0)) return (a.chunks || 0) - (b.chunks || 0);
      return 0;
    });
    /* 多样性：按代价分组，每组最多 2 条 */
    var out = [], per = {};
    for (var q = 0; q < found.length && out.length < 8; q++) {
      var key = found[q].cost + '|' + (found[q].advance || 0);
      per[key] = (per[key] || 0) + 1;
      if (per[key] > 2) continue;
      out.push(found[q]);
    }
    return out;
  }

  function renderPlanner(container, st) {
    if (!st || st.seed == null || !st.brandId) {
      container.innerHTML = '<div class="hint">先在「显示所有结果」里填好种子和装备。</div>';
      return;
    }
    if (!plannerState) plannerState = { subs: [null, null, null], chunks: true, fixedOrder: false };
    function circ(i) {
      var v = plannerState.subs[i];
      var key = (v && G.skills[v] && v !== 'Unknown') ? v : 'Unknown';
      return '<button class="ba-cell" data-plc="' + i + '" title="' + esc(v ? skillName(v) : '不限') + '">' +
        '<img src="' + assetUrl('skill', key + '.png') + '"></button>';
    }
    container.innerHTML =
      '<div class="frow" style="margin-bottom:10px">' +
      '<label>目标技能组合</label>' +
      '<div class="filt-circles">' + circ(0) + circ(1) + circ(2) + '</div>' +
      '<button class="primary" id="plGo">查询结果</button>' +
      '</div>' +
      '<div class="frow" style="margin-bottom:10px">' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px">' +
      '<span class="sw"><input type="checkbox" id="plChunks"' + (plannerChunks ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>允许使用碎片</label>' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px">' +
      '<span class="sw"><input type="checkbox" id="plFixed"' + (plannerState.fixedOrder ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>固定技能顺序</label>' +
      '</div><div id="plOut"></div>';
    $$('[data-plc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var startAt = +b.dataset.plc;
        var anchor = b.closest('.frow') || b.parentNode;
        var writeAt = startAt;
        window.inlineSkillBar(anchor, [{ ids: ['Unknown'].concat(SUB_POOL) }], function (v) {
          if (writeAt > 2) return;
          plannerState.subs[writeAt] = v || null;
          $('#plOut').innerHTML = '';
          /* 只刷新圆圈图标，不重建整块，否则展开的技能条会被冲掉 */
          $$('[data-plc]').forEach(function (btn) {
            var i2 = +btn.dataset.plc;
            var val = plannerState.subs[i2];
            var key = (val && G.skills[val] && val !== 'Unknown') ? val : 'Unknown';
            var im = btn.querySelector('img');
            if (im) im.src = assetUrl('skill', key + '.png');
            btn.title = val ? skillName(val) : '不限';
          });
          writeAt++;
          if (writeAt > 2) {
            var bar = document.querySelector('.inline-skillbar');
            if (bar) bar.remove();
          }
        });
      });
    });
    var pc = $('#plChunks');
    if (pc) pc.addEventListener('change', function () { plannerChunks = pc.checked; $('#plOut').innerHTML = ''; });
    var pf = $('#plFixed');
    if (pf) pf.addEventListener('change', function () {
      plannerState.fixedOrder = pf.checked;
      $('#plOut').innerHTML = '';
    });
    $('#plGo').addEventListener('click', function () {
      var target = plannerState.subs.map(function (x) { return x === 'Unknown' ? null : x; })
        .filter(function (x) { return x; });
      if (!target.length) {
        $('#plOut').innerHTML = '<div class="hint">至少选一个目标技能。</div>';
        return;
      }
      var gear = null;
      if (window.GEAR_DATA) {
        var db0 = window.GEAR_DATA.load();
        gear = db0.gear[st.gearKey];
      }
      var routes = findRoute(st, target, plannerChunks, gear, plannerState ? plannerState.fixedOrder : false);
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
              text = '使用' + skillIcon(s.skill, 18) + '碎片替换' + skillIcon(s.replace, 18) + '技能';
            } else if (s.drink) {
              text = '使用' + skillIcon(s.drink, 18) + '饮料券 获得' + skillIcon(s.skill, 18) + '技能';
            } else {
              text = '不使用饮料券 获得' + skillIcon(s.skill, 18) + '技能';
            }
            lines.push(n + '. ' + text);
            n++;
          });
          var body = lines.map(function (t) { return '<div class="calc-note">' + t + '</div>'; }).join('');
          return '<div class="route">' +
            '<div class="calc-note" style="margin-bottom:6px"><b>路线 ' + (i + 1) + '</b>' +
            ' <span class="hint">' + (window.I18N && I18N.lang !== 'zh'
              ? ('cost ' + r.cost + ' · ' + r.chunks + ' chunks')
              : ('代价 ' + r.cost + ' · 碎片 ' + r.chunks)) + '</span>' +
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
            gear: { ...g, seed: st.seed }, advance: route.advance, drink: route.drink || null, mainOnly: false,
            targetSubs: target.filter(Boolean),
            steps: route.steps.map(function (s) {
              return { t: s.t, skill: s.skill, replace: s.replace || null, drink: s.drink || null };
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
