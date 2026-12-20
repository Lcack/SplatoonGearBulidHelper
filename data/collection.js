/* 装备库图鉴。ID 只在各部位内唯一，旧存档缺少 ID 时才使用名称。 */
(() => {
  'use strict';
  const slots=['head','clothes','shoes'];
  const tr=(zh,en)=>window.I18N?.lang==='en'?en:zh;
  const dialog=document.getElementById('gearCollection');
  const button=document.getElementById('glMissing');
  const temp='Clt_HAP001';
  const all=Object.entries(GAME_DATA.gear).filter(([,g])=>g.source!=='Impossible')
    .map(([row,g])=>({...g,row})).sort((a,b)=>a.id-b.id);
  const key=g=>g.slot+':'+g.id;
  const valid=new Set(all.map(key));
  const byName=new Map();
  for(const g of all){
    for(const label of [g.name,window.LANG_NAMES?.gear?.[g.row]]){
      if(label)byName.set(g.slot+':'+label,key(g));
    }
  }
  function progress(db,includeTemp){
    const owned=new Set();
    let unknown=0;
    for(const item of Object.values(db.gear)){
      const id=item.gearId==null?byName.get(item.slot+':'+item.name):item.slot+':'+item.gearId;
      if(valid.has(id))owned.add(id);
      else unknown++;
    }
    const total=includeTemp?all:all.filter(g=>g.row!==temp);
    return {total,unknown,missing:total.filter(g=>!owned.has(key(g)))};
  }
  const amiibo={
    Aori:['小青','Callie'],Hotaru:['小萤','Marie'],Aori2:['小青（Alterna）','Callie (Alterna)'],
    Hotaru2:['小萤（Alterna）','Marie (Alterna)'],Hime:['小姬','Pearl'],Iida:['饭田','Marina'],
    Hime2:['小姬（秩序篇）','Pearl (Side Order)'],Iida2:['饭田（秩序篇）','Marina (Side Order)'],
    Fuka:['莎莎','Shiver'],Utsuho:['曼曼','Frye'],Mantaro:['鬼福','Big Man'],SalmonBuddy:['小鲑鱼','Smallfry'],
    Girl0:['女孩（橙）','Girl (orange)'],Girl1:['女孩（青柠绿）','Girl (lime)'],Girl2:['女孩（霓虹粉）','Girl (neon pink)'],
    Girl3:['鱿鱼（黄）','Inkling (yellow)'],Boy0:['男孩（蓝）','Boy (blue)'],Boy1:['男孩（紫）','Boy (purple)'],
    Boy2:['男孩（霓虹绿）','Boy (neon green)'],Squid0:['鱿鱼（绿）','Squid (green)'],
    Squid1:['鱿鱼（橙）','Squid (orange)'],Squid2:['鱿鱼（霓虹紫）','Squid (neon purple)'],
    OctBoy0:['章鱼男孩','Octoling Boy'],OctBoy1:['章鱼（蓝）','Octoling (blue)'],OctGirl0:['章鱼女孩','Octoling Girl'],Octopus0:['章鱼','Octoling Octopus']
  };
  function method(g){
    if(g.source==='Shop')return tr('商店购买','Shop')+' · '+g.price.toLocaleString('en-US')+tr(' 金币',' coins');
    if(g.catalog)return tr('目录','Catalog')+' · '+g.catalog.map(([s,l])=>'S'+s+' Lv.'+l).join(' / ');
    if(g.scales)return tr('熊先生商会兑换','Grizzco')+' · '+g.scales.map((n,i)=>n?tr(['铜鳞','银鳞','金鳞'][i],['Bronze','Silver','Gold'][i])+' ×'+n:'').filter(Boolean).join(' + ');
    if(g.amiibo)return 'amiibo · '+g.amiibo.map(k=>tr(...amiibo[k])).join(' / ');
    if(g.salmon)return tr('鲑鱼跑奖励','Salmon Run reward');
    if(g.hero)return tr('英雄模式奖励','Hero Mode reward');
    if(g.news)return tr('活动新闻配发 · 大厅终端领取','Event news · Lobby terminal');
    if(g.row===temp)return tr('临时 · 祭典投票后领取，结束后归还','Temporary · Vote in a Splatfest');
    if(g.row.includes('_TRG'))return tr('鱿鱼圈 3 · Wandercrust','SplatNet 3 · Wandercrust');
    if(g.row.includes('_SDODR'))return tr('扩充票 · 秩序篇','Expansion Pass · Side Order');
    return tr('获取方式待核实','Source unconfirmed');
  }
  function updateButton(db){
    const {missing}=progress(db,false);
    button.textContent=tr('全装备 · 还缺 '+missing.length+' 件','Collection · '+missing.length+' missing');
  }
  function render(){
    const includeTemp=$('#glTemporary').checked;
    const {total,missing,unknown}=progress(GEAR_DATA.load(),includeTemp);
    const count=total.length-missing.length;
    $('#glProgress').textContent=tr('已收集 '+count+' / '+total.length+' 件，缺 '+missing.length+' 件',
      count+' / '+total.length+' collected · '+missing.length+' missing');
    $('#glBar').max=total.length;
    $('#glBar').value=count;
    $('#glSummary').textContent=tr('按本机累计导入记录统计。目录显示原始赛季与等级，限时奖励不保证当前可领。',
      'Based on local imports. Catalogs show original seasons and levels. Limited rewards may be unavailable.')+
      (unknown?tr(' 另有 '+unknown+' 条记录未匹配。',' Unmatched entries: '+unknown):'');
    const name=g=>tr(g.name,window.LANG_NAMES?.gear?.[g.row]||g.name);
    $('#glColumns').innerHTML=slots.map((slot,i)=>{
      const list=missing.filter(g=>g.slot===slot);
      const n=total.filter(g=>g.slot===slot).length;
      const rows=list.map(g=>'<li><img width="44" height="44" loading="lazy" alt="" src="'+esc(assetUrl('gear',g.row+' '+g.name+'.png'))+'">'+
        '<div><b>'+esc(name(g))+'</b><small>'+esc(method(g))+'</small></div></li>').join('');
      return '<section><h3>'+tr(['头','身','脚'][i],['Head','Body','Shoes'][i])+
        '<span>'+(n-list.length)+' / '+n+'</span><strong>'+tr('缺 '+list.length+' 件',list.length+' missing')+'</strong></h3>'+
        (rows?'<ul>'+rows+'</ul>':'<p>'+tr('已集齐','Complete')+'</p>')+'</section>';
    }).join('');
  }
  $('#glTemporary').onchange=render;
  button.onclick=()=>{
    $('#glTemporary').checked=false;
    render();
    dialog.showModal();
  };
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  window.GEAR_COLLECTION={updateButton};
})();
