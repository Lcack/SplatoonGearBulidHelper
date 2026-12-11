/* 半框眼镜案例：新旧评分对比 */
const fs = require('fs');
const calc = fs.readFileSync('data/calc.js', 'utf-8');
const G = JSON.parse(fs.readFileSync('data/game_data.js', 'utf-8').match(/const GAME_DATA = (\{[\s\S]*\});/)[1]);

function grab(n) { return calc.match(new RegExp('function ' + n + '\\([\\s\\S]*?\\n  \\}'))[0]; }
const mod = { exports: {} };
new Function('module', 'G', [grab('advance'), grab('wheelTotal'), grab('weightOf'),
  grab('pickSkillByRoll'), grab('nextRoll'), grab('rollSequence'),
  'module.exports = { advance, nextRoll };'].join('\n\n'))(mod, G);
const { advance, nextRoll } = mod.exports;

const SEED = 0xc264093 >>> 0;
const BRAND = 'B08';   // 寺门
const TARGET = ['SpecialSpec_Up', 'SpecialSpec_Up', 'SpecialSpec_Up'];
const PEN = 5;
const opts = [null].concat(G.wheel);

function search(seed, brandId, target, allowChunks, maxScan) {
  let best = null;
  function better(a, b) {
    if (!b) return true;
    if (a.cost !== b.cost) return a.cost < b.cost;
    if (a.drinks !== b.drinks) return a.drinks < b.drinks;
    if (a.chunks !== b.chunks) return a.chunks < b.chunks;
    return false;
  }
  function dfs(i, s, adv, steps, ci) {
    if (i >= target.length) {
      if (!ci.hits) return;
      const rec = { advance: adv, steps: steps.slice(), cost: ci.cost, drinks: ci.drinks, chunks: ci.chunks };
      if (better(rec, best)) best = rec;
      return;
    }
    if (best && ci.cost >= best.cost + PEN) return;
    for (const d of opts) {
      const r = nextRoll(s, brandId, d);
      const drawn = r.skill;
      const ns = steps.concat([{ t: 'draw', drink: d, skill: drawn }]);
      let nc = ci.cost + 1, nd = ci.drinks + (d ? 1 : 0), nk = ci.chunks, nh = ci.hits;
      if (drawn === target[i]) nh++;
      else if (allowChunks) { nk++; nc += PEN; ns.push({ t: 'chunk_replace', skill: target[i], replace: drawn }); }
      else continue;
      dfs(i + 1, r.seed, adv, ns, { cost: nc, drinks: nd, chunks: nk, hits: nh });
    }
  }
  for (let adv = 0; adv <= maxScan; adv++) {
    let base = seed;
    for (let t = 0; t < adv; t++) base = advance(base);
    dfs(0, base, adv, [], { cost: adv, drinks: 0, chunks: 0, hits: 0 });
    if (best && best.cost <= adv + target.length) break;
  }
  return best;
}

const r = search(SEED, BRAND, TARGET, true, 30);
if (!r) { console.log('无解'); process.exit(0); }
console.log('advance =', r.advance, ' 代价 =', r.cost, ' 碎片 =', r.chunks, ' 喝饮料次数 =', r.drinks);
r.steps.forEach((s, i) => {
  if (s.t === 'draw') console.log(' ', i + 1, '抽：饮料 =', s.drink || '不喝', '→', s.skill);
  else console.log(' ', i + 1, '换：', s.skill, '碎片替换', s.replace);
});
