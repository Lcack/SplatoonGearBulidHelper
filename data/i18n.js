/* 界面文本双语词典：中文 → 英文。渲染后由 applyLang() 遍历文本节点替换。 */
(function () {
  var EN = {
    '热门配装':'Popular builds','装备能力数据':'Ability stats',
    '装备制作路线图':'Gear crafting roadmap','配装':'Plan a build','预测装备':'Predict gear',
    '用配装分析器':'Use the analyzer','搭配技能':'to plan abilities','按装备或':'Choose gear or','技能组合筛选':'an ability combo',
    '查看单件':'Review each','制作步骤':'crafting plan','按顺序制作':'Work through','全部装备':'the queue',
    '查看成品装备':'View finished gear','搭配成套':'Combine gear','并收藏':'and save builds','装备数量':'Gear counts','导入装备 JSON':'Import gear JSON',
    '仅将这件加入待完成':'Queue this item','已加入待完成':'Queued','查看待完成装备':'View pending gear',
    '仅补全缺失的初始种子。已升级的装备可在「种子预测 → 装备种子找回」中查找当前种子。':'Only fills missing initial seeds. Use Recover gear seed to locate the current seed after upgrades.',
    '首页':'Home','配装收藏夹':'Saved builds','自动配装器':'Build optimizer',
    '装备种子找回':'Recover gear seed','种子找回':'Recover seed','初始种子':'Initial seed',
    '查找范围':'Search range','查找种子':'Find seed','距离初始种子（步）':'Advances from initial seed',
    '实际获得的小技能':'Rolled ability','仅首槽':'First slot only','全部槽位':'All slots',
    '集中技能':'Group abilities','最低成本':'Lowest cost','饮料抽取':'Drink rolls','练至即将升到':'Train until just before level',
    '添加配装':'Add build','保存配装':'Save build','编辑配装':'Edit build','添加文字标签':'Add text tag',
    '对战模式':'Mode','应用到配装分析':'Apply to analyzer','不喝饮料时，每局基础装备经验':'Base gear XP per match without a drink',
    '任意技能饮料生效时，装备经验按 1.5 倍估算。实际经验随对局结果变化。':'All ability drinks give 1.5× gear XP. Actual XP varies by match.',
    '显示 SeedKey':'Show SeedKey','隐藏 SeedKey':'Hide SeedKey',
    '升级到': 'level up to',
    '碎片 →': 'chunk →',
    '饮料 →': 'drink →',
    '替换 →': 'replace →',
    '不喝饮料 →': 'no ticket →',
    '排除已完成装备': 'Exclude completed gear',
    '一次操作': 'one operation',
    '所需对局估算': 'Estimated matches',
    '约需': '~',
    '局': 'matches',
    '共计': 'total',
    '部位明细': 'details',
    '大泡泡的血量随敌方 SP 强 AP 变化（': 'Big Bubbler HP scales with the enemy\'s Special Power Up AP (',
    '副强 AP 目前只影响需要副武器强化的物体，解包里没有对应系数，先保留输入。': 'Sub Power Up AP only matters for objects that need sub-weapon buffs; the unpacked params carry no coefficient for it, so the input is kept for reference.',
    '不限': 'Any',
    '战术饮料（能量站）': 'Tacticooler',
    '查看 AP 曲线': 'View AP curve',
    '拖动排序': 'Drag to reorder',
    '编辑这条': 'Edit this step',
    '副技能': 'Sub ability', '小技能': 'Sub ability',
    '未规划': 'not planned',
    '主技能未规划': 'Main ability not planned',
    '射击枪': 'Shooter',
    '蓄力狙击枪': 'Charger',
    '滚筒': 'Roller',
    '泼桶': 'Slosher',
    '旋转枪': 'Splatling',
    '机动枪': 'Dualies',
    '防空伞': 'Brella',
    '爆破枪': 'Blaster',
    '画笔': 'Brush',
    '猎鱼弓': 'Stringer',
    '刮水刀': 'Splatana',
    '两套配装对比': 'comparing two builds',
    '每 roll 一次：seed = xorshift32(seed)；有饮料时先判 seed % 100 ≤ 29，命中直接给目标技能，否则按品牌权重抽取。': 'Each roll: seed = xorshift32(seed). With a drink ticket, if seed % 100 ≤ 29 the rolled ability is forced to the ticket\'s ability; otherwise it is drawn by brand weight.',
    '种子 = murmur3(账号ID_部位_装备ID)。已有种子的装备不会被覆盖。已升级过的装备会自动向后推进匹配。': 'Seed = murmur3(NPLN ID_slot_gearId). Gear that already has a seed is left alone; upgraded gear is matched by advancing the initial seed.',
    '伤害行': 'Damage row',
    '面板伤害': 'panel damage',
    '衰减': 'falloff',
    '当前显示': 'showing',
    '伤害 = 面板伤害 × 对物倍率（sendou 的 object-dmg.json，未列出的按 1.0）。对物栏按「提升对物体攻击力」主技能（10 AP）计算。': 'Damage = panel damage × vs-object multiplier (sendou\'s object-dmg.json, 1.0 when not listed). The object column assumes the Object Shredder main ability at 10 AP.',
    'Seed = murmur3(账号ID_部位_装备ID)。已有种子的装备不会被覆盖。已升级过的装备会自动向后推进匹配。': 'Seed = murmur3(NPLN ID_slot_gearId). Gear that already has a seed is left alone; upgraded gear is matched by advancing the initial seed.',
    '每 roll 一次：': 'Each roll: ',
    '排除已完成': 'Exclude completed',
    '共 ': 'Total ',
    '录入装备': 'New Gear',
    '技能构成': 'Ability layout',
    '清除': 'Clear',
    '对局经验': 'EXP per match',
    '每局约': 'About',
    '经验': 'EXP',
    '数据备份': 'Data backup',
    '包含装备种子和完整变更记录': 'Includes gear seeds and their full history',
    '当前装备': 'Current gear', '全部装备': 'All gear',
    '导出全部数据': 'Export all data',
    '导入全部数据': 'Import all data',
    'SeedKey（自动计算新装备种子）': 'SeedKey (auto-derive gear seeds)',
    '计算并填充': 'Compute & fill',
    '清除观星数据': 'Clear seed data',
    '合计': 'Total',
    '导入次数': 'Imports',
    '取消': 'Cancel',
    '保存': 'Save',
    '物体': 'Object',
    '伤害': 'Damage',
    '弹数': 'Shots',
    '对物弹数': 'Object shots',
    '最大值': 'Max',
    '最小值': 'Min',
    '敌方强化 AP': 'Enemy buff AP',
    '伤害类型': 'Damage type',
    '默认跟随浏览器语言：中文浏览器用中文，其余用英文。': 'Follows your browser language: Chinese browsers get Chinese, everything else gets English.',
    '已有种子的装备不会被覆盖。已升级过的装备会自动向后推进匹配。': 'Gear that already has a seed is left alone. Gear that has been upgraded is matched by advancing the initial seed.',
    '这个 ID 来自 JSON 的 key 字段（NPLN 用户 ID），JSON 本身不含装备种子。': 'This ID comes from the JSON key field (NPLN user ID). The JSON itself carries no gear seeds.',
    '还没有导入观星数据。在 nxapi 里用 splatoon3-seed 生成 json，然后在这里导入。': 'No seed data imported yet. Generate a JSON with nxapi\'s splatoon3-seed, then import it here.',
    '还没有导入观星数据。请到「设置 → 观星数据」导入 gear json。': 'No seed data yet. Go to Settings → Seed data and import a gear JSON.',
    '清除全部观星装备数据？装备库里导入的记录会一起清空。': 'Clear all seed data? Imported gear records will be removed as well.',
    '至少加一个步骤或选一个主技能': 'Add at least one step or pick a main ability',
    '不是本工具导出的备份文件': 'This is not a backup file exported by this tool',
    '填写 UserKey 和 H': 'Fill in UserKey and H',
    '请填写 UserKey 和 H': 'Fill in UserKey and H',
    '还没有设置 SeedKey，请到「设置 → SeedKey」填写一次': 'SeedKey not set. Fill it in once under Settings → SeedKey.',
    '这件装备缺少 gearId，无法计算': 'This gear has no gearId, cannot compute',
    '这件装备已有副技能，种子是升级后的当前值，需要手动填写。': 'This gear already has sub abilities, so its seed is the post-upgrade value — enter it manually.',
    '勾选状态下会按 SeedKey 自动计算初始种子。': 'When ticked, the initial seed is derived from your SeedKey.',
    '两个副技能': 'two sub abilities',
    '玩家 ID': 'Player ID',
    '最近导入': 'last import',
    '导入成功': 'Imported',
    '新增': 'added',
    '使用': 'Use',
    '饮料券 获得': 'drink ticket →',
    '碎片 获得': 'chunk →',
    '碎片 替代': 'chunk replace',
    '不使用饮料券 获得': 'No ticket →',
    '喝': 'Drink',
    '饮料': 'Drink Ticket', '件装备': 'items',
    '提升等级 到即将升级到': 'level up to',
    '更新': 'Update',
    '次种子': 'seed rolls',
    '按部位分列': 'Columns by slot',
    '无饮料': 'No ticket',
    '多饮料': 'Multiple',

    '点击编辑': 'Click to edit', '点击查看明细': 'Click for details', '还没有数据': 'No data yet',
    /* 导航 */
    '装备制作步骤': 'Crafting Steps', '统一规划': 'Unified', '头身脚三列': 'Head / Body / Shoes columns',
    '按装备分类': 'By gear', '按操作分类': 'By step', '喝饮料': 'with drink', '无': 'None', '任意': 'Any', '件': 'items', '装备库': 'Gear Library', '种子预测': 'Seed Predictor', '待完成装备': 'Pending Gear',
    '装备制作步骤': 'Crafting Steps', '已完成装备': 'Completed', '配装工具': 'Build Tools',
    '预览': 'Preview', '已自动保存': 'Saved locally', '保存失败，请复制备份': 'Save failed. Copy your notes to back them up.',
    '写下备忘，支持 Markdown…': 'Write a note. Markdown is supported…',
    '缺少的装备': 'Missing gear', '计入临时祭典T恤': 'Include temporary Splatfest Tee',
    '备忘录': 'Notes', '设置': 'Settings', '配装分析': 'Build Analyzer', '对物伤害': 'Object Damage',
    '对物分析': 'Object Analyzer', '对枪分析': 'Composition Analyzer', '配装对比': 'Compare Builds',

    /* 通用 */
    '全部': 'All', '头': 'Head', '身': 'Body', '脚': 'Shoes', '头部': 'Headgear', '身体': 'Clothing', '鞋子': 'Shoes',
    '技能': 'Ability', '部位': 'Slot', '品牌': 'Brand', '武器': 'Weapon', '装备': 'Gear', '种子': 'Seed',
    '当前种子': 'Current Seed', '起始槽位': 'Start Slot', '技能槽数量': 'Slots', '刷新': 'Refresh',
    '清空筛选': 'Clear Filters', '搜索装备名…': 'Search gear…', '导入 gear json': 'Import gear JSON',
    '种子预测': 'Seed Predictor', '饮料券': 'Drink Ticket', '全选': 'All', '清空': 'None',
    '主省': 'Main Saver', '副省': 'Sub Saver', '回墨': 'Ink Recovery', '走速': 'Run Speed Up',
    '游速': 'Swim Speed Up', 'SP增': 'Special Charge Up', 'SP减': 'Special Saver',
    'SP强': 'Special Power Up', '快速复活': 'Quick Respawn', '大跳': 'Quick Super Jump',
    '副强': 'Sub Power Up', '安全鞋': 'Ink Resistance Up', '防爆': 'Bomb Defense Up DX',
    '行动强化': 'Action Up', '热力墨汁': 'Thermal Ink', '复活惩罚': 'Respawn Punisher',
    '最后冲刺': 'Last-Ditch Effort', '最初冲刺': 'Opening Gambit', '追加装备能力增倍': 'Ability Doubler',
    '死惩': 'Respawn Punisher', '隐跳': 'Stealth Jump', '对象强化': 'Object Shredder',
    '受身术': 'Drop Roller', '回归': 'Comeback', '复仇': 'Haunt',

    /* 装备库 */
    '共 754 件': '754 items', '装备库 共 754 件': 'Gear Library · 754 items',
    '新装备': 'New', '无副技能，无法反推': 'No sub abilities — cannot reverse',
    '导入后的装备会累积保存，之后再次导入只增补新装备，不会覆盖已有记录。种子在「种子预测」页填写。':
      'Imported gear accumulates. Re-importing only adds new gear and never overwrites existing records. Fill seeds on the Seed Predictor page.',

    /* 种子预测 */
    '指定技能组合': 'Choose abilities', '最快技能组合': 'Fastest ability combos',
    '目标组合': 'Target', '全部副技能': 'All sub abilities', '代价': 'Cost',
    '装备种子预测': 'Seed Prediction', '最优装备筛选': 'Best Gear Filter',
    '目标技能': 'Target Abilities', '目标技能组合': 'Target Ability Combo',
    '显示所有结果': 'All Results', '时间线': 'Timeline', '获取特定技能': 'Target Abilities',
    '正向': 'Forward', '反向': 'Backward', '种子变更记录': 'Seed history', '种子历史': 'Seed history',
    '变更记录': 'Changes', '撤销完成': 'Undo completion', '变更前': 'Before', '变更后': 'After',
    '搜索装备名或种子': 'Search gear or seed', '加载更多': 'Load more',
    '已同步，取消勾选后可编辑': 'Synced. Uncheck before editing.',
    '撤销': 'Undo', '还原': 'Restore',
    '回到变更前会一并还原这件装备后续的种子变更。所有记录随全站备份导出。': 'Restoring an earlier state also reverts later seed changes for that gear. Backups include the full history.',
    '显示数量': 'Show', '筛选': 'Filter', '重置条件': 'Reset', '允许使用碎片': 'Allow Chunks',
    '大圆圈 = 装备自身的主技能（不限则不限制）；三个小圆圈 = 希望刷出来的副技能':
      'Large circle = the gear\'s own main ability (empty = any); three small circles = sub abilities you want.',
    '不选 = 全部部位': 'None selected = all slots',
    '一次「更新种子」算一次操作。只用装备库里已填种子的装备；勾选多张饮料券时，任一饮料能达成的路线都算。':
      'One "update seed" counts as one operation. Only gear with a known seed is used; with multiple drink tickets, any ticket that works counts.',
    '已收起，点上面的标签重新显示。': 'Collapsed. Click the tab above to show it again.',
    '先填当前种子。种子可以手动输入，或在装备库里给这件装备填一次。':
      'Fill in the current seed first. You can type it here or set it once in the Gear Library.',
    '这件装备在数据里没有品牌信息。': 'No brand data for this gear in the dataset.',
    '没有结果': 'No results',
    '至少指定一个主技能或小技能。': 'Pick at least one main or sub ability.',
    '至少选一个目标技能。': 'Pick at least one target ability.',
    '装备库里还没有带种子的装备。': 'No gear with seeds in the library yet.',
    '没有找到符合条件的装备。': 'No gear matched the filters.',
    '没有找到能在 30 次更新内凑出该组合的装备。': 'No gear can reach that combo within 30 updates.',
    '40 步内没有匹配的路线。可以放宽目标或换个起点种子。':
      'No matching route within 40 steps. Loosen the target or change the seed.',
    '带入预测': 'Load into Predictor', '编辑并加入待完成': 'Edit & Add to Pending',
    '当前种子': 'Current Seed', '新种子': 'New Seed', '操作': 'Actions',
    '技能槽': 'Slot', '装备能力': 'Ability', '需更新': 'Updates', '碎片': 'Chunks',
    '更新种子': 'Upgrade', '保存装备': 'Save to Library',
    '品牌：': 'Brand: ', '偏好': 'usual',

    /* 时间线 / 路线 */
    '时间线：每个节点是一次操作后的种子。蓝线 = 升级，红线 = 用饮料券。':
      'Timeline: each node is the seed after one operation. Blue = upgrade, red = drink ticket.',
    '升级': 'Upgrade', '不喝': 'No drink', '饮料命中': 'Drink hit', '饮料未中': 'Drink miss',
    '可用路线（共 ': 'Routes (', '路线 ': 'Route ',
    '从当前种子直接开始': 'Start with the current seed',
    '。请确保装备此时没有附加技能。': '. Make sure the gear has no extra abilities at this point.',
    '查询结果': 'Search',
    '时间线模块未加载。': 'Timeline module not loaded.',
    '路线模块未加载。': 'Route module not loaded.',

    /* 配装分析 */
    '配装1': 'Build 1', '配装2': 'Build 2', '对比': 'Compare',
    '原始参数': 'Raw Params', '总 AP': 'Total AP', '基础': 'base',
    '点左侧圆圈选择技能': 'Click a circle to pick an ability',
    '清空本格': 'Clear', '通用技能': 'Any slot', '仅头部': 'Head only', '仅身体': 'Body only', '仅脚部': 'Shoes only',
    '未选择': 'None', '战术饮料': 'Tacticooler',
    '主要武器': 'Main Weapon', '主要武器伤害': 'Main Damage', '次要武器': 'Sub Weapon',
    '次要武器效果抗性': 'Sub Resistance', '次要武器伤害抗性': 'Sub Damage Resistance',
    '特殊武器': 'Special', '特殊武器伤害': 'Special Damage', '墨汁效率': 'Ink Efficiency', '墨汁回复': 'Ink Recovery',
    '移动': 'Movement', '其他': 'Other',
    '射击间隔': 'Fire Interval', '射击乱数（地面）': 'Spread (ground)', '射击乱数（跳跃）': 'Spread (jump)',
    '墨汁消耗': 'Ink Cost', '使用后回墨间隔': 'Recovery Delay', '蓄满射程': 'Full Charge Range',
    '蓄满弹速': 'Full Charge Speed', '滚压伤害': 'Roll Damage', '爆炸伤害': 'Blast Damage',
    '伤害（最大）': 'Damage (max)', '伤害（衰减后）': 'Damage (falloff)', '击杀弹数（100 HP）': 'Shots to kill (100 HP)',
    '副武器耗墨': 'Sub Ink Cost',
    '毒雾 减速': 'Poison Mist Slow', '定点侦测器 标记时间': 'Point Sensor Mark', '墨汁陷阱 标记时间': 'Ink Mine Mark',
    '标线器 标记时间': 'Angle Shooter Mark',
    '炸弹（直击）': 'Bomb (direct)', '炸弹（溅射）': 'Bomb (splash)', '标线器': 'Angle Shooter',
    '洒墨墙': 'Splash Wall', '洒墨器': 'Sprinkler',
    'SP 需求': 'Special Points', '复活后 SP 保留': 'SP Retained on Respawn',
    '大招伤害（估算）': 'Special Damage (est.)',
    '主武器耗墨': 'Main Ink Cost', '墨汁回复时间': 'Ink Recovery Time',
    '走速（单位/帧）': 'Run Speed (units/frame)', '游速（单位/帧）': 'Swim Speed (units/frame)',
    '游速（持鱼虎）': 'Swim Speed (Rainmaker)', '敌方墨汁中移动': 'Enemy Ink Move Speed',
    '复活（追击）': 'Respawn (chased)', '复活（被死惩击杀）': 'Respawn (by Respawn Punisher)',
    '复活（周围）': 'Respawn (nearby)', '超级跳 移动帧': 'Super Jump Move Frames',
    '超级跳 蓄力帧': 'Super Jump Charge Frames', '敌方墨汁伤害/帧': 'Enemy Ink Damage/Frame',
    '受身速度保留': 'Drop Roller Speed Retain',
    '颜色表示配装2 相对配装1 的高低（绿高红低）。':
      'Colors compare Build 2 against Build 1 (green higher, red lower).',
    '横轴为 AP（0~57），纵轴为参数值，黄点是当前配装位置。':
      'X axis is AP (0–57), Y axis is the stat value; the yellow dot marks the current build.',
    '原始参数 · 同基础武器的 ': 'Raw params · ', ' 个贴牌对比 · 共 ': ' kits compared · ',
    '筛选参数名…': 'Filter parameter name…',
    '关闭': 'Close', '参数': 'Parameter', '副武器': 'Sub Weapon', '大招': 'Special',
    '帧': 'frames', '秒': 's', '次': 'times', '级': 'lv',

    /* 对枪分析 */
    '选 1~4 把武器组成队伍，曲线是各武器单发伤害随距离的衰减':
      'Pick 1–4 weapons. Each curve shows per-shot damage falloff over distance.',
    '指标': 'Metric', '类别': 'Class', '最大伤害': 'Max Damage', '衰减后伤害': 'Falloff Damage',
    '击杀弹数': 'Shots to Kill', '理论 TTK': 'Theoretical TTK', '平射射程': 'Flat Range',
    '耗墨': 'Ink Cost', '距离': 'Distance', '距离 z': 'Distance',

    /* 设置 */
    '语言': 'Language', '中文': 'Chinese', '英文': 'English',
    '观星数据': 'Seed Database', '导入': 'Import', '导出': 'Export',
    '清空所有数据': 'Clear all data',

    /* 弹窗 */
    '编辑并加入待完成': 'Edit & Add to Pending', '加入待完成': 'Add to Pending',
    '加入待完成装备': 'Add Pending Gear', '目标': 'Target', '备注': 'Note',
    '操作步骤（类型与待完成装备一致，可改可删）': 'Steps (same types as Pending Gear; editable)',
    '添加步骤': 'Add step', '没有步骤': 'No steps', '删': 'Del', '类型': 'Type',
    '技能/参数': 'Ability / value', '附加': 'Extra', '描述': 'Description',
    '更新种子': 'Update seed', '提升等级到即将升级': 'Level up to',
    '饮料券获得技能': 'Ability via drink ticket', '碎片获得技能': 'Ability via chunk',
    '碎片替代技能': 'Replace ability via chunk', '不用饮料券获得技能': 'Ability without drink ticket',
    '其他': 'Other',

    /* 待完成装备 */
    '全部位置': 'All slots', '未完成': 'Pending', '已完成': 'Done',
    '清空全部': 'Clear all', '导出 JSON': 'Export JSON', '导入 JSON': 'Import JSON',
    '新建装备': 'New gear', '编辑': 'Edit', '删除': 'Delete', '已完成': 'Complete',
    '步骤': 'Steps', '计划': 'Plan', '主技能': 'Main ability', '副1': 'Sub 1', '副2': 'Sub 2', '副3': 'Sub 3'
  };


  /* 技能 ID → 英文官方名 */
  var SKILL_EN = {
    MainInk_Save: 'Ink Saver (Main)',
    SubInk_Save: 'Ink Saver (Sub)',
    InkRecovery_Up: 'Ink Recovery Up',
    HumanMove_Up: 'Run Speed Up',
    SquidMove_Up: 'Swim Speed Up',
    SpecialIncrease_Up: 'Special Charge Up',
    RespawnSpecialGauge_Save: 'Special Saver',
    SpecialSpec_Up: 'Special Power Up',
    RespawnTime_Save: 'Quick Respawn',
    JumpTime_Save: 'Quick Super Jump',
    SubSpec_Up: 'Sub Power Up',
    OpInkEffect_Reduction: 'Ink Resistance Up',
    SubEffect_Reduction: 'Bomb Defense Up DX',
    Action_Up: 'Action Up',
    ComeBack: 'Comeback',
    Exorcist: 'Haunt',
    EndAllUp: 'Last-Ditch Effort',
    StartAllUp: 'Opening Gambit',
    AbilityDoubler: 'Ability Doubler',
    ExSkillDouble: 'Ability Doubler',
    RespawnTime_Save_Enemy: 'Respawn Punisher',
    ObjectEffect_Up: 'Object Shredder',
    SomersaultLanding: 'Drop Roller',
    SuperJumpSign_Hide: 'Stealth Jump',
    ThermalInk: 'Thermal Ink',
    SquidMoveSpatter_Reduction: 'Ninja Squid',
    Unknown: 'Unknown'
  };

  var ZH = {};
  Object.keys(EN).forEach(function (k) { ZH[k] = k; });

  var LANG = (function () {
    try {
      var saved = localStorage.getItem('splat3_lang');
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (e) {}
    var nav = (navigator.language || 'en').toLowerCase();
    return nav.indexOf('zh') === 0 ? 'zh' : 'en';
  })();

  function t(zh) {
    if (LANG === 'zh') return zh;
    return EN[zh] || zh;
  }

  function applyLang(lang) {
    LANG = lang;
    try { localStorage.setItem('splat3_lang', lang); } catch (e) {}
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    translateTree(document.body);
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1 };

  function translateTree(root) {
    if (LANG === 'zh' || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var parent = node.parentNode;
      if (!parent || SKIP[parent.nodeName] || parent.closest('[translate="no"]')) return;
      var raw = node.nodeValue;
      var trimmed = raw.trim();
      if (!trimmed) return;
      var hit = EN[trimmed];
      if (hit) {
        node.nodeValue = raw.replace(trimmed, hit);
        return;
      }
      // 形如 "第 3 次升级" 之类的动态串，做关键片段替换
      if (/[\u4e00-\u9fa5]/.test(trimmed)) {
        var out = trimmed;
        Object.keys(EN).forEach(function (k) {
          if (k.length >= 2 && out.indexOf(k) >= 0) out = out.split(k).join(EN[k]);
        });
        if (out !== trimmed) node.nodeValue = raw.replace(trimmed, out);
      }
    });
    // placeholder / title
    root.querySelectorAll('[placeholder]').forEach(function (el) {
      var p = el.getAttribute('placeholder');
      if (EN[p]) el.setAttribute('placeholder', EN[p]);
    });
  }

  /* ---------- 名称翻译（来自 data/lang_names.js 的 EUen 语言表） ---------- */
  var NAME_REV = null;   // 中文名 -> RowId
  function nameTable() {
    return window.LANG_NAMES || null;
  }
  function gearRev() {
    if (NAME_REV) return NAME_REV;
    var t = nameTable();
    if (!t || !t.gearCn) return (NAME_REV = {});
    NAME_REV = {};
    Object.keys(t.gearCn).forEach(function (rid) {
      var cn = t.gearCn[rid];
      if (cn) NAME_REV[cn] = rid;
    });
    return NAME_REV;
  }

  window.I18N = {
    get lang() { return LANG; },
    t: t,
    skill: function (id) {
      if (LANG === 'zh') return null;
      var t = nameTable();
      if (t && t.power && t.power[id]) return t.power[id];
      return SKILL_EN[id] || null;
    },
    /* 装备：传入界面里显示的中文名，返回英文名 */
    gear: function (cnName) {
      if (LANG === 'zh') return null;
      var t = nameTable();
      if (!t || !t.gear) return null;
      var rid = gearRev()[cnName];
      return rid ? (t.gear[rid] || null) : null;
    },
    brand: function (id) {
      if (LANG === 'zh') return null;
      var t = nameTable();
      return (t && t.brand && t.brand[id]) || null;
    },
    weapon: function (row) {
      if (LANG === 'zh') return null;
      var t = nameTable();
      return (t && t.weapon && t.weapon[row]) || null;
    },
    subWeapon: function (key) {
      if (LANG === 'zh') return null;
      var t = nameTable();
      return (t && t.sub && t.sub[key]) || null;
    },
    specialWeapon: function (key) {
      if (LANG === 'zh') return null;
      var t = nameTable();
      return (t && t.special && t.special[key]) || null;
    },
    /* 统一入口：优先英文名，没有就回退原值 */
    nGear: function (cnName, fallback) {
      return window.I18N.gear(cnName) || fallback || cnName;
    },
    nBrand: function (id, fallback) {
      return window.I18N.brand(id) || fallback || id;
    },
    nWeapon: function (row, fallback) {
      return window.I18N.weapon(row) || fallback || row;
    },
    applyLang: applyLang,
    translate: function () { translateTree(document.body); }
  };
  document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : 'en';

  document.addEventListener('DOMContentLoaded', function () {
    /* 页脚免责声明随语言切换 */
  (function translateFooter() {
    var dict = {
      'footer.dataSource': { zh: '数据来源', en: 'Data sourced from' },
      'footer.and': { zh: '与', en: '&' },
      'footer.disclaimer': {
        zh: '本站与任天堂无关，所有游戏素材归各自权利人所有。',
        en: 'This website is not affiliated with Nintendo. All game-related assets belong to their respective owners.'
      }
    };
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      var v = dict[key];
      if (v && v[LANG]) el.textContent = v[LANG];
    });
  })();

  var sel = document.getElementById('langSelect');
    if (sel) {
      sel.value = LANG;
      sel.addEventListener('change', function () {
        applyLang(sel.value);
        /* 各页内容是渲染时按语言生成的，切换后必须重绘一次，直接刷新最稳 */
        location.reload();
      });
    }
  });

  /* 页面首次渲染发生在 i18n 之前，加载完成后按当前语言重绘一次 */
  setTimeout(function () {
    try { if (typeof render === 'function') render(); } catch (e) {}
    try { if (window.GEARLIB && GEARLIB.render) GEARLIB.render(); } catch (e) {}
    try {
      if (window.CALC && CALC.render) {
        var h = (location.hash || '').replace('#', '');
        if (['calc-seed', 'calc-build', 'calc-object','calc-comp','calc-trends'].indexOf(h) >= 0) CALC.render(h);
      }
    } catch (e) {}
  }, 0);
})();
