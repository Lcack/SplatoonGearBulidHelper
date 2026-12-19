// Generates static numeric lookups from a local sendou.ink checkout. Node 24+.
// Usage: node scripts/export_analyzer.cjs path/to/sendou.ink-main
const fs = require('node:fs');
const path = require('node:path');
const { registerHooks, stripTypeScriptTypes } = require('node:module');
const { pathToFileURL, fileURLToPath } = require('node:url');
const app = path.resolve(process.argv[2], 'app');
const appURL = pathToFileURL(app + path.sep).href;

// Only the calculator modules are loaded. Row IDs are discarded on export.
const hooks = registerHooks({
  resolve(spec, context, next) {
    if (spec === 'nanoid' || spec === 'remeda') return {url:'helper:'+spec,shortCircuit:true};
    if (spec.startsWith('~/') || spec.startsWith('.') && context.parentURL?.startsWith(appURL)) {
      const url = spec.startsWith('~/') ? new URL(spec.slice(2),appURL) : new URL(spec,context.parentURL);
      return {url:url.href + (url.pathname.endsWith('.json')?'':'.ts'),shortCircuit:true};
    }
    return next(spec,context);
  },
  load(url, context, next) {
    const js = source => ({format:'module',shortCircuit:true,source});
    if(url==='helper:nanoid')return js('let i=0;export const nanoid=()=>String(++i)');
    if(url==='helper:remeda')return js('export const sum=a=>a.reduce((x,y)=>x+y,0),unique=a=>[...new Set(a)],round=(x,n)=>Math.round(x*10**n)/10**n');
    if(!url.startsWith(appURL))return next(url,context);
    const text=fs.readFileSync(fileURLToPath(url),'utf8');
    return js(url.endsWith('.json') ? 'export default '+text : stripTypeScriptTypes(text)+(url.endsWith('/core/stats.ts')?'\nexport {mainWeaponInkConsumeByType,subWeaponConsume,inkTankSize};':''));
  }
});
const mod = key=>require('~/features/'+key);
const {buildStats,mainWeaponInkConsumeByType,subWeaponConsume,inkTankSize} = mod('build-analyzer/core/stats');
const util = mod('build-analyzer/core/utils');
const object = mod('object-damage-calculator/core/objectDamage');
const {objectHitPoints} = mod('object-damage-calculator/core/objectHitPoints');
const meta = mod('object-damage-calculator/calculator-constants');
const ranges = mod('comp-analyzer/core/WeaponRange');
const special = mod('comp-analyzer/core/SpecialWeaponRange');
const combos = mod('comp-analyzer/core/DamageCombos');
const roles = mod('comp-analyzer/comp-analyzer-constants');
const {weaponIdToBaseWeaponId:base} = require('~/modules/in-game-lists/weapon-ids');
hooks.deregister();
global.window={};
require(path.resolve('data/game_data.js'));
const G=window.GAME_DATA;
const kits=util.weaponParams().weaponKits;
const ids=G.weapons.map(w=>w.id);
if(require.main!==module){
  module.exports={G,buildStats,object,ranges};
  return;
}
const axis = Array.from({length:58},(_,i)=>i);
const abilities = 'ISM ISS IRU RSU SSU SCU SS SPU QR QSJ BRU RES SRU IA'.split(' ');
const points = ap => new Map(abilities.map(id=>[id,ap]));
const out = {
  curves:[], weapons:{}, defense:[], objects:{}, targets:meta.DAMAGE_RECEIVERS,
  hp:{}, subs:{}, specials:{}, subRoles:roles.SUB_WEAPON_CATEGORIES,
  specialRoles:roles.SPECIAL_WEAPON_CATEGORIES
};
const lookup = new Map();
function curve(values) {
  if(!values.every(Number.isFinite))throw Error('Invalid curve: '+JSON.stringify(values));
  const key=JSON.stringify(values);
  if(!lookup.has(key)) lookup.set(key,out.curves.push(values)-1);
  return lookup.get(key);
}
const hp=axis.map(n=>objectHitPoints(points(n)));
for(const target of out.targets) out.hp[target]=curve(hp.map(row=>row[target]));

function objectProfiles(analysis, type, id, key) {
  if(out.objects[key])return;
  const anyWeapon={type,id};
  const types=type==='SUB'?['BOMB_NORMAL']:object.resolveAllUniqueDamageTypes({analyzed:analysis,anyWeapon});
  const profiles=[];
  for(const damageType of types){
    const multi=type==='MAIN' && analysis.stats.damages.find(d=>d.type===damageType || damageType==='COMBINED')?.multiShots;
    for(const isMultiShot of multi?[false,true]:[false]){
      const rows=object.calculateDamage({analyzed:analysis,anyWeapon,abilityPoints:new Map(),damageType,isMultiShot});
      for(let i=0;i<rows[0].damages.length;i+=2){
        const d=rows[0].damages[i];
        profiles.push({type:d.type,distance:d.distance,count:isMultiShot?multi:1,
          values:rows.map(r=>r.damages.slice(i,i+2).map(x=>[x.value,...x.multipliers]))});
      }
    }
  }
  out.objects[key]=profiles;
}

for(const w of G.weapons) {
  const id=w.id;
  if(!kits[id]) throw Error('Missing weapon '+id);
  const make=(ap,mainOnlyAbilities=[],hasTacticooler=false)=>buildStats({
    weaponSplId:id,abilityPoints:points(ap),mainOnlyAbilities,hasTacticooler
  });
  const analysis=make(0);
  const {subWeaponSplId:sub,specialWeaponSplId:sp,...info}=analysis.weapon;
  const all=axis.map(n=>make(n).stats);
  const withMain=axis.map(n=>make(n,['NS','RP','SJ','T']).stats);
  const data=out.weapons[id]={base:base(id),sub,sp,info,stats:{},ink:{},tank:inkTankSize(id)};
  const mainWeaponParams=util.mainWeaponParams(id);
  const inputs=axis.map(ap=>({weaponSplId:id,mainWeaponParams,subWeaponParams:util.weaponParams().subWeapons[sub],abilityPoints:points(ap)}));
  data.subInk=curve(inputs.map(args=>subWeaponConsume(args).inkConsume));
  for(const [name,stat] of Object.entries(all[0])){
    if(typeof stat==='number'){data.stats[name]={fixed:stat};continue;}
    if(!stat?.modifiedBy)continue;
    const [skill,extra]=[stat.modifiedBy].flat();
    const field=data.stats[name]={skill,curve:curve(all.map(s=>s[name].value))};
    if(stat.baseValue!==stat.value)field.base=stat.baseValue;
    if(extra){
      field.extra=extra;
      field.alt=curve(withMain.map(s=>s[name].value));
    }
    if(skill==='QR'){
      field.cooler=[make(57,[],true).stats[name].value,make(57,['RP'],true).stats[name].value];
    }
    if(name.startsWith('mainWeaponInkConsumptionPercentage_')){
      const type=name.split('_').slice(1).join('_');
      data.ink[type]=curve(inputs.map(args=>mainWeaponInkConsumeByType({...args,type})));
    }
  }
  data.tenacity=withMain[0].tenacitySecondsToSpecial;
  data.damage=all[0].damages.map(({id,...d})=>d);
  data.specialDamage=all[0].specialWeaponDamages.map(({id,...d},i)=>{
    if(typeof d.distance==='number')d.distance=curve(all.map(s=>s.specialWeaponDamages[i].distance));
    return d;
  });
  if(!out.defense.length)out.defense=all[0].subWeaponDefenseDamages.map(({id,value,...d},i)=>({
    ...d,curve:curve(all.map(s=>s.subWeaponDefenseDamages[i].value))
  }));
  data.ranges=ranges.variantsOf(id).map(({trajectory,...v})=>({...v,
    path:trajectory?.map(p=>[+p.z.toFixed(4),+p.y.toFixed(4)])}));
  data.specialRange=special.ofSpecial(sp);
  out.subs[sub]=w.sub;
  out.specials[sp]=w.special;
  const damage=axis.map(ap=>combos.damageSources([id],ap)[0].damages);
  data.sources=damage[0].map(({weaponType,type,value},i)=>weaponType==='SUB'
    ? {weaponType,type,curve:curve(damage.map(a=>a[i].value))}:{weaponType,type,value});
  objectProfiles(analysis,'MAIN',id,'M'+data.base);
  if(meta.DAMAGING_SUB_WEAPON_IDS.includes(sub))objectProfiles(analysis,'SUB',sub,'S'+sub);
  if(meta.DAMAGING_SPECIAL_WEAPON_IDS.includes(sp))objectProfiles(analysis,'SPECIAL',sp,'P'+sp);
}
const json=JSON.stringify(out);
console.log(ids.length,'kits,',out.curves.length,'curves,',Object.keys(out.objects).length,'damage sources,',json.length,'chars');
fs.writeFileSync('data/analyzer-data.js','// Generated by scripts/export_analyzer.cjs from sendou.ink calculator outputs. See README.md.\nwindow.ANALYZER_DATA='+json+';\n');
