// Compare the shipped offline tables and UI field mapping with a local sendou.ink checkout.
// Run from the project root with Node 24+. No files are regenerated.
const path=require('node:path');
const {G,buildStats,object,ranges}=require('./export_analyzer.cjs');
require(path.resolve('data/analyzer-data.js'));
require(path.resolve('data/analyzer.js'));
const d=window.ANALYZER_DATA;
const a=window.GearAnalysis;
const keys = 'ISM ISS IRU RSU SSU SCU SS SPU QR QSJ BRU RES SRU IA'.split(' ');
const skill = 'MainInk_Save SubInk_Save InkRecovery_Up HumanMove_Up SquidMove_Up SpecialIncrease_Up RespawnSpecialGauge_Save SpecialSpec_Up RespawnTime_Save JumpTime_Save SubSpec_Up OpInkEffect_Reduction SubEffect_Reduction Action_Up'.split(' ');
let dims=0, stats=0, missing={}, mistakes=[], ink=0, dmgs=0, objects=0;
const assert=(ok,...ctx)=>{if(!ok&&mistakes.length<12)mistakes.push(ctx)};
for(const w of G.weapons){
 const id=w.id,kit=d.weapons[id], groups=a.groups(w);
 const variants=ranges.variantsOf(id);
 assert(variants.length===kit.ranges.length,id,'variant count');
 variants.forEach((r,i)=>{
   const shown=kit.ranges[i];
   assert(shown.key===r.key&&shown.range===r.range&&shown.blastRadius===r.blastRadius,id,'range',i);
 });
 const rows=groups.flatMap(g=>g.rows);
 const mapped=new Map(rows.map(r=>[r.param||r.key,r]));
 const vals=rows.filter(r=>r.fmt==='uses');
 for(let pass=0;pass<6;pass++){
  const ns=keys.map((_,i)=>[0,3,10,57,(id+7*i)%58,(id+3*i)%58][pass]);
  if(pass===5)for(const key of ['SSU','RSU','RES','QR','QSJ','SS','IA'])ns[keys.indexOf(key)]=57;
  const points=new Map(keys.map((k,i)=>[k,ns[i]]));
  const aps=Object.fromEntries(skill.map((k,i)=>[k,ns[i]]));
  const flags=pass>=4?['NS','RP','SJ','T']:[];
  if(flags.length)Object.assign(aps,{Exorcist:10,SuperJumpSign_Hide:10,SquidMoveSpatter_Reduction:10,MinorityUp:10});
  aps.cooler=pass===5;
  const ref=buildStats({weaponSplId:id,abilityPoints:points,hasTacticooler:aps.cooler,mainOnlyAbilities:flags});
  for(const [key,stat] of Object.entries(ref.stats)){
   if(stat==null||Array.isArray(stat)||key==='tenacitySecondsToSpecial')continue;
   if(pass===0)dims++;
   const row=mapped.get(key);
   if(!row){missing[key]=(missing[key]||0)+1;continue}
   const value=typeof stat==='number'?stat:stat.value;
   assert(a.value(row,aps)===value,id,key,pass,a.value(row,aps),value);
   stats++;
  }
  const actual=vals.map(row=>a.value(row,aps)).filter(v=>v!=null).sort();
  const expected=ref.stats.fullInkTankOptions.map(x=>x.value).sort();
  assert(JSON.stringify(actual)===JSON.stringify(expected),id,'ink',actual,expected);
  ink+=expected.length;
  ref.stats.subWeaponDefenseDamages.forEach((x,i)=>{dmgs++;assert(x.value===d.curves[d.defense[i].curve][aps.SubEffect_Reduction],id,'def',x.value,d.curves[d.defense[i].curve][aps.SubEffect_Reduction])});
  ref.stats.specialWeaponDamages.forEach((x,i)=>{dmgs++;const y=kit.specialDamage[i];assert(x.value===y.value&&(x.distance===undefined||x.distance===d.curves[y.distance][aps.SpecialSpec_Up]),id,'sp',x,y)});
 }
 const ref=buildStats({weaponSplId:id,hasTacticooler:false});
 for(const [k,type,weaponId] of [['M'+kit.base,'MAIN',id],['S'+kit.sub,'SUB',kit.sub],['P'+kit.sp,'SPECIAL',kit.sp]]){
  const anyWeapon={id:weaponId,type};
  if(!d.objects[k])continue;
  const lookup={};
  for(const profile of d.objects[k]){
    const pkey=profile.type+profile.count;
    const rows=lookup[pkey]||=object.calculateDamage({analyzed:ref,anyWeapon,abilityPoints:new Map([['SPU',16],['BRU',7]]),damageType:profile.type,isMultiShot:profile.count>1});
    rows.forEach((r,i)=>{
      assert(d.curves[d.hp[r.receiver]][r.receiver==='Wsb_Shield'?7:16]===r.hitPoints,'hp',r.receiver);
      const row=r.damages.filter(x=>x.type===profile.type&&JSON.stringify(x.distance)===JSON.stringify(profile.distance));
      assert(row.some((x,j)=>!x.objectShredder && x.value===profile.values[i][0][0] && row[j+1].value===profile.values[i][1][0]),id,k,pkey,r.receiver,profile.distance);
      objects++;
    });
  }
 }
}
console.log({dims,stats,missing,mistakes,ink,dmgs,objects});
if(mistakes.length || Object.keys(missing).length)throw Error('Mismatched analyzer fields');
