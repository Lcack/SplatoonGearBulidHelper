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

## License

见 `LICENSE`。
