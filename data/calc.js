/* 配装分析 / 对物伤害 / 对枪对比 / 种子预测
 * 依赖：index.html 内的全局 SK、SKILLS、img，以及 data/game_data.js 的 GAME_DATA
 * 数据来源：Splatoon 3 12.0 解包（见 data/source），生成脚本 scripts/build_game_data.py
 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  if (!G) { console.warn('GAME_DATA 未加载'); return; }

  var VIEWS = ['calc-seed', 'calc-build', 'calc-object'];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function skillIcon(id, size) {
    var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
    var en = (window.I18N && I18N.lang !== 'zh');
    var title = key === 'Unknown'
      ? (en ? 'Not set' : '未选择')
      : ((window.I18N && I18N.skill(key)) || (G.skills[key] ? G.skills[key].name : key));
    return '<img class="skico" src="' + assetUrl('skill', key + '.png') + '" title="' + esc(title) + '" style="width:' + (size || 22) + 'px;height:' + (size || 22) + 'px">';
  }
  var TYPE_ICON = {
    Shooter: 0, Blaster: 1, Roller: 2, Brush: 3, Charger: 4,
    Slosher: 5, Spinner: 6, Maneuver: 7, Shelter: 8, Stringer: 9, Saber: 10
  };
  function wicon(file, size, title) {
    if (!file) return '';
    return '<img class="wico" src="' + (file.indexOf('Wsp_') === 0 ? assetUrl('weapon', file) : assetUrl('subspe', file)) + '" title="' + esc(title || '') +
      '" onerror="this.style.visibility=\'hidden\'" style="width:' + (size || 34) + 'px;height:' + (size || 34) + 'px">';
  }
  function mainWeaponIcon(w, size) {
    if (!w) return '';
    return '<img class="wico" src="' + assetUrl('weapon_flat', 'Path_Wst_' + w.row + '.png') +
      '" title="' + esc(weaponDisplayName(w)) + '" onerror="this.style.visibility=\'hidden\'" style="width:' + (size || 34) + 'px;height:' + (size || 34) + 'px">';
  }
  function subWeaponIcon(w, size) { return w && w.sub && w.sub.key ? wicon('Wsb_' + w.sub.key + '00.png', size, subDisplayName(w)) : ''; }
  function specialWeaponIcon(w, size) { return w && w.special && w.special.key ? wicon('Wsp_' + w.special.key + '00.png', size, specialDisplayName(w)) : ''; }
  function typeIcon(cat, size) {
    var idx = TYPE_ICON[cat];
    if (idx == null) return '';
    var n = idx < 10 ? '0' + idx : String(idx);
    return '<img class="wico" src="' + assetUrl('weapon_type', 'IconTypeWpn_' + n + '.png') + '" title="' + esc(cat) + '" style="width:' + (size || 26) + 'px;height:' + (size || 26) + 'px">';
  }

  function skillFullName(id) {
    if (window.I18N && window.I18N.skill) {
      var en = window.I18N.skill(id);
      if (en) return en;
    }
    var sk = G.skills[id];
    return sk ? (sk.name || sk.short || id) : id;
  }

  function weaponDisplayName(w) {
    if (window.I18N && I18N.lang !== 'zh' && w) {
      var en = I18N.weapon(w.row);
      if (en) return en;
    }
    return w ? w.name : '';
  }

  function subDisplayName(w) {
    if (window.I18N && I18N.lang !== 'zh' && w && w.sub) {
      var en = I18N.subWeapon(w.sub.key);
      if (en) return en;
    }
    return (w && w.sub) ? w.sub.name : '';
  }

  function specialDisplayName(w) {
    if (window.I18N && I18N.lang !== 'zh' && w && w.special) {
      var en = I18N.specialWeapon(w.special.key);
      if (en) return en;
    }
    return (w && w.special) ? w.special.name : '';
  }

  function gearDisplayName(name) {
    return (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(name) : name;
  }

  function brandDisplayName(id, fallback) {
    if (window.I18N && I18N.lang !== 'zh') return I18N.nBrand(id, fallback);
    return fallback;
  }

  function skillName(id) {
    var s = G.skills && G.skills[id];
    return s ? s.short : (id || '');
  }

  /* ================= 通用：参数树查找 ================= */
  function deepFind(node, key) {
    if (!node || typeof node !== 'object') return null;
    if (Object.prototype.hasOwnProperty.call(node, key)) return node;
    for (var k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      var r = deepFind(node[k], key);
      if (r) return r;
    }
    return null;
  }
  // 递归收集同名数值键的所有取值（不同武器类型的伤害字段名不同）
  function collectNums(node, key, out) {
    out = out || [];
    if (!node || typeof node !== 'object') return out;
    for (var k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      var v = node[k];
      if (k === key && typeof v === 'number') out.push(v);
      else if (v && typeof v === 'object') collectNums(v, key, out);
    }
    return out;
  }
  function maxOf(arr) { return arr && arr.length ? Math.max.apply(null, arr) : null; }
  function firstNum() {
    for (var i = 0; i < arguments.length; i++) if (arguments[i] != null && !isNaN(arguments[i])) return arguments[i];
    return null;
  }
  function weaponCtx(w) {
    var p = w && w.paramKey ? G.weaponParams[w.paramKey] : null;
    if (!p) return {};
    var dmgWrap = deepFind(p, 'DamageParam');
    var dmg = (dmgWrap && dmgWrap.DamageParam) || {};
    var wp = deepFind(p, 'InkConsume') || {};
    var mv = deepFind(p, 'SpawnSpeed') || {};
    var body = deepFind(p, 'BodyParam') || {};
    // 不同武器类型伤害字段名不同，按优先级取最大值
    var maxRaw = firstNum(
      maxOf(collectNums(p, 'ValueMax')),
      maxOf(collectNums(p, 'DamageMaxValue')),
      maxOf(collectNums(p, 'ValueFullCharge')),
      maxOf(collectNums(p, 'DamageValue')),
      maxOf(collectNums(p, 'HitDamage')),
      maxOf(collectNums(p, 'DirectHitDamageMax')),
      body.Damage
    );
    var minRaw = firstNum(
      maxOf(collectNums(p, 'ValueMin')),
      maxOf(collectNums(p, 'DamageMinValue')),
      maxOf(collectNums(p, 'ValueMinCharge')),
      maxOf(collectNums(p, 'DirectHitDamageMin')),
      body.Damage
    );
    return {
      w: w,
      params: p,
      damageMax: maxRaw != null ? maxRaw / 10 : null,
      damageMin: minRaw != null ? minRaw / 10 : null,
      reduceStart: dmg.ReduceStartFrame,
      reduceEnd: dmg.ReduceEndFrame,
      inkConsume: wp.InkConsume != null ? wp.InkConsume : (deepFind(p, 'InkConsumeFullCharge') || {}).InkConsumeFullCharge,
      moveSpeed: (deepFind(p, 'MoveSpeed') || {}).MoveSpeed,
      speedType: (deepFind(p, 'WeaponSpeedType') || {}).WeaponSpeedType || 'Normal',
      spawnSpeed: mv.SpawnSpeed,
      straightFrames: mv.GoStraightToBrakeStateFrame,
      straightEndSpeed: mv.GoStraightStateEndMaxSpeed,
      freeGravity: mv.FreeGravity
    };
  }

  /* ================= 通用：AP → 效果值 ================= */
  function apToPct(ap) { return Math.min(3.3 * ap - 0.027 * ap * ap, 100) / 100; }
  function lerpN(p, s) {
    if (Math.abs(s - 0.5) < 0.0005) return p;
    if (p === 0 || p === 1) return p;
    return Math.exp(-1 * ((Math.log(p) * Math.log(s)) / Math.log(2)));
  }
  function effectValue(key, ap, override) {
    var v = override || G.abilityValues[key];
    if (!v) return null;
    var high = v[0], mid = v[1], low = v[2];
    var slope = (mid === low) ? 0 : (mid - low) / (high - low);
    var p = apToPct(ap);
    return low + (high - low) * lerpN(slope, p);
  }
  var AP_MAIN = 10, AP_SUB = 3;

  /* ================= 种子 ================= */
  function advance(x) {
    x = x >>> 0;
    x ^= (x << 13) >>> 0; x >>>= 0;
    x ^= x >>> 17; x >>>= 0;
    x ^= (x << 5) >>> 0; x >>>= 0;
    return x >>> 0;
  }
  function weightOf(brand, skill) {
    if (!brand) return G.weights.normal;
    if (brand.usual === skill) return G.weights.usual;
    if (brand.unusual === skill) return G.weights.unusual;
    return G.weights.normal;
  }
  function wheelTotal(brand, drink) {
    return G.wheel.reduce(function (sum, k) {
      return sum + (k === drink ? 0 : weightOf(brand, k));
    }, 0);
  }
  function pickSkillByRoll(seed, brand, excludeDrink) {
    var total = wheelTotal(brand, excludeDrink);
    var roll = seed % total;
    var acc = 0;
    for (var i = 0; i < G.wheel.length; i++) {
      var k = G.wheel[i];
      if (k === excludeDrink) continue;
      acc += weightOf(brand, k);
      if (roll < acc) return k;
    }
    return null;
  }

  /* 种子推进规则（用 splat3seedchecker 的 wasm get_seed_after_roll 实测确认）：
     不喝饮料：推进 1 步
     喝饮料  ：推进 2 步
     连续两次喝饮料为 4 步、喝+不喝为 3 步，即每喝一次多走一格。
     喝饮料不引入任何随机性：它只是把序列向前多推一格，技能仍然完全由种子决定。 */
  /* 取自 splat3seedchecker 技术细节页的官方伪代码：
       uint32_t get_ability(seed, brand, drink) {
           seed = advance_seed(seed);
           ret = get_branded_ability(seed, brand);
           if (drink != 0xFFFFFFFF) {
               if (seed % 0x64 <= 0x1D) return drink_ability;   // 命中，种子只走了 1 步
               seed = advance_seed(seed);
               ret = get_branded_ability_with_drink(seed % max_brand_num_drink(brand, drink), brand, drink);
           }
           return ret;
       }
     即：命中 → +1 步且技能=券；未命中 → +2 步，从第二格按品牌权重抽且轮盘排除该券。 */
  function nextRoll(seed, brandId, drink) {
    var brand = G.brands[brandId];
    var s1 = advance(seed);
    if (!drink) {
      return { seed: s1, skill: pickSkillByRoll(s1, brand, null), viaDrink: false };
    }
    if (s1 % 100 <= 29) {
      return { seed: s1, skill: drink, viaDrink: true };
    }
    var s2 = advance(s1);
    return { seed: s2, skill: pickSkillByRoll(s2, brand, drink), viaDrink: false };
  }
  function rollSequence(seed, brandId, drink, n) {
    var out = [], s = seed;
    for (var i = 0; i < n; i++) {
      var r = nextRoll(s, brandId, drink);
      out.push({ index: i + 1, seed: r.seed, skill: r.skill, viaDrink: r.viaDrink });
      s = r.seed;
    }
    return out;
  }

  /* ================= 对物伤害 ================= */
  var OBJECTS = [
    { key: 'Wsb_Shield', name: '洒墨墙', nameEn: 'Splash Wall', hp: 500, icon: 'Wsb_Shield00' },
    { key: 'NiceBall_Armor', name: '赞气弹装甲', nameEn: 'Booyah Bomb Armor', hp: 470, icon: 'Wsp_SpNiceBall00' },
    { key: 'ShockSonar', name: '声呐', nameEn: 'Wave Breaker', hp: 480, icon: 'Wsp_SpShockSonar00' },
    { key: 'GreatBarrier_Barrier', name: '大泡泡屏障', nameEn: 'Big Bubbler', hp: 3072, icon: 'Wsp_SpGreatBarrier00', spu: 'field' },
    { key: 'GreatBarrier_WeakPoint', name: '大泡泡弱点', nameEn: 'Big Bubbler Weak Point', hp: 1536, icon: 'Wsp_SpGreatBarrier01', spu: 'device' },
    { key: 'Wsb_Sprinkler', name: '洒墨器', nameEn: 'Sprinkler', hp: 120, icon: 'Wsb_Sprinkler00' },
    { key: 'Wsb_Flag', name: '跳跃信标', nameEn: 'Squid Beakon', hp: 120, icon: 'Wsb_Beacon00' },
    { key: 'Bomb_TorpedoBullet', name: '鱼雷', nameEn: 'Torpedo', hp: 20, icon: 'Wsb_Bomb_Torpedo00' },
    { key: 'Decoy', name: '诱饵', nameEn: 'Super Chump', hp: 60, icon: 'Wsp_SpFirework00' },
    { key: 'BulletPogo', name: '三重龙卷风', nameEn: 'Triple Splashdown', hp: 100, icon: 'Wsp_SpPogo00' },
    { key: 'Chariot', name: '螃蟹坦克', nameEn: 'Crab Tank', hp: 500, icon: 'Wsp_SpChariot00' },
    { key: 'Gachihoko_Barrier', name: '鱼虎屏障', nameEn: 'Rainmaker Shield', hp: 1000, icon: 'Wsp_SpGachihoko00' },
    { key: 'BlowerInhale', name: '吸墨机', nameEn: 'Ink Vac', hp: 1200, icon: 'Wsp_SpBlower00' },
    { key: 'BulletUmbrellaCanopyNormal', name: '遮阳伞伞面', nameEn: 'Splat Brella Canopy', hp: 500, icon: 'Path_Wst_Shelter_Normal_00' },
    { key: 'BulletUmbrellaCanopyNormal_Launched', name: '遮阳伞（发射）', nameEn: 'Splat Brella (launched)', hp: 1000, icon: 'Path_Wst_Shelter_Normal_00' },
    { key: 'BulletUmbrellaCanopyWide', name: '帐篷伞伞面', nameEn: 'Tenta Brella Canopy', hp: 700, icon: 'Path_Wst_Shelter_Wide_00' },
    { key: 'BulletUmbrellaCanopyWide_Launched', name: '帐篷伞（发射）', nameEn: 'Tenta Brella (launched)', hp: 1167, icon: 'Path_Wst_Shelter_Wide_00' },
    { key: 'BulletUmbrellaCanopyCompact', name: '折叠伞伞面', nameEn: 'Undercover Brella Canopy', hp: 200, icon: 'Path_Wst_Shelter_Compact_00' },
    { key: 'BulletShelterCanopyFocus', name: '雨伞伞面', nameEn: 'Recycled Brella Canopy', hp: 150, icon: 'Path_Wst_Shelter_Focus_00' },
    { key: 'BulletShelterCanopyFocus_Launched', name: '雨伞（发射）', nameEn: 'Recycled Brella (launched)', hp: 250, icon: 'Path_Wst_Shelter_Focus_00' }
  ];

  // 大泡泡的 HP 随「提升特殊武器性能」变化，三值来自解包的 MaxFieldHP / MaxHP
  function barrierHp(spuAp) {
    var sp = (G.specialParams && G.specialParams['SpGreatBarrier']) || {};
    var f = deepFind(sp, 'MaxFieldHP');
    var d = deepFind(sp, 'MaxHP');
    var field = f && f.MaxFieldHP ? effectValue('MaxFieldHP', spuAp, [f.MaxFieldHP.High, f.MaxFieldHP.Mid, f.MaxFieldHP.Low]) : null;
    var device = d && d.MaxHP ? effectValue('MaxHP', spuAp, [d.MaxHP.High, d.MaxHP.Mid, d.MaxHP.Low]) : null;
    return {
      field: field != null ? Math.round(field / 10) : 3072,
      device: device != null ? Math.round(device / 10) : 1536
    };
  }

  function senderIcon(file, size) {
    var dir = file.indexOf('Path_') === 0 ? 'weapon-flat' : 'weapon-icons';
    return '<img class="objico" src="assets/' + dir + '/' + encodeURIComponent(file) + '.png" onerror="this.style.visibility=\'hidden\'" style="width:' + (size || 26) + 'px;height:' + (size || 26) + 'px">';
  }

  var _objIdx = null;
  // sendou 的 object-dmg.json 按 splId 索引，优先使用
  function sendouRates(w) {
    if (_objIdx === null) {
      _objIdx = {};
      var src = window.SENDOU_OBJDMG;
      if (src) {
        Object.keys(src).forEach(function (k) {
          var e = src[k];
          (e.mainWeaponIds || []).forEach(function (id) { _objIdx[id] = e.rates || []; });
        });
      }
    }
    return _objIdx[w.id] || null;
  }

  function objectDamage(w, useMin, oeMul, spuAp, subAp) {
    var ctx = weaponCtx(w);
    var rates = (w && G.objectRates[w.damageRow]) || {};
    var sRates = sendouRates(w);
    var sMap = null;
    if (sRates) {
      sMap = {};
      sRates.forEach(function (r) { sMap[r.target] = r.rate; });
    }
    var dmg = useMin ? ctx.damageMin : ctx.damageMax;
    if (dmg == null) return null;
    var bh = barrierHp(spuAp || 0);
    return OBJECTS.map(function (o) {
      var r = sMap ? (sMap[o.key] != null ? sMap[o.key] : 1) : (rates[o.key] != null ? rates[o.key] : 1);
      var hp = o.hp;
      if (o.spu === 'field') hp = bh.field;
      if (o.spu === 'device') hp = bh.device;
      var per = dmg * r * oeMul;
      return {
        obj: o, rate: r, hp: hp,
        dmg: per,
        htd: per > 0 ? Math.ceil(hp / per) : '—'
      };
    });
  }

  function objName(o) {
    if (window.I18N && I18N.lang !== 'zh') return o.nameEn || o.name;
    return o.name;
  }

  function renderObject() {
    var root = $('#calcObjectBody');
    if (!root) return;
    var def = G.weapons.filter(function (x) { return x.row === 'Shooter_Normal_00'; })[0] || G.weapons[0];
    root.innerHTML =
      '<div class="bar col">' +
      '<div class="frow"><label>武器</label>' + wselHtml('coWeapon', def.id) + '</div>' +
      '<div class="frow">' +
      '<div class="grp"><label>伤害类型</label>' +
      '<div class="seg" id="coMode"><button class="on" data-mode="max">' + T('最大值') + '</button><button data-mode="min">' + T('最小值') + '</button></div></div>' +
      '<div class="grp"><label class="switchline"><input type="checkbox" id="coObjectUp"> 装备</label>' +
      '<img class="objico" src="' + assetUrl('skill', 'ObjectEffect_Up.png') + '" style="width:24px;height:24px" title="' + esc(skillFullName('ObjectEffect_Up')) + '"></div>' +
      '<div class="grp"><label>' + T('敌方强化 AP') + '</label><input type="number" id="coEnemyAp" value="0" min="0" max="57" style="width:70px"></div>' +
      '</div></div>' +
      '<div id="coOut" class="calc-out"></div>';
    bindWsel('coWeapon', function () { updateObject(); });
    ['coObjectUp', 'coEnemyAp'].forEach(function (id) {
      var el = $('#' + id);
      if (el) el.addEventListener('change', updateObject);
    });
    $$('#coMode button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#coMode button').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        updateObject();
      });
    });
    updateObject();
  }

  function updateObject() {
    var w = G.weapons.filter(function (x) { return String(x.id) === String($('#coWeapon').dataset.value); })[0];
    if (!w) return;
    var useMin = $('#coMode button.on').dataset.mode === 'min';
    var objectUp = $('#coObjectUp').checked;
    var enemyAp = Math.max(0, Math.min(57, +$('#coEnemyAp').value || 0));
    var spuAp = enemyAp, bruAp = enemyAp;
    var oeRates = G.objectRates['ObjectEffect_Up'] || {};
    var ctx = weaponCtx(w);

    function oeFor(objKey) {
      if (!objectUp) return 1;
      var full = oeRates[objKey] != null ? oeRates[objKey] : 1;
      var t = Math.min(1, apToPct(10) / apToPct(10)); // 主技能 10 AP 视为满效果
      return 1 + (full - 1) * t;
    }

    var rows = objectDamage(w, useMin, 1, spuAp, bruAp);
    if (!rows) {
      $('#coOut').innerHTML = '<div class="hint">该武器没有可解析的伤害参数。</div>';
      return;
    }
    var hasSpu = rows.some(function (r) { return r.obj.spu; });

    var html = rows.map(function (row) {
      var oe = oeFor(row.obj.key);
      var withOe = row.dmg * oe;
      var htdOe = withOe > 0 ? Math.ceil(row.hp / withOe) : '—';
      var oeMark = oe > 1.0001 ? ' <span class="calc-rate">×' + oe.toFixed(2) + '</span>' : '';
      var rateMark = Math.abs(row.rate - 1) > 1e-9 ? ' <span class="calc-rate">×' + row.rate + '</span>' : '';
      return '<tr>' +
        '<td><span class="objcell">' + senderIcon(row.obj.icon) + '<span>' + esc(objName(row.obj)) +
        ' <span class="calc-ap">' + row.hp + ' HP</span></span></span></td>' +
        '<td class="num">' + row.dmg.toFixed(1) + '</td>' +
        '<td class="num">' + row.htd + '</td>' +
        '<td class="num">' + withOe.toFixed(1) + oeMark + rateMark + '</td>' +
        '<td class="num">' + htdOe + '</td>' +
        '</tr>';
    }).join('');

    $('#coOut').innerHTML =
      '<div class="weapon-line">' + mainWeaponIcon(w, 40) + typeIcon(w.cat, 24) +
      '<div class="weapon-line-text"><b>' + esc(weaponDisplayName(w)) + '</b><span class="hint">' +
      T('伤害行') + ' ' + esc(w.damageRow) + ' · ' + T('面板伤害') + ' ' +
      (ctx.damageMax != null ? ctx.damageMax.toFixed(1) : '—') +
      (ctx.damageMin != null ? ' / ' + T('衰减') + ' ' + ctx.damageMin.toFixed(1) : '') +
      ' · ' + T('当前显示') + ' ' + T(useMin ? '最小值' : '最大值') + '</span></div></div>' +
      '<table class="calc-table"><thead><tr>' +
      '<th>' + T('物体') + '</th><th>' + T('伤害') + '</th><th>' + T('弹数') + '</th><th>' + T('对物伤害') + '</th><th>' + T('对物弹数') + '</th>' +
      '</tr></thead><tbody>' + html + '</tbody></table>' +
      '<div class="calc-note">' +
        ((window.I18N && I18N.lang !== 'zh')
          ? 'Route cost = steps + chunk penalty; each slot may use a different drink ticket. '
          : '路线代价 = 步数 + 碎片惩罚；每一步可以换用不同饮料券。') + T('伤害 = 面板伤害 × 对物倍率（sendou 的 object-dmg.json，未列出的按 1.0）。对物栏按「提升对物体攻击力」主技能（10 AP）计算。') +
      (hasSpu ? T('大泡泡的血量随敌方 SP 强 AP 变化（') + barrierHp(spuAp).field + ' / ' + barrierHp(spuAp).device + '）。' : '') +
      T('副强 AP 目前只影响需要副武器强化的物体，解包里没有对应系数，先保留输入。') + '</div>';
  }

  var PLAYER_HEIGHT = 1.0;
  function trajectory(ctx) {
    if (!ctx.spawnSpeed) return null;
    var vz = ctx.spawnSpeed;
    var vEnd = ctx.straightEndSpeed != null ? ctx.straightEndSpeed : vz;
    var straight = ctx.straightFrames != null ? ctx.straightFrames : 4;
    var y = PLAYER_HEIGHT, z = 0, vy = 0;
    var g = ctx.freeGravity != null ? ctx.freeGravity : 0.016;
    var pts = [{ f: 0, z: 0, y: y }];
    for (var f = 1; f <= 300; f++) {
      if (f <= straight) vz = vz + (vEnd - vz) / Math.max(1, straight);
      else { vy -= g; vz *= 0.98; }
      z += vz; y += vy;
      pts.push({ f: f, z: z, y: y });
      if (f > straight && y <= 0) break;
    }
    return pts;
  }

  function damageRatio(ctx, frame) {
    var s = ctx.reduceStart, e = ctx.reduceEnd;
    if (s == null || e == null || !ctx.damageMax || !ctx.damageMin) return 1;
    var lo = ctx.damageMin / ctx.damageMax;
    if (frame <= s) return 1;
    if (frame >= e) return lo;
    return 1 - (frame - s) / (e - s) * (1 - lo);
  }

  function wselHtml(id, selected, allowEmpty) {
    var cur = G.weapons.filter(function (w) { return String(w.id) === String(selected); })[0] || null;
    if (!cur && !allowEmpty) cur = G.weapons[0];
    var items = (allowEmpty ? '<div class="wsel-item' + (!cur ? ' on' : '') + '" data-id="">' +
      '<span style="padding-left:34px">未选择</span></div>' : '') +
      G.weapons.map(function (w) {
        var file = assetUrl('weapon_flat', 'Path_Wst_' + w.row + '.png');
        return '<div class="wsel-item' + (cur && String(w.id) === String(cur.id) ? ' on' : '') + '" data-id="' + w.id + '">' +
          '<img src="' + file + '" onerror="this.style.visibility=\'hidden\'"><span>' + esc(weaponDisplayName(w)) + '</span></div>';
      }).join('');
    var btn = cur
      ? '<img src="' + assetUrl('weapon_flat', 'Path_Wst_' + cur.row + '.png') + '"><span>' + esc(weaponDisplayName(cur)) + '</span><b>▾</b>'
      : '<span style="padding-left:6px">未选择</span><b>▾</b>';
    return '<div class="wsel" id="' + id + '" data-value="' + (cur ? cur.id : '') + '">' +
      '<button type="button" class="wsel-btn">' + btn + '</button>' +
      '<div class="wsel-menu">' + items + '</div></div>';
  }
  function bindWsel(id, cb) {
    var el = $('#' + id);
    if (!el) return;
    el.querySelector('.wsel-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      $$('.wsel').forEach(function (x) { if (x !== el) x.classList.remove('open'); });
      el.classList.toggle('open');
    });
    el.querySelectorAll('.wsel-item').forEach(function (it) {
      it.addEventListener('click', function () {
        el.dataset.value = it.dataset.id;
        var img = it.querySelector('img');
        var span = it.querySelector('span');
        var bimg = el.querySelector('.wsel-btn img');
        var bspan = el.querySelector('.wsel-btn span');
        if (img && bimg) bimg.src = img.src;
        if (!img && bimg) bimg.remove();
        if (span && bspan) bspan.textContent = span.textContent;
        el.classList.remove('open');
        if (cb) cb(it.dataset.id);
      });
    });
  }
  document.addEventListener('click', function () {
    $$('.wsel').forEach(function (x) { x.classList.remove('open'); });
  });

  function weaponOptions(sel) {
    var byCat = {};
    G.weapons.forEach(function (w) { (byCat[w.type] = byCat[w.type] || []).push(w); });
    var html = '';
    Object.keys(byCat).sort().forEach(function (cat) {
      html += '<optgroup label="' + esc(cat) + '">';
      byCat[cat].forEach(function (w) {
        html += '<option value="' + w.id + '"' + (String(w.id) === String(sel) ? ' selected' : '') + '>' +
          esc(weaponDisplayName(w)) + '（' + esc(subDisplayName(w)) + ' / ' + esc(specialDisplayName(w)) + '）</option>';
      });
      html += '</optgroup>';
    });
    return html;
  }

  /* ================= 配装分析 ================= */
  var BUILD_KEY = 'splat3_build_v3';
  var WEAPON_KEY = 'splat3_build_weapon';
  var SLOT_CN = ['头', '身', '脚'];
  var buildTab = (function () {
    try {
      var q = new URLSearchParams(location.search).get('btab');
      if (q === 'a' || q === 'b' || q === 'compare') return q;
    } catch (e) {}
    return 'a';
  })();
  var builds = loadBuilds();
  var editingCell = null;
  var lastPick = null;
  var tacticooler = localStorage.getItem('splat3_build_tac') === '1';

  function emptyBuild() { return [[null, null, null, null], [null, null, null, null], [null, null, null, null]]; }
  function loadBuilds() {
    var fallback = { a: emptyBuild(), b: emptyBuild() };
    try {
      var raw = JSON.parse(localStorage.getItem(BUILD_KEY) || 'null');
      if (raw && raw.a && raw.b) return raw;
    } catch (e) {}
    return fallback;
  }
  function saveBuilds() { localStorage.setItem(BUILD_KEY, JSON.stringify(builds)); }
  function curBuild() { return builds[buildTab === 'compare' ? 'a' : buildTab]; }

  function apMapOf(build) {
    var m = {};
    build.forEach(function (row) {
      var doubler = row[0] === 'ExSkillDouble';
      row.forEach(function (id, i) {
        if (!id || id === 'ExSkillDouble' || id === 'Unknown') return;
        var ap = (i === 0 ? AP_MAIN : AP_SUB) * (doubler && i > 0 ? 2 : 1);
        m[id] = (m[id] || 0) + ap;
      });
    });
    return m;
  }

  var BUILD_GROUPS = [
    { title: '主要武器', rows: [
      { label: '射击间隔', kind: 'wInterval', fmt: 'frame', requires: 'ShotGuideFrame' },
      { label: '射击乱数（地面）', kind: 'wSpreadGround', fmt: 'num3', requires: 'Stand_DegSwerve' },
      { label: '射击乱数（跳跃）', kind: 'wSpreadAir', fmt: 'num3', requires: 'Jump_DegSwerve' },
      { label: '墨汁消耗', skill: 'MainInk_Save', keys: ['ConsumeRt_Main'], fmt: 'pct' },
      { label: '使用后回墨间隔', kind: 'wRecoverStop', fmt: 'sec', requires: 'InkRecoverStop' },{ label: '蓄满射程', kind: 'wChargeDistance', fmt: 'num3', requires: 'DistanceFullCharge' },
      { label: '蓄满弹速', kind: 'wChargeSpeed', fmt: 'num3', requires: 'SpawnSpeedFullCharge' },{ label: '滚压伤害', kind: 'wRollDamage', fmt: 'num', requires: 'BodyParam' },{ label: '爆炸伤害', kind: 'wBlastDamage', fmt: 'num', requires: 'BlastParam' }
    ] },
    { title: '主要武器伤害', rows: [
      { label: '伤害（最大）', kind: 'wDamageMax', fmt: 'num' },
      { label: '伤害（衰减后）', kind: 'wDamageMin', fmt: 'num', requires: 'ReduceStartFrame' },
      { label: '击杀弹数（100 HP）', kind: 'wHits', fmt: 'int' }
    ] },
    { title: '次要武器', rows: [
      { label: '副武器耗墨', kind: 'subInk', skill: 'SubInk_Save', fmt: 'pct' }
    ] },
    { title: '次要武器效果抗性', rows: [
      { label: '毒雾 减速', skill: 'SubEffect_Reduction', keys: ['MoveDownRt_PoisonMist'], fmt: 'pct' },
      { label: '定点侦测器 标记时间', skill: 'SubEffect_Reduction', keys: ['MarkingTimeRt'], fmt: 'pct' },
      { label: '墨汁陷阱 标记时间', skill: 'SubEffect_Reduction', keys: ['MarkingTimeRt_Trap'], fmt: 'pct' },
      { label: '标线器 标记时间', skill: 'SubEffect_Reduction', keys: ['MarkingTimeRt'], fmt: 'pct' }
    ] },
    { title: '次要武器伤害抗性', rows: [
      { label: '炸弹（直击）', skill: 'SubEffect_Reduction', keys: ['DamageRt_BombH'], fmt: 'pct' },
      { label: '炸弹（溅射）', skill: 'SubEffect_Reduction', keys: ['DamageRt_BombL'], fmt: 'pct' },
      { label: '标线器', skill: 'SubEffect_Reduction', keys: ['DamageRt_LineMarker'], fmt: 'pct' },
      { label: '洒墨墙', skill: 'SubEffect_Reduction', keys: ['DamageRt_Shield'], fmt: 'pct' },
      { label: '洒墨器', skill: 'SubEffect_Reduction', keys: ['DamageRt_Sprinkler'], fmt: 'pct' }
    ] },
    { title: '特殊武器', rows: [
      { label: 'SP 需求', skill: 'SpecialIncrease_Up', keys: ['IncreaseRt_Special'], fmt: 'pct' },
      { label: '复活后 SP 保留', skill: 'RespawnSpecialGauge_Save', keys: ['SpecialGaugeRt_Restart'], fmt: 'pct' }
    ] },
    { title: '特殊武器伤害', rows: [
      { label: '大招伤害（估算）', kind: 'specialDamage', fmt: 'num' }
    ] },
    { title: '墨水效率', rows: [
      { label: '主武器耗墨', skill: 'MainInk_Save', keys: ['ConsumeRt_Main'], fmt: 'pct' },
      { label: '墨汁回复时间', skill: 'InkRecovery_Up', keys: ['InkRecoverFrm_Std'], fmt: 'sec' }
    ] },
    { title: '移动', rows: [
      { label: '走速（单位/帧）', skill: 'HumanMove_Up', keys: ['MoveVel_Human', 'MoveVel_Human_Fast', 'MoveVel_Human_Slow'], fmt: 'speed' },
      { label: '游速（单位/帧）', skill: 'SquidMove_Up', keys: ['MoveVel_Stealth', 'MoveVel_Stealth_Fast', 'MoveVel_Stealth_Slow'], fmt: 'speed' },
      { label: '游速（持鱼虎）', skill: 'SquidMove_Up', keys: ['MoveVel_Stealth', 'MoveVel_Stealth_Fast', 'MoveVel_Stealth_Slow'], fmt: 'speed', mul: 0.8 },
      { label: '敌方墨汁中移动', skill: 'OpInkEffect_Reduction', keys: ['OpInk_MoveVel'], fmt: 'speed' }
    ] },
    { title: '其他', rows: [
      { label: '复活（追击）', skill: 'RespawnTime_Save', keys: ['Dying_ChaseFrm'], fmt: 'sec' },
      { label: '复活（被死惩击杀）', kind: 'wRespawnRP', fmt: 'sec' },
      { label: '复活（周围）', skill: 'RespawnTime_Save', keys: ['Dying_AroundFrm'], fmt: 'sec' },
      { label: '超级跳 移动帧', skill: 'JumpTime_Save', keys: ['SuperJump_MoveFrm'], fmt: 'frame' },
      { label: '超级跳 蓄力帧', skill: 'JumpTime_Save', keys: ['SuperJump_ChargeFrm'], fmt: 'frame' },
      { label: '敌方墨汁伤害/帧', skill: 'OpInkEffect_Reduction', keys: ['OpInk_DamagePerFrame'], fmt: 'num4' },
      { label: '受身速度保留', skill: 'Action_Up', keys: ['Somersault_MoveVelKd'], fmt: 'num3' }
    ] }
  ];

  var TREND = { open: {} };

  function secUnit() { return (window.I18N && I18N.lang !== 'zh') ? ' s' : ' 秒'; }
  function frameUnit() { return (window.I18N && I18N.lang !== 'zh') ? ' frames' : ' 帧'; }

  function fmtVal(v, fmt) {
    if (v == null) return '—';
    switch (fmt) {
      case 'num': return v.toFixed(1);
      case 'num3': return v.toFixed(3);
      case 'num4': return v.toFixed(4);
      case 'speed': return (v * 10).toFixed(2);
      case 'pct': return (v * 100).toFixed(1) + '%';
      case 'sec': return (v / 60).toFixed(2) + secUnit();
      case 'frame': return v.toFixed(0) + frameUnit();
      case 'int': return String(Math.round(v));
      default: return String(v);
    }
  }

  function weaponInterval(ctx) {
    if (!ctx.params) return null;
    var g = deepFind(ctx.params, 'ShotGuideFrame');
    if (g && g.ShotGuideFrame) return g.ShotGuideFrame;
    var r = deepFind(ctx.params, 'RepeatFrame');
    if (r && r.RepeatFrame) return r.RepeatFrame;
    return null;
  }

  function buildRowValue(row, aps, ctx) {
    var ap = row.skill ? (aps[row.skill] || 0) : 0;
    if (row.kind) {
      switch (row.kind) {
        case 'wDamageMax': return { base: ctx.damageMax, now: ctx.damageMax, ap: 0 };
        case 'wDamageMin': return { base: ctx.damageMin, now: ctx.damageMin, ap: 0 };
        case 'wInterval': return { base: weaponInterval(ctx), now: weaponInterval(ctx), ap: 0 };
        case 'wHits': {
          var h = ctx.damageMax ? Math.ceil(100 / ctx.damageMax) : null;
          return { base: h, now: h, ap: 0 };
        }
        case 'wInk': return { base: ctx.inkConsume, now: ctx.inkConsume, ap: 0 };
        case 'wSpreadGround': {
          var g1 = deepFind(ctx.params, 'Stand_DegSwerve');
          var v1 = g1 && g1.Stand_DegSwerve != null ? g1.Stand_DegSwerve : null;
          return { base: v1, now: v1, ap: 0 };
        }
        case 'wSpreadAir': {
          var g2 = deepFind(ctx.params, 'Jump_DegSwerve');
          var v2 = g2 && g2.Jump_DegSwerve != null ? g2.Jump_DegSwerve : null;
          return { base: v2, now: v2, ap: 0 };
        }
        case 'wRecoverStop': {
          var g3 = deepFind(ctx.params, 'InkRecoverStop');
          var v3 = g3 && g3.InkRecoverStop != null ? g3.InkRecoverStop : null;
          return { base: v3, now: v3, ap: 0 };
        }
        case 'wChargeDistance': {
          var g4 = deepFind(ctx.params, 'DistanceFullCharge');
          var v4 = g4 && g4.DistanceFullCharge != null ? g4.DistanceFullCharge : null;
          return { base: v4, now: v4, ap: 0 };
        }
        case 'wChargeSpeed': {
          var g4b = deepFind(ctx.params, 'SpawnSpeedFullCharge');
          var v4b = g4b && g4b.SpawnSpeedFullCharge != null ? g4b.SpawnSpeedFullCharge : null;
          return { base: v4b, now: v4b, ap: 0 };
        }
        case 'wRespawnRP': {
          var apQR = aps['RespawnTime_Save'] || 0;
          function rp(tac) {
            var adj = tac ? apQR : Math.ceil(apQR * 0.15);
            var ch = effectValue('Dying_ChaseFrm', adj) || 0;
            var ar = effectValue('Dying_AroundFrm', adj) || 0;
            return (150 + ch + 45 + ar - 60) / 60;
          }
          return { base: rp(false), now: rp(tacticooler), ap: apQR };
        }
        case 'wRollDamage': {
          var b = deepFind(ctx.params, 'BodyParam');
          var v5 = b && b.BodyParam && b.BodyParam.Damage != null ? b.BodyParam.Damage / 10 : null;
          return { base: v5, now: v5, ap: 0 };
        }
        case 'wBlastDamage': {
          var bl = deepFind(ctx.params, 'BlastParam');
          var dArr = bl && bl.BlastParam && bl.BlastParam.DistanceDamage;
          var v6 = null;
          if (Array.isArray(dArr) && dArr.length) {
            v6 = Math.max.apply(null, dArr.map(function (d) { return d && d.Damage ? d.Damage / 10 : 0; }));
          }
          return { base: v6, now: v6, ap: 0 };
        }
        case 'subName': return { base: null, now: null, ap: 0, text: subDisplayName(ctx.w) || '—' };
        case 'specialName': return { base: null, now: null, ap: 0, text: specialDisplayName(ctx.w) || '—' };
        case 'specialDamage': {
          var sp = (G.specialParams && G.specialParams[(ctx.w && ctx.w.special && ctx.w.special.key) || '']) || {};
          var v = maxOf(collectNums(sp, 'ValueMax'));
          var d = maxOf(collectNums(sp, 'Damage'));
          var val = firstNum(v, d);
          return { base: val != null ? val / 10 : null, now: val != null ? val / 10 : null, ap: 0 };
        }
        case 'subInk': {
          var sp2 = (G.subParams && G.subParams[(ctx.w && ctx.w.sub && ctx.w.sub.key) || '']) || {};
          var sw = (sp2.SubWeaponSetting && sp2.SubWeaponSetting.SubInkSaveLv) || 0;
          var rawInk = sp2.WeaponParam && sp2.WeaponParam.InkConsume;
          var apSub = aps['SubInk_Save'] || 0;
          var mul = effectValue('ConsumeRt_Sub_Lv' + Math.min(4, sw), apSub) || 1;
          if (rawInk == null) return { base: 1, now: mul, ap: apSub };
          return { base: rawInk, now: rawInk * mul, ap: apSub };
        }
      }
      return { base: null, now: null, ap: 0 };
    }
    var key = row.keys[0];
    if (row.keys.length > 1) {
      if (ctx.speedType === 'Fast') key = row.keys[1];
      if (ctx.speedType === 'Slow') key = row.keys[2];
    }
    var base = effectValue(key, 0);
    var now = effectValue(key, ap);
    if (row.mul && now != null) { base = base * row.mul; now = now * row.mul; }
    return { base: base, now: now, ap: ap };
  }

  function flattenParams(node, prefix, out) {
    if (typeof node === 'number') { out.push([prefix, node]); return out; }
    if (Array.isArray(node)) {
      node.forEach(function (v, i) { flattenParams(v, prefix + '[' + i + ']', out); });
      return out;
    }
    if (node && typeof node === 'object') {
      Object.keys(node).forEach(function (k) {
        flattenParams(node[k], prefix ? prefix + '.' + k : k, out);
      });
    }
    return out;
  }

  function showCurve(gi, ri, ctx, aps, w) {
    var row = BUILD_GROUPS[gi] && BUILD_GROUPS[gi].rows[ri];
    if (!row || !row.skill) return;
    var key;
    var scale = 1;
    if (row.kind === 'subInk') {
      var sp2 = (G.subParams && G.subParams[(ctx.w && ctx.w.sub && ctx.w.sub.key) || '']) || {};
      var lv = (sp2.SubWeaponSetting && sp2.SubWeaponSetting.SubInkSaveLv) || 0;
      key = 'ConsumeRt_Sub_Lv' + Math.min(4, lv);
      var rawInk = sp2.WeaponParam && sp2.WeaponParam.InkConsume;
      if (rawInk != null) scale = rawInk;
    } else {
      key = row.keys[0];
      if (row.keys.length > 1) {
        if (ctx.speedType === 'Fast') key = row.keys[1];
        if (ctx.speedType === 'Slow') key = row.keys[2];
      }
    }
    var pts = [];
    for (var ap = 0; ap <= 57; ap++) {
      var v = effectValue(key, ap);
      if (v == null) continue;
      if (row.mul) v = v * row.mul;
      if (scale !== 1) v = v * scale;
      pts.push({ ap: ap, v: v });
    }
    if (!pts.length) return;
    var curAp = aps[row.skill] || 0;
    var minV = Math.min.apply(null, pts.map(function (p) { return p.v; }));
    var maxV = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    if (maxV === minV) { maxV = minV + 1; }
    var W = 520, H = 240, padL = 52, padB = 30, padT = 16, padR = 16;
    var iw = W - padL - padR, ih = H - padT - padB;
    function X(a) { return padL + (a / 57) * iw; }
    function Y(v) { return padT + (1 - (v - minV) / (maxV - minV)) * ih; }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="curvesvg">';
    [0, 10, 20, 30, 40, 50, 57].forEach(function (a) {
      svg += '<line x1="' + X(a) + '" y1="' + padT + '" x2="' + X(a) + '" y2="' + (padT + ih) + '" class="grid"/>';
      svg += '<text x="' + X(a) + '" y="' + (H - 8) + '" class="axis" text-anchor="middle">' + a + '</text>';
    });
    [minV, (minV + maxV) / 2, maxV].forEach(function (v) {
      svg += '<line x1="' + padL + '" y1="' + Y(v) + '" x2="' + (padL + iw) + '" y2="' + Y(v) + '" class="grid"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (Y(v) + 4) + '" class="axis" text-anchor="end">' + v.toFixed(2) + '</text>';
    });
    var d = pts.map(function (p) { return X(p.ap).toFixed(1) + ',' + Y(p.v).toFixed(1); }).join(' ');
    svg += '<polyline points="' + d + '" fill="none" stroke="#a882ff" stroke-width="2.2"/>';
    var curV = pts[Math.min(57, curAp)] ? pts[Math.min(57, curAp)].v : pts[pts.length - 1].v;
    svg += '<circle cx="' + X(curAp) + '" cy="' + Y(curV) + '" r="4.5" fill="#f5d442"/>';
    svg += '<line x1="' + X(curAp) + '" y1="' + padT + '" x2="' + X(curAp) + '" y2="' + (padT + ih) + '" stroke="#f5d442" stroke-dasharray="4 3" opacity=".7"/>';
    svg += '<text x="' + (padL + iw / 2) + '" y="' + (H - 1) + '" class="axis" text-anchor="middle" opacity=".55">AP</text>';
    svg += '</svg>';

    var old = $('#curveOverlay');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'curveOverlay';
    overlay.innerHTML = '<div class="rawbox" style="width:min(640px,94vw)">' +
      '<div class="rawhead"><b>' + esc(row.label) + '</b><span>' + esc(skillName(row.skill)) +
      ' · 当前 ' + curAp + ' AP</span><button class="ghost" id="curveClose">关闭</button></div>' +
      '<div style="padding:14px 16px">' + svg + '<div class="calc-note">横轴为 AP（0~57），纵轴为参数值，黄点是当前配装位置。</div></div></div>';
    document.body.appendChild(overlay);
    $('#curveClose').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
  }

  function showRawParams(w) {
    var old = $('#rawOverlay');
    if (old) old.remove();
    // 同一基础武器的所有贴牌
    var kits = G.weapons.filter(function (x) { return x.base === w.base; });
    if (!kits.length) kits = [w];
    var params = (G.weaponParams && G.weaponParams[w.paramKey]) || {};
    var flat = flattenParams(params, '', []);

    var head = '<tr><th>参数</th>' + kits.map(function (k) {
      return '<th><div class="rpk">' + mainWeaponIcon(k, 26) + esc(k.name) + '</div></th>';
    }).join('') + '</tr>';

    var rows = '';
    rows += '<tr class="rp-kit"><td>副武器</td>' + kits.map(function (k) {
      return '<td>' + (k.sub.key ? '<img class="objico" src="' + assetUrl('subspe', 'Wsb_' + k.sub.key + '00.png') + '" style="width:22px;height:22px"> ' : '') + esc(k.sub.name) + '</td>';
    }).join('') + '</tr>';
    rows += '<tr class="rp-kit"><td>大招</td>' + kits.map(function (k) {
      return '<td>' + (k.special.key ? '<img class="objico" src="' + assetUrl('weapon', 'Wsp_' + k.special.key + '00.png') + '" style="width:22px;height:22px"> ' : '') + esc(k.special.name) + '</td>';
    }).join('') + '</tr>';
    rows += '<tr class="rp-kit"><td>SP 需求</td>' + kits.map(function (k) {
      return '<td class="num">' + (k.specialPoint != null ? k.specialPoint : '—') + '</td>';
    }).join('') + '</tr>';

    var body = flat.map(function (pair) {
      var val = String(pair[1]);
      return '<tr><td class="rp-name">' + esc(pair[0]) + '</td>' +
        kits.map(function () { return '<td class="num mono">' + esc(val) + '</td>'; }).join('') + '</tr>';
    }).join('');

    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'rawOverlay';
    overlay.innerHTML = '<div class="rawbox">' +
      '<div class="rawhead"><b>' + esc(weaponDisplayName(w)) + '</b>' +
      '<span>原始参数 · 同基础武器的 ' + kits.length + ' 个贴牌对比 · 共 ' + flat.length + ' 项</span>' +
      '<input type="text" id="rawFilter" placeholder="筛选参数名…" style="width:180px">' +
      '<button class="ghost" id="rawClose">关闭</button></div>' +
      '<div class="rawscroll"><table class="calc-table rp-table"><thead>' + head + '</thead>' +
      '<tbody id="rawBody">' + rows + body + '</tbody></table></div></div>';
    document.body.appendChild(overlay);
    $('#rawClose').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    $('#rawFilter').addEventListener('input', function () {
      var q = this.value.trim().toLowerCase();
      $$('#rawBody tr').forEach(function (tr) {
        var name = tr.querySelector('td').textContent.toLowerCase();
        tr.style.display = (!q || name.indexOf(q) >= 0) ? '' : 'none';
      });
    });
  }

  function renderBuild() {
    var root = $('#calcBuildBody');
    if (!root) return;
    var wId = localStorage.getItem(WEAPON_KEY) || (G.weapons[0] && G.weapons[0].id);
    root.innerHTML =
      '<div class="tabs" id="cbTabs" style="margin-bottom:12px">' +
      '<div class="tab' + (buildTab === 'a' ? ' on' : '') + '" data-btab="a">配装1</div>' +
      '<div class="tab' + (buildTab === 'b' ? ' on' : '') + '" data-btab="b">配装2</div>' +
      '<div class="tab' + (buildTab === 'compare' ? ' on' : '') + '" data-btab="compare">对比</div>' +
      '</div>' +
      '<div class="bar"><div class="frow"><label>武器</label>' + wselHtml('cbWeapon', wId) + '</div></div>' +
      (buildTab === 'compare'
        ? '<div id="cbOut" class="calc-out"></div>'
        : '<div class="ba"><div class="ba-left"><div class="ba-slots" id="cbSlots"></div>' +
          '<div class="ba-picker" id="cbPicker"></div>' +
          '<label class="tacline" title="' + esc(T('战术饮料（能量站）')) + '">' +
          '<img src="' + assetUrl('weapon', 'Wsp_SpEnergyStand00.png') + '" style="width:24px;height:24px;object-fit:contain">' +
          '<span class="sw"><input type="checkbox" id="cbTac"' + (tacticooler ? ' checked' : '') + '>' +
          '<span class="sl"></span></span></label></div>' +
          '<div class="ba-right" id="cbOut"></div></div>');
    bindWsel('cbWeapon', function (id) {
      localStorage.setItem(WEAPON_KEY, id);
      updateBuild();
    });
    $$('#cbTabs .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        buildTab = t.dataset.btab;
        editingCell = null;
        $$('#cbTabs .tab').forEach(function (x) { x.classList.remove('on'); });
        t.classList.add('on');
        renderBuild();
      });
    });
    if (buildTab !== 'compare') {
      renderBuildSlots();
      renderPicker();
      var tac = $('#cbTac');
      if (tac) tac.addEventListener('change', function () {
        tacticooler = tac.checked;
        localStorage.setItem('splat3_build_tac', tacticooler ? '1' : '0');
        updateBuild();
      });
    }
    updateBuild();
  }

  function renderCompare() {
    var w = G.weapons.filter(function (x) { return String(x.id) === String($('#cbWeapon').dataset.value); })[0];
    if (!w) return;
    var ctx = weaponCtx(w);
    var apsA = apMapOf(builds.a), apsB = apMapOf(builds.b);
    function skillGrid(build) {
      return SLOT_CN.map(function (cn, r) {
        return '<div class="cmp-row"><span class="ba-rowlabel">' + cn + '</span>' +
          build[r].map(function (id, c) {
            var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
            return '<span class="gl-circle' + (c === 0 ? ' big' : '') + '">' +
              '<img src="' + assetUrl('skill', key + '.png') + '"></span>';
          }).join('') + '</div>';
      }).join('');
    }
    var rows = '';
    BUILD_GROUPS.forEach(function (g) {
      rows += '<tr class="cmp-group"><td colspan="3">' + esc(g.title) + '</td></tr>';
      g.rows.forEach(function (row) {
        var ra = buildRowValue(row, apsA, ctx);
        var rb = buildRowValue(row, apsB, ctx);
        var cls = '';
        if (ra.now != null && rb.now != null && Math.abs(ra.now - rb.now) > 1e-9) {
          cls = rb.now > ra.now ? 'up' : 'down';
        }
        var va = ra.text != null ? esc(ra.text) : fmtVal(ra.now, row.fmt);
        var vb = rb.text != null ? esc(rb.text) : fmtVal(rb.now, row.fmt);
        rows += '<tr><td>' + esc(row.label) + '</td><td class="num">' + va + '</td>' +
          '<td class="num ' + cls + '">' + vb + '</td></tr>';
      });
    });
    $('#cbOut').innerHTML =
      '<div class="weapon-line">' + mainWeaponIcon(w, 40) + typeIcon(w.cat, 24) +
      '<div class="weapon-line-text"><b>' + esc(weaponDisplayName(w)) + '</b><span class="hint">' +
      esc(w.type) + ' · 两套配装对比</span></div></div>' +
      '<div class="cmp-wrap">' +
      '<div class="cmp-side"><div class="calc-note">配装1</div>' + skillGrid(builds.a) + '</div>' +
      '<div class="cmp-side"><div class="calc-note">配装2</div>' + skillGrid(builds.b) + '</div>' +
      '</div>' +
      '<table class="calc-table cmp-table"><thead><tr><th>指标</th><th>配装1</th><th>配装2</th></tr></thead><tbody>' +
      rows + '</tbody></table>' +
      '<div class="calc-note">颜色表示配装2 相对配装1 的高低（绿高红低）。</div>';
  }

  var SUB_CELLS = [];
  for (var _r = 0; _r < 3; _r++) for (var _c = 1; _c < 4; _c++) SUB_CELLS.push({ r: _r, c: _c });

  function nextSubCell(r, c) {
    var idx = -1;
    for (var i = 0; i < SUB_CELLS.length; i++) {
      if (SUB_CELLS[i].r === r && SUB_CELLS[i].c === c) { idx = i; break; }
    }
    if (idx < 0) return SUB_CELLS[0];
    return SUB_CELLS[(idx + 1) % SUB_CELLS.length];
  }

  function buildCircle(id, big, r, c) {
    var on = editingCell && editingCell.r === r && editingCell.c === c;
    var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
    return '<button class="ba-cell' + (big ? ' main' : '') + (on ? ' on' : '') + '" data-cell="' + r + '-' + c + '">' +
      '<img src="' + assetUrl('skill', key + '.png') + '"></button>';
  }

  function renderBuildSlots() {
    var el = $('#cbSlots');
    if (!el) return;
    var b = curBuild();
    el.innerHTML =
      '<div class="ba-row"><span class="ba-rowlabel">头</span>' +
      buildCircle(b[0][0], true, 0, 0) + buildCircle(b[0][1], false, 0, 1) +
      buildCircle(b[0][2], false, 0, 2) + buildCircle(b[0][3], false, 0, 3) + '</div>' +
      '<div class="ba-row"><span class="ba-rowlabel">身</span>' +
      buildCircle(b[1][0], true, 1, 0) + buildCircle(b[1][1], false, 1, 1) +
      buildCircle(b[1][2], false, 1, 2) + buildCircle(b[1][3], false, 1, 3) + '</div>' +
      '<div class="ba-row"><span class="ba-rowlabel">脚</span>' +
      buildCircle(b[2][0], true, 2, 0) + buildCircle(b[2][1], false, 2, 1) +
      buildCircle(b[2][2], false, 2, 2) + buildCircle(b[2][3], false, 2, 3) + '</div>';
    $$('.ba-cell').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = btn.dataset.cell.split('-');
        editingCell = { r: +p[0], c: +p[1] };
        renderBuildSlots();
        renderPicker();
      });
    });
  }

  function pickSkill(skill) {
    var cell;
    if (lastPick && lastPick.skill === skill && lastPick.r != null) {
      cell = nextSubCell(lastPick.r, lastPick.c);
    } else {
      cell = editingCell || SUB_CELLS[0];
    }
    curBuild()[cell.r][cell.c] = skill;
    lastPick = { skill: skill, r: cell.r, c: cell.c };
    editingCell = nextSubCell(cell.r, cell.c);
    saveBuilds();
    renderBuildSlots();
    renderPicker();
    updateBuild();
  }

  function renderPicker() {
    var el = $('#cbPicker');
    if (!el) return;
    var groups = [
      { title: '通用技能', ids: G.wheel.slice() },
      { title: '仅头部', ids: [] },
      { title: '仅身体', ids: [] },
      { title: '仅脚部', ids: [] }
    ];
    Object.keys(G.skills).forEach(function (id) {
      if (G.wheel.indexOf(id) >= 0) return;
      var lim = (G.skills[id] || {}).slotLimit;
      if (lim === 'Head') groups[1].ids.push(id);
      else if (lim === 'Clothes') groups[2].ids.push(id);
      else if (lim === 'Shoes') groups[3].ids.push(id);
    });
    var b = curBuild();
    var cur = editingCell ? b[editingCell.r][editingCell.c] : null;
    var html = '<div class="ba-pickertitle">' +
      (editingCell ? (editingCell.c === 0 ? '主技能 · ' + SLOT_CN[editingCell.r] : '副技能 · ' + SLOT_CN[editingCell.r]) :
        '点左侧圆圈选择技能') +
      ' <button class="ghost" id="baClear" style="float:right;padding:1px 8px;font-size:11px">清空本格</button></div>';
    groups.forEach(function (g, gi) {
      if (!g.ids.length) return;
      html += '<div class="ba-pickergroup"><div class="ba-pglabel">' + g.title + '</div><div class="ba-pickergrid">';
      g.ids.forEach(function (id) {
        var s = G.skills[id] || {};
        html += '<button class="ba-pk' + (cur === id ? ' on' : '') + '" data-skill="' + id + '" data-group="' + gi + '" title="' +
          esc((window.I18N && I18N.skill(id)) || s.name || id) + '">' +
          '<img src="' + assetUrl('skill', id + '.png') + '"></button>';
      });
      html += '</div></div>';
    });
    html += '<div class="ba-pickergroup"><div class="ba-pglabel">未选择</div><div class="ba-pickergrid">' +
      '<button class="ba-pk" data-skill="Unknown" data-group="-1" title="Unknown">' +
      '<img src="' + assetUrl('skill', 'Unknown.png') + '"></button></div></div>';
    el.innerHTML = html;

    $('#baClear').addEventListener('click', function () {
      if (!editingCell) return;
      curBuild()[editingCell.r][editingCell.c] = null;
      saveBuilds();
      renderBuildSlots();
      renderPicker();
      updateBuild();
    });
    $$('.ba-pk').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.skill;
        var gi = +btn.dataset.group;
        if (gi === -1) {
          if (editingCell) {
            curBuild()[editingCell.r][editingCell.c] = null;
            saveBuilds(); renderBuildSlots(); renderPicker(); updateBuild();
          }
          return;
        }
        if (gi >= 1) {
          var slot = gi - 1;
          curBuild()[slot][0] = id;
          lastPick = { skill: id, r: slot, c: 0 };
          editingCell = { r: slot, c: 0 };
          saveBuilds();
          renderBuildSlots();
          renderPicker();
          updateBuild();
          return;
        }
        pickSkill(id);
      });
    });
  }

  function updateBuild() {
    var w = G.weapons.filter(function (x) { return String(x.id) === String($('#cbWeapon').dataset.value); })[0];
    if (!w) return;
    if (buildTab === 'compare') { renderCompare(); return; }
    var ctx = weaponCtx(w);
    var aps = apMapOf(curBuild());
    var totalAp = Object.keys(aps).reduce(function (s, k) { return s + aps[k]; }, 0);

    var html = '<div class="weapon-line">' +
      mainWeaponIcon(w, 44) + typeIcon(w.cat, 26) +
      '<div class="weapon-line-text"><b>' + esc(weaponDisplayName(w)) + '</b><span class="hint">' +
      T(esc(w.type)) + ' · ' + T('总 AP') + ' ' + totalAp + ' / 57</span></div>' +
      subWeaponIcon(w, 30) + '<span class="hint">' + esc(subDisplayName(w)) + '</span>' +
      specialWeaponIcon(w, 30) + '<span class="hint">' + esc(specialDisplayName(w)) + '</span>' +
      '<button class="ghost" id="cbRaw" style="margin-left:auto">原始参数</button>' +
      '</div>';

    function groupExtra(title) {
      if (title === '次要武器') {
        return '<span class="gtitle-side">' + subWeaponIcon(w, 24) + esc(subDisplayName(w)) + '</span>';
      }
      if (title === '特殊武器' || title === '特殊武器伤害') {
        return '<span class="gtitle-side">' + specialWeaponIcon(w, 24) + esc(specialDisplayName(w)) + '</span>';
      }
      return '';
    }
    BUILD_GROUPS.forEach(function (g) {
      var open = TREND.open[g.title] !== false;
      html += '<div class="ba-group">' +
        '<div class="ba-gtitle" data-group="' + esc(g.title) + '">' +
        '<span class="gtitle-main">' + esc(g.title) + groupExtra(g.title) + '</span>' +
        '<span class="caret">' + (open ? '▾' : '▸') + '</span></div>';
      if (open) {
        html += '<div class="ba-cards">';
        g.rows.forEach(function (row, ri) {
          if (row.requires && !deepFind(ctx.params, row.requires)) return;
          var r = buildRowValue(row, aps, ctx);
          var cls = '';
          if (r.base != null && r.now != null && Math.abs(r.now - r.base) > 1e-9) {
            cls = r.now > r.base ? 'up' : 'down';
          }
          var gi2 = BUILD_GROUPS.indexOf(g);
          if (r.text != null) {
            html += '<div class="ba-card"><div class="l">' + esc(row.label) + '</div>' +
              '<div class="v" style="font-size:14px">' + esc(r.text) + '</div></div>';
          } else {
            var hasCurve = row.skill && ((row.keys && row.keys[0]) || row.kind === 'subInk');
            html += '<div class="ba-card">' +
              (row.skill ? '<img class="card-skill" src="' + assetUrl('skill', row.skill + '.png') +
                '" title="' + esc((window.I18N && I18N.skill(row.skill)) || skillName(row.skill)) + '">' : '') +
              '<div class="l">' + esc(row.label) + (r.ap ? '<span class="calc-ap">AP ' + r.ap + '</span>' : '') +
              (hasCurve ? '<button class="curvebtn" data-gi="' + gi2 + '" data-ri="' + ri + '" title="' + esc(T('查看 AP 曲线')) + '">' +
                '<svg width="13" height="13" viewBox="0 0 16 16"><path d="M1 14 L5 8 L9 10 L14 2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' +
                '</button>' : '') + '</div>' +
              '<div class="v ' + cls + '">' + fmtVal(r.now, row.fmt) + '</div>' +
              '<div class="b">基础 ' + fmtVal(r.base, row.fmt) + '</div>' +
              '</div>';
          }
        });
        html += '</div>';
      }
      html += '</div>';
    });
    $('#cbOut').innerHTML = html;
    var rawBtn = $('#cbRaw');
    if (rawBtn) rawBtn.addEventListener('click', function () { showRawParams(w); });

    var _autoQ = {};
    try { var _sp = new URLSearchParams(location.search); _autoQ.curve = _sp.get('curve'); _autoQ.raw = _sp.get('raw'); } catch (e) {}
    if (_autoQ.raw === '1') setTimeout(function () { showRawParams(w); }, 60);
    if (_autoQ.curve === '1') setTimeout(function () { var cb = $('.curvebtn'); if (cb) cb.click(); }, 60);
    $$('.curvebtn').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var gi3 = +b.dataset.gi, ri3 = +b.dataset.ri;
        showCurve(gi3, ri3, ctx, aps, w);
      });
    });
    $$('.ba-gtitle').forEach(function (t) {
      t.addEventListener('click', function () {
        var k = t.dataset.group;
        TREND.open[k] = TREND.open[k] === false;
        updateBuild();
      });
    });
  }

  function showAddTodoDialog(r) {
    var g = r.gear;
    var old = $('#addTodoOverlay');
    if (old) old.remove();
    var subs = (r.targetSubs && r.targetSubs.length)
      ? r.targetSubs.slice()
      : (g.subs || []).filter(Boolean);
    var baseSeed = g.seed >>> 0;
    if (r.advance) for (var k0 = 0; k0 < r.advance; k0++) baseSeed = advance(baseSeed);
    var seq = (r.advance != null) ? rollSequence(baseSeed, g.brand, r.drink, subs.length + 1) : null;
    var stepList = [];
    if (r.advance > 0) stepList.push({ t: 'seed', x: r.advance });
    if (r.steps && r.steps.length) {
      r.steps.forEach(function (st) {
        if (st.t === 'chunk' || st.t === 'chunk_replace') {
          stepList.push({ t: st.t, g: st.skill, r: st.replace || '', d: st.drink || r.drink || '' });
        } else {
          /* 'draw' = 这一发实际抽到的技能，喝没喝由 st.drink 决定 */
          var used = st.drink || r.drink || '';
          stepList.push({
            t: used ? 'drink' : 'no_drink',
            d: used || undefined,
            g: st.skill
          });
        }
      });
    } else if (seq && subs.length) {
      for (var j = 0; j < subs.length; j++) {
        var rr = seq[j];
        if (!rr) break;
        stepList.push({ t: rr.viaDrink ? 'drink' : 'no_drink', d: r.drink || '', g: rr.skill });
      }
    }

    var editing = -1;
    var DRAFT = null;

    function stepRows() {
      if (!stepList.length) return '<div class="hint">还没有步骤，用下面的加号添加</div>';
      return stepList.map(function (s, i) {
        if (i === editing) {
          var cur = DRAFT || s;
          return '<div class="edstepline editing" data-idx="' + i + '">' +
            '<span class="n">' + (i + 1) + '</span>' +
            '<select class="etType" data-et="' + i + '">' + typeOptions(cur.t) + '</select>' +
            '<span class="paramwrap">' + paramsHtml(cur.t, cur, g) + '</span>' +
            '<button class="primary etSave" data-et="' + i + '">更新</button>' +
            '<button class="danger etCancel" data-et="' + i + '">取消</button>' +
            '</div>';
        }
        return '<div class="edstepline" draggable="true" data-idx="' + i + '">' +
          '<span class="drag" title="' + esc(T('拖动排序')) + '">☰</span>' +
          '<span>' + (i + 1) + '</span>' + stepBody(s) +
          '<span class="hint">' + (typeof TYPES !== 'undefined' && TYPES[s.t] ? TYPES[s.t] : s.t) + '</span>' +
          '<span class="pen" data-pen="' + i + '" title="' + esc(T('编辑这条')) + '">✎</span>' +
          '<span class="rm" data-rm="' + i + '" title="' + esc(T('删除')) + '">✕</span>' +
          '</div>';
      }).join('');
    }

    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'addTodoOverlay';
    overlay.innerHTML = '<div class="rawbox" style="width:min(780px,95vw)">' +
      '<div class="rawhead"><b>编辑并加入待完成</b><button class="ghost" id="atClose">关闭</button></div>' +
      '<div style="padding:14px 16px" id="atBody">' +
      '<div class="at-grid">' +
      '<label>装备</label><div><b>' + esc(g.name) + '</b> <span class="hint">' +
      esc(({ head: '头部', clothes: '身体', shoes: '鞋子' })[g.slot]) + ' · ' +
      esc((G.brands[g.brand] || {}).name || '') + '</span></div>' +
      '<label>备注</label><input type="text" id="atNote" placeholder="可不填">' +
      '</div>' +
      '<div class="calc-note" style="margin-top:14px">操作步骤</div>' +
      '<div id="atSteps" class="steplist"></div>' +
      '<div class="frow" style="margin-top:12px;align-items:center">' +
      '<select id="atNewType">' + typeOptions('no_drink') + '</select>' +
      '<span id="atNewParams" class="paramwrap"></span>' +
      '<button class="ghost" id="atAdd">＋ 添加步骤</button>' +
      '</div>' +
      '</div>' +
      '<div style="padding:0 16px 16px"><button class="primary" id="atGo">加入待完成</button></div></div>';
    document.body.appendChild(overlay);

    function refreshNewParams() {
      $('#atNewParams').innerHTML = paramsHtml($('#atNewType').value, null, g);
    }
    function renderSteps() {
      $('#atSteps').innerHTML = stepRows();
      bindSteps();
    }
    function bindSteps() {
      $$('#atSteps .pen').forEach(function (el) {
        el.addEventListener('click', function () {
          editing = +el.dataset.pen;
          DRAFT = null;
          renderSteps();
        });
      });
      $$('#atSteps .rm').forEach(function (el) {
        el.addEventListener('click', function () {
          stepList.splice(+el.dataset.rm, 1);
          editing = -1;
          renderSteps();
        });
      });
      $$('#atSteps .etType').forEach(function (el) {
        el.addEventListener('change', function () {
          DRAFT = { t: el.value };
          renderSteps();
        });
      });
      $$('#atSteps .etSave').forEach(function (el) {
        el.addEventListener('click', function () {
          var i = +el.dataset.et;
          var row = el.closest('.edstepline');
          var t = row.querySelector('.etType').value;
          var data = collectParams(row.querySelector('.paramwrap'), t);
          stepList[i] = data;
          editing = -1;
          DRAFT = null;
          renderSteps();
        });
      });
      $$('#atSteps .etCancel').forEach(function (el) {
        el.addEventListener('click', function () {
          editing = -1;
          DRAFT = null;
          renderSteps();
        });
      });
      var dragFrom = null;
      $$('#atSteps .edstepline[draggable]').forEach(function (row) {
        row.addEventListener('dragstart', function (e) {
          dragFrom = +row.dataset.idx;
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (_) {}
        });
        row.addEventListener('dragover', function (e) { e.preventDefault(); row.classList.add('dragover'); });
        row.addEventListener('dragleave', function () { row.classList.remove('dragover'); });
        row.addEventListener('drop', function (e) {
          e.preventDefault();
          row.classList.remove('dragover');
          if (dragFrom == null) return;
          var moved = stepList.splice(dragFrom, 1)[0];
          stepList.splice(+row.dataset.idx, 0, moved);
          dragFrom = null;
          renderSteps();
        });
        row.addEventListener('dragend', function () {
          dragFrom = null;
          $$('#atSteps .dragover').forEach(function (x) { x.classList.remove('dragover'); });
        });
      });
    }

    renderSteps();
    refreshNewParams();
    $('#atNewType').addEventListener('change', refreshNewParams);
    $('#atAdd').addEventListener('click', function () {
      var data = collectParams($('#atNewParams'), $('#atNewType').value);
      stepList.push(data);
      renderSteps();
    });
    $('#atClose').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    $('#atGo').addEventListener('click', function () {
      r._note = $('#atNote').value;
      r._steps = stepList.slice();
      overlay.remove();
      addToTodo(r);
    });
  }

  function addToTodo(r) {
    try {
      var g = r.gear;
      var slotCn2 = ({ head: '头', clothes: '身', shoes: '脚' })[g.slot];
      var idx = null;
      if (typeof GEAR_INDEX !== 'undefined') {
        for (var i = 0; i < GEAR_INDEX.length; i++) {
          if (GEAR_INDEX[i].slot === slotCn2 && GEAR_INDEX[i].name === g.name) { idx = GEAR_INDEX[i]; break; }
        }
      }
      var steps = [];
      if (r._steps && r._steps.length) {
        r._steps.forEach(function (st) {
          var item2 = { t: st.t, ok: 0 };
          if (st.t === 'seed' || st.t === 'level') item2.x = st.x || 0;
          if (st.t === 'drink') { item2.d = st.d || undefined; item2.g = st.g; }
          if (st.t === 'chunk' || st.t === 'no_drink' || st.t === 'other') item2.g = st.g;
          if (st.t === 'chunk_replace') { item2.g = st.g; item2.r = st.r; }
          if (st.t === 'other') item2.text = st.text || '';
          var label = '';
          if (st.t === 'seed') label = '更新 ' + (st.x || 0) + ' 次种子后开始';
          else if (st.t === 'level') label = '提升等级到即将升级到 ' + (st.x || 1) + ' 级';
          else if (st.t === 'drink') label = '使用' + skillName(st.d) + '饮料券获得' + skillName(st.g) + '技能';
          else if (st.t === 'chunk') label = '使用' + skillName(st.g) + '碎片获得一个技能';
          else if (st.t === 'chunk_replace') label = '使用' + skillName(st.g) + '碎片替换' + skillName(st.r) + '技能';
          else if (st.t === 'no_drink') label = '不用饮料券获得' + skillName(st.g) + '技能';
          else label = st.text || '';
          item2.raw = label;
          steps.push(item2);
        });
      } else if (!r.mainOnly && r.advance > 0) {
        steps.push({ t: 'seed', x: r.advance, ok: 0, raw: '更新 ' + r.advance + ' 次种子后开始' });
      }
      if (!(r._steps && r._steps.length)) {
        var baseSeed2 = g.seed >>> 0;
        if (r.advance) for (var k2 = 0; k2 < r.advance; k2++) baseSeed2 = advance(baseSeed2);
        var seq = rollSequence(baseSeed2, g.brand, r.drink, (r.subsCount || 0) + 3);
        var subs = (r.targetSubs && r.targetSubs.length) ? r.targetSubs : (g.subs || []).filter(Boolean);
        for (var j = 0; j < subs.length; j++) {
          var rr = seq[j];
          if (!rr) break;
          var drawn = rr.skill;
          steps.push({
            t: r.drink ? 'drink' : 'no_drink',
            d: r.drink || undefined,
            g: drawn,
            ok: 0,
            raw: (r.drink ? '使用' + skillName(r.drink) + '饮料券 获得' : '不使用饮料券 获得') + skillName(drawn) + '技能'
          });
          var want = r.targetSubs && r.targetSubs[j];
          if (r.chunks && want && want !== drawn) {
            steps.push({
              t: 'chunk_replace',
              g: want,
              r: drawn,
              ok: 0,
              raw: '使用' + skillName(want) + '碎片替换' + skillName(drawn) + '技能'
            });
          }
        }
      }
      var item = {
        id: idx ? idx.id : '',
        name: g.name,
        slot: slotCn2,
        file: idx ? idx.file : '',
        drink: r.drink || '',
        target: r._target != null ? r._target : (g.main ? skillName(g.main) : ''),
        note: r._note || '',
        plan: { main: g.main || '', subs: (g.subs || []).slice() },
        steps: steps
      };
      if (typeof GEARS === 'undefined' || !Array.isArray(GEARS)) {
        alert('待完成装备数据未加载');
        return;
      }
      GEARS.push(item);
      if (typeof saveStore === 'function') saveStore();
      if (typeof rekey === 'function') rekey();
      if (typeof render === 'function') render();
      alert('已加入待完成装备：' + g.name);
    } catch (e) {
      alert('加入失败：' + e.message);
    }
  }

  /* ================= 种子预测 ================= */
  function gearChoices() {
    var out = null;
    if (window.GEAR_DATA) {
      var db = window.GEAR_DATA.load();
      if (db && db.gear && Object.keys(db.gear).length) {
        out = Object.keys(db.gear).map(function (k) {
          var g = db.gear[k];
          return { key: k, label: g.name, slot: g.slot, brand: g.brand, seed: g.seed, imported: true };
        });
      }
    }
    if (!out) {
      out = Object.keys(G.gear).map(function (k) {
        var g = G.gear[k];
        return { key: k, label: g.name, slot: g.slot, brand: g.brand, seed: null, imported: false };
      });
    }
    out.sort(function (a, b) { return String(a.label).localeCompare(String(b.label), 'zh'); });
    return out;
  }
  function slotCn(slot) {
    var zh = { head: '头', clothes: '身', shoes: '脚' };
    var en = { head: 'Head', clothes: 'Body', shoes: 'Shoes' };
    if (window.I18N && I18N.lang !== 'zh') return en[slot] || '';
    return zh[slot] || '';
  }

  var seedDrinks = (function () {
    try {
      var raw = JSON.parse(localStorage.getItem('splat3_seed_drinks') || 'null');
      if (Array.isArray(raw)) return raw;
    } catch (e) {}
    return null; // null 表示默认全选
  })();
  function setSeedDrinks(arr) {
    seedDrinks = (arr || []).slice();
    localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
    renderDrinkChips();
  }
  window.activeSeedDrinkList = function(){ return activeSeedDrinks(); };
  function activeSeedDrinks() {
    if (seedDrinks === null) return G.wheel.slice();
    return seedDrinks;
  }
  var GEAR_FILE_MAP = null;
  function gearFileOf(slot, name) {
    if (!GEAR_FILE_MAP && typeof GEAR_INDEX !== 'undefined') {
      GEAR_FILE_MAP = {};
      GEAR_INDEX.forEach(function (x) {
        GEAR_FILE_MAP[x.slot + ':' + x.name] = x.file;
      });
    }
    if (!GEAR_FILE_MAP) return null;
    var cn = slotCn(slot);
    return GEAR_FILE_MAP[cn + ':' + name] || GEAR_FILE_MAP[slot + ':' + name] || null;
  }

  /* 种子预测的界面状态：切页面回来时保持原样 */
  var SEED_UI_KEY = 'splat3_seed_ui';
  function saveSeedUi() {
    try {
      var ui = {
        gearKey: $('#csGear') ? $('#csGear').value : '',
        seed: $('#csSeed') ? $('#csSeed').value : '',
        start: $('#csStart') ? $('#csStart').value : '0',
        slots: $('#csSlots') ? $('#csSlots').value : '10',
        tab: seedTab || 'list'
      };
      localStorage.setItem(SEED_UI_KEY, JSON.stringify(ui));
    } catch (e) {}
  }
  function loadSeedUi() {
    try {
      var raw = localStorage.getItem(SEED_UI_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function renderCsGearImg(c) {
    var el = $('#csGearImg');
    if (!el) return;
    if (!c) {
      el.innerHTML = '<span class="cs-gearimg-ph">?</span>';
      return;
    }
    var g = null;
    if (window.GEAR_DATA) {
      var db = window.GEAR_DATA.load();
      g = db.gear[c.key];
    }
    var file = null;
    if (g && typeof GEAR_INDEX !== 'undefined') {
      for (var i = 0; i < GEAR_INDEX.length; i++) {
        if (GEAR_INDEX[i].slot === ({ head: '头', clothes: '身', shoes: '脚' })[g.slot] && GEAR_INDEX[i].name === g.name) {
          file = GEAR_INDEX[i].file;
          break;
        }
      }
    }
    el.innerHTML = file
      ? '<img src="' + img(file) + '" alt="">'
      : '<span class="cs-gearimg-ph">?</span>';

    renderCsGearSkills(g);
  }

  /* 装备当前技能构成：一个大圆 + 三个小圆，只做展示 */
  function renderCsGearSkills(g) {
    var box = $('#csGearSkills');
    if (!box) return;
    if (!g) { box.innerHTML = ''; return; }
    var main = g.main || '';
    /* 和装备库一致：数据里有几个副技能槽就显示几个，问号表示该孔未解锁 */
    var subs = (g.subs || []).slice(0, 3);
    var cir = function (id, big) {
      var key = (id && G.skills[id] && id !== 'Unknown') ? id : 'Unknown';
      var nm = (window.I18N && I18N.skill(id)) ||
        (G.skills[id] && (G.skills[id].name || G.skills[id].short)) || '';
      return '<span class="cs-cir' + (big ? ' big' : '') + '" title="' +
        esc(nm || (window.I18N && I18N.lang !== 'zh' ? 'Not unlocked' : '未解锁')) + '">' +
        '<img src="' + assetUrl('skill', key + '.png') + '"></span>';
    };
    box.innerHTML = cir(main, true) + subs.map(function (x) { return cir(x, false); }).join('');
  }

  function renderDrinkChips() {
    var el = $('#csDrinks');
    if (!el) return;
    var on = activeSeedDrinks();
    el.innerHTML = G.wheel.map(function (k) {
      return '<div class="chip drinkchip' + (on.indexOf(k) >= 0 ? ' on' : '') + '" data-sdrink="' + k + '">' +
        '<img src="' + assetUrl('skill', k + '.png') + '">' + esc(skillName(k)) + '</div>';
    }).join('') +
      '<button class="ghost" id="csDrinkAll" style="font-size:11px;padding:3px 8px">全选</button>' +
      '<button class="ghost" id="csDrinkNone" style="font-size:11px;padding:3px 8px">清空</button>';
    $$('#csDrinks .drinkchip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = chip.dataset.sdrink;
        var cur = activeSeedDrinks().slice();
        var i = cur.indexOf(v);
        if (i >= 0) cur.splice(i, 1); else cur.push(v);
        seedDrinks = cur;
        localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
        renderDrinkChips();
        refreshSeedView();
      });
    });
    $('#csDrinkAll').addEventListener('click', function () {
      seedDrinks = G.wheel.slice();
      localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
      renderDrinkChips();
      refreshSeedView();
    });
    $('#csDrinkNone').addEventListener('click', function () {
      seedDrinks = [];
      localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
      renderDrinkChips();
      refreshSeedView();
    });
  }

  var seedTab = 'list';
  var seedMode = 'predict';

  function refreshSeedView() {
    var out = $('#csOut');
    if (!out) return;
    if (seedTab === 'list') updateSeed();
    else if (seedTab === 'timeline') {
      if (window.SEED_TIMELINE) window.SEED_TIMELINE.render(out, currentSeedState());
    } else if (seedTab === 'plan') {
      if (window.SEED_PLANNER) window.SEED_PLANNER.render(out, currentSeedState());
    }
  }

  function switchSeedTab(t, applyDefault) {
    seedTab = t;
    saveSeedUi();
    /* 起始槽位 / 技能槽数量只对「显示所有结果」和「时间线」有意义 */
    var sw = $('#csStartWrap'), sl = $('#csSlotsWrap');
    var hide = (t === 'plan');
    if (sw) sw.style.display = hide ? 'none' : '';
    if (sl) sl.style.display = hide ? 'none' : '';
    var goBtn = $('#csGo');
    if (goBtn) goBtn.style.display = hide ? 'none' : '';
    $$('#csTabs .tab').forEach(function (x) { x.classList.remove('on'); });
    $$('#csTabs .tab').forEach(function (x) { if (x.dataset.stab === t) x.classList.add('on'); });
    var out = $('#csOut');
    if (!out) return;
    if (applyDefault) {
      setSeedDrinks(t === 'list' ? [] : G.wheel.slice());
    }
    if (t === 'list') updateSeed();
    else if (t === 'timeline') {
      if (window.SEED_TIMELINE) window.SEED_TIMELINE.render(out, currentSeedState());
      else out.innerHTML = '<div class="hint">时间线模块未加载。</div>';
    } else if (t === 'plan') {
      if (window.SEED_PLANNER) window.SEED_PLANNER.render(out, currentSeedState());
      else out.innerHTML = '<div class="hint">路线模块未加载。</div>';
    }
  }

  function switchSeedMode(m) {
    seedMode = m;
    $$('#csModes .tab').forEach(function (x) { x.classList.remove('on'); });
    $$('#csModes .tab').forEach(function (x) { if (x.dataset.smode === m) x.classList.add('on'); });
    var p = $('#csPredict'), f = $('#csFilter');
    if (p) p.style.display = m === 'predict' ? '' : 'none';
    if (f) f.style.display = m === 'filter' ? '' : 'none';
  }

  function searchBestGear(db, target, drink, maxSteps) {
    var out = [];
    var list = window.GEAR_DATA ? window.GEAR_DATA.list(db) : [];
    list.forEach(function (g) {
      if (g.seed == null || !g.brand) return;
      var need = target.filter(Boolean).length;
      if (!need) return;
      var baseSeed = g.seed;
      for (var start = 0; start <= maxSteps; start++) {
        if (start > 0) baseSeed = advance(baseSeed);
        var seq = rollSequence(baseSeed, g.brand, drink, target.length);
        var ok = true;
        for (var i = 0; i < target.length; i++) {
          if (!target[i]) continue;
          if (seq[i].skill !== target[i]) { ok = false; break; }
        }
        if (ok) { out.push({ gear: g, advance: start }); break; }
      }
    });
    out.sort(function (a, b) { return a.advance - b.advance; });
    return out;
  }

  /* 路线代价：起始推进 + 每步操作（喝/不喝各算一步，碎片替换按设置加惩罚） */
  function routeCost(advance, steps) {
    var pen = (typeof window.chunkPenalty === 'function') ? window.chunkPenalty() : 5;
    var cost = advance;
    var drinks = 0, chunks = 0;
    (steps || []).forEach(function (st) {
      cost += 1;
      if (st.t === 'draw') { if (st.drink) drinks++; }
      else if (st.t === 'chunk' || st.t === 'chunk_replace') { chunks++; cost += pen; }
    });
    return { cost: cost, drinks: drinks, chunks: chunks, steps: (steps || []).length };
  }

  /* 在允许的饮料券集合里逐槽搜索路线（每步可以换不同的券） */
  function searchRoute(seed, brandId, target, allowChunks, maxScan, drinkPool, fixedOrder, baseSubs) {
    /* 空位（问号）不参与计算 */
    target = (target || []).filter(function (x) { return x && x !== 'Unknown'; });
    if (!target.length) return null;
    var pool = drinkPool || ((typeof window.activeSeedDrinkList === 'function') ? window.activeSeedDrinkList() : []);
    var opts = [null].concat(pool);
    var need = target.length;
    var best = null;
    var pen = (typeof window.chunkPenalty === 'function') ? window.chunkPenalty() : 5;
    var baseCount = {};
    (baseSubs || []).forEach(function (k) { if (k) baseCount[k] = (baseCount[k] || 0) + 1; });
    /* 每个目标技能需要几个（1.3 就是同一个技能三次），无序模式下按数量算 */
    var needCount = {};
    target.forEach(function (x) { needCount[x] = (needCount[x] || 0) + 1; });

    /* roll 结果缓存：同一 (种子, 饮料) 在搜索中会被反复访问 */
    var rollCache = {};

    function roll(s, d) {
      var key = s + '|' + (d || '');
      var v = rollCache[key];
      if (v === undefined) {
        v = nextRoll(s, brandId, d);
        rollCache[key] = v;
      }
      return v;
    }

    /* 同等代价下的优先顺序：
       更新种子次数少 → 使用的饮料种类少 → 饮料券张数少 → 碎片次数少 */
    function better(a, b) {
      if (!b) return true;
      if (a.cost !== b.cost) return a.cost < b.cost;
      if ((a.advance || 0) !== (b.advance || 0)) return (a.advance || 0) < (b.advance || 0);
      if ((a.drinkKinds || 0) !== (b.drinkKinds || 0)) return (a.drinkKinds || 0) < (b.drinkKinds || 0);
      if ((a.drinks || 0) !== (b.drinks || 0)) return (a.drinks || 0) < (b.drinks || 0);
      if ((a.chunks || 0) !== (b.chunks || 0)) return (a.chunks || 0) < (b.chunks || 0);
      return false;
    }

    /* 用 push/pop 复用同一个数组，避免每层 concat 复制 */
    var steps = [];

    function dfs(i, s, adv, cost, drinks, chunks, hits, matched, added) {
      if (i >= need) {
        if (!hits) return;
        var kinds = {}, drinkCount = {}, fragUsed = {}, fragTotal = 0;
        for (var si = 0; si < steps.length; si++) {
          var sx = steps[si];
          if (sx.t === 'draw' && sx.drink) {
            kinds[sx.drink] = 1;
            drinkCount[sx.drink] = (drinkCount[sx.drink] || 0) + 1;
          } else if (sx.t === 'chunk' || sx.t === 'chunk_replace') {
            /* 碎片消耗：第 1 次 10 个，第 2 次 20 个，以此类推 */
            var had0 = baseCount[sx.skill] || 0;
            fragTotal += 10 * (had0 + (fragUsed[sx.skill] || 0) + 1);
            fragUsed[sx.skill] = (fragUsed[sx.skill] || 0) + 1;
          }
        }
        var rec = {
          advance: adv, seedAfter: null, steps: steps.slice(),
          cost: cost, drinks: drinks, chunks: chunks, hits: hits,
          drinkKinds: Object.keys(kinds).length,
          drinkCount: drinkCount,
          fragments: fragTotal
        };
        if (better(rec, best)) best = rec;
        return;
      }
      if (best && cost >= best.cost + pen) return;

      for (var k = 0; k < opts.length; k++) {
        var d = opts[k];
        var r = roll(s, d);
        var drawn = r.skill;

        var isHit, needSkill = null, nextMatched = matched;
        if (fixedOrder) {
          isHit = (drawn === target[i]);
          if (!isHit) needSkill = target[i];
        } else {
          /* 还需要这个技能（数量没凑够）才算命中 */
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

        steps.push({ t: 'draw', drink: d, skill: drawn });
        var nc = cost + 1;
        var nd = drinks + (d ? 1 : 0);

        if (isHit && drawn) {
          dfs(i + 1, r.seed, adv, nc, nd, chunks, hits + 1, nextMatched, added);
        } else if (allowChunks && needSkill) {
          /* 碎片不设次数上限，但代价随使用次数翻倍，自然会倾向少用 */
          var had = baseCount[needSkill] || 0;
          var used = 0;
          for (var q = 0; q < steps.length; q++) {
            var st0 = steps[q];
            if (st0.t !== 'draw' && st0.skill === needSkill) used++;
          }
          var matchedAfter = matched;
          if (!fixedOrder) {
            matchedAfter = {};
            for (var mk3 in matched) matchedAfter[mk3] = matched[mk3];
            matchedAfter[needSkill] = (matchedAfter[needSkill] || 0) + 1;
          }
          steps.push({ t: 'chunk_replace', skill: needSkill, replace: drawn });
          dfs(i + 1, r.seed, adv, nc + pen * (had + used + 1), nd, chunks + 1, hits, matchedAfter, added);
          steps.pop();
        }
        steps.pop();
      }
    }

    var seed0 = seed >>> 0;
    /* 单轮全量搜索：对每个起始推进步数都跑一遍完整 DFS，
       保证不会因为「先搜某一批饮料」而漏掉喝饮料直接命中的更优路线。 */
    for (var adv = 0; adv <= maxScan; adv++) {
      if (best && adv + need >= best.cost) break;
      var base = seed0;
      for (var t = 0; t < adv; t++) base = advance(base);
      dfs(0, base, adv, adv, 0, 0, 0, {}, {});
      if (best && best.cost <= adv + need) break;
    }
    if (best) {
      var b0 = seed0;
      for (var t2 = 0; t2 < best.advance; t2++) b0 = advance(b0);
      best.seedAfter = b0;
    }
    return best;
  }

  /* ================= 最优装备筛选 ================= */
  /* drinks 为空数组表示「不喝饮料」，与种子预测的默认行为一致；
   勾选饮料后才会在「喝这瓶」的前提下寻找路线 */
  var filterState = { main: null, subs: [null, null, null], drinks: G.wheel.slice(), allowChunks: true, excludeDone: true, excludeTodo: true, fixedOrder: false, slots: [] };

  /* 目标技能圆圈的选择窗：
     - 小技能（副技能池）一行
     - 大技能多一行：主技能专属，按头/身/脚用竖线分组
     允许连续点选：点第一个后自动跳到下一个圆圈，直到填满 */
  function skillPickDialog(current, cb, opts) {
    opts = opts || {};
    var rows = [{ ids: ['Unknown'].concat(SUB_POOL) }];
    if (opts.allowMain) {
      rows.push({ groups: [
        { ids: MAIN_GROUPS[0].ids },
        { ids: MAIN_GROUPS[1].ids },
        { ids: MAIN_GROUPS[2].ids }
      ] });
    }
    var extra =
      '<div class="sp-extra">' +
      '<div class="sp-line"><button class="ghost" id="spClear">设为不限</button>' +
      '<button class="ghost" id="spUnknown">设为 Unknown</button></div>' +
      '</div>';
    var overlay = window.SKILL_PICKER.open({
      title: opts.title || '选择技能',
      rows: rows,
      extraHtml: extra,
      multi: false,
      onPick: function (id) { cb(id === 'Unknown' ? 'Unknown' : id); }
    });
    var clr = overlay.querySelector('#spClear');
    if (clr) clr.addEventListener('click', function () { overlay.remove(); cb(null); });
    var unk = overlay.querySelector('#spUnknown');
    if (unk) unk.addEventListener('click', function () { overlay.remove(); cb('Unknown'); });
  }

  function filterCircleHtml(id, big, skill) {
    var key = (skill && skill !== 'Unknown' && G.skills[skill]) ? skill : 'Unknown';
    var anyLabel = (window.I18N && I18N.lang !== 'zh') ? 'Any' : '不限';
    return '<button class="ba-cell' + (big ? ' main' : '') + '" data-fc="' + id + '" title="' +
      esc(skill ? skillName(skill) : anyLabel) + '">' +
      '<img src="' + assetUrl('skill', key + '.png') + '"></button>';
  }

  /* 还原缓存结果后重新绑定「带入预测 / 展开详情 / 加入待完成」等事件 */
  function restoreFilterHandlers() {
    $$('#flOut .fl-name').forEach(function (el) {
      el.style.cursor = 'pointer';
      if (el.dataset.bound) return;
      el.dataset.bound = '1';
      el.addEventListener('click', function () {
        var tr = el.closest('tr');
        var idx = tr.dataset.fi;
        var d = document.querySelector('.fl-detail[data-fd="' + idx + '"]');
        if (d) d.style.display = d.style.display === 'none' ? '' : 'none';
      });
    });
    $$('#flOut button[data-use2]').forEach(function (b) {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var r = filterState.lastShown && filterState.lastShown[+b.dataset.use2];
        if (!r) return;
        switchSeedMode('predict');
        var sel = $('#csGear');
        if (sel) {
          for (var i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === r.gear.slot + ':' + r.gear.name) { sel.value = sel.options[i].value; break; }
          }
          var c2 = gearChoices().filter(function (x) { return x.key === sel.value; })[0];
          if (c2) {
            if ($('#csGearSearch')) {
              $('#csGearSearch').value = (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(c2.label) : c2.label;
            }
            renderCsGearImg(c2);
          }
        }
        var inp = $('#csSeed');
        if (inp) inp.value = '0x' + r.gear.seed.toString(16).toUpperCase();
        var st = $('#csStart');
        if (st) st.value = r.advance || 0;
        var used = {};
        (r.steps || []).forEach(function (st2) { if (st2.t === 'draw' && st2.drink) used[st2.drink] = 1; });
        setSeedDrinks(Object.keys(used));
        saveSeedUi();
        switchSeedTab('list');
      });
    });
    $$('#flOut button[data-addtodo]').forEach(function (b) {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var r = filterState.lastShown && filterState.lastShown[+b.dataset.addtodo];
        if (r) showAddTodoDialog(r);
      });
    });
  }

  function renderFilter() {
    var el = $('#csFilter');
    if (!el) return;
    var drinkBoxes = G.wheel.map(function (k) {
      var on = filterState.drinks.indexOf(k) >= 0;
      return '<div class="chip drinkchip' + (on ? ' on' : '') + '" data-drink="' + k + '">' +
        '<img src="' + assetUrl('skill', k + '.png') + '">' + esc(skillName(k)) + '</div>';
    }).join('');

    el.innerHTML =
      '<div class="bar col">' +
      '<div class="frow"><label>目标技能</label>' +
      '<div class="filt-circles">' +
      filterCircleHtml('main', true, filterState.main) +
      filterCircleHtml('sub0', false, filterState.subs[0]) +
      filterCircleHtml('sub1', false, filterState.subs[1]) +
      filterCircleHtml('sub2', false, filterState.subs[2]) +
      '</div>' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px;margin-left:12px">' +
      '<span class="sw"><input type="checkbox" id="flFixed"' + (filterState.fixedOrder ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>固定技能顺序</label>' +
      '</div>' +
      '</div>' +
      '<div class="frow"><label>部位</label><div class="grp" id="flSlots">' +
      [['head', '头'], ['clothes', '身'], ['shoes', '脚']].map(function (p2) {
        var on = filterState.slots.indexOf(p2[0]) >= 0;
        return '<div class="chip ' + (on ? 'on' : '') + '" data-flslot="' + p2[0] + '">' + p2[1] + '</div>';
      }).join('') + '</div>' +
      '<div class="frow"><label>饮料券</label><div class="drinkrow">' + drinkBoxes + '</div></div>' +
      '<div class="frow"><label>显示数量</label>' +
      '<input type="number" id="flCount" value="10" min="1" max="100" style="width:70px">' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px">' +
      '<span class="sw"><input type="checkbox" id="flChunks"' + (filterState.allowChunks ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>允许使用碎片</label>' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px">' +
      '<span class="sw"><input type="checkbox" id="flExTodo"' + (filterState.excludeTodo ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>排除待完成装备</label>' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px">' +
      '<span class="sw"><input type="checkbox" id="flExDone"' + (filterState.excludeDone ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>排除已完成装备</label>' +
      '<button class="primary" id="flGo">筛选</button>' +
      '<button class="ghost" id="flReset">重置条件</button></div>' +
      '</div><div id="flOut"></div>';

    $$('[data-fc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.fc;
        var isMain = id === 'main';
        var startAt = isMain ? 0 : (+id.slice(3)) + 1;
        var anchor = b.closest('.frow') || b.parentNode;
        /* 主技能可选专属大技能（两行）；副技能只可能是通用技能（一行） */
        var rows = [{ ids: ['Unknown'].concat(SUB_POOL) }];
        if (isMain) {
          rows.push({ groups: [
            { ids: MAIN_GROUPS[0].ids },
            { ids: MAIN_GROUPS[1].ids },
            { ids: MAIN_GROUPS[2].ids }
          ] });
        }
        var writeAt = startAt;
        window.inlineSkillBar(anchor, rows, function (v) {
          if (writeAt > 3) return;
          if (writeAt === 0) filterState.main = v || null;
          else filterState.subs[writeAt - 1] = v || null;
          /* 主技能已定，后面的槽位只可能是通用技能 → 展开条收成一行 */
          if (writeAt === 0) {
            var bar0 = document.querySelector('.inline-skillbar');
            if (bar0) {
              bar0.querySelectorAll('.sp-row').forEach(function (r, ri) { if (ri > 0) r.remove(); });
            }
          }
          /* 只刷新圆圈图标 */
          $$('[data-fc]').forEach(function (btn) {
            var bid = btn.dataset.fc;
            var val = bid === 'main' ? filterState.main : filterState.subs[+bid.slice(3)];
            var key = (val && val !== 'Unknown' && G.skills[val]) ? val : 'Unknown';
            var im = btn.querySelector('img');
            if (im) im.src = assetUrl('skill', key + '.png');
            var anyLabel = (window.I18N && I18N.lang !== 'zh') ? 'Any' : '不限';
            btn.title = (val && val !== 'Unknown') ? skillName(val) : anyLabel;
          });
          writeAt++;
          if (writeAt > 3) {
            var bar = document.querySelector('.inline-skillbar');
            if (bar) bar.remove();
          }
        });
      });
    });

    /* 切页面回来时还原上次的筛选结果 */
    if (filterState.lastHtml) {
      var outEl = $('#flOut');
      if (outEl) {
        outEl.innerHTML = filterState.lastHtml;
        restoreFilterHandlers();
      }
    }

    $$('.drinkchip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = chip.dataset.drink;
        var i = filterState.drinks.indexOf(v);
        if (i >= 0) { filterState.drinks.splice(i, 1); chip.classList.remove('on'); }
        else { filterState.drinks.push(v); chip.classList.add('on'); }
      });
    });

    $('#flReset').addEventListener('click', function () {
      filterState = { main: null, subs: [null, null, null], drinks: G.wheel.slice(), allowChunks: true, excludeDone: true, excludeTodo: true, fixedOrder: false, slots: [] };
      renderFilter();
    });

    $$('#flSlots .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = chip.dataset.flslot;
        var i = filterState.slots.indexOf(v);
        if (i >= 0) filterState.slots.splice(i, 1);
        else filterState.slots.push(v);
        chip.classList.toggle('on');
      });
    });
    var fc = $('#flChunks');
    if (fc) fc.addEventListener('change', function () { filterState.allowChunks = fc.checked; });
    var ex = $('#flExDone');
    if (ex) ex.addEventListener('change', function () { filterState.excludeDone = ex.checked; });
    var exTodo = $('#flExTodo');
    if (exTodo) exTodo.addEventListener('change', function () { filterState.excludeTodo = exTodo.checked; });
    var fixedSw = $('#flFixed');
    if (fixedSw) fixedSw.addEventListener('change', function () { filterState.fixedOrder = fixedSw.checked; });
    $('#flGo').addEventListener('click', runFilter);
    try {
      if (new URLSearchParams(location.search).get('sim') === 'runfilter') {
        setTimeout(function () {
          filterState.subs = ['MainInk_Save', 'MainInk_Save', null];
          runFilter();
          setTimeout(function () {
            var n = document.querySelector('.fl-name');
            if (n) n.click();
          }, 400);
        }, 500);
      }
    } catch (e) {}
  }

  function isTodoGear(g) {
    if (typeof GEARS === 'undefined' || !Array.isArray(GEARS)) return false;
    var cn = slotCn(g.slot);
    return GEARS.some(function (x) { return x.name === g.name && x.slot === cn; });
  }

  function isDoneGear(g) {
    if (typeof DONE === 'undefined' || !Array.isArray(DONE)) return false;
    var cn = slotCn(g.slot);
    return DONE.some(function (d) { return d.name === g.name && d.slot === cn; });
  }

  function runFilter() {
    var db = window.GEAR_DATA ? window.GEAR_DATA.load() : null;
    var withSeed = db ? window.GEAR_DATA.list(db).filter(function (g) { return g.seed != null && g.brand; }).length : 0;
    if (!withSeed) {
      $('#flOut').innerHTML = '<div class="hint">装备库里还没有带种子的装备。</div>';
      return;
    }
    /* 问号表示「不限」，不能被当成真实的 Unknown 技能去匹配 */
    var subs = filterState.subs.filter(function (x) { return x && x !== 'Unknown'; });
    if (filterState.main === 'Unknown') filterState.main = null;
    if (!filterState.main && !subs.length) {
      $('#flOut').innerHTML = '<div class="hint">至少指定一个主技能或副技能。</div>';
      return;
    }
    var n = Math.max(1, Math.min(100, +$('#flCount').value || 10));
    var all = window.GEAR_DATA.list(db);
    if (filterState.excludeTodo) {
      all = all.filter(function (g) { return !isTodoGear(g); });
    }
    if (filterState.excludeDone && typeof DONE !== 'undefined' && Array.isArray(DONE)) {
      all = all.filter(function (g) { return !isDoneGear(g); });
    }
    if (filterState.slots.length) {
      all = all.filter(function (g) { return filterState.slots.indexOf(g.slot) >= 0; });
    }
    // 主技能限制
    var candidates = filterState.main
      ? all.filter(function (g) { return g.main === filterState.main; })
      : all.slice();

    var totalMatched = candidates.length;
    if (filterState.main && !totalMatched) {
      $('#flOut').innerHTML = '<div class="hint">装备库里没有主技能是「' + esc(skillName(filterState.main)) + '」的装备。</div>';
      return;
    }

    var best = [];
    if (subs.length) {
      /* 饮料券筛选表示「允许使用这些券」：不喝饮料永远在候选里，勾选的券追加进来；
         没勾的券不会参与比较（对应的路线不会被搜到） */
      var allowChunks = !!filterState.allowChunks;
      var byKey = {};
      candidates.forEach(function (g) {
        if (g.seed == null || !g.brand) return;
        var rec = searchRoute(g.seed, g.brand, subs, allowChunks, 30, filterState.drinks || [], filterState.fixedOrder, g.subs || []);
        if (!rec) return;
        rec.gear = g;
        rec.drink = rec.drink || null;
        rec.targetSubs = subs.slice();
        byKey[g.slot + ':' + g.name] = rec;
      });
      best = Object.keys(byKey).map(function (k) { return byKey[k]; });
      best.sort(function (a, b) {
        return (a.cost || 0) - (b.cost || 0)
          || (a.advance || 0) - (b.advance || 0)
          || (a.drinkKinds || 0) - (b.drinkKinds || 0)
          || (a.drinks || 0) - (b.drinks || 0)
          || (a.chunks || 0) - (b.chunks || 0);
      });
    } else {
      // 只限主技能
      best = candidates.filter(function (g) { return g.seed != null; })
        .map(function (g) { return { gear: g, advance: 0, drink: null, mainOnly: true }; });
    }

    if (!best.length) {
      $('#flOut').innerHTML = '<div class="hint">没有找到符合条件的装备。</div>';
      return;
    }
    var shown = best.slice(0, n);
    filterState.lastShown = shown;
    function gearImg(g) {
      var slotCn2 = ({ head: '头', clothes: '身', shoes: '脚' })[g.slot];
      var file = null;
      if (typeof GEAR_INDEX !== 'undefined') {
        for (var i = 0; i < GEAR_INDEX.length; i++) {
          if (GEAR_INDEX[i].slot === slotCn2 && GEAR_INDEX[i].name === g.name) { file = GEAR_INDEX[i].file; break; }
        }
      }
      return file ? '<img class="fl-gearimg" src="' + img(file) + '">'
        : '<span class="fl-gearimg ph">?</span>';
    }
    var __flHtml = ('<div class="calc-note">' +
        ((window.I18N && I18N.lang !== 'zh')
          ? (totalMatched + ' gear matched the main ability, ' + best.length + ' of them meet the sub/step requirements; showing ' +
             shown.length + ' (click a gear name to expand the steps):')
          : ('主技能匹配 ' + totalMatched + ' 件，其中符合副技能/操作要求 ' + best.length + ' 件，显示前 ' + shown.length +
             ' 件（点装备名可展开操作）：')) + '</div>' +
      '<table class="calc-table fl-table"><thead><tr><th>装备</th><th>品牌</th><th>当前种子</th><th>需更新</th><th>饮料券</th><th>碎片</th><th>操作</th></tr></thead><tbody>' +
      shown.map(function (r, i) {
        var lines = [];
        if (!r.mainOnly) {
          var baseSeed3 = r.gear.seed >>> 0;
          if (r.advance) for (var k3 = 0; k3 < r.advance; k3++) baseSeed3 = advance(baseSeed3);
          var seq = null;
          if (!r.steps) seq = rollSequence(baseSeed3, r.gear.brand, r.drink, subs.length);
          var n0 = 1;
          if (r.advance > 0) {
            lines.push(n0 + '. 更新 ' + r.advance + ' 次种子，从 <span class="mono">0x' +
              (baseSeed3 >>> 0).toString(16) + '</span> 开始（确保此时没有附加技能）');
          } else {
            lines.push(n0 + '. 从当前种子 <span class="mono">0x' +
              (r.gear.seed >>> 0).toString(16) + '</span> 直接开始（确保此时没有附加技能）');
          }
          n0++;
          if (r.steps && r.steps.length) {
            r.steps.forEach(function (st) {
              var text;
              if (st.t === 'chunk' || st.t === 'chunk_replace') {
                text = st.replace
                  ? ('使用' + skillIcon(st.skill, 18) + '碎片替换' + skillIcon(st.replace, 18) + '技能')
                  : ('使用' + skillIcon(st.skill, 18) + '碎片 获得' + skillIcon(st.skill, 18) + '技能');
              } else if (st.drink) {
                text = '使用' + skillIcon(st.drink, 18) + '饮料券 获得' + skillIcon(st.skill, 18) + '技能';
              } else {
                text = '不使用饮料券 获得' + skillIcon(st.skill, 18) + '技能';
              }
              lines.push(n0 + '. ' + text);
              n0++;
            });
          } else {
            for (var j = 0; j < subs.length; j++) {
              var rr = seq && seq[j];
              if (!rr) break;
              var drawn = rr.skill;
              lines.push(n0 + '. ' + (r.drink
                ? ('使用' + skillIcon(r.drink, 18) + '饮料券 获得' + skillIcon(drawn, 18) + '技能')
                : ('不使用饮料券 获得' + skillIcon(drawn, 18) + '技能')));
              n0++;
              var want = r.targetSubs && r.targetSubs[j];
              if (r.chunks && want && want !== drawn) {
                lines.push(n0 + '. 使用' + skillIcon(want, 18) + '碎片替换' + skillIcon(drawn, 18) + '技能');
                n0++;
              }
            }
          }
        } else {
          lines.push((window.I18N && I18N.lang !== 'zh')
            ? '1. Main ability matched, no sub abilities planned'
            : '1. 主技能匹配，暂无副技能规划');
        }
        var rows = lines.map(function (t) { return '<div class="calc-note">' + t + '</div>'; }).join('');
        return '<tr class="fl-row" data-fi="' + i + '">' +
          '<td><div class="fl-name">' + gearImg(r.gear) + '<span>' + esc(gearDisplayName(r.gear.name)) + '</span>' +
          '<span class="calc-ap">' + esc(slotCn(r.gear.slot)) + '</span>' +
          (isDoneGear(r.gear) ? '<span class="calc-rate">已完成装备</span>' : '') +
          (isTodoGear(r.gear) ? ' <span class="calc-rate">待完成装备</span>' : '') + '</div></td>' +
          '<td><span class="fl-brand">' +
            (r.gear.brand ? '<img src="' + assetUrl('brand', r.gear.brand + '.png') + '">' : '') +
            esc(brandDisplayName(r.gear.brand, (G.brands[r.gear.brand] || {}).name || '')) + '</span></td>' +
          '<td class="num mono">0x' + r.gear.seed.toString(16) + '</td>' +
          '<td class="num">' + (r.mainOnly ? '—' : r.advance) + '</td>' +
          '<td><span class="fl-drink">' + (function () {
            var dc = r.drinkCount || {};
            var keys = Object.keys(dc);
            if (!keys.length) return '<span class="hint">—</span>';
            return keys.map(function (k) {
              return '<span class="fl-dk">' + skillIcon(k, 16) + '×' + dc[k] + '</span>';
            }).join('');
          })() + '</span></td>' +
          '<td class="num">' + (r.fragments ? r.fragments : '—') + '</td>' +
          '<td><button class="ghost" data-use2="' + i + '">带入预测</button></td></tr>' +
          '<tr class="fl-detail" data-fd="' + i + '" style="display:none"><td colspan="7">' + rows +
          '<div style="margin-top:8px"><button class="primary" data-addtodo="' + i + '">编辑并加入待完成</button></div></td></tr>';
      }).join('') + '</tbody></table>');
    $('#flOut').innerHTML = __flHtml;
    filterState.lastHtml = __flHtml;

    try {
      if (new URLSearchParams(location.search).get('sim') === 'fl') {
        setTimeout(function () {
          var name = document.querySelector('.fl-name');
          if (name) name.click();
        }, 300);
      }
    } catch (e) {}
    $$('.fl-name').forEach(function (el) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', function () {
        var tr = el.closest('tr');
        var idx = tr.dataset.fi;
        var d = document.querySelector('.fl-detail[data-fd="' + idx + '"]');
        if (d) d.style.display = d.style.display === 'none' ? '' : 'none';
      });
    });
    $$('#flOut button[data-addtodo]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = shown[+b.dataset.addtodo];
        if (r) showAddTodoDialog(r);
      });
    });
    $$('#flOut button[data-use2]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = shown[+b.dataset.use2];
        switchSeedMode('predict');
        var sel = $('#csGear');
        if (sel) {
          for (var i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === r.gear.slot + ':' + r.gear.name) { sel.value = sel.options[i].value; break; }
          }
          /* 同步图标、名称和当前技能圆圈 */
          var c2 = gearChoices().filter(function (x) { return x.key === sel.value; })[0];
          if (c2) {
            if ($('#csGearSearch')) {
              $('#csGearSearch').value = (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(c2.label) : c2.label;
            }
            renderCsGearImg(c2);
          }
        }
        var inp = $('#csSeed');
        if (inp) inp.value = '0x' + r.gear.seed.toString(16).toUpperCase();
        var st = $('#csStart');
        if (st) st.value = r.advance || 0;
        /* 逐槽路线可能用了多瓶券：把用到的券都勾上，避免预测只算其中一瓶 */
        var used = {};
        (r.steps || []).forEach(function (st) { if (st.t === 'draw' && st.drink) used[st.drink] = 1; });
        setSeedDrinks(Object.keys(used));
        saveSeedUi();
        switchSeedTab('list');
      });
    });
  }

  function renderSeed() {
    var root = $('#calcSeedBody');
    if (!root) return;
    var choices = gearChoices();
    var opts = choices.map(function (c) {
      var dn = (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(c.label) : c.label;
      return '<option value="' + esc(c.key) + '">' + esc(dn) + '（' + esc(slotCn(c.slot)) + '）</option>';
    }).join('');

    root.innerHTML =
      '<div class="tabs" id="csModes" style="margin-bottom:12px">' +
      '<div class="tab' + (seedMode === 'predict' ? ' on' : '') + '" data-smode="predict">装备种子预测</div>' +
      '<div class="tab' + (seedMode === 'filter' ? ' on' : '') + '" data-smode="filter">最优装备筛选</div>' +
      '</div>' +
      '<div id="csPredict">' +
      '<div class="bar col">' +
      '<div class="frow" id="csRow1">' +
      '<div class="grp grow"><label>装备</label>' +
      '<span id="csGearImg" class="cs-gearimg"></span>' +
      '<div class="gsearch"><input type="text" id="csGearSearch" placeholder="搜索装备名…" style="width:220px">' +
      '<div class="gsearch-list" id="csGearList"></div></div>' +
      '<span id="csGearSkills" class="cs-cirs"></span>' +
      '<select id="csGear" style="display:none">' + opts + '</select></div>' +
      '<div class="grp"><label>当前种子</label>' +
      '<input type="text" id="csSeed" class="mono" placeholder="0x00000000" style="width:150px"></div>' +
      '</div>' +
      '<div class="frow"><div class="grp grow"><label>饮料券</label><div class="drinkrow" id="csDrinks"></div></div></div>' +
      '<div class="frow" id="csOptions">' +
      '<div class="grp" id="csStartWrap"><label>起始槽位</label><input type="number" id="csStart" value="0" min="0" max="12" style="width:70px"></div>' +
      '<div class="grp" id="csSlotsWrap"><label>技能槽数量</label><input type="number" id="csSlots" value="10" min="1" max="20" style="width:70px"></div>' +
      '<button class="primary" id="csGo">刷新</button>' +
      '<span class="hint" id="csHint"></span>' +
      '</div>' +
      '<div class="tabs" id="csTabs" style="margin:4px 0 0">' +
      '<div class="tab' + (seedTab === 'list' ? ' on' : '') + '" data-stab="list">显示所有结果</div>' +
      '<div class="tab' + (seedTab === 'timeline' ? ' on' : '') + '" data-stab="timeline">时间线</div>' +
      '<div class="tab' + (seedTab === 'plan' ? ' on' : '') + '" data-stab="plan">获取特定技能</div>' +
      '</div>' +
      '</div>' +
      '<div id="csOut" class="calc-out"></div>' +
      '</div>' +
      '<div id="csFilter" style="display:none"></div>';

    renderFilter();
    (function(){
      var hide = (seedTab === 'plan');
      var sw = $('#csStartWrap'), sl = $('#csSlotsWrap');
      if (sw) sw.style.display = hide ? 'none' : '';
      if (sl) sl.style.display = hide ? 'none' : '';
      var gb = $('#csGo');
      if (gb) gb.style.display = hide ? 'none' : '';
    })();
    $('#csGo').addEventListener('click', function () { refreshSeedView(); });
    $('#csSeed').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { saveSeedUi(); refreshSeedView(); }
    });
    $('#csSeed').addEventListener('change', saveSeedUi);
    var _st = $('#csStart'); if (_st) _st.addEventListener('change', saveSeedUi);
    var _sl = $('#csSlots'); if (_sl) _sl.addEventListener('change', saveSeedUi);
    $('#csGear').addEventListener('change', function () {
      var c = choices.filter(function (x) { return x.key === $('#csGear').value; })[0];
      if (c && c.seed != null) $('#csSeed').value = '0x' + c.seed.toString(16).toUpperCase();
      renderCsGearImg(c);
      saveSeedUi();
      refreshSeedView();
    });
    renderDrinkChips();
    /* 初始不预选装备：显示问号图标和占位提示，引导用户主动选择 */
    renderCsGearImg(null);
    if ($('#csGearSearch')) $('#csGearSearch').placeholder = '请输入装备名';
    (function initGearSearch() {
      var inp = $('#csGearSearch'), list = $('#csGearList'), sel = $('#csGear');
      if (!inp || !list || !sel) return;
      inp.value = '';
      function close() { list.style.display = 'none'; }
      function dispName(c) { return gearDisplayName(c.label); }
      function fill(q, show) {
        var hits = choices.filter(function (c) {
          if (!q) return true;
          return c.label.indexOf(q) >= 0 || slotCn(c.slot).indexOf(q) >= 0 || dispName(c).toLowerCase().indexOf(q.toLowerCase()) >= 0;
        }).slice(0, 200);
        list.innerHTML = hits.map(function (c) {
          var f = gearFileOf(c.slot, c.label);
          return '<div class="gsearch-item" data-key="' + esc(c.key) + '">' +
            (f ? '<img class="gs-ico" src="' + img(f) + '">'
               : '<span class="gs-ico ph">?</span>') +
            '<span class="gs-name">' + esc(dispName(c)) + '</span>' +
            '<span class="hint">' + esc(slotCn(c.slot)) + '</span></div>';
        }).join('') || '<div class="hint" style="padding:6px 10px">没有匹配</div>';
        list.querySelectorAll('.gsearch-item').forEach(function (it) {
          it.addEventListener('click', function () {
            var c = choices.filter(function (x) { return x.key === it.dataset.key; })[0];
            if (c) pick(c);
          });
        });
        list.style.display = show ? 'block' : 'none';
      }
      fill('', false);
      function pick(c) {
        sel.value = c.key;
        inp.value = (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(c.label) : c.label;
        if (c.seed != null) $('#csSeed').value = '0x' + c.seed.toString(16).toUpperCase();
        renderCsGearImg(c);
        saveSeedUi();
        close();
        refreshSeedView();
      }
      inp.addEventListener('input', function () { fill(inp.value.trim(), true); });
      inp.addEventListener('focus', function () { fill('', true); });
      try {
        if (new URLSearchParams(location.search).get('sim') === 'gsearch') {
          setTimeout(function () { inp.focus(); }, 300);
        }
      } catch (e) {}
      document.addEventListener('click', function (e) {
        if (!e.target.closest || !e.target.closest('.gsearch')) close();
      });
    })();
    /* 恢复上次的界面状态（装备、种子、页签） */
    (function restoreSeedUi() {
      var ui = loadSeedUi();
      if (!ui) return;
      var sel = $('#csGear');
      if (ui.gearKey && sel) {
        for (var i = 0; i < sel.options.length; i++) {
          if (sel.options[i].value === ui.gearKey) { sel.value = ui.gearKey; break; }
        }
        var c = choices.filter(function (x) { return x.key === ui.gearKey; })[0];
        if (c) {
          if ($('#csGearSearch')) $('#csGearSearch').value = gearDisplayName(c.label);
          renderCsGearImg(c);
        }
      }
      if (ui.seed && $('#csSeed')) $('#csSeed').value = ui.seed;
      if (ui.start && $('#csStart')) $('#csStart').value = ui.start;
      if (ui.slots && $('#csSlots')) $('#csSlots').value = ui.slots;
      if (ui.tab && ui.tab !== 'list') {
        setTimeout(function () { switchSeedTab(ui.tab, false); }, 0);
      }
    })();

    $$('#csTabs .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        if (seedTab === t.dataset.stab) {
          seedTab = null;
          $$('#csTabs .tab').forEach(function (x) { x.classList.remove('on'); });
          $('#csOut').innerHTML = '<div class="hint">已收起，点上面的标签重新显示。</div>';
          return;
        }
        switchSeedTab(t.dataset.stab, true);
      });
    });
    $$('#csModes .tab').forEach(function (t) {
      t.addEventListener('click', function () { switchSeedMode(t.dataset.smode); });
    });
    if (choices.length && choices[0].seed != null) {
      $('#csSeed').value = '0x' + choices[0].seed.toString(16).toUpperCase();
    }
    var qtab = null, qmode = null;
    try {
      var q = new URLSearchParams(location.search);
      qtab = q.get('tab'); qmode = q.get('mode');
    } catch (e) {}
    if (qmode === 'filter' && seedMode !== 'filter') seedMode = 'filter';
    switchSeedMode(seedMode);
    switchSeedTab(qtab === 'timeline' || qtab === 'plan' ? qtab : (seedTab || 'list'), true);
  }

  function currentSeedState() {
    var choice = null, choices = gearChoices();
    for (var i = 0; i < choices.length; i++) {
      if (choices[i].key === $('#csGear').value) { choice = choices[i]; break; }
    }
    return {
      seed: parseSeed($('#csSeed').value),
      brandId: choice ? choice.brand : null,
      gearKey: choice ? choice.key : null,
      gearLabel: choice ? choice.label : '',
      drink: activeSeedDrinks()[0] || null,
      drinks: activeSeedDrinks().slice(),
      start: Math.max(0, +($('#csStart').value) || 0),
      slots: Math.max(1, Math.min(20, +($('#csSlots').value) || 10))
    };
  }

  function parseSeed(v) {
    v = String(v || '').trim();
    if (!v) return null;
    var n = /^0x/i.test(v) ? parseInt(v, 16) : parseInt(v, 10);
    return isNaN(n) ? null : (n >>> 0);
  }

  function updateSeed() {
    var st = currentSeedState();
    if (st.seed == null) {
      $('#csOut').innerHTML = '<div class="hint">先填当前种子。种子可以手动输入，或在装备库里给这件装备填一次。</div>';
      return;
    }
    if (!st.brandId) {
      $('#csOut').innerHTML = '<div class="hint">这件装备在数据里没有品牌信息。</div>';
      return;
    }
    var brand = G.brands[st.brandId];
    var drinks = activeSeedDrinks();
    if (!drinks.length) drinks = [null];
    var multi = drinks.length > 1;

    var rows = [];
    drinks.forEach(function (d) {
      /* 起始槽位 N 表示先不喝推进 N 步，之后才开始连续操作 */
      var bse = st.seed >>> 0;
      for (var kz = 0; kz < (st.start || 0); kz++) bse = advance(bse);
      var seq = rollSequence(bse, st.brandId, d, st.slots);
      seq.forEach(function (r) { rows.push({ drink: d, r: r }); });
    });

    var body = rows.map(function (x) {
      var seedHex = '0x' + x.r.seed.toString(16);
      return '<tr>' +
        (multi ? '<td>' + (x.drink ? skillIcon(x.drink, 18) + ' ' + esc(skillName(x.drink)) : '无') + '</td>' : '') +
        '<td class="num">' + (x.r.index - 1) + '</td>' +
        '<td>' + skillIcon(x.r.skill, 24) + ' ' + esc(skillFullName(x.r.skill)) +
        (x.r.viaDrink ? ' <span class="calc-rate">饮料命中</span>' : '') + '</td>' +
        '<td class="num mono">' + seedHex + '</td>' +
        '<td><button class="ghost" data-useseed="' + seedHex + '">更新种子</button> ' +
        '<button class="ghost" data-saveseed="' + seedHex + '">保存装备</button></td></tr>';
    }).join('');

    $('#csOut').innerHTML =
      '<div class="calc-note">' + (window.I18N && I18N.lang !== 'zh' ? 'Brand: ' : '品牌：') +
      '<b>' + esc(brand ? brandDisplayName(st.brandId, brand.name) : st.brandId) + '</b>' +
      '（' + esc(st.brandId) + '）· ' + (window.I18N && I18N.lang !== 'zh' ? 'usual: ' : '偏好：') +
      esc(skillName(brand && brand.usual)) + '（10）/ ' +
      esc(skillName(brand && brand.unusual)) + '（1）· ' +
      (window.I18N && I18N.lang !== 'zh' ? ('Drink Ticket: ' + (activeSeedDrinks().length || 'None'))
        : ('饮料券 ' + (activeSeedDrinks().length ? activeSeedDrinks().length + ' 张' : '无'))) + '</div>' +
      '<table class="calc-table"><thead><tr>' +
      (multi ? '<th>饮料券</th>' : '') +
      '<th>技能槽</th><th>装备能力</th><th>新种子</th><th>操作</th></tr></thead><tbody>' +
      (body || '<tr><td colspan="5" class="hint">没有结果</td></tr>') + '</tbody></table>' +
      '<div class="calc-note">' + T('每 roll 一次：seed = xorshift32(seed)；有饮料时先判 seed % 100 ≤ 29，命中直接给目标技能，否则按品牌权重抽取。') +
      (multi ? '当前勾选多张饮料券，表格按「每种饮料各跑一遍」列出；取消到只剩一张可以得到单一序列。' : '') + '</div>';

    $$('button[data-useseed]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('#csSeed').value = b.dataset.useseed;
        updateSeed();
      });
    });
    $$('button[data-saveseed]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (window.GEAR_DATA) {
          var db = window.GEAR_DATA.load();
          var g = db.gear[st.gearKey];
          if (g) {
            g.seed = parseInt(b.dataset.saveseed, 16) >>> 0;
            window.GEAR_DATA.save(db);
            $('#csHint').textContent = '已保存到装备库';
          }
        }
        $('#csSeed').value = b.dataset.saveseed;
        updateSeed();
      });
    });
  }

  /* ================= 视图挂载 ================= */
  var RENDERERS = {
    'calc-seed': renderSeed,
    'calc-build': renderBuild,
    'calc-object': renderObject
  };
  function renderView(view) {
    var fn = RENDERERS[view];
    if (fn) fn();
  }
  window.CALC = {
    views: VIEWS,
    register: function (view, fn) {
      RENDERERS[view] = fn;
      if (VIEWS.indexOf(view) < 0) VIEWS.push(view);
    },
    render: renderView,
    searchRoute: searchRoute,
    nextRoll: nextRoll,
    rollSequence: rollSequence,
    advance: advance,
    skillName: skillName,
    skillIcon: skillIcon,
    pickSkill: skillPickDialog,
    showAddTodo: showAddTodoDialog,
    G: G
  };

  document.addEventListener('click', function (e) {
    var nav = e.target.closest ? e.target.closest('.nav') : null;
    if (nav && VIEWS.indexOf(nav.dataset.view) >= 0) renderView(nav.dataset.view);
  });

  // 支持用 #calc-seed 这类 hash 直接打开对应页
  function activateFromHash() {
    var h = String(location.hash || '').replace('#', '');
    if (VIEWS.indexOf(h) < 0) return;
    $$('.nav').forEach(function (x) { x.classList.toggle('active', x.dataset.view === h); });
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + h); });
    renderView(h);
  }
  try {
    if (new URLSearchParams(location.search).get('sim') === 'addtodo') {
      setTimeout(function () {
        var db = window.GEAR_DATA && window.GEAR_DATA.load();
        var g = db && window.GEAR_DATA.list(db)[0];
        if (g) showAddTodoDialog({ gear: g, advance: 0, drink: 'MainInk_Save', mainOnly: false, targetSubs: ['HumanMove_Up', 'SquidMove_Up'] });
      }, 500);
    }
  } catch (e) {}
  window.addEventListener('hashchange', activateFromHash);
  // 延迟到所有模块注册完再按 hash 激活
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(activateFromHash, 0); });
  else setTimeout(activateFromHash, 0);
})();

