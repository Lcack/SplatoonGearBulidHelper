# 鲑鱼跑（Salmon Run）奖励扭蛋种子预测 —— 实现说明

> 目标：给定玩家 NPLN ID + 班次开始时间，算出该班次内每个奖励格（熊先生进度条上的 KumaScale）会开出什么。
>
> 本文所有公式来自 `splat3seedchecker` 线上 bundle（`static/js/main.*.js`）的逆向结果，奖励表数据来自 `Leanny/splat3` 的解包参数。

---

## 一、整体流程

```
NPLN ID + 班次开始时间(YYYYMMDDHH)
        │
        ├─ murmur3 × 4 → sead::Random 初始状态
        │                      │
        │                      └─ get_u32() → base（这一天这一班的基础值）
        │
        └─ 对每一格奖励（KumaScale）
                  │
                  ├─ new SeadRandom((base × KumaScale) & 0xFFFFFFFF, 0)
                  │            │
                  │            └─ get_u32() → random（这一格的随机数）
                  │
                  ├─ 用 random 决定奖励类型 / 稀有度（加权随机）
                  │
                  └─ 用 xorshift32(random) 推出具体技能
```

关键点：**两套随机数生成器混用**。

| 用途 | 算法 |
|---|---|
| 决定奖励类型、稀有度、每格的 `random` | `sead::Random`（xorshift128） |
| 从 `random` 推出技能 | `xorshift32` |

---

## 二、数据依赖

### 2.1 Coop 奖励配置

```
Leanny/splat3: data/parameter/<版本>/misc/spl__CoopRewardConfig.spl__CoopRewardConfig.json
```

结构（节选）：

```json
{
  "CapsuleInside": [
    { "CapsuleRarity": "Common", "CapsuleType": "Money", "IsMoney": true, "Value": 5000 },
    { "CapsuleRarity": "Rare",   "CapsuleType": "Money", "IsMoney": true, "Value": 16000 },
    { "CapsuleRarity": "Common", "CapsuleType": "Drink", "IsMoney": true, "Value": 5000 },
    { "CapsuleRarity": "Rare",   "CapsuleType": "Drink", "Value": 1 },
    { "CapsuleRarity": "VeryRare", "CapsuleType": "Drink", "Value": 4 },
    ...
  ],
  "RewardMeter": {
    "d": [
      { "KumaScale": 1 },
      { "KumaScale": 2, "RewardMeterElementType": "MonthlyGear" },
      { "KumaScale": 5, "RewardMeterElementType": "UrokoSilver" },
      { "KumaScale": 6, "RewardMeterElementType": "RandomHit" },
      ...
    ],
    "t": [
      { "KumaScaleSpan": 4, "RepeatNum": 7,   "RewardMeterElementType": "MonthlyGear",    "StartKumaScale": 14 },
      { "KumaScaleSpan": 4, "RepeatNum": 6,   "RewardMeterElementType": "UsedGearCapsule","StartKumaScale": 16 },
      { "KumaScaleSpan": 8, "RepeatNum": 0,   "RewardMeterElementType": "MonthlyGear",    "StartKumaScale": 40 },
      ...
    ]
  }
}
```

**展开规则**（bundle 里的写法）：

```js
const list = [...config.RewardMeter.d];
for (const seg of config.RewardMeter.t) {
  const n = seg.RepeatNum > 0 ? seg.RepeatNum : 487;
  for (let i = 0; i < n; i++) {
    list.push({
      KumaScale: seg.StartKumaScale + i * seg.KumaScaleSpan,
      RewardMeterElementType: seg.RewardMeterElementType
    });
  }
}
list.sort((a, b) => a.KumaScale - b.KumaScale);
```

### 2.2 稀有度权重表

bundle 里硬编码成 JSON，也可以在 `spl__CoopRewardConfig` 里找到对应字段：

```json
{
  "Drink":   { "Weight": { "Common": 50, "Rare": 40, "VeryRare": 10, "SuperRare": 0 } },
  "Food":    { "Weight": { "Common": 50, "Rare": 40, "VeryRare": 10, "SuperRare": 0 } },
  "GearMonthly":   { "Weight": { "Common": 50, "Rare": 40, "VeryRare": 10, "SuperRare": 0 } },
  "GearRandom":    { "Weight": { "Common": 50, "Rare": 40, "VeryRare": 10, "SuperRare": 0 } },
  "GearSkillChip": { "Weight": { "Common": 50, "Rare": 40, "VeryRare": 10, "SuperRare": 0 } },
  "Money":         { "Weight": { ... } }
}
```

稀有度的索引顺序（**必须照抄**）：

```js
const RARITY = ["None", "Unknown", "Common", "Rare", "VeryRare", "SuperRare"];
```

---

## 三、两个随机数生成器

### 3.1 sead::Random（xorshift128）

任天堂引擎自带的随机数。构造函数有两种模式，**这里两种都会用到**。

```js
class SeadRandom {
  constructor(x, y, z, w) {
    if (y === undefined) {
      // 单参数：4 个 murmur3 哈希铺满状态
      this.x = murmur3(`${x}_0`) >>> 0;
      this.y = murmur3(`${x}_1`) >>> 0;
      this.z = murmur3(`${x}_2`) >>> 0;
      this.w = murmur3(`${x}_3`) >>> 0;
    } else if (z === undefined) {
      // 双参数：用混淆函数从 x 推出四个状态
      this.x = (mix(x ^ (x >>> 30)) + 1 & 0xFFFFFFFF) >>> 0;
      this.y = (mix(this.x ^ (this.x >>> 30)) + 2 & 0xFFFFFFFF) >>> 0;
      this.z = (mix(this.y ^ (this.y >>> 30)) + 3 & 0xFFFFFFFF) >>> 0;
      this.w = (mix(this.z ^ (this.z >>> 30)) + 4 & 0xFFFFFFFF) >>> 0;
    } else {
      this.x = x >>> 0;
      this.y = y >>> 0;
      this.z = z >>> 0;
      this.w = w >>> 0;
    }
  }

  get_u32() {
    const e = this.x ^ (this.x << 11);
    this.x = this.y >>> 0;
    this.y = this.z >>> 0;
    this.z = this.w >>> 0;
    this.w ^= (this.w >>> 19) ^ e ^ (e >>> 8);
    return this.w >>> 0;
  }

  get_rand_int(min, max) {
    return min + Math.trunc((max - min) * this.get_u32() / 4294967296);
  }
}

/* 混淆函数，来自 bundle 里的 Jk */
function mix(e) {
  return (1406077 * ((1289 * e) & 0xFFFFFFFF) & 0xFFFFFFFF) >>> 0;
}
```

### 3.2 xorshift32

用来从 `random` 推技能，和装备种子用的是同一套：

```js
function xs32(e) {
  e ^= e << 13;
  e ^= e >>> 17;
  e ^= e << 5;
  return e >>> 0;
}
```

---

## 四、技能顺序（**最容易踩坑的地方**）

bundle 里写死的 14 个技能，顺序和我们项目里 `SUB_POOL` 的排列**不一样**：

```js
const ABILITY = [
  "MainInk_Save",              // 主省
  "SubInk_Save",               // 副省
  "InkRecovery_Up",            // 回墨
  "HumanMove_Up",              // 走速
  "SquidMove_Up",              // 游速
  "SpecialIncrease_Up",        // SP增
  "RespawnSpecialGauge_Save",  // SP减
  "SpecialSpec_Up",            // SP强
  "RespawnTime_Save",          // 快速复活
  "JumpTime_Save",             // 超级跳
  "SubSpec_Up",                // 副强
  "OpInkEffect_Reduction",     // 安全鞋
  "SubEffect_Reduction",       // 防爆
  "Action_Up"                  // 行动强化
];
```

注意 SP减 在 SP强 **前面**、超级跳在快速复活 **后面**、副强/安全鞋/防爆 的位置也和我们项目里的不同。**顺序错一位，全部结果错。**

---

## 五、完整算法

### 5.0 班次列表从哪来

前端从 `https://splatoon3.ink/data/schedules.json` 拉三个数组，拼成一个列表：

```js
const list = [];
for (const o of data.coopGroupingSchedule.regularSchedules.nodes)     list.push({...o, type: "Coop"});
for (const o of data.coopGroupingSchedule.bigRunSchedules.nodes)       list.push({...o, type: "CoopBigRun"});
for (const o of data.coopGroupingSchedule.teamContestSchedules.nodes)  list.push({...o, type: "CoopTeamContest"});
list.sort(a => a.startTime);
```

每个元素带 `startTime` / `endTime` / `type`。模式字符串就是第三种：

| 玩法 | `mode` |
|---|---|
| 普通打工 | `Coop` |
| 大型跑 | `CoopBigRun` |
| 团队对抗 | `CoopTeamContest` |

当月装备（`MonthlyGear` 类型）从 `https://leanny.github.io/splat3/sr_gear.json` 取。

### 5.1 班次标识

```js
// startTime 是 ISO 字符串，例如 "2026-12-12T00:00:00Z"
function shiftKey(startTime) {
  return startTime.split(":")[0]     // "2026-12-12T00"
    .replace("T", "")                // "2026-12-1200"
    .replaceAll("-", "");            // "2026121200"
}
```

注意它**保留了小时**，所以班次起始小时不同会得到不同的 key。实际班次通常从整点开始，key 形如 `2026121200`。

### 5.2 基础值

```js
const nhlnId = "u-xxxxxxxxxxxxxxxxxxxx";   // NPLN ID
const key = shiftKey(startTime);           // 例如 "2026121200"
const mode = "Coop";                       // "Coop" / "CoopBigRun" / "CoopTeam"

const baseRng = new SeadRandom(
  murmur3(`${mode}_0_${nhlnId}_${key}`) >>> 0,
  murmur3(`${mode}_1_${nhlnId}_${key}`) >>> 0,
  murmur3(`${mode}_2_${nhlnId}_${key}`) >>> 0,
  murmur3(`${mode}_3_${nhlnId}_${key}`) >>> 0
);
const base = baseRng.get_u32();
```

> `murmur3` 就是项目里 `data/seedkey.js` 那份，输入 UTF-8 字符串，输出 32 位无符号整数。

### 5.3 逐格计算

```js
const meters = expandRewardMeter(config.RewardMeter);   // 见 2.1

for (const meter of meters) {
  // 这一格的 RNG
  const rng = new SeadRandom((base * meter.KumaScale) & 0xFFFFFFFF, 0);

  // 先确定奖励类型
  let typeIndex;
  if (meter.RewardMeterElementType === "MonthlyGear") typeIndex = 7;         // 当月装备
  else if (meter.RewardMeterElementType === "UsedGearCapsule") typeIndex = 6; // 普通装备扭蛋
  else if (meter.RewardMeterElementType === "UrokoSilver") typeIndex = 8;     // 银鳞片
  else if (meter.RewardMeterElementType === "UrokoGold") typeIndex = 9;       // 金鳞片
  else if (meter.RewardMeterElementType === "UrokoRandom") typeIndex = 10;
  else typeIndex = pickRandomType(rng, meter, config);                        // 按 Weight 抽

  // RandomHit 固定给最高稀有度
  let rarityIndex;
  if (meter.RewardMeterElementType === "RandomHit") {
    rarityIndex = 4;                                                        // SuperRare
  } else {
    rarityIndex = pickRarity(rng, TYPE_NAME[typeIndex], config);
  }

  // 这一格的随机数
  const random = rng.get_u32();

  // 内容
  const reward = buildReward(typeIndex, rarityIndex, random, config);
  results.push({ kumaScale: meter.KumaScale, reward });
}
```

### 5.4 类型抽取（`pickRandomType`）

`RewardMeterElementType` 为空时，按权重从种类池里抽一个。bundle 里的实现：

```js
// a = 种类名数组，例如 ["None","Unknown","Money","Food","Drink","GearSkillChip","GearRandom","GearMonthly","UrokoSilver","UrokoGold","UrokoRandom"]
// o = 每种的总权重
function pickRandomType(rng, meter, config) {
  const weights = TYPES.map(t => config.Weights[t] || 0);
  let total = 0;
  weights.forEach(w => total += w);
  return rng.get_rand_int(0, total);
}
```

> 这一段 bundle 里写得比较绕（把结果又拿去和 `total` 比较），实际等价于在总权重上取一个随机下标。

### 5.5 稀有度抽取（`pickRarity`）

```js
function pickRarity(rng, typeName, config) {
  const weights = RARITY.map(r => config.NX[typeName].Weight[r] || 0);
  let cum = 0, chosen = 0;
  for (let i = 0; i < RARITY.length; i++) {
    if (weights[i] > 0) {
      cum += weights[i];
      const r = rng.get_rand_int(0, cum);
      if (weights[i] > r) chosen = i;      // 注意：不 break，后面的会覆盖
    }
  }
  return chosen;
}
```

**这段是照抄 bundle 的写法**：每轮都重新取随机数、且不 break。看起来不像标准加权随机，但既然游戏这么实现，就保持一致。

### 5.6 从 `random` 推内容

```js
function buildReward(typeName, rarityIndex, random, config) {
  const capsule = findCapsule(typeName, RARITY[rarityIndex], config.CapsuleInside);
  // findCapsule：在 CapsuleInside 里找 CapsuleType === typeName && CapsuleRarity === RARITY[rarityIndex]

  if (typeName === "Money") {
    return { kind: "money", amount: capsule.Value };
  }

  if (typeName === "Food") {
    return { kind: "food", ticket: capsule.Ticket, value: capsule.Value };
  }

  if (typeName === "Drink") {
    // 每次推进一次，取 % 14
    const skills = [];
    let o = random;
    for (let i = 0; i < capsule.Value; i++) {
      o = xs32(o);
      skills.push(ABILITY[o % 14]);
    }
    return { kind: "drink", skills };
  }

  if (typeName === "GearSkillChip") {
    return { kind: "chunk", skill: ABILITY[xs32(random) % 14], amount: capsule.Value };
  }

  if (typeName === "UrokoSilver") return { kind: "scale", color: "silver", amount: capsule.Value };
  if (typeName === "UrokoGold")   return { kind: "scale", color: "gold",   amount: capsule.Value };

  // GearRandom / GearMonthly / UsedGearCapsule：装备
  // 主技能 + 附加技能
  let r = xs32(random);
  const skills = [ABILITY[(r % 28) >>> 1]];

  // RewardRarityNum 是稀有度对应的附加技能数量
  const numSubs = RARITY_NUM_SUBS[rarityIndex];   // 见下
  for (let i = 2; i <= numSubs; i++) {
    r = xs32(r);
    skills.push(ABILITY[(r % 28) >>> 1]);
  }
  return { kind: "gear", type: typeName, skills };
}
```

`s = (r % 28) >>> 1` 这个写法的效果是：`r % 28` 得到 0–27，右移一位得到 0–13，**偶数映射到 n、奇数映射到 n**，也就是每个技能占两个槽位。

`RewardRarityNum` 在 bundle 里直接来自 `rarityIndex`（`RewardRarityNum: m`），所以附加技能数量 = `rarityIndex`（0 基）。

---

## 六、验证方法

拿自己的账号跑一遍，和游戏里实际开出来的对照。建议：

1. 记下当前班次的 `startTime`（游戏里「熊先生商会」界面或 splatoon3.ink 能查）
2. 记下自己的 NPLN ID
3. 跑算法得到前 10 格结果
4. 在游戏里对着进度条开奖励，一格一格核对

只要前 3 格全对，说明公式没问题。

---

## 七、需要自己再确认的点

以下三处我是从 minified 代码推断的，落地时建议再核对：

1. **`C1()` 的返回值格式**  
   bundle 里 `${C1()}_${slot}_${gearId}` 用于算装备种子，和我项目里 `murmur3(NPLN_ID + "_" + Slot + "_" + GearId)` 完全对应，所以 `C1()` = NPLN ID（`u-` 开头那个）。但它是带 `u-` 前缀还是纯数字，需要按实际取值确认。

2. **`RewardRarityNum` 与附加技能数量的对应**  
   bundle 里写的是 `RewardRarityNum: m`（`m` 就是 `rarityIndex`），但装备类奖励在游戏里 Common 通常 0 个附加技能、Rare 1 个、VeryRare 2 个。要不要减 1 得实测。

3. **`pickRandomType` 的等价改写**  
   bundle 里那段写法和标准加权随机不等价，我按语义做了近似。如果结果对不上，优先改这里。

---

## 八、参考

- 班次数据：`https://splatoon3.ink/data/schedules.json`
- 当月打工装备：`https://leanny.github.io/splat3/sr_gear.json`

- 逆向来源：`https://leanny.github.io/splat3seedchecker/` 的 `static/js/main.*.js`（9 MB，已美化定位）
- 数据来源：[Leanny/splat3](https://github.com/Leanny/splat3) 的 `data/parameter/*/misc/spl__CoopRewardConfig.spl__CoopRewardConfig.json`
- 装备种子公式可对照本项目的 `data/seedkey.js`（`murmur3` + `derive`）
