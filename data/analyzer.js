/* 展示和组合各套武器的数值。曲线由 scripts/export_analyzer.cjs 离线生成。 */
window.GearAnalysis = (() => {
  'use strict';
  const D = window.ANALYZER_DATA;
  const en = () => window.I18N && I18N.lang !== 'zh';
  const ability = {
    ISM:'MainInk_Save',ISS:'SubInk_Save',IRU:'InkRecovery_Up',RSU:'HumanMove_Up',
    SSU:'SquidMove_Up',SCU:'SpecialIncrease_Up',SS:'RespawnSpecialGauge_Save',
    SPU:'SpecialSpec_Up',QR:'RespawnTime_Save',QSJ:'JumpTime_Save',BRU:'SubSpec_Up',
    RES:'OpInkEffect_Reduction',SRU:'SubEffect_Reduction',IA:'Action_Up',
    RP:'Exorcist',SJ:'SuperJumpSign_Hide',NS:'SquidMoveSpatter_Reduction'
  };
  const damageNames = {
    NORMAL_MIN:'最小伤害', NORMAL_MAX:'最大伤害', SECONDARY_MODE_MIN:'第二模式 · 最小', SECONDARY_MODE_MAX:'第二模式 · 最大',
    NORMAL_MAX_FULL_CHARGE:'蓄满最大伤害', DIRECT:'直击', DIRECT_MIN:'直击 · 最小', DIRECT_MAX:'直击 · 最大',
    DIRECT_SECONDARY_MIN:'第二发直击 · 最小', DIRECT_SECONDARY_MAX:'第二发直击 · 最大',
    FULL_CHARGE:'完全蓄力', MAX_CHARGE:'未蓄满上限', TAP_SHOT:'点射', DISTANCE:'爆风', DISTANCE_JUMP:'跳射爆风',
    SPLASH:'溅射', SPLASH_MIN:'溅射 · 最小', SPLASH_MAX:'溅射 · 最大', SPLASH_VERTICAL_MIN:'竖甩 · 最小',
    SPLASH_VERTICAL_MAX:'竖甩 · 最大', SPLASH_HORIZONTAL_MIN:'横甩 · 最小', SPLASH_HORIZONTAL_MAX:'横甩 · 最大',
    ROLL_OVER:'滚压', SPLATANA_VERTICAL_DIRECT:'蓄力近斩', SPLATANA_VERTICAL:'蓄力剑气',
    SPLATANA_HORIZONTAL_DIRECT:'普通近斩', SPLATANA_HORIZONTAL:'普通剑气', BOMB_DIRECT:'直击', BOMB_NORMAL:'爆风',
    WAVE:'冲击波', SPECIAL_MAX_CHARGE:'最大蓄力', SPECIAL_MIN_CHARGE:'最小蓄力', SPECIAL_THROW_DIRECT:'投掷直击',
    SPECIAL_THROW:'投掷', SPECIAL_SWING:'挥击', SPECIAL_BULLET_MIN:'子弹 · 最小', SPECIAL_BULLET_MAX:'子弹 · 最大',
    SPECIAL_SPLASH_MAX:'溅射 · 最大', SPECIAL_SPLASH_MIN:'溅射 · 最小', SPECIAL_CANNON:'炮击', SPECIAL_BUMP:'碰撞',
    SPECIAL_JUMP:'跳跃', SPECIAL_TICK:'每帧', SPECIAL_INHALE:'吸入', TURRET_MIN:'滑行后 · 最小', TURRET_MAX:'滑行后 · 最大',
    COMBO:'合计伤害', COMBINED:'直击 + 爆炸'
  };
  function damageLabel(type, distance) {
    const label = en() ? type.replaceAll('_',' ').toLowerCase() : damageNames[type] || type;
    return distance == null ? label : label + (en() ? ' · dist. ' : ' · 距离 ') +
      (Array.isArray(distance) ? distance.join('–') : distance);
  }
  const actions = {
    NORMAL:'射击', SWING:'挥动', SLOSH:'泼墨', SECONDARY_MODE:'第二射击模式', TAP_SHOT:'点射',
    FULL_CHARGE:'蓄满', SPLATLING_CHARGE:'蓄满', HORIZONTAL_SWING:'横甩', VERTICAL_SWING:'竖甩',
    DUALIE_ROLL:'翻滚', SHIELD_LAUNCH:'伞面发射'
  };
  const sections = {
    '主要武器': {
      mainWeaponWhiteInkSeconds:'回墨间隔|s', mainWeaponWhiteInkSecondsHorizontalSwing:'横甩回墨间隔|s',
      mainWeaponWhiteInkSecondsVerticalSwing:'竖甩回墨间隔|s', mainWeaponRollSeconds:'持续滚动|s',
      shotSpreadGround:'地面射击乱数|°', shotSpreadAir:'跳跃射击乱数|°',
      shotAutofireSpreadGround:'第二模式地面乱数|°', shotAutofireSpreadAir:'第二模式跳跃乱数|°'
    },
    '次要武器':{
      subWeaponWhiteInkSeconds:'回墨间隔|s',subWeaponInkConsumptionPercentage:'副武器耗墨|%',
      subVelocity:'投掷速度',subFirstPhaseDuration:'全速阶段时长|s',subSecondPhaseDuration:'中速阶段时长|s',
      subMarkingTimeInSeconds:'标记时间|s',subMarkingRadius:'标记半径',subExplosionRadius:'爆炸半径',subHp:'耐久度| HP',subQsjBoost:'超级跳加成| AP'
    },
    '特殊武器':{
      specialPoint:'SP 需求|p',specialLost:'阵亡时 SP 损失|%',specialLostSplattedByRP:'被死惩击倒时 SP 损失|%',
      specialDurationInSeconds:'持续时间|s',specialDamageDistance:'伤害距离倍率|×',specialPaintRadius:'涂地半径',
      specialFieldHp:'防护罩耐久| HP',specialDeviceHp:'装置耐久| HP',
      specialHookInkConsumptionPercentage:'触手耗墨|%',specialInkConsumptionPerSecondPercentage:'每秒耗墨|%',
      specialReticleRadius:'瞄准半径',specialThrowDistance:'投掷距离',specialMoveSpeed:'移动速度',
      specialAutoChargeRate:'自动充能速率|%',specialMaxRadius:'最大半径',
      specialRadiusRangeMin:'最小吸收范围',specialRadiusRangeMax:'最大吸收范围',specialPowerUpDuration:'饮料持续时间|s'
    },
    '主要武器伤害':{},
    '特殊武器伤害':{},
    '墨汁效率':{},
    '墨汁回复':{squidFormInkRecoverySeconds:'鱿鱼形态完全回墨|s',humanoidFormInkRecoverySeconds:'人形完全回墨|s'},
    '移动':{
      runSpeed:'走速',shootingRunSpeed:'射击走速',shootingRunSpeedCharging:'蓄力走速',
      shootingRunSpeedFullCharge:'完全蓄力走速',shootingRunSpeedSecondaryMode:'第二模式走速',
      swimSpeed:'游速',swimSpeedHoldingRainmaker:'持鱼虎游速',runSpeedInEnemyInk:'敌墨中走速',jumpHeightInEnemyInk:'敌墨中跳跃高度'
    },
    '其他':{
      quickRespawnTime:'快速复活时间|s',quickRespawnTimeSplattedByRP:'被死惩击倒时复活|s',
      superJumpTimeGroundFrames:'超级跳前摇|f',superJumpTimeTotal:'超级跳总时间|s',squidSurgeChargeFrames:'鱿鱼登顶蓄力|f',
      squidRollSpeedRetained:'鱿鱼滚行速度保留|%',damageTakenInEnemyInkPerSecond:'敌墨每秒伤害',
      enemyInkDamageLimit:'敌墨伤害上限',framesBeforeTakingDamageInEnemyInk:'敌墨伤害宽限期|f'
    },
    '次要武器效果抗性':{
      subDefPointSensorMarkedTimeInSeconds:'定点侦测器标记|s',subDefInkMineMarkedTimeInSeconds:'墨汁陷阱标记|s',
      subDefAngleShooterMarkedTimeInSeconds:'标线器标记|s',subDefToxicMistMovementReduction:'毒雾减速|%'
    },
    '次要武器伤害抗性':{}
  };
  function boost(aps, effects) {
    const result = {...aps};
    function add(list, n, floor=false) {
      for(const key of list.split(' ')){
        const id=ability[key], old=result[id]||0;
        result[id]=Math.min(57, floor ? Math.max(old,n) : old+n);
      }
    }
    if(aps.SomersaultLanding && effects.roll) add('RSU SSU RES',30);
    if(aps.StartAllUp && effects.opening) add('RSU SSU RES IA',30);
    if(aps.EndAllUp) add('ISM ISS IRU',Math.floor(18 / 21 * effects.lde));
    if(aps.ComeBack && effects.comeback) add('ISM ISS IRU RSU SSU SCU',10);
    if(effects.aura) add('RSU SSU RES IA',30);
    if(effects.cooler){
      add('SSU RSU',29,true);
      add('QR QSJ SS RES IA',57);
    }
    return result;
  }
  function value(row,aps) {
    if(row.compute)return row.compute(aps);
    if(row.fixed!=null)return row.fixed;
    const alt=!!aps[ability[row.extra]];
    if(row.cooler && aps.cooler)return row.cooler[+alt];
    return D.curves[alt?row.alt:row.curve][aps[row.skill]||0];
  }
  function groups(w) {
    const kit=D.weapons[w.id];
    const byName=Object.fromEntries(Object.keys(sections).map(title=>[title,[]]));
    const add=(section, label, field, key)=> {
      const [name,fmt='']=label.split('|');
      byName[section].push({...field,key,label:en()&&key?key.replace(/([A-Z])/g,' $1').toLowerCase():name,
        fmt,skill:ability[field.skill]});
    };
    const main='主要武器';
    for(const [key,label] of Object.entries({brellaCanopyHp:'伞面耐久| HP',fullChargeSeconds:'完全蓄力时间|s',
        maxChargeHoldSeconds:'蓄力维持时间|s',multiShots:'每轮发射数'})){
      if(kit.info[key]!=null)add(main,label,{fixed:kit.info[key]},key);
    }
    for(const [title,rows] of Object.entries(sections)){
      for(const [key,label] of Object.entries(rows)){
        if(kit.stats[key])add(title,label,kit.stats[key],key);
      }
    }
    for(const [type,index] of Object.entries(kit.ink)){
      const action=en()?type.toLowerCase().replaceAll('_',' '):actions[type];
      const key='mainWeaponInkConsumptionPercentage_'+type;
      add(main,action+(en()?' ink':'耗墨')+'|%',{...kit.stats[key],param:key});
      const sub=D.curves[kit.subInk], ink=D.curves[index];
      const max=Math.floor(kit.tank/Math.min(...sub));
      const heading=en()?action:({NORMAL:'普通攻击',TAP_SHOT:'普通攻击',FULL_CHARGE:'完全蓄力攻击'}[type]||action);
      for(let n=0;n<=max;n++){
        add('墨汁效率',action+(en()?' · after '+n+' subs':' · 用副武器 '+n+' 次后')+'|uses',{
          action:heading,type,subsUsed:n,
          compute:aps=>{
            const left=kit.tank-n*sub[aps.SubInk_Save||0];
            return left<0?null:Math.trunc(+((left/ink[aps.MainInk_Save||0])*100).toFixed(8))/100;
          }
        });
      }
    }
    for(let n=1;n<=3;n++)add('特殊武器',(en()?'Tenacity · -':'逆境强化 · 少 ')+n+(en()?'':' 人')+'|s',{
      compute:aps=>aps.MinorityUp?kit.tenacity[n]:null
    });
    for(const hit of kit.damage){
      if(hit.type.startsWith('DIRECT_SECONDARY'))continue;
      const second=kit.damage.find(d=>d.type===hit.type.replace(/^DIRECT_/, 'DIRECT_SECONDARY_') && d.type!==hit.type);
      const values=second?[hit.value,second.value]:Array(hit.multiShots||1).fill(hit.value);
      add('主要武器伤害',damageLabel(hit.type),{hit,fixed:hit.value,damage:values.join(' + ')});
    }
    for(const hit of kit.specialDamage){
      const distance=hit.distance==null?null:D.curves[hit.distance];
      add('特殊武器伤害',damageLabel(hit.type),{hit,fixed:hit.value,damage:hit.value,distance});
    }
    for(const hit of D.defense){
      const sub=D.subs[hit.subWeaponId];
      const name=(en() && I18N.subWeapon(sub.key))||sub.name;
      const title=name+(hit.type==='SPLASH'?(en()?' (splash)':'（溅射）'):'');
      add('次要武器伤害抗性',title+' · '+damageLabel(hit.type,hit.distance),
        {hit,title,sub,curve:hit.curve,skill:'SRU'});
    }
    return Object.entries(byName).filter(([,rows])=>rows.length).map(([title,rows])=>({title,rows}));
  }
  return {groups,value,boost,damageLabel};
})();
