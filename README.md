# SplatoonGearBulidHelper

Splatoon 3 装备制作流程管理工具，纯静态单页应用，双击 `index.html` 用 Edge / Chrome 打开即可，不需要服务器、不需要构建。

A Splatoon 3 gear crafting planner. Plain static single-page app — just open `index.html` in Edge or Chrome. No server, no build step.

## 功能 / Features

- **装备库 / Gear Library** 支持按部位、技能、品牌和名称筛选。右上角「全装备」按累计导入的清单列出头、身、脚缺件和获取途径，不受当前筛选影响。
- **种子预测 / Seed Predictor**：给定种子、品牌、饮料券，预测接下来 N 次升级会出什么技能；含时间线和「凑出指定技能组合」的路线搜索
- **正向与反向** 「显示所有结果」和「时间线」用相对当前种子的步数编号。0 是当前种子，不占抽取次数。正向不喝饮料或饮料命中走 1 步，未命中走 2 步。首抽未命中、第二抽命中时，列表依次显示 0、+2、+3。时间线保留经过的所有种子，箭头指向抽取后的位置。反向逐步列出 0、−1、−2 等位置，每个起点单独模拟下一抽，无法据此确认曾经使用的饮料。起始槽位设为 2 时，正向从 +2 开始，反向从 −2 开始。正向点「保存装备种子」保存新种子，反向点「回退装备种子」保存反推种子。两种操作都会写入装备库并记录变更。
- **种子同步** 勾选「更新种子」推进指定次数。不喝饮料、饮料命中推进一次，未命中推进两次。升级准备、碎片和备注不推进。取消勾选后按实际勾选顺序重算后续操作。新完成的装备可用「撤销完成」退回待完成并取消最后一次勾选。没有有效种子时只保存进度。
- **种子历史** 点击装备种子预测面板右下角的「装备种子历史」，可在当前装备和全部装备间切换，也可从装备卡片编辑弹窗进入。勾选、撤销、手动修改、预测保存和回退、种子库导入及补种产生的变更都保存在本机。「设置 → 导出全部数据」将完整历史和装备库一起写入存档，导入时会提示历史条数。另行改写种子后，撤销更早的步骤只撤销进度。旧存档中已经勾选的步骤不会自动补算。
- **最优装备筛选 / Best Gear Filter** 可指定具体技能，也可用「最快技能组合」搜索一大三小的组合。两种模式都会在部位后用红色标签提示不足三个小技能槽的装备，空槽也计入槽位数。
- **待完成装备 / Pending Gear**：从预测或筛选结果加入时保留目标技能和步骤。选择「按部位分列」和一种饮料，点击头、身、脚的预计局数可查看未完成步骤。
- **备忘录 / Notes**：支持全文编辑和自动保存。光标所在行和跨行选中的部分显示 Markdown 原文，其余行即时渲染。移开焦点后可预览全文。
- **配装分析 / Build Analyzer** 按武器显示对应的行动、耗墨、移动、伤害、副武器与特殊武器参数，主武器伤害、大招伤害、墨汁效率、次要武器伤害抗性使用表格显示。支持耗墨量网格、技能曲线、能量站与鱿鱼心流开关、两套配装对比。
- **对物分析 / Object Analyzer** 切换主、副、特殊武器及伤害类型，按目标对比「提升对物体攻击力」生效前后的伤害与破坏次数。对方的副武器和特殊武器性能点数可分别设置。
- **对枪分析 / Composition Analyzer** 按主要武器类型、次要武器或特殊武器分组筛选，悬停图标可查看名称。最多选择四把武器，可重复。比较射程、弹道、爆风范围及伤害组合，可切换射击方式、筛选伤害来源并调整对手的防爆和安全鞋 AP。
- **双语界面**：跟随浏览器语言，中文浏览器用中文，其余用英文；可在「设置」中切换

### 路线代价与局数

最优装备筛选对每件装备尝试从当前种子到推进 30 次的各个起点，保留代价最低的一条路线。代价为起始推进次数、抽取次数和碎片惩罚之和。同分时依次优先选择推进次数少、饮料种类少、用券步骤少、碎片替换次数少的路线。「最快技能组合」默认关闭碎片替换。

「最快技能组合」从选中的小技能中依次取一种作为参照。大圆约束主技能，三个小圆不分先后。✓ 表示与参照相同，✕ 表示不同，多个 ✕ 之间允许相同，? 不限制也不增加制作步骤。默认的 `? ✓ ✓ ✓` 搜索 0.3，`? ✓ ✓ ?` 搜索 0.2，`✓ ✓ ✓ ✕` 搜索主技能和两个小技能相同、另一个小技能不同的装备。重置条件恢复默认组合和全部 14 种小技能。

从种子预测或筛选结果加入待完成前，展开「同件装备还能做」可查看其他 0.3 和 0.2 路线。提示按同一当前种子、空槽、全部饮料可选、不用碎片计算，每种数量只列代价最低的一条。它们是备选方案，推进种子后需要重新预测。

饮料局数只计算当前筛选范围内用到这瓶饮料的未完成步骤。饮料抽取每次计一局，带饮料的升级步骤按设置中的每局经验折算并向上取整。推进种子、使用碎片和其他饮料的步骤不计入这瓶饮料的局数。

## 目录 / Layout

```
index.html                主界面
data/
├─ game_data.js           游戏数据（武器、参数、装备、技能、品牌）
├─ analyzer-data.js       从本地 sendou.ink 计算模块生成的离线数据
├─ analyzer.js            配装词条、能力点及效果
├─ composition.js         对枪分析、弹道和伤害组合
├─ gear-data.js           装备数据存取层
├─ calc.js                计算模块（种子、配装、对物）
├─ settings.js            设置页
├─ gearlib.js             装备库
├─ collection.js          装备收集进度与获取途径
├─ seed-extra.js          时间线与路线搜索
└─ i18n.js                双语词典
       
assets/                   装备、武器、技能图标
scripts/                  数据生成及回归检查脚本
```

### 装备收集口径

按「部位 + 装备 ID」去重，旧存档缺少 ID 时用部位与名称匹配。12.0 装备表排除标记为 `Impossible` 的记录后共 870 件，其中[祭典 T 恤需在祭典结束后归还](https://splatoon.nintendo.com/ca/news/squid-research-lab-dives-deep-into-the-splatlands/)，默认只统计其余 869 件。弹窗可单独计入临时祭典 T 恤。导入种子库只能回填清单中已有装备的种子与技能。

商店标价、鱼鳞数量、目录等级、amiibo 对应关系和奖励分类来自本地 [Leanny/splat3](https://github.com/Leanny/splat3) 数据。活动奖励和原始赛季目录不代表当前仍可领取。数据更新时，可在已有 `data/source` 的项目根目录运行 `python scripts/build_game_data.py --rewards-from "E:\Splatoon\splat3-main"`，更新 `scripts/gear_rewards.json` 和 `data/game_data.js`。省略参数时复用现有奖励索引。

### 更新分析数据与检查

普通使用无需生成数据。在项目根目录用 Node.js 24 及以上版本运行以下命令，最后一个参数指向本地 sendou.ink 源码目录。第一条命令只比对当前数据，第二条会重写 `data/analyzer-data.js`。脚本按当前参考仓库的 TypeScript 结构读取计算模块，更新参考仓库后请重新比对。

```powershell
node scripts/check_reference.cjs 'E:\Splatoon\sendou.ink-main'
node scripts/export_analyzer.cjs 'E:\Splatoon\sendou.ink-main'
```

浏览器检查使用 Playwright 和临时浏览器上下文。默认使用 Chrome，PowerShell 中可先设置 `$env:BROWSER_CHANNEL='msedge'` 切换至 Edge。

```powershell
node scripts/check_planner.cjs
node scripts/check_analysis.cjs
```

## 个人数据 / Personal data

以下内容不会上传到仓库：

- `personal/data.js` —— 自己的待完成 / 已完成装备记录
- `personal/baked-gear.js` —— 自己账号的装备清单（754 件）
- `personal/baked-seed-db.js` —— 从 splat3seedchecker 导出的种子数据库
- `data/source/` —— 游戏解包文件
- `screenshots/`

缺失这些文件时页面照常打开，只是装备库为空。可以：

1. 用「设置 → 观星数据 → 导入 gear json」导入自己的 nxapi 装备导出
2. 用「设置 → 观星数据」导入 splat3seedchecker 的 `gear_seed_database_*.json`

## 数据来源 / Credits

- 武器参数、技能效果：游戏解包（版本 12.0）
- 配装、对物与对枪分析使用本地 sendou.ink 仓库生成的计算结果。
- 种子算法：xorshift32 + 品牌权重表 + 饮料券 30% 判定，与 splat3seedchecker 行为一致
- 图标资源：游戏内素材

## 致谢 / Credits

这个项目能跑起来，绝大部分基础工作不是我做的。以下项目、工具和个人提供了算法、数据或接口，没有他们这个页面不可能存在。

This project stands on work that is not mine. The following projects, tools and people provided the algorithms, data or APIs that make it possible.

### Leanny

- **[splat3seedchecker](https://leanny.github.io/splat3seedchecker/)** —— 装备种子（RandomContext）的恢复算法、饮料券判定规则、品牌权重表，以及装备种子数据库的 JSON 格式，全部来自这个项目。本项目的种子预测、时间线、逆向搜索都以它为基准对齐。
  作者：**Leanny**（X / Twitter: [@LeanYoshi](https://x.com/LeanYoshi)）

- **[Leanny/splat3](https://github.com/Leanny/splat3)** —— Splatoon 3 的游戏数据整理仓库。本项目的武器参数表、技能参数、品牌权重等解包数据以此为基础。

- **The seed recovery algorithm, drink ticket rules, brand weight table and the seed database JSON format all come from splat3seedchecker.** The seed predictor, timeline and reverse search in this project are aligned against it.

### sendou.ink

- **[sendou.ink](https://sendou.ink)** / **[sendou-ink/sendou.ink](https://github.com/sendou-ink/sendou.ink)** 提供[配装分析](https://sendou.ink/analyzer)、[对物分析](https://sendou.ink/object-damage-calculator)和[对枪分析](https://sendou.ink/comp-analyzer)的参考实现。作者 **Sendou**（Sendouc），仓库许可 **AGPL-3.0**。

`scripts/export_analyzer.cjs` 在生成数据时调用参考仓库的计算模块，导出技能曲线、对物倍率与伤害、武器射程及弹道等。网页使用本地静态数据和原生 JavaScript 界面，运行时无需启动 sendou.ink。

The exporter runs the calculator modules in a local sendou.ink checkout. The static app uses the exported results for build stats, object damage and weapon comparisons.

### 其他 / Others

- **[nxapi](https://github.com/frozenpandaman/s3s)**（frozenpandaman 等）—— 通过 nxapi 导出的 `gear.json` 提供了装备清单和技能槽结构的参考格式。
- **Splatoon 3 解包社区** —— 武器参数、技能效果曲线等数据来自游戏文件解包，感谢所有公开分享解包方法与参数表的社区成员。
- **The Splatoon 3 datamining community** —— weapon parameters and ability effect curves come from unpacked game files. Thanks to everyone who published datamining tooling and parameter tables.

---

## 免责声明 / Disclaimer

### 中文

1. **本项目和任天堂没有任何关系。** 它不是官方产品，未经任天堂（Nintendo）授权、认可或赞助。Splatoon（斯普拉遁 / 喷射战士）及相关名称、角色、图像、音频等素材的著作权归任天堂所有。

2. **仅供个人学习与非商业使用。** 本项目用于帮助玩家规划自己的装备制作流程。请勿用于商业用途，也不要用于任何违反游戏服务条款的行为。

3. **不保证数据准确性。** 游戏数据来自解包文件与第三方整理，游戏版本更新后可能过时或出错。种子预测结果基于社区逆向出的随机数算法，可能因版本变化而失效。**任何基于本工具产生的装备制作决策，风险由使用者自行承担。**

4. **种子数据由用户自己提供。** 本项目不上传、不收集、不存储任何玩家数据。装备清单和种子保存在你自己的浏览器 `localStorage` 里。`personal/` 目录下的个人数据被 `.gitignore` 排除，不会进入仓库。

5. **关于随机数与种子。** 种子（Seed / RandomContext）是游戏内部用于决定装备升级时获得哪个技能的数值。本项目所做的只是「已知种子，推算后续结果」，并不能凭空算出未知装备的种子，也无法预测扭蛋、商店等其它随机内容。

6. **素材使用。** 仓库中的装备、武器、技能图标来自游戏资源，仅作为功能性展示使用。如果你认为某些内容侵犯了你的权利，请通过 Issue 联系，我会尽快处理。

### English

1. **This project is not affiliated with Nintendo.** It is an unofficial fan-made tool, not authorized, endorsed or sponsored by Nintendo. Splatoon and all related names, characters, images and audio are the property of Nintendo.

2. **Personal and non-commercial use only.** This tool exists to help players plan their own gear crafting. Do not use it commercially, and do not use it in any way that violates the game's terms of service.

3. **No guarantee of accuracy.** Game data comes from unpacked files and third-party datasets, and may be outdated or wrong after a game update. Seed predictions rely on a community-reverse-engineered RNG algorithm and may break with future patches. **Any crafting decision you make based on this tool is at your own risk.**

4. **You provide your own data.** This project does not upload, collect or store any player data. Gear lists and seeds live in your browser's `localStorage`. Personal data under `personal/` is excluded by `.gitignore` and never enters the repository.

5. **About seeds.** A seed (RandomContext) is the internal value that determines which ability a piece of gear rolls on level-up. This tool only predicts future results given a known seed — it cannot derive the seed of unknown gear, nor predict gacha, shop rotations or other random content.

6. **Asset usage.** Gear, weapon and ability icons in this repository come from game assets and are used for functional display only. If you believe something infringes your rights, please open an issue and it will be handled promptly.

---

## License

项目代码采用仓库根目录 `LICENSE` 中的许可。
Code in this repository is licensed under the terms in `LICENSE`.

第三方数据与素材不属于上述许可范围，其权利归各自所有者（见上方致谢与免责声明）。
Third-party data and assets are **not** covered by that license and remain the property of their respective owners (see Credits and Disclaimer above).
