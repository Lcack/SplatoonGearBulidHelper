# GearBuildHelper

Splatoon 3 装备制作流程管理工具（原型阶段，单页应用）。

## 使用

双击 `index.html` 用 Edge 或 Chrome 打开即可，不需要服务器。

## 目录

```
GearBulidHelper/
├─ index.html            界面
├─ data.js               数据（由 scripts/export_data.py 生成）
├─ data/
│  ├─ game_data.js       游戏数据（由 scripts/build_game_data.py 从 source 生成）
│  ├─ calc.js            四个计算模块
│  └─ source/            从游戏解包复制的原始文件（版本 12.0）
├─ assets/
│  ├─ gear/              935 张装备图（独立副本，不依赖 splat3）
│  └─ skills/            27 张技能图
├─ scripts/
│  ├─ export_data.py     从 Obsidian 记录生成 data.js
│  └─ build_game_data.py 从 data/source 生成 data/game_data.js
└─ screenshots/          界面截图
```

## 界面结构

左侧菜单从上到下：

```
装备库          导入的 gear json（累积合并，可筛选、填种子）
种子预测        种子列表 / 时间线 / 目标技能路线规划
待完成装备      原有记录
装备制作步骤    TODO
已完成装备      原有记录
小工具 ▸        配装分析 / 对物伤害 / 对枪对比
备忘录
设置            装备数据导入导出、观星 json 导入、部位数量统计
```

## 计算模块

全部是纯前端计算，不联网：

| 模块 | 说明 |
|---|---|
| 装备库 | 154 件/次导入合并，按头/身/脚筛选，逐件填种子 |
| 种子预测 | 表格列出未来技能与新种子，可逐步「更新种子」；时间线画分叉树；「获取特定技能」按目标组合搜最短路线 |
| 配装分析 | 左栏 3×4 技能格 + 技能图标面板，右栏 8 组折叠卡片（主要武器/移动/墨汁效率/次要武器/伤害抗性/特殊武器/复活/对手墨汁） |
| 对物伤害 | 伤害类型切换（最大/最小）、对物 AP 下拉、20 类物体的伤害与弹数 |
| 对枪对比 | 两把武器的伤害衰减曲线 + 9 项指标对比 + 确杀伤害组合表 |

### 数据来源

`data/source/` 是从本机 Splatoon 3 12.0 解包复制的原始文件，不依赖外部路径：

- `parameter/1200/misc/params.json` — 能力点三值表
- `parameter/1200/misc/spl__BrandTraitsParam...json` — 品牌偏好技能与权重
- `parameter/1200/misc/spl__GearSkillTraitsParam...json` — 技能部位限制、碎片构成
- `parameter/1200/misc/spl__DamageRateInfoConfig...json` — 对物伤害倍率
- `parameter/1200/weapon/*.json` — 221 把武器（含副武器/大招）的完整参数
- `mush/1200/WeaponInfo*.json`、`GearInfo*.json` — 武器/装备索引（含品牌）
- `language/CNzh.json` — 中文名

改完解包数据后重新生成：

```
python scripts/build_game_data.py
```

### 种子 JSON 导入

在「设置 → 观星数据」或「装备库 → 导入 gear json」导入 nxapi 的 `splatoon3-seed` 输出。

**这个 JSON 里没有种子。** `key` 字段是 NPLN 用户 ID 逐字节异或 murmur3 哈希低位，解开就是 `u-xxxxxxxxxxxxxxxxxxxx`。导入只能得到装备清单（品牌、主技能、已解锁副技能），种子要自己填。

导入是合并而非覆盖：按「部位 + 装备名」去重，已有装备保留已填的种子，只更新技能信息。

## 数据存储

- 每次勾选步骤、保存编辑、删除装备后，自动写入浏览器本地存储（localStorage key: `splat3_gear_store_v1`），刷新不丢
- 导入的装备 JSON 存在 `splat3_gear_json_v1`
- 左下角「导出 JSON」下载完整数据备份；「导入 JSON」读回；「恢复初始数据」清空本地存储、回到 data.js 初始内容
- localStorage 跟浏览器走，换浏览器或清缓存会丢，长期保存请用导出 JSON

## 重新生成 data.js

数据源是 Obsidian 里的两个文件：

- `Gears_Working.md` → 进行中装备（GEARS）
- `Gears_Organize.md` → 已完成装备（DONE）

在 Obsidian 里改完记录后，运行：

```
python scripts/export_data.py
```

脚本会重新解析这两个文件，并把 935 件装备的索引一并写进 `data.js`。装备图片从本项目的 `assets/gear/` 读取，不访问 splat3 目录。

## 已知限制

- 原型阶段数据在前端，之后做成 exe 时换成 Python + SQLite 持久化
- 编辑弹窗里的操作支持拖拽排序，用的是 HTML5 drag & drop
- 对枪对比的射程是简化弹道估算（直线段 + 抛物线），比游戏内偏大
- 种子预测的 roll 语义需要拿真实装备校准一次「更新几次种子」的偏移
