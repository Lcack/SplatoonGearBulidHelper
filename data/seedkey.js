/* SeedKey → 装备初始种子
 *
 * 公式（从 splat3seedchecker 的 main.js 反编译得出，并用 508 个样本全量验证）：
 *   npln_id  = base64decode(UserKey) 每字节 XOR (H & 0xFF)
 *   初始种子 = murmur3_x86_32( npln_id + "_" + Slot + "_" + GearId )
 *   当前种子 = 初始种子经 xorshift32 推进 N 次（N = 已升级次数）
 *
 * Slot 取 "Head" / "Clothes" / "Shoes"。
 * 特例：Clothes 且 GearId = 26000（祭典T恤）时，字符串末尾追加 "_JUEA-00100"。
 */
(function () {
  'use strict';

  /* ---------- murmur3 x86 32bit ---------- */
  function murmur3_32(str, seed) {
    seed = seed >>> 0 || 0;
    var c1 = 0xcc9e2d51, c2 = 0x1b873593;
    var h1 = seed;
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    var len = bytes.length;
    var roundedEnd = len & ~3;
    for (var j = 0; j < roundedEnd; j += 4) {
      var k1 = bytes[j] | (bytes[j + 1] << 8) | (bytes[j + 2] << 16) | (bytes[j + 3] << 24);
      k1 = Math.imul(k1, c1);
      k1 = (k1 << 15) | (k1 >>> 17);
      k1 = Math.imul(k1, c2);
      h1 ^= k1;
      h1 = (h1 << 13) | (h1 >>> 19);
      h1 = (Math.imul(h1, 5) + 0xe6546b64) | 0;
    }
    var k1 = 0;
    var tail = len & 3;
    if (tail === 3) k1 ^= bytes[roundedEnd + 2] << 16;
    if (tail >= 2) k1 ^= bytes[roundedEnd + 1] << 8;
    if (tail >= 1) {
      k1 ^= bytes[roundedEnd];
      k1 = Math.imul(k1, c1);
      k1 = (k1 << 15) | (k1 >>> 17);
      k1 = Math.imul(k1, c2);
      h1 ^= k1;
    }
    h1 ^= len;
    h1 ^= h1 >>> 16;
    h1 = Math.imul(h1, 0x85ebca6b);
    h1 ^= h1 >>> 13;
    h1 = Math.imul(h1, 0xc2b2ae35);
    h1 ^= h1 >>> 16;
    return h1 >>> 0;
  }

  /* ---------- xorshift32（与种子推进一致） ---------- */
  function advance(x) {
    x = x >>> 0;
    x ^= (x << 13) >>> 0; x >>>= 0;
    x ^= x >>> 17; x >>>= 0;
    x ^= (x << 5) >>> 0; x >>>= 0;
    return x >>> 0;
  }

  /* ---------- SeedKey 解析 ---------- */
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64decode(s) {
    s = String(s || '').replace(/[^A-Za-z0-9+/=]/g, '');
    var out = [];
    var buf = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '=') break;
      var v = B64.indexOf(ch);
      if (v < 0) continue;
      buf = (buf << 6) | v;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out.push((buf >> bits) & 0xff);
      }
    }
    return out;
  }

  /* UserKey + H → NPLN ID（同时做有效性校验） */
  function decodeSeedKey(userKey, h) {
    var raw = b64decode(userKey);
    if (!raw.length) return null;
    var lo = (h >>> 0) & 0xff;
    var id = '';
    var bytes = [];
    for (var i = 0; i < raw.length; i++) {
      var b = raw[i] ^ lo;
      bytes.push(b);
      id += String.fromCharCode(b);
    }
    id = id.replace(/\u0000+$/, '');
    var check = murmur3_32(id, 0) >>> 0;
    if (check !== (h >>> 0)) return null;
    return id;
  }

  /* ---------- 种子派生 ---------- */
  var SLOT_NAME = { head: 'Head', clothes: 'Clothes', shoes: 'Shoes' };

  function deriveSeed(nplnId, slot, gearId) {
    var s = SLOT_NAME[slot] || slot;
    var gid = Number(gearId);
    var key = nplnId + '_' + s + '_' + gid;
    if (s === 'Clothes' && gid === 26000) key += '_JUEA-00100';
    return murmur3_32(key, 0) >>> 0;
  }

  /* 找到「初始种子推进 N 次」后等于 target 的 N，找不到返回 -1 */
  function findUpgradeCount(initial, target, maxN) {
    var cur = initial >>> 0;
    var max = maxN || 12;
    for (var n = 0; n <= max; n++) {
      if (cur === (target >>> 0)) return n;
      cur = advance(cur);
    }
    return -1;
  }

  window.SEEDKEY = {
    murmur3: murmur3_32,
    advance: advance,
    decode: decodeSeedKey,
    derive: deriveSeed,
    findUpgradeCount: findUpgradeCount
  };
})();
