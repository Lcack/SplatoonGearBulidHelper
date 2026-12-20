/* 观星装备数据：解析 nxapi gear json、合并存储、提供给其它模块
 * 存储 key: splat3_gear_json_v1
 * 结构：{ version, playerId, imports, lastImport, gear: { "head:装备名": {...} } }
 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  if (!G) { console.warn('GAME_DATA 未加载'); return; }
  var KEY = 'splat3_gear_json_v1';
  var VERSION = 2;

  function skillIdByName(name) {
    if (!name || name === '问号') return null;
    for (var id in G.skills) if (G.skills[id].name === name) return id;
    return null;
  }
  function brandIdByName(name) {
    for (var id in G.brands) if (G.brands[id].name === name) return id;
    return null;
  }
  // key = NPLN user id 逐字节异或 (murmur3 hash & 0xff)
  function decodeUid(keyB64, h) {
    try {
      var bin = atob(String(keyB64));
      var x = h & 0xff, out = '';
      for (var i = 0; i < bin.length; i++) out += String.fromCharCode(bin.charCodeAt(i) ^ x);
      return out;
    } catch (e) { return null; }
  }

  // 解析 nxapi splatoon3-seed 输出
  function parse(root) {
    var data = root && root.gear && root.gear.data;
    if (!data) throw new Error('不是观星用的 gear json（缺少 gear.data）');
    var map = {
      headGears: 'head', clothingGears: 'clothes', shoesGears: 'shoes'
    };
    var out = [];
    Object.keys(map).forEach(function (k) {
      var slot = map[k];
      ((data[k] || {}).nodes || []).forEach(function (n) {
        var powers = n.additionalGearPowers || [];
        out.push({
          slot: slot,
          name: n.name,
          gearId: n.headGearId != null ? n.headGearId : (n.clothingGearId != null ? n.clothingGearId : n.shoesGearId),
          brand: brandIdByName(n.brand && n.brand.name),
          brandName: (n.brand && n.brand.name) || '',
          main: skillIdByName(n.primaryGearPower && n.primaryGearPower.name),
          mainName: (n.primaryGearPower && n.primaryGearPower.name) || '',
          // 槽位数来自装备清单。种子库回填技能时，技能数组长度可能不同。
          subSlots: Array.isArray(n.additionalGearPowers) ? powers.length : undefined,
          subs: powers.map(function (p) {
            return p && p.gearPowerId !== -1 ? skillIdByName(p.name) : null;
          }),
          rarity: n.rarity,
          seed: null
        });
      });
    });
    return {
      playerId: decodeUid(root.key, root.h),
      ts: root.timestamp || Math.floor(Date.now() / 1000),
      gear: out
    };
  }

  function empty() {
    return { version: VERSION, playerId: null, imports: 0, lastImport: null, gear: {} };
  }
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw) return empty();
      if (!raw.gear || Array.isArray(raw.gear)) return empty();
      return raw;
    } catch (e) { return empty(); }
  }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
  function clear() { localStorage.removeItem(KEY); }

  function keyOf(g) { return g.slot + ':' + g.name; }

  // 合并：已有装备保留种子，只更新技能/品牌；新装备追加
  function merge(db, parsed) {
    db = db || empty();
    var added = 0, updated = 0;
    parsed.gear.forEach(function (g) {
      var k = keyOf(g);
      var old = db.gear[k];
      if (!old) {
        g.firstImport = parsed.ts;
        g.lastImport = parsed.ts;
        db.gear[k] = g;
        added++;
      } else {
        var oldKnown = (old.subs || []).filter(Boolean).length;
        var newKnown = (g.subs || []).filter(Boolean).length;
        old.brand = g.brand || old.brand;
        old.brandName = g.brandName || old.brandName;
        old.main = g.main || old.main;
        old.mainName = g.mainName || old.mainName;
        if (g.subSlots != null) old.subSlots = g.subSlots;
        if (newKnown >= oldKnown) old.subs = g.subs;
        if (old.seed == null && g.seed != null) old.seed = g.seed;
        old.lastImport = parsed.ts;
        updated++;
      }
    });
    db.playerId = parsed.playerId || db.playerId;
    db.imports = (db.imports || 0) + 1;
    db.lastImport = parsed.ts;
    db.version = VERSION;
    return { db: db, added: added, updated: updated };
  }

  function list(db) {
    db = db || load();
    var order = { head: 0, clothes: 1, shoes: 2 };
    return Object.keys(db.gear).map(function (k) { return db.gear[k]; })
      .sort(function (a, b) {
        if (order[a.slot] !== order[b.slot]) return order[a.slot] - order[b.slot];
        return String(a.name).localeCompare(String(b.name), 'zh');
      });
  }
  function counts(db) {
    db = db || load();
    var c = { head: 0, clothes: 0, shoes: 0, total: 0 };
    Object.keys(db.gear).forEach(function (k) {
      var s = db.gear[k].slot;
      if (c[s] != null) c[s]++;
      c.total++;
    });
    return c;
  }


  // seedchecker 导出的 gear_seed_database.json：GearDB.HaveGear*Map[gearId].RandomContext 就是种子
  function parseSeedDb(root) {
    var db = root && root.GearDB;
    if (!db) return null;
    var maps = {
      HaveGearHeadMap: 'head',
      HaveGearClothesMap: 'clothes',
      HaveGearShoesMap: 'shoes'
    };
    var out = { head: {}, clothes: {}, shoes: {} };
    Object.keys(maps).forEach(function (mk) {
      var slot = maps[mk];
      var m = db[mk] || {};
      Object.keys(m).forEach(function (gid) {
        var rec = m[gid] || {};
        var skills = (rec.ExSkillArray || []).map(function (n) {
          return G.wheel[n] || null;
        });
        out[slot][gid] = {
          seed: (rec.RandomContext || 0) >>> 0,
          skills: skills,
          main: rec.MainSkill
        };
      });
    });
    return out;
  }

  // 把种子库合并进装备库：按 部位+gearId 对应，回填 seed 和副技能
  function mergeSeeds(store, seeds) {
    var filled = 0, zero = 0, missing = 0, skills = 0;
    Object.keys(store.gear).forEach(function (k) {
      var g = store.gear[k];
      var s = seeds[g.slot] && seeds[g.slot][String(g.gearId)];
      if (!s) { missing++; return; }
      if (s.seed) { g.seed = s.seed; filled++; } else { zero++; }
      if (s.skills && s.skills.filter(Boolean).length) {
        var cur = (g.subs || []).filter(Boolean).length;
        if (cur === 0) {
          if (g.subSlots == null && g.subs?.length) g.subSlots = g.subs.length;
          g.subs = s.skills;
          skills++;
        }
      }
    });
    return { filled: filled, zero: zero, missing: missing, skills: skills };
  }


  // 首次打开时把内置的装备清单和种子写进本地存储
  function ensureBaked() {
    try {
      var db = load();
      var keys = Object.keys(db.gear || {});
      var hasSeed = keys.some(function (k) { return db.gear[k] && db.gear[k].seed; });
      // 已经有装备且有种子，不需要处理
      if (keys.length && hasSeed) return;
      if (!keys.length) {
        if (!window.BAKED_GEAR) return;
        db = merge(empty(), parse(window.BAKED_GEAR)).db;
      }
      if (window.BAKED_SEED_DB) {
        try { mergeSeeds(db, parseSeedDb(window.BAKED_SEED_DB)); } catch (e) {}
      }
      save(db);
    } catch (e) {
      window.__bakeErr = (e && e.message) || String(e);
    }
  }

  window.GEAR_DATA = {
    KEY: KEY,
    parse: parse,
    load: load,
    save: save,
    clear: clear,
    merge: merge,
    list: list,
    counts: counts,
    skillIdByName: skillIdByName,
    brandIdByName: brandIdByName,
    decodeUid: decodeUid,
    parseSeedDb: parseSeedDb,
    mergeSeeds: mergeSeeds,
    ensureBaked: ensureBaked
  };
})();
