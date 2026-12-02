# SplatoonGearBulidHelper

Splatoon 3 装备制作流程管理工具，纯静态单页应用，双击 `index.html` 用 Edge / Chrome 打开即可，不需要服务器、不需要构建。

A Splatoon 3 gear crafting planner. Plain static single-page app — just open `index.html` in Edge or Chrome. No server, no build step.

## 功能 / Features

- **装备库 / Gear Library**：按部位、技能、名称筛选自己的装备，记录每件装备的随机种子
- **种子预测 / Seed Predictor**：给定种子、品牌、饮料券，预测接下来 N 次升级会出什么技能；含时间线和「凑出指定技能组合」的路线搜索
- **最优装备筛选 / Best Gear Filter**：从装备库里反向搜索，找出能在最少操作次数内刷出目标技能的装备
- **配装分析 / Build Analyzer**：按 sendou.ink 的口径计算技能加成后的武器参数（射速、伤害、走速、SP 需求等），支持双配装对比、AP 曲线、原始参数表
- **对物伤害 / Object Damage**：按武器计算对各类物体的伤害与破坏所需弹数
- **对枪分析 / Duel Analyzer**：最多 4 把武器同屏对比伤害衰减曲线与确杀弹数
- **双语界面**：跟随浏览器语言，中文浏览器用中文，其余用英文；可在「设置」中切换

## 目录 / Layout

```
index.html                主界面
data.js                   ⚠️ 个人数据（不入库，见下）
data/
├─ game_data.js           游戏数据（武器、参数、装备、技能、品牌）
├─ sendou-objdmg.js       对物伤害数据（取自 sendou.ink）
├─ gear-data.js           装备数据存取层
├─ calc.js                计算模块（种子、配装、对物、对枪）
├─ settings.js            设置页
├─ gearlib.js             装备库
├─ seed-extra.js          时间线与路线搜索
├─ i18n.js                双语词典
├─ baked-*.js             ⚠️ 个人数据（不入库）
└─ source/                ⚠️ 游戏解包原始文件（不入库，体积大且有版权顾虑）
assets/                   装备、武器、技能图标
scripts/                  数据生成脚本
personal/                 ⚠️ 个人数据目录（被 .gitignore 忽略）
```

## 个人数据 / Personal data

以下内容不会上传到仓库：

- `personal/data.js` —— 自己的待完成 / 已完成装备记录
- `personal/baked-gear.js` —— 自己账号的装备清单（754 件）
- `personal/baked-seed-db.js` —— 从 splat3seedchecker 导出的种子数据库
- `data/source/` —— 游戏解包文件
- `screenshots/`

缺失这些文件时页面照常打开，只是装备库为空。可以：

1. 用「装备库 → 导入 gear json」导入自己的 nxapi 装备导出
2. 用「设置 → 观星数据」导入 splat3seedchecker 的 `gear_seed_database_*.json`

## 数据来源 / Credits

- 武器参数、技能效果：游戏解包（版本 12.0）
- 对物伤害：sendou.ink 的 `object-dmg.json`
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

- **[sendou.ink](https://sendou.ink)** / **[sendou-ink/sendou.ink](https://github.com/sendou-ink/sendou.ink)** —— 配装分析器的参数口径（AP 到效果值的换算、「提升到下一级」的显示逻辑、能力值表格结构）参照了这个项目；对物伤害数据（`object-dmg.json`）直接取自它的公开数据文件。
  作者：**Sendou**（Sendouc）
  许可：**AGPL-3.0**

  需要说明的是：本项目**没有**复制 sendou.ink 的源代码。它是一个 Remix + React + TypeScript 应用，而这里是纯静态 HTML + 原生 JavaScript，无法直接复用组件。参照的是它的**计算口径和数据结构**，UI 与实现全部重写。

- **The stat calculation approach (AP to effect value, ability tables) follows sendou.ink, and the object damage dataset is taken from its public data files.** No source code was copied — this project is plain static HTML/vanilla JS, while sendou.ink is a Remix/React/TypeScript app. Only the calculation conventions and data structures were referenced; all code here is independently written.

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
