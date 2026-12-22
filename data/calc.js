/* 配装分析 / 对物分析 / 对枪分析 / 种子预测
 * 依赖：index.html 内的全局 SK、SKILLS、img，以及 data/game_data.js 的 GAME_DATA
 * 数据来源：Splatoon 3 12.0 解包（见 data/source），生成脚本 scripts/build_game_data.py
 */
(function () {
  'use strict';
  var G = window.GAME_DATA;
  if (!G) { console.warn('GAME_DATA 未加载'); return; }

  var VIEWS = ['calc-seed', 'calc-build', 'calc-object'];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function skillIcon(id, size) {
    var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
    var en = (window.I18N && I18N.lang !== 'zh');
    var title = key === 'Unknown'
      ? (en ? 'Not set' : '未选择')
      : ((window.I18N && I18N.skill(key)) || (G.skills[key] ? G.skills[key].name : key));
    return '<img class="skico" src="' + assetUrl('skill', key + '.png') + '" title="' + esc(title) + '" style="width:' + (size || 22) + 'px;height:' + (size || 22) + 'px">';
  }
  var TYPE_ICON = {
    Shooter: 0, Blaster: 1, Roller: 5, Brush: 6, Charger: 4,
    Slosher: 7, Spinner: 3, Maneuver: 2, Shelter: 8, Stringer: 9, Saber: 10
  };
  function wicon(file, size, title) {
    if (!file) return '';
    return '<img class="wico" src="' + (file.indexOf('Wsp_') === 0 ? assetUrl('weapon', file) : assetUrl('subspe', file)) + '" title="' + esc(title || '') +
      '" onerror="this.style.visibility=\'hidden\'" style="width:' + (size || 34) + 'px;height:' + (size || 34) + 'px">';
  }
  function mainWeaponIcon(w, size, title) {
    if (!w) return '';
    return '<img class="wico" src="' + assetUrl('weapon_flat', 'Path_Wst_' + w.row + '.png') +
      '" title="' + esc(title || weaponDisplayName(w)) + '" onerror="this.style.visibility=\'hidden\'" style="width:' + (size || 34) + 'px;height:' + (size || 34) + 'px">';
  }
  function subWeaponIcon(w, size) { return w && w.sub && w.sub.key ? wicon('Wsb_' + w.sub.key + '00.png', size, subDisplayName(w)) : ''; }
  function specialWeaponIcon(w, size) { return w && w.special && w.special.key ? wicon('Wsp_' + w.special.key + '00.png', size, specialDisplayName(w)) : ''; }
  function typeIcon(cat, size) {
    var idx = TYPE_ICON[cat];
    if (idx == null) return '';
    var n = idx < 10 ? '0' + idx : String(idx);
    return '<img class="wico" src="' + assetUrl('weapon_type', 'IconTypeWpn_' + n + '.png') + '" title="' + esc(cat) + '" style="width:' + (size || 26) + 'px;height:' + (size || 26) + 'px">';
  }

  function skillFullName(id) {
    if (window.I18N && window.I18N.skill) {
      var en = window.I18N.skill(id);
      if (en) return en;
    }
    var sk = G.skills[id];
    return sk ? (sk.name || sk.short || id) : id;
  }

  function weaponDisplayName(w) {
    if (window.I18N && I18N.lang !== 'zh' && w) {
      var en = I18N.weapon(w.row);
      if (en) return en;
    }
    return w ? w.name : '';
  }

  function subDisplayName(w) {
    if (window.I18N && I18N.lang !== 'zh' && w && w.sub) {
      var en = I18N.subWeapon(w.sub.key);
      if (en) return en;
    }
    return (w && w.sub) ? w.sub.name : '';
  }

  function specialDisplayName(w) {
    if (window.I18N && I18N.lang !== 'zh' && w && w.special) {
      var en = I18N.specialWeapon(w.special.key);
      if (en) return en;
    }
    return (w && w.special) ? w.special.name : '';
  }

  function gearDisplayName(name) {
    return (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(name) : name;
  }

  function brandDisplayName(id, fallback) {
    if (window.I18N && I18N.lang !== 'zh') return I18N.nBrand(id, fallback);
    return fallback;
  }

  function skillName(id) {
    var s = G.skills && G.skills[id];
    return s ? s.short : (id || '');
  }

  /* ================= 通用：参数树查找 ================= */
  function deepFind(node, key) {
    if (!node || typeof node !== 'object') return null;
    if (Object.prototype.hasOwnProperty.call(node, key)) return node;
    for (var k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      var r = deepFind(node[k], key);
      if (r) return r;
    }
    return null;
  }
  var AP_MAIN = 10, AP_SUB = 3;

  /* ================= 种子 ================= */
  function advance(x) {
    x = x >>> 0;
    x ^= (x << 13) >>> 0; x >>>= 0;
    x ^= x >>> 17; x >>>= 0;
    x ^= (x << 5) >>> 0; x >>>= 0;
    return x >>> 0;
  }
  // 按相反次序撤销三次移位异或，每次将已恢复的位数翻倍。
  function previousSeed(x) {
    for (let i=5; i<32; i*=2) x ^= x << i;
    x ^= x >>> 17;
    for (let i=13; i<32; i*=2) x ^= x << i;
    return x >>> 0;
  }

  // 按原始种子步数定位窗口。饮料抽取可能跨过两个节点。
  function seedWindow(st) {
    const move = st.reverse ? previousSeed : advance;
    let s = st.seed >>> 0;
    for (let i=0; i<st.start; i++) s = move(s);
    const seeds = [s];
    for (let i=0; i<st.slots; i++) seeds.push(move(seeds[i]));
    return seeds;
  }
  function seedPosition(position) {
    return position > 0 ? '+' + position : String(position);
  }
  function weightOf(brand, skill) {
    if (!brand) return G.weights.normal;
    if (brand.usual === skill) return G.weights.usual;
    if (brand.unusual === skill) return G.weights.unusual;
    return G.weights.normal;
  }
  function wheelTotal(brand, drink) {
    return G.wheel.reduce(function (sum, k) {
      return sum + (k === drink ? 0 : weightOf(brand, k));
    }, 0);
  }
  function pickSkillByRoll(seed, brand, excludeDrink) {
    var total = wheelTotal(brand, excludeDrink);
    var roll = seed % total;
    var acc = 0;
    for (var i = 0; i < G.wheel.length; i++) {
      var k = G.wheel[i];
      if (k === excludeDrink) continue;
      acc += weightOf(brand, k);
      if (roll < acc) return k;
    }
    return null;
  }

  /* 取自 splat3seedchecker 技术细节页的官方伪代码：
       uint32_t get_ability(seed, brand, drink) {
           seed = advance_seed(seed);
           ret = get_branded_ability(seed, brand);
           if (drink != 0xFFFFFFFF) {
               if (seed % 0x64 <= 0x1D) return drink_ability;   // 命中，种子只走了 1 步
               seed = advance_seed(seed);
               ret = get_branded_ability_with_drink(seed % max_brand_num_drink(brand, drink), brand, drink);
           }
           return ret;
       }
     即：命中 → +1 步且技能=券；未命中 → +2 步，从第二格按品牌权重抽且轮盘排除该券。 */
  function nextRoll(seed, brandId, drink) {
    var brand = G.brands[brandId];
    var s1 = advance(seed);
    if (!drink) {
      return { seed: s1, skill: pickSkillByRoll(s1, brand, null), viaDrink: false, steps: 1 };
    }
    if (s1 % 100 <= 29) {
      return { seed: s1, skill: drink, viaDrink: true, steps: 1 };
    }
    var s2 = advance(s1);
    return { seed: s2, skill: pickSkillByRoll(s2, brand, drink), viaDrink: false, steps: 2 };
  }
  function rollSequence(seed, brandId, drink, n) {
    var out = [], s = seed, offset = 0;
    for (var i = 0; i < n; i++) {
      var r = nextRoll(s, brandId, drink);
      // 抽取序号和原始种子位置分别记录，饮料未命中会跨过一个位置。
      offset += r.steps;
      out.push({ index: i + 1, offset: offset, seed: r.seed, skill: r.skill, viaDrink: r.viaDrink });
      s = r.seed;
    }
    return out;
  }

  /* ================= 对物分析 ================= */
  const A = window.GearAnalysis, D = window.ANALYZER_DATA;
  const english = () => window.I18N && I18N.lang !== 'zh';
  const lang = (cn,en) => english() ? en : cn;
  const targets = {
    Chariot:['螃蟹坦克','Crab Tank','SpChariot'],
    NiceBall_Armor:['赞气弹装甲','Booyah Bomb armor','SpNiceBall'],
    ShockSonar:['弹跳声呐','Wave Breaker','SpShockSonar'],
    GreatBarrier_Barrier:['巨大防护罩 · 屏障','Big Bubbler shield','SpGreatBarrier'],
    GreatBarrier_WeakPoint:['巨大防护罩 · 弱点','Big Bubbler weak point','SpGreatBarrier'],
    BlowerInhale:['吸墨机 · 吸入','Ink Vac inhale','SpBlower'],
    Decoy:['诱饵烟花','Super Chump','SpFirework'],
    BulletPogo:['终极着陆','Triple Splashdown','SpPogo'],
    Gachihoko_Barrier:['真格鱼虎屏障','Rainmaker shield','SpGachihoko'],
    Wsb_Flag:['跳跃信标','Squid Beakon','Beacon'],
    Wsb_Shield:['斯普拉防护墙','Splash Wall','Shield'],
    Wsb_Sprinkler:['洒墨器','Sprinkler','Sprinkler'],
    Bomb_TorpedoBullet:['鱼雷','Torpedo','Bomb_Torpedo'],
    BulletUmbrellaCanopyCompact:6020, BulletUmbrellaCanopyNormal:6000,
    BulletUmbrellaCanopyWide:6010, BulletShelterCanopyFocus:6030
  };
  function targetCell(key) {
    const spec=targets[key.replace('_Launched','')];
    if(typeof spec==='number'){
      const w=G.weapons.find(w=>w.id===spec);
      const suffix=key.endsWith('_Launched') ? lang(' · 伞面发射后',' · launched') : lang(' · 伞面',' · canopy');
      const label=spec===6030 ? lang('24式可替换伞','Recycled Brella 24') : weaponDisplayName(w);
      return mainWeaponIcon(w,30,label)+esc(label+suffix);
    }
    const file=(/^Sp[A-Z]/.test(spec[2])?'Wsp_':'Wsb_')+spec[2]+'00.png';
    return wicon(file,26,spec[0])+esc(lang(spec[0],spec[1]));
  }
  function renderObject() {
    const root=$('#calcObjectBody');
    const id=localStorage.getItem(WEAPON_KEY)||40;
    root.innerHTML='<div class="bar col"><div class="frow"><label>武器</label>'+wselHtml('coWeapon',id)+
      '<div class="seg" id="coSources"></div></div><div class="frow">'+
      '<label for="coMode">伤害类型</label><select id="coMode"></select>'+
      '<label for="coEnemyAp">'+skillIcon('SpecialSpec_Up',20)+lang(' 对方特殊武器性能 AP',' Enemy Special Power Up AP')+'</label>'+
      '<input type="number" id="coEnemyAp" value="0" min="0" max="57">'+
      '<label for="coSubAp">'+skillIcon('SubSpec_Up',20)+lang(' 对方副武器性能 AP',' Enemy Sub Power Up AP')+'</label>'+
      '<input type="number" id="coSubAp" value="0" min="0" max="57"></div></div><div id="coOut"></div>';
    let key;
    const source = k => {
      key=k;
      $$('#coSources button').forEach(b=>b.classList.toggle('on',b.dataset.source===k));
      $('#coMode').innerHTML=D.objects[k].map((profile,i)=>
        '<option value="'+i+'">'+esc(A.damageLabel(profile.type,profile.distance))+
        (profile.count>1?' ×'+profile.count:'')+'</option>').join('');
      update();
    };
    function selectWeapon(){
      const w=G.weapons.find(x=>String(x.id)===$('#coWeapon').dataset.value);
      const kit=D.weapons[w.id];
      const sources=[['M'+kit.base,mainWeaponIcon(w,26),weaponDisplayName(w)],
        ['S'+kit.sub,subWeaponIcon(w,24),subDisplayName(w)],['P'+kit.sp,specialWeaponIcon(w,24),specialDisplayName(w)]];
      $('#coSources').innerHTML=sources.filter(([k])=>D.objects[k]?.length).map(([k,icon,name])=>
        '<button data-source="'+k+'">'+icon+' '+esc(name)+'</button>').join('');
      $$('#coSources button').forEach(b=>b.onclick=()=>source(b.dataset.source));
      source(sources[0][0]);
    }
    function update(){
      const profile=D.objects[key][+$('#coMode').value];
      const ap=id=>Math.max(0,Math.min(57,Math.floor(+$(id).value||0)));
      const td=([damage,...rates],hp)=>'<td class="num">'+damage+' <span class="calc-rate">×'+rates.join(' / ×')+
        '</span></td><td class="num">'+(damage>0?Math.ceil(hp/damage):'—')+'</td>';
      $('#coOut').innerHTML='<table class="calc-table"><thead><tr><th>'+T('物体')+'</th><th>HP</th><th>'+
        T('伤害')+'</th><th>'+lang('破坏次数','Hits')+'</th><th>'+skillIcon('ObjectEffect_Up',20)+' '+T('对物伤害')+
        '</th><th>'+lang('对物破坏次数','Hits with Shredder')+'</th></tr></thead><tbody>'+
        D.targets.map((name,i)=>{
          const hp=D.curves[D.hp[name]][ap(name==='Wsb_Shield'?'#coSubAp':'#coEnemyAp')];
          return '<tr data-target="'+name+'"><td><span class="objcell">'+targetCell(name)+'</span></td><td class="num">'+
            (+hp.toFixed(2))+'</td>'+profile.values[i].map(d=>td(d,hp)).join('')+'</tr>';
        }).join('')+'</tbody></table><div class="calc-note">'+lang(
          '右侧两列为装备对物攻击力提升后的结果。组合伤害分别应用直击和爆炸倍率。破坏次数按未取整的耐久计算，— 表示无法造成伤害。',
          'The last two columns include Object Shredder. Combined hits use separate direct and blast multipliers. — means no damage.')+'</div>';
    }
    bindWsel('coWeapon',selectWeapon);
    $('#coMode').onchange=update;
    for(const input of $$('#calcObjectBody input[type=number]')){
      input.oninput=update;
      input.onchange=()=>{input.value=Math.max(0,Math.min(57,Math.floor(+input.value||0)));update();};
    }
    selectWeapon();
  }

  const weaponClasses=Object.keys(TYPE_ICON);
  function wselHtml(id, selected, allowEmpty, emptyLabel) {
    const chosen=G.weapons.find(w=>String(w.id)===String(selected)) || (allowEmpty?null:G.weapons[0]);
    const value=chosen?.id??'';
    const any=esc(emptyLabel||lang('未选择','Not selected'));
    const face=w=>w ? mainWeaponIcon(w,32)+'<span>'+esc(weaponDisplayName(w))+'</span>' : '<span>'+any+'</span>';
    const item=w=>{
      const k=w?.id??'';
      return '<div class="wsel-item'+(value===k?' on':'')+'" role="option" data-id="'+k+'" id="'+id+'-item-'+k+
        '" aria-selected="'+(value===k)+'">'+(w?mainWeaponIcon(w,28):'')+'<span>'+(w?esc(weaponDisplayName(w)):any)+'</span></div>';
    };
    const groups=weaponClasses.map(cat=>{
      const list=G.weapons.filter(w=>w.cat===cat).sort((a,b)=>a.id-b.id);
      if(!list.length)return '';
      const type=esc(T(list[0].type));
      return '<div class="wsel-section" role="group" aria-label="'+type+'"><div class="wsel-heading">'+
        typeIcon(cat,22)+type+'</div>'+list.map(item).join('')+'</div>';
    }).join('');
    const placeholder=lang('搜索主武器、副武器或大招','Search weapons and kits');
    return '<div class="wsel" id="'+id+'" data-value="'+value+'">'+
      '<button type="button" class="wsel-btn" aria-haspopup="listbox">'+face(chosen)+'<b>▾</b></button>'+
      '<input class="wsel-query" type="search" role="combobox" autocomplete="off" aria-autocomplete="list" '+
      'aria-expanded="false" aria-controls="'+id+'-list" aria-label="'+placeholder+'" placeholder="'+placeholder+'">'+
      '<div class="wsel-menu" role="listbox" id="'+id+'-list">'+(allowEmpty?item(null):'')+groups+
      '<div class="wsel-empty hint" hidden>'+lang('没有匹配的武器','No matching weapons')+'</div></div></div>';
  }
  function closeWeaponMenu(el) {
    el.classList.remove('open');
    const query=el.querySelector('.wsel-query');
    query.setAttribute('aria-expanded','false');
    query.removeAttribute('aria-activedescendant');
  }
  function bindWsel(id, cb) {
    const el=$('#'+id);
    if (!el) return;
    const query=el.querySelector('.wsel-query'), btn=el.querySelector('.wsel-btn');
    const menu=el.querySelector('.wsel-menu');
    const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·.\-]/g,'');
    const options=[...menu.querySelectorAll('.wsel-item')].map(item=>{
      const w=G.weapons.find(w=>String(w.id)===item.dataset.id);
      const words=w?[weaponDisplayName(w),w.name,w.type,T(w.type),subDisplayName(w),specialDisplayName(w)]:[];
      return {item,text:norm(words.join('|'))};
    });
    let matches=[],active=-1;
    function search(){
      const q=norm(query.value);
      matches=[];active=-1;
      query.removeAttribute('aria-activedescendant');
      for(const {item,text} of options){
        item.classList.remove('pointed');
        item.hidden=!!q&&!text.includes(q);
        if(!item.hidden)matches.push(item);
      }
      for(const group of menu.querySelectorAll('.wsel-section')) group.hidden=!group.querySelector('.wsel-item:not([hidden])');
      menu.querySelector('.wsel-empty').hidden=matches.length>0;
      menu.scrollTop=0;
    }
    btn.onclick=e=>{
      e.stopPropagation();
      $$('.wsel.open').forEach(closeWeaponMenu);
      el.classList.add('open');
      query.setAttribute('aria-expanded','true');
      query.value='';search();query.focus({preventScroll:true});
    };
    query.oninput=search;
    query.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){
        e.preventDefault();closeWeaponMenu(el);btn.focus({preventScroll:true});
      }else if(e.key==='Enter'){
        e.preventDefault();
        if(matches.length){matches[Math.max(0,active)].click();btn.focus({preventScroll:true});}
      }else if(matches.length && ['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();
        matches[active]?.classList.remove('pointed');
        const step=e.key==='ArrowDown'?1:-1;
        active=active===-1?(step===1?0:matches.length-1):(active+step+matches.length)%matches.length;
        const item=matches[active];
        item.classList.add('pointed');
        query.setAttribute('aria-activedescendant',item.id);
        item.scrollIntoView({block:'nearest'});
      }
    };
    menu.onmousedown=e=>e.preventDefault();
    query.onblur=()=>closeWeaponMenu(el);
    menu.onclick=e=>{
      const it=e.target.closest('.wsel-item');
      if(!it)return;
      el.dataset.value=it.dataset.id;
      for(const {item} of options) {
        item.classList.toggle('on',item===it);
        item.setAttribute('aria-selected',String(item===it));
      }
      btn.innerHTML=it.innerHTML+'<b>▾</b>';
      closeWeaponMenu(el);
      cb?.(it.dataset.id);
    };
  }
  document.addEventListener('click',e=>{
    for(const menu of $$('.wsel.open'))if(!menu.contains(e.target))closeWeaponMenu(menu);
  });

  /* ================= 配装分析 ================= */
  var BUILD_KEY = 'splat3_build_v3';
  var WEAPON_KEY = 'splat3_build_weapon';
  var SLOT_CN = ['头', '身', '脚'];
  var buildTab = (function () {
    try {
      var q = new URLSearchParams(location.search).get('btab');
      if (q === 'a' || q === 'b' || q === 'compare') return q;
    } catch (e) {}
    return 'a';
  })();
  var builds = loadBuilds();
  var editingCell = null;
  const defaultCooler = localStorage.getItem('splat3_build_tac') === '1';

  function emptyBuild() { return [[null, null, null, null], [null, null, null, null], [null, null, null, null]]; }
  function loadBuilds() {
    var fallback = { a: emptyBuild(), b: emptyBuild() };
    try {
      var raw = JSON.parse(localStorage.getItem(BUILD_KEY) || 'null');
      if (raw && raw.a && raw.b) {
        for(const build of [raw.a,raw.b])for(const row of build) {
          if(row[0]==='ExSkillDouble')row[0]=null;
        }
        return raw;
      }
    } catch (e) {}
    return fallback;
  }
  function saveBuilds() { localStorage.setItem(BUILD_KEY, JSON.stringify(builds)); }
  function curBuild() { return builds[buildTab === 'compare' ? 'a' : buildTab]; }

  const effects = {a:{lde:0,cooler:defaultCooler},b:{lde:0,cooler:defaultCooler}};
  try {
    const saved=JSON.parse(localStorage.getItem('splat3_build_effects'));
    if(saved)for(const tag of ['a','b']){
      for(const k of ['cooler','roll','opening','comeback','aura']){
        if(typeof saved[tag]?.[k]==='boolean')effects[tag][k]=saved[tag][k];
      }
      effects[tag].lde=Math.max(0,Math.min(21,Math.floor(+saved[tag]?.lde||0)));
    }
  } catch {}
  function saveEffects(){localStorage.setItem('splat3_build_effects',JSON.stringify(effects));}
  function effectiveAP(build) {
    const fx = effects[build === builds.a ? 'a' : 'b'];
    const points = A.boost(apMapOf(build),fx);
    points.cooler = fx.cooler;
    return points;
  }

  function renderEffects(){
    const box = $('#cbEffects');
    if(!box)return;
    const fx=effects[buildTab];
    const main=curBuild().map(r=>r[0]);
    const toggles=[['roll','SomersaultLanding',lang('受身术发动','Drop Roller')],
      ['opening','StartAllUp',lang('最初冲刺发动','Opening Gambit')],['comeback','ComeBack',lang('回归发动','Comeback')]];
    const toggle=(key,id,title,caption)=>'<label title="'+esc(title)+'">'+caption+
      '<span class="sw"><input type="checkbox" aria-label="'+esc(title)+'" data-fx="'+key+'" id="'+id+'" '+
      (fx[key]?'checked':'')+'><span class="sl"></span></span></label>';
    box.innerHTML='<div class="tacline">'+
      toggle('cooler','cbTac',T('战术饮料（能量站）'),wicon('Wsp_SpEnergyStand00.png',25,lang('能量站','Tacticooler')))+
      toggle('aura','cbAura',lang('鱿鱼心流','Aura'),lang('鱿鱼心流','Aura'))+'</div>'+
      toggles.filter(([,id])=>main.includes(id)).map(([key,,label])=>
      '<label><input type="checkbox" data-fx="'+key+'" '+(fx[key]?'checked':'')+'>'+label+'</label>').join('')+
      (main.includes('EndAllUp')?'<label>'+lang('最后冲刺强度','Last-Ditch intensity')+
      ' <input type="number" min="0" max="21" style="width:60px" data-fx="lde" value="'+fx.lde+'"> / 21</label>':'');
    box.onchange=e=>{
      const input=e.target;
      fx[input.dataset.fx]=input.type==='checkbox'?input.checked:Math.max(0,Math.min(21,Math.floor(+input.value||0)));
      saveEffects();
      updateBuild();
    };
  }

  function apMapOf(build) {
    var m = {};
    build.forEach(function (row) {
      row.forEach(function (id, i) {
        if (!id || id === 'ExSkillDouble' || id === 'Unknown') return;
        var ap = i === 0 ? AP_MAIN : AP_SUB;
        m[id] = (m[id] || 0) + ap;
      });
    });
    return m;
  }

  const TREND = {open:{}};
  function buildGroups(w){
    const groups=A.groups(w);
    const params=G.weaponParams[w.paramKey]||{};
    for(const [key,cn,en,fmt] of [['RepeatFrame','射击间隔','Shot interval','f'],
          ['DistanceFullCharge','蓄满射程','Full charge range',''],['SpawnSpeedFullCharge','蓄满弹速','Full charge velocity','']]){
      const fixed=deepFind(params,key)?.[key];
      if(typeof fixed==='number' && fixed>0)groups[0].rows.unshift({label:lang(cn,en),fixed,fmt});
    }
    return groups;
  }
  function fmtVal(v,fmt) {
    if(v==null)return '—';
    const units={s:lang(' 秒',' s'),f:lang(' 帧',' frames'),uses:lang(' 次',' uses')};
    return String(+v.toFixed(4))+(units[fmt]||fmt||'');
  }
  function buildRowValue(row,aps){
    return {base:A.value(row,{}),now:A.value(row,aps),ap:aps[row.skill]||0};
  }

  function flattenParams(node, prefix, out) {
    if (typeof node === 'number') { out.push([prefix, node]); return out; }
    if (Array.isArray(node)) {
      node.forEach(function (v, i) { flattenParams(v, prefix + '[' + i + ']', out); });
      return out;
    }
    if (node && typeof node === 'object') {
      Object.keys(node).forEach(function (k) {
        flattenParams(node[k], prefix ? prefix + '.' + k : k, out);
      });
    }
    return out;
  }

  function tableSection(g){
    return !!(g.rows[0].hit || g.rows[0].action);
  }
  function statTable(headers,rows){
    return '<div class="stat-wrap"><table class="stat-table"><thead><tr>'+
      headers.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+
      rows.map(cells=>'<tr>'+cells.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function changedValue(base,current,compare){
    if(compare!==undefined)return fmtVal(current)+' / '+fmtVal(compare);
    return (base!==current?'<span class="hint">'+fmtVal(base)+' → </span>':'')+fmtVal(current);
  }
  function tableTitle(g,w){
    return g.title==='特殊武器伤害'?specialWeaponIcon(w,22)+esc(specialDisplayName(w))+lang(' 伤害',' damage'):T(g.title);
  }
  function chartButton(i,j,title){
    return '<button class="curvebtn" data-gi="'+i+'" data-ri="'+j+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 1V15H15 M4 11L7 6L10 8L15 3"/></svg></button>';
  }
  function analysisTable(w,g,index,ap,other){
    const group=g.rows;
    if(group[0].action){
      const torpedo=w.sub.key==='Bomb_Torpedo';
      const actions=group.filter(r=>r.subsUsed===0);
      const rows=[];
      for(const first of group.filter(r=>r.type===actions[0].type)){
        const n=first.subsUsed;
        if(torpedo&&n>1)break;
        if(first.compute(ap)==null&&(!other||first.compute(other)==null))continue;
        const row=['×'+n];
        for(const action of actions){
          const r=group.find(v=>v.subsUsed===n&&v.type===action.type);
          row.push(changedValue(r.compute({}),r.compute(ap),other?r.compute(other):undefined));
        }
        rows.push(row);
      }
      return statTable([subWeaponIcon(w,18)+esc(subDisplayName(w)),...actions.map(r=>esc(r.action))],rows)+
        '<div class="stat-foot"><span class="hint">'+(torpedo?lang('同时只能使用一个鱼雷。','Only one Torpedo can be active at a time.'):'')+'</span>'+
        '<button class="ghost" id="inkGridOpen">'+lang('显示耗墨量网格','Show ink grid')+'</button></div>';
    }
    const defense=!!group[0].sub;
    const showDistance=group.some(r=>r.hit.distance!=null);
    const current=defense&&(ap.SubEffect_Reduction||other);
    const headings=[lang('类型','Type')];
    if(showDistance)headings.push(lang('距离','Distance'));
    if(defense)headings.push(lang('基础伤害','Base damage'));
    if(!defense||current)headings.push(other&&defense?lang('配装1 / 配装2','Build 1 / Build 2'):lang('伤害','Damage'));
    const hasChart=!other&&(defense||group.some(r=>r.distance&&r.distance[0]!==r.distance[57]));
    if(hasChart)headings.push('');
    const seen=new Set();
    const rows=group.map((r,j)=>{
      const hit=r.hit;
      const cells=[defense?wicon('Wsb_'+r.sub.key+'00.png',18,r.title)+esc(r.title):esc(r.label)];
      if(showDistance){
        const d=r.distance;
        cells.push(d?changedValue(d[0],d[ap.SpecialSpec_Up||0],other?d[other.SpecialSpec_Up||0]:undefined):
          Array.isArray(hit.distance)?hit.distance.join('–'):hit.distance??'—');
      }
      if(defense){
        const v=buildRowValue(r,ap);
        cells.push(fmtVal(v.base));
        if(current)cells.push(other?changedValue(v.base,v.now,A.value(r,other)):
          '<span class="'+(v.now<v.base?'reduced':'')+'">'+fmtVal(v.now)+'</span>');
      }else{
        cells.push(r.damage+(hit.shotsToSplat?'<span class="stat-hits">'+hit.shotsToSplat+lang(' 确击倒',' to splat')+'</span>':''));
      }
      if(hasChart){
        const chart=defense?!seen.has(r.sub.key)&&D.curves[r.curve][0]!==D.curves[r.curve][57]:r.distance&&r.distance[0]!==r.distance[57];
        if(defense&&chart)seen.add(r.sub.key);
        cells.push(chart?chartButton(index,j,r.label+' · '+T('查看 AP 曲线')):'');
      }
      return cells;
    });
    return statTable(headings,rows);
  }
  function bindInkGrid(w,groups){
    const btn=$('#inkGridOpen');
    if(!btn)return;
    btn.onclick=()=>showInkGrid(w,groups.find(g=>g.title==='墨汁效率').rows);
  }
  function showInkGrid(w,rows){
    const points=Array.from({length:58},(_,i)=>i).filter(ap=>
      [0,10,20,30].some(m=>ap>=m&&ap-m<=27&&(ap-m)%3===0));
    const actions=rows.filter(r=>!r.subsUsed);
    const max=Math.min(w.sub.key==='Bomb_Torpedo'?1:Infinity,Math.max(...rows.map(r=>r.subsUsed)));
    const modal=document.createElement('dialog');
    modal.className='ink-dialog';
    modal.innerHTML='<form method="dialog" class="rawhead"><b>'+esc(weaponDisplayName(w))+' · '+T('墨汁效率')+'</b>'+
      '<button class="ghost">'+T('关闭')+'</button></form><div class="frow">'+
      '<label>'+esc(subDisplayName(w))+' <select id="inkUses">'+Array.from({length:max+1},(_,n)=>
        '<option value="'+n+'" '+(n===1?'selected':'')+'>×'+n+'</option>').join('')+'</select></label>'+
      '<select id="inkAction" aria-label="'+lang('攻击方式','Action')+'">'+actions.map(r=>
        '<option value="'+r.type+'" '+(r.type==='FULL_CHARGE'?'selected':'')+'>'+esc(r.action)+'</option>').join('')+
      '</select><span class="hint">'+lang('横轴为主省 AP，纵轴为副省 AP。格内为剩余墨量可完成的整次攻击数，— 表示墨量不足。','Columns = Ink Saver (Main) AP, rows = Ink Saver (Sub) AP. Whole attacks remaining. Dash = insufficient ink.')+'</span></div><div class="ink-view"></div>';
    document.body.appendChild(modal);
    function draw(){
      const r=rows.find(x=>x.type===$('#inkAction').value&&x.subsUsed===+$('#inkUses').value);
      const values=points.map(sub=>points.map(main=>{
        // sendou.ink includes the maximum net bonus of Last-Ditch Effort.
        if(sub+main>57+2*18-10)return undefined;
        const v=r.compute({MainInk_Save:main,SubInk_Save:sub});
        return v==null?null:Math.floor(v);
      }));
      const nums=values.flat().filter(v=>v!=null);
      const lo=Math.min(...nums),span=Math.max(1,Math.max(...nums)-lo);
      modal.querySelector('.ink-view').innerHTML='<table><thead><tr><th>AP</th>'+points.map(v=>'<th>'+v+'</th>').join('')+
        '</tr></thead><tbody>'+values.map((row,i)=>'<tr><th>'+points[i]+'</th>'+row.map((v,j)=>v===undefined?'<td></td>':
          '<td title="ISM '+points[j]+' · ISS '+points[i]+'" style="--level:'+(v==null?0:(.08+.55*(v-lo)/span))+'">'+(v??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    }
    modal.onchange=draw;
    modal.onclose=()=>modal.remove();
    draw();
    modal.showModal();
  }

  function showCurve(row,aps,related=[]) {
    if(!row || !row.skill)return;
    const pts = Array.from({length:58},(_,ap)=>({ap,v:A.value(row,{...aps,[row.skill]:ap})}));
    if (!pts.length) return;
    var curAp = aps[row.skill] || 0;
    var minV = Math.min.apply(null, pts.map(function (p) { return p.v; }));
    var maxV = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    if (maxV === minV) { maxV = minV + 1; }
    var W = 520, H = 240, padL = 52, padB = 30, padT = 16, padR = 16;
    var iw = W - padL - padR, ih = H - padT - padB;
    function X(a) { return padL + (a / 57) * iw; }
    function Y(v) { return padT + (1 - (v - minV) / (maxV - minV)) * ih; }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="curvesvg">';
    [0, 10, 20, 30, 40, 50, 57].forEach(function (a) {
      svg += '<line x1="' + X(a) + '" y1="' + padT + '" x2="' + X(a) + '" y2="' + (padT + ih) + '" class="grid"/>';
      svg += '<text x="' + X(a) + '" y="' + (H - 8) + '" class="axis" text-anchor="middle">' + a + '</text>';
    });
    [minV, (minV + maxV) / 2, maxV].forEach(function (v) {
      svg += '<line x1="' + padL + '" y1="' + Y(v) + '" x2="' + (padL + iw) + '" y2="' + Y(v) + '" class="grid"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (Y(v) + 4) + '" class="axis" text-anchor="end">' + v.toFixed(2) + '</text>';
    });
    var d = pts.map(function (p) { return X(p.ap).toFixed(1) + ',' + Y(p.v).toFixed(1); }).join(' ');
    svg += '<polyline points="' + d + '" fill="none" stroke="#a882ff" stroke-width="2.2"/>';
    var curV = pts[Math.min(57, curAp)] ? pts[Math.min(57, curAp)].v : pts[pts.length - 1].v;
    svg += '<circle cx="' + X(curAp) + '" cy="' + Y(curV) + '" r="4.5" fill="#f5d442"/>';
    svg += '<line x1="' + X(curAp) + '" y1="' + padT + '" x2="' + X(curAp) + '" y2="' + (padT + ih) + '" stroke="#f5d442" stroke-dasharray="4 3" opacity=".7"/>';
    svg += '<text x="' + (padL + iw / 2) + '" y="' + (H - 1) + '" class="axis" text-anchor="middle" opacity=".55">AP</text>';
    svg += '</svg>';

    var old = $('#curveOverlay');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'curveOverlay';
    overlay.innerHTML = '<div class="rawbox" style="width:min(640px,94vw)">' +
      '<div class="rawhead"><b>' + esc(row.label) + '</b><span>' + esc(skillName(row.skill)) +
      ' · 当前 ' + curAp + ' AP</span><button class="ghost" id="curveClose">关闭</button></div>' +
      '<div style="padding:14px 16px">' + svg + '<div class="calc-note">横轴为 AP（0~57），纵轴为参数值，黄点是当前配装位置。</div></div></div>';
    if(related.length>1){
      const picker=document.createElement('div');
      picker.className='frow curve-options';
      related.forEach(item=>{
        const btn=document.createElement('button');
        btn.className='chip'+(item===row?' on':'');
        btn.textContent=A.damageLabel(item.hit.type,item.hit.distance)+' · '+fmtVal(A.value(item,aps));
        btn.onclick=()=>showCurve(item,aps,related);
        picker.appendChild(btn);
      });
      overlay.querySelector('.rawhead').after(picker);
    }
    document.body.appendChild(overlay);
    $('#curveClose').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
  }

  function showRawParams(w) {
    var old = $('#rawOverlay');
    if (old) old.remove();
    // 同一基础武器的所有贴牌
    var kits = G.weapons.filter(function (x) { return x.base === w.base; });
    if (!kits.length) kits = [w];
    var params = (G.weaponParams && G.weaponParams[w.paramKey]) || {};
    var flat = flattenParams(params, '', []);

    var head = '<tr><th>参数</th>' + kits.map(function (k) {
      return '<th><div class="rpk">' + mainWeaponIcon(k, 26) + esc(k.name) + '</div></th>';
    }).join('') + '</tr>';

    var rows = '';
    rows += '<tr class="rp-kit"><td>副武器</td>' + kits.map(function (k) {
      return '<td>' + (k.sub.key ? '<img class="objico" src="' + assetUrl('subspe', 'Wsb_' + k.sub.key + '00.png') + '" style="width:22px;height:22px"> ' : '') + esc(k.sub.name) + '</td>';
    }).join('') + '</tr>';
    rows += '<tr class="rp-kit"><td>大招</td>' + kits.map(function (k) {
      return '<td>' + (k.special.key ? '<img class="objico" src="' + assetUrl('weapon', 'Wsp_' + k.special.key + '00.png') + '" style="width:22px;height:22px"> ' : '') + esc(k.special.name) + '</td>';
    }).join('') + '</tr>';
    rows += '<tr class="rp-kit"><td>SP 需求</td>' + kits.map(function (k) {
      return '<td class="num">' + (k.specialPoint != null ? k.specialPoint : '—') + '</td>';
    }).join('') + '</tr>';

    var body = flat.map(function (pair) {
      var val = String(pair[1]);
      return '<tr><td class="rp-name">' + esc(pair[0]) + '</td>' +
        kits.map(function () { return '<td class="num mono">' + esc(val) + '</td>'; }).join('') + '</tr>';
    }).join('');

    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'rawOverlay';
    overlay.innerHTML = '<div class="rawbox">' +
      '<div class="rawhead"><b>' + esc(weaponDisplayName(w)) + '</b>' +
      '<span>原始参数 · 同基础武器的 ' + kits.length + ' 个贴牌对比 · 共 ' + flat.length + ' 项</span>' +
      '<input type="text" id="rawFilter" placeholder="筛选参数名…" style="width:180px">' +
      '<button class="ghost" id="rawClose">关闭</button></div>' +
      '<div class="rawscroll"><table class="calc-table rp-table"><thead>' + head + '</thead>' +
      '<tbody id="rawBody">' + rows + body + '</tbody></table></div></div>';
    document.body.appendChild(overlay);
    $('#rawClose').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    $('#rawFilter').addEventListener('input', function () {
      var q = this.value.trim().toLowerCase();
      $$('#rawBody tr').forEach(function (tr) {
        var name = tr.querySelector('td').textContent.toLowerCase();
        tr.style.display = (!q || name.indexOf(q) >= 0) ? '' : 'none';
      });
    });
  }

  function renderBuild() {
    var root = $('#calcBuildBody');
    if (!root) return;
    var wId = localStorage.getItem(WEAPON_KEY) || (G.weapons[0] && G.weapons[0].id);
    root.innerHTML =
      '<div class="tabs" id="cbTabs" style="margin-bottom:12px">' +
      '<div class="tab' + (buildTab === 'a' ? ' on' : '') + '" data-btab="a">配装1</div>' +
      '<div class="tab' + (buildTab === 'b' ? ' on' : '') + '" data-btab="b">配装2</div>' +
      '<div class="tab' + (buildTab === 'compare' ? ' on' : '') + '" data-btab="compare">对比</div>' +
      '</div>' +
      '<div class="bar"><div class="frow"><label>武器</label>' + wselHtml('cbWeapon', wId) +
      '<button class="ghost" id="cbStats">装备能力数据</button></div></div>' +
      (buildTab === 'compare'
        ? '<div id="cbOut" class="calc-out"></div>'
        : '<div class="ba"><div class="ba-left"><div class="ba-slots" id="cbSlots"></div>' +
          '<div class="ba-picker" id="cbPicker"></div>' +
          '<div id="cbEffects"></div></div>' +
          '<div class="ba-right" id="cbOut"></div></div>');
    $('#cbStats').onclick=()=>BuildTrends.openStats($('#cbWeapon').dataset.value);
    bindWsel('cbWeapon', function (id) {
      localStorage.setItem(WEAPON_KEY, id);
      updateBuild();
    });
    $$('#cbTabs .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        buildTab = t.dataset.btab;
        editingCell = null;
        $$('#cbTabs .tab').forEach(function (x) { x.classList.remove('on'); });
        t.classList.add('on');
        renderBuild();
      });
    });
    if (buildTab !== 'compare') {
      renderBuildSlots();
      renderPicker();
    }
    updateBuild();
  }

  function renderCompare() {
    var w = G.weapons.filter(function (x) { return String(x.id) === String($('#cbWeapon').dataset.value); })[0];
    if (!w) return;
    var apsA = effectiveAP(builds.a), apsB = effectiveAP(builds.b);
    function effectSummary(tab){
      const fx=effects[tab],main=builds[tab].map(r=>r[0]);
      return [fx.cooler&&lang('能量站','Tacticooler'),fx.aura&&lang('鱿鱼心流','Aura'),
        fx.roll&&main.includes('SomersaultLanding')&&skillTitle('SomersaultLanding'),
        fx.opening&&main.includes('StartAllUp')&&skillTitle('StartAllUp'),
        fx.comeback&&main.includes('ComeBack')&&skillTitle('ComeBack'),
        fx.lde&&main.includes('EndAllUp')&&skillTitle('EndAllUp')+' '+fx.lde].filter(Boolean).map(esc).join(' · ');
    }
    function skillGrid(build) {
      return SLOT_CN.map(function (cn, r) {
        return '<div class="cmp-row"><span class="ba-rowlabel">' + cn + '</span>' +
          build[r].map(function (id, c) {
            var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
            return '<span class="gl-circle' + (c === 0 ? ' big' : '') + '">' +
              '<img src="' + assetUrl('skill', key + '.png') + '"></span>';
          }).join('') + '</div>';
      }).join('');
    }
    var rows = '';
    const groups=buildGroups(w);
    const tables=[];
    groups.forEach(function (g,i) {
      if(tableSection(g)){
        tables.push('<div class="ba-group"><div class="ba-gtitle">'+tableTitle(g,w)+'</div>'+
          analysisTable(w,g,i,apsA,apsB)+'</div>');
        return;
      }
      rows += '<tr class="cmp-group"><td colspan="3">' + esc(g.title) + '</td></tr>';
      g.rows.forEach(function (row) {
        var ra = buildRowValue(row, apsA);
        var rb = buildRowValue(row, apsB);
        if(ra.now==null && rb.now==null)return;
        var cls = '';
        if (ra.now != null && rb.now != null && Math.abs(ra.now - rb.now) > 1e-9) {
          cls = rb.now > ra.now ? 'up' : 'down';
        }
        var va = fmtVal(ra.now, row.fmt) + (row.detail || "");
        var vb = fmtVal(rb.now, row.fmt) + (row.detail || "");
        rows += '<tr><td>' + esc(row.label) + '</td><td class="num">' + va + '</td>' +
          '<td class="num ' + cls + '">' + vb + '</td></tr>';
      });
    });
    $('#cbOut').innerHTML =
      '<div class="weapon-line">' + mainWeaponIcon(w, 40) + typeIcon(w.cat, 24) +
      '<div class="weapon-line-text"><b>' + esc(weaponDisplayName(w)) + '</b><span class="hint">' +
      esc(w.type) + ' · 两套配装对比</span></div></div>' +
      '<div class="cmp-wrap">' +
      '<div class="cmp-side"><div class="calc-note">配装1</div>' + skillGrid(builds.a) + '<div class="hint">' + effectSummary('a') + '</div></div>' +
      '<div class="cmp-side"><div class="calc-note">配装2</div>' + skillGrid(builds.b) + '<div class="hint">' + effectSummary('b') + '</div></div>' +
      '</div>' +
      '<table class="calc-table cmp-table"><thead><tr><th>指标</th><th>配装1</th><th>配装2</th></tr></thead><tbody>' +
      rows + '</tbody></table>' +
      '<div class="calc-note">颜色表示配装2 相对配装1 的高低（绿高红低）。</div>'+
      '<p class="hint">'+lang('表中用 / 分隔的数值依次为配装1、配装2。','Paired values show Build 1 / Build 2.')+'</p>'+tables.join('');
    bindInkGrid(w,groups);
  }

  var SUB_CELLS = [];
  for (var _r = 0; _r < 3; _r++) for (var _c = 1; _c < 4; _c++) SUB_CELLS.push({ r: _r, c: _c });

  function nextSubCell(r, c) {
    var idx = -1;
    for (var i = 0; i < SUB_CELLS.length; i++) {
      if (SUB_CELLS[i].r === r && SUB_CELLS[i].c === c) { idx = i; break; }
    }
    if (idx < 0) return SUB_CELLS[0];
    return SUB_CELLS[(idx + 1) % SUB_CELLS.length];
  }

  function buildCircle(id, big, r, c) {
    var on = editingCell && editingCell.r === r && editingCell.c === c;
    var key = (id && id !== 'Unknown' && G.skills[id]) ? id : 'Unknown';
    return '<button class="ba-cell' + (big ? ' main' : '') + (on ? ' on' : '') + '" data-cell="' + r + '-' + c + '">' +
      '<img src="' + assetUrl('skill', key + '.png') + '"></button>';
  }

  function renderBuildSlots() {
    var el = $('#cbSlots');
    if (!el) return;
    var b = curBuild();
    el.innerHTML =
      '<div class="ba-row"><span class="ba-rowlabel">头</span>' +
      buildCircle(b[0][0], true, 0, 0) + buildCircle(b[0][1], false, 0, 1) +
      buildCircle(b[0][2], false, 0, 2) + buildCircle(b[0][3], false, 0, 3) + '</div>' +
      '<div class="ba-row"><span class="ba-rowlabel">身</span>' +
      buildCircle(b[1][0], true, 1, 0) + buildCircle(b[1][1], false, 1, 1) +
      buildCircle(b[1][2], false, 1, 2) + buildCircle(b[1][3], false, 1, 3) + '</div>' +
      '<div class="ba-row"><span class="ba-rowlabel">脚</span>' +
      buildCircle(b[2][0], true, 2, 0) + buildCircle(b[2][1], false, 2, 1) +
      buildCircle(b[2][2], false, 2, 2) + buildCircle(b[2][3], false, 2, 3) + '</div>';
    el.insertAdjacentHTML('beforeend','<button id="cbAuto" class="ghost">自动配装器</button>');
    $('#cbAuto').onclick=()=>AutoBuild.open(curBuild());
    $$('#cbSlots .ba-cell').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = btn.dataset.cell.split('-');
        editingCell = { r: +p[0], c: +p[1] };
        renderBuildSlots();
        renderPicker();
      });
    });
  }

  function pickSkill(skill) {
    const cell = editingCell || SUB_CELLS[0];
    curBuild()[cell.r][cell.c] = skill;
    editingCell = nextSubCell(cell.r, cell.c);
    saveBuilds();
    renderBuildSlots();
    renderPicker();
    updateBuild();
  }

  function renderPicker() {
    var el = $('#cbPicker');
    if (!el) return;
    var groups = [
      { title: '通用技能', ids: G.wheel.slice() },
      { title: '仅头部', ids: [] },
      { title: '仅身体', ids: [] },
      { title: '仅脚部', ids: [] }
    ];
    Object.keys(G.skills).forEach(function (id) {
      if (G.wheel.indexOf(id) >= 0) return;
      if(id==='ExSkillDouble')return;
      var lim = (G.skills[id] || {}).slotLimit;
      if (lim === 'Head') groups[1].ids.push(id);
      else if (lim === 'Clothes') groups[2].ids.push(id);
      else if (lim === 'Shoes') groups[3].ids.push(id);
    });
    var b = curBuild();
    var cur = editingCell ? b[editingCell.r][editingCell.c] : null;
    var html = '<div class="ba-pickertitle">' +
      (editingCell ? (editingCell.c === 0 ? '主技能 · ' + SLOT_CN[editingCell.r] : '副技能 · ' + SLOT_CN[editingCell.r]) :
        '点左侧圆圈选择技能') +
      ' <button class="ghost" id="baClear" style="float:right;padding:1px 8px;font-size:11px">清空本格</button></div>';
    groups.forEach(function (g, gi) {
      if (!g.ids.length) return;
      html += '<div class="ba-pickergroup"><div class="ba-pglabel">' + g.title + '</div><div class="ba-pickergrid">';
      g.ids.forEach(function (id) {
        var s = G.skills[id] || {};
        html += '<button class="ba-pk' + (cur === id ? ' on' : '') + '" data-skill="' + id + '" data-group="' + gi + '" title="' +
          esc((window.I18N && I18N.skill(id)) || s.name || id) + '">' +
          '<img src="' + assetUrl('skill', id + '.png') + '"></button>';
      });
      html += '</div></div>';
    });
    html += '<div class="ba-pickergroup"><div class="ba-pglabel">未选择</div><div class="ba-pickergrid">' +
      '<button class="ba-pk" data-skill="Unknown" data-group="-1" title="Unknown">' +
      '<img src="' + assetUrl('skill', 'Unknown.png') + '"></button></div></div>';
    el.innerHTML = html;

    $('#baClear').addEventListener('click', function () {
      if (!editingCell) return;
      curBuild()[editingCell.r][editingCell.c] = null;
      saveBuilds();
      renderBuildSlots();
      renderPicker();
      updateBuild();
    });
    $$('.ba-pk').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.skill;
        var gi = +btn.dataset.group;
        if (gi === -1) {
          if (editingCell) {
            curBuild()[editingCell.r][editingCell.c] = null;
            saveBuilds(); renderBuildSlots(); renderPicker(); updateBuild();
          }
          return;
        }
        if (gi >= 1) {
          var slot = gi - 1;
          curBuild()[slot][0] = id;
          editingCell = { r: slot, c: 0 };
          saveBuilds();
          renderBuildSlots();
          renderPicker();
          updateBuild();
          return;
        }
        pickSkill(id);
      });
    });
  }

  function updateBuild() {
    var w = G.weapons.filter(function (x) { return String(x.id) === String($('#cbWeapon').dataset.value); })[0];
    if (!w) return;
    if (buildTab === 'compare') { renderCompare(); return; }
    renderEffects();
    var aps = effectiveAP(curBuild());
    var totalAp = Object.values(apMapOf(curBuild())).reduce((sum,n)=>sum+n,0);
    var groups = buildGroups(w);

    var html = '<div class="weapon-line">' +
      mainWeaponIcon(w, 44) + typeIcon(w.cat, 26) +
      '<div class="weapon-line-text"><b>' + esc(weaponDisplayName(w)) + '</b><span class="hint">' +
      T(esc(w.type)) + ' · ' + lang(({Fast:'轻量级',Normal:'中量级',Slow:'重量级'})[D.weapons[w.id].info.speedType],D.weapons[w.id].info.speedType) + ' · ' + T('总 AP') + ' ' + totalAp + ' / 57</span></div>' +
      subWeaponIcon(w, 30) + '<span class="hint">' + esc(subDisplayName(w)) + '</span>' +
      specialWeaponIcon(w, 30) + '<span class="hint">' + esc(specialDisplayName(w)) + '</span>' +
      '<button class="ghost" id="cbRaw" style="margin-left:auto">原始参数</button>' +
      '</div>';

    function groupExtra(title) {
      if (title === '次要武器') {
        return '<span class="gtitle-side">' + subWeaponIcon(w, 24) + esc(subDisplayName(w)) + '</span>';
      }
      if (title === '特殊武器') {
        return '<span class="gtitle-side">' + specialWeaponIcon(w, 24) + esc(specialDisplayName(w)) + '</span>';
      }
      return '';
    }
    groups.forEach(function (g, gi2) {
      var open = TREND.open[g.title] !== false;
      html += '<div class="ba-group">' +
        '<div class="ba-gtitle" data-group="' + esc(g.title) + '">' +
        '<span class="gtitle-main">' + tableTitle(g,w) + groupExtra(g.title) + '</span>' +
        '<span class="caret">' + (open ? '▾' : '▸') + '</span></div>';
      if (open && tableSection(g)) {
        html += analysisTable(w,g,gi2,aps);
      } else if (open) {
        html += '<div class="ba-cards">';
        g.rows.forEach(function (row, ri) {
          var r = buildRowValue(row, aps);
          if(r.now==null)return;
          var cls = '';
          if (r.base != null && r.now != null && Math.abs(r.now - r.base) > 1e-9) {
            cls = r.now > r.base ? 'up' : 'down';
          }
          const hasCurve=row.curve!=null && !(row.cooler && aps.cooler);
          html += '<div class="ba-card" data-stat="' + (row.key || row.param || '') + '">' +
              (row.skill ? '<img class="card-skill" src="' + assetUrl('skill', row.skill + '.png') +
                '" title="' + esc((window.I18N && I18N.skill(row.skill)) || skillName(row.skill)) + '">' : '') +
              '<div class="l">' + esc(row.label) + (r.ap ? '<span class="calc-ap">AP ' + r.ap + '</span>' : '') +
              (hasCurve ? '<button class="curvebtn" data-gi="' + gi2 + '" data-ri="' + ri + '" title="' + esc(T('查看 AP 曲线')) + '">' +
                '<svg width="13" height="13" viewBox="0 0 16 16"><path d="M1 14 L5 8 L9 10 L14 2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' +
                '</button>' : '') + '</div>' +
              '<div class="v ' + cls + '">' + fmtVal(r.now, row.fmt) + (row.detail || '') + '</div>' +
              (row.skill || row.compute && r.base!=null ? '<div class="b">基础 ' + fmtVal(r.base, row.fmt) + '</div>' : '') +
              '</div>';
        });
        html += '</div>';
      }
      html += '</div>';
    });
    $('#cbOut').innerHTML = html;
    bindInkGrid(w,groups);
    var rawBtn = $('#cbRaw');
    if (rawBtn) rawBtn.addEventListener('click', function () { showRawParams(w); });

    var _autoQ = {};
    try { var _sp = new URLSearchParams(location.search); _autoQ.curve = _sp.get('curve'); _autoQ.raw = _sp.get('raw'); } catch (e) {}
    if (_autoQ.raw === '1') setTimeout(function () { showRawParams(w); }, 60);
    if (_autoQ.curve === '1') setTimeout(function () { var cb = $('.curvebtn'); if (cb) cb.click(); }, 60);
    $$('.curvebtn').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var gi3 = +b.dataset.gi, ri3 = +b.dataset.ri;
        const rows=groups[gi3].rows, row=rows[ri3];
        if(row.sub){
          showCurve(row,aps,rows.filter(r=>r.sub.key===row.sub.key&&D.curves[r.curve][0]!==D.curves[r.curve][57]));
        }else if(row.distance){
          showCurve({label:row.label+' · '+row.damage+lang(' 伤害半径',' damage radius'),curve:row.hit.distance,skill:'SpecialSpec_Up'},aps);
        }else showCurve(row,aps);
      });
    });
    $$('.ba-gtitle').forEach(function (t) {
      t.addEventListener('click', function () {
        var k = t.dataset.group;
        TREND.open[k] = TREND.open[k] === false;
        updateBuild();
      });
    });
  }

  // 弹窗列出所有饮料可做的路线。筛选标签只比较所选饮料内、用券负担不增加的路线。
  function otherPlan(g, subs, n, rolls, original = null) {
    // 无碎片时，代价恰为预推进次数 + 抽取次数。只枚举能严格低于原代价的起点。
    const maxScan = original ? Math.min(30, Math.ceil(original.cost) - n - 1) : 30;
    if (maxScan < 0 || g.seed == null || !g.brand) return null;
    const pool = original ? (original.drinks ? filterState.drinks : []) : G.wheel;
    const shared = {rolls, best:null, drinkBudget:original};
    for (const skill of G.wheel) {
      // 例如三主省已包含两主省，不将目标本身的子集当作另一种组合。
      if (subs.filter(x=>x===skill).length >= n) continue;
      const r = searchRoute(g.seed,g.brand,Array(n).fill(skill),false,maxScan,pool,true,[],shared);
      if (r) shared.best = {...r,skill,n};
      if (r && !r.advance && !r.drinks) break;
    }
    return shared.best;
  }

  function otherPlans(g, plan) {
    const rolls = new Map();
    const alternatives = [3,2].map(n=>otherPlan(g,plan.subs,n,rolls)).filter(Boolean);
    if(!alternatives.length)return '';
    const summary=alternatives.map(r=>{
      const start=r.advance?lang('推进 '+r.advance+' 次','advance '+r.advance):lang('直接开始','start now');
      return skillIcon(r.skill,18)+esc(english()?I18N.skill(r.skill):skillName(r.skill))+' 0.'+r.n+' ('+start+')';
    });
    const routes=alternatives.map((r,i)=>'<div>'+summary[i]+' · '+r.steps.map(s=>s.drink
      ? skillIcon(s.drink,17)+esc(drinkLabel(s.drink)):lang('无饮料','No drink')).join(' → ')+'</div>').join('');
    return '<details id="atAlternatives"><summary>'+lang('同件装备还能做','Other targets')+' · '+summary.join('　')+
      '</summary><p>'+lang('按当前种子、空槽起步，允许全部饮料，不用碎片。各列出 30 次推进内最快的一种其他目标。推进种子后需重新预测。',
      'Empty slots, all tickets, no chunks. Best other target per size within 30 advances. Recheck after advancing.')+
      '</p>'+routes+'</details>';
  }

  function routeSteps(r,subs) {
    const g=r.gear;
    var stepList = [];
    if (r.advance > 0) stepList.push({ t: 'seed', x: r.advance });
    if (r.steps && r.steps.length) {
      r.steps.forEach(function (st) {
        if (st.t === 'chunk' || st.t === 'chunk_replace') {
          stepList.push({ t: st.t, g: st.skill, r: st.replace || '', d: st.drink || r.drink || '' });
        } else {
          /* 'draw' = 这一发实际抽到的技能，喝没喝由 st.drink 决定 */
          var used = st.drink === undefined ? r.drink : st.drink;
          stepList.push({
            t: used ? 'drink' : 'no_drink',
            d: used || undefined,
            g: st.skill
          });
        }
      });
    } else if (!r.mainOnly && subs.length) {
      var baseSeed = g.seed >>> 0;
      for (var k0 = 0; k0 < r.advance; k0++) baseSeed = advance(baseSeed);
      var seq = rollSequence(baseSeed, g.brand, r.drink, subs.length);
      for (var j = 0; j < subs.length; j++) {
        var rr = seq[j];
        if (!rr) break;
        stepList.push({ t: r.drink ? 'drink' : 'no_drink', d: r.drink || '', g: rr.skill });
      }
    }

    return stepList;
  }

  function showAddTodoDialog(r) {
    var g = r.gear;
    var old = $('#addTodoOverlay');
    if (old) old.remove();
    var subs = r.targetSubs || (g.subs || []);
    var plan = { main: g.main || '', subs: [subs[0] || '', subs[1] || '', subs[2] || ''] };
    var stepList = routeSteps(r,subs);
    var editing = -1;
    var DRAFT = null;

    function stepRows() {
      if (!stepList.length) return '<div class="hint">还没有步骤，用下面的加号添加</div>';
      return stepList.map(function (s, i) {
        if (i === editing) {
          var cur = DRAFT || s;
          return '<div class="edstepline editing" data-idx="' + i + '">' +
            '<span class="n">' + (i + 1) + '</span>' +
            '<select class="etType" data-et="' + i + '">' + typeOptions(cur.t) + '</select>' +
            '<span class="paramwrap">' + paramsHtml(cur.t, cur, g) + '</span>' +
            '<button class="primary etSave" data-et="' + i + '">更新</button>' +
            '<button class="danger etCancel" data-et="' + i + '">取消</button>' +
            '</div>';
        }
        return '<div class="edstepline" draggable="true" data-idx="' + i + '">' +
          '<span class="drag" title="' + esc(T('拖动排序')) + '">☰</span>' +
          '<span>' + (i + 1) + '</span>' + stepBody(s) +
          '<span class="hint">' + (typeof TYPES !== 'undefined' && TYPES[s.t] ? TYPES[s.t] : s.t) + '</span>' +
          '<span class="pen" data-pen="' + i + '" title="' + esc(T('编辑这条')) + '">✎</span>' +
          '<span class="rm" data-rm="' + i + '" title="' + esc(T('删除')) + '">✕</span>' +
          '</div>';
      }).join('');
    }

    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'addTodoOverlay';
    overlay.innerHTML = '<div class="rawbox" style="width:min(780px,95vw)">' +
      '<div class="rawhead"><b>编辑并加入待完成</b><button class="ghost" id="atClose">关闭</button></div>' +
      '<div style="padding:14px 16px" id="atBody">' +
      '<div class="at-grid">' +
      '<label>装备</label><div><b>' + esc(g.name) + '</b> <span class="hint">' +
      esc(({ head: '头部', clothes: '身体', shoes: '鞋子' })[g.slot]) + ' · ' +
      esc((G.brands[g.brand] || {}).name || '') + '</span></div>' +
      '<label>目标技能</label>' + comboHtml(plan.main, plan.subs) +
      '<label>备注</label><input type="text" id="atNote" placeholder="可不填">' +
      '</div>' +
      otherPlans(g, plan) +
      '<div class="calc-note" style="margin-top:14px">操作步骤</div>' +
      '<div id="atSteps" class="steplist"></div>' +
      '<div class="frow" style="margin-top:12px;align-items:center">' +
      '<select id="atNewType">' + typeOptions('no_drink') + '</select>' +
      '<span id="atNewParams" class="paramwrap"></span>' +
      '<button class="ghost" id="atAdd">＋ 添加步骤</button>' +
      '</div>' +
      '</div>' +
      '<div style="padding:0 16px 16px"><button class="primary" id="atGo">加入待完成</button></div></div>';
    document.body.appendChild(overlay);

    function refreshNewParams() {
      $('#atNewParams').innerHTML = paramsHtml($('#atNewType').value, null, { plan: plan, steps: stepList });
      syncLvlText($('#atNewParams'));
    }
    function renderSteps() {
      $('#atSteps').innerHTML = stepRows();
      syncLvlText($('#atSteps'));
      bindSteps();
    }
    function bindSteps() {
      $$('#atSteps .pen').forEach(function (el) {
        el.addEventListener('click', function () {
          editing = +el.dataset.pen;
          DRAFT = null;
          renderSteps();
        });
      });
      $$('#atSteps .rm').forEach(function (el) {
        el.addEventListener('click', function () {
          stepList.splice(+el.dataset.rm, 1);
          editing = -1;
          renderSteps();
        });
      });
      $$('#atSteps .etType').forEach(function (el) {
        el.addEventListener('change', function () {
          DRAFT = { t: el.value };
          renderSteps();
        });
      });
      $$('#atSteps .etSave').forEach(function (el) {
        el.addEventListener('click', function () {
          var i = +el.dataset.et;
          var row = el.closest('.edstepline');
          var t = row.querySelector('.etType').value;
          var data = collectParams(row.querySelector('.paramwrap'), t);
          stepList[i] = data;
          editing = -1;
          DRAFT = null;
          renderSteps();
        });
      });
      $$('#atSteps .etCancel').forEach(function (el) {
        el.addEventListener('click', function () {
          editing = -1;
          DRAFT = null;
          renderSteps();
        });
      });
      var dragFrom = null;
      $$('#atSteps .edstepline[draggable]').forEach(function (row) {
        row.addEventListener('dragstart', function (e) {
          dragFrom = +row.dataset.idx;
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (_) {}
        });
        row.addEventListener('dragover', function (e) { e.preventDefault(); row.classList.add('dragover'); });
        row.addEventListener('dragleave', function () { row.classList.remove('dragover'); });
        row.addEventListener('drop', function (e) {
          e.preventDefault();
          row.classList.remove('dragover');
          if (dragFrom == null) return;
          var moved = stepList.splice(dragFrom, 1)[0];
          stepList.splice(+row.dataset.idx, 0, moved);
          dragFrom = null;
          renderSteps();
        });
        row.addEventListener('dragend', function () {
          dragFrom = null;
          $$('#atSteps .dragover').forEach(function (x) { x.classList.remove('dragover'); });
        });
      });
    }

    renderSteps();
    refreshNewParams();
    $('#atNewType').addEventListener('change', refreshNewParams);
    $('#atAdd').addEventListener('click', function () {
      var data = collectParams($('#atNewParams'), $('#atNewType').value);
      stepList.push(data);
      renderSteps();
      refreshNewParams();
    });
    $('#atClose').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    $('#atGo').addEventListener('click', function () {
      if (editing >= 0) {
        var row = $('#atSteps .edstepline.editing');
        stepList[editing] = collectParams(row.querySelector('.paramwrap'), row.querySelector('.etType').value);
      }
      addToTodo(r, plan, stepList, $('#atNote').value.trim());
      overlay.remove();
    });
  }

  function pendingItem(r, plan, stepList, note) {
    const g=r.gear, slot=storedSlot[g.slot];
    const idx=GEAR_INDEX.find(x=>x.slot===slot && x.name===g.name);
    const steps=stepList.map(st=>({...st,ok:0}));
    return {id:idx?.id||'',gearId:g.gearId,freshStart:!r.mainOnly,name:g.name,slot,
      file:idx?.file||'',drink:drinkGroup(steps),target:note,note,plan,steps};
  }
  function appendPending(items) {
    const old=GEARS.length;
    GEARS.push(...items);
    rekey();
    if(!saveStore()){
      GEARS.length=old;
      throw Error('保存失败，请检查本地存储空间。');
    }
    render();
  }
  function addToTodo(r, plan, stepList, note) {
    try {
      appendPending([pendingItem(r,plan,stepList,note)]);
      alert('已加入待完成装备：' + r.gear.name);
    } catch (e) { alert('加入失败：' + e.message); }
  }
  function addRoutes(routes) {
    const db=GEAR_DATA.load();
    const items=routes.map(r=>{
      const g=r.gear;
      if(db.gear[g.slot+':'+g.name]?.seed!==g.seed || isDoneGear(g) || isTodoGear(g))
        throw Error(g.name+' 的状态已改变，请重新配装。');
      return pendingItem(r,{main:g.main,subs:r.targetSubs},routeSteps(r,r.targetSubs),'');
    });
    appendPending(items);
  }
  function applyBuild(rows) {
    builds[buildTab]=rows.map(r=>[r[0]==="ExSkillDouble"?null:r[0]||null,r[1]||null,r[2]||null,r[3]||null]);
    saveBuilds();
    editingCell=null;
    renderBuild();
  }

  /* ================= 种子预测 ================= */
  function gearChoices() {
    var out = null;
    if (window.GEAR_DATA) {
      var db = window.GEAR_DATA.load();
      if (db && db.gear && Object.keys(db.gear).length) {
        out = Object.keys(db.gear).map(function (k) {
          var g = db.gear[k];
          return { key: k, label: g.name, slot: g.slot, brand: g.brand, imported: true };
        });
      }
    }
    if (!out) {
      out = Object.keys(G.gear).map(function (k) {
        var g = G.gear[k];
        return { key: k, label: g.name, slot: g.slot, brand: g.brand, imported: false };
      });
    }
    out.sort(function (a, b) { return String(a.label).localeCompare(String(b.label), 'zh'); });
    return out;
  }
  var storedSlot = { head: '头', clothes: '身', shoes: '脚' };
  function slotCn(slot) {
    var en = { head: 'Head', clothes: 'Body', shoes: 'Shoes' };
    if (window.I18N && I18N.lang !== 'zh') return en[slot] || '';
    return storedSlot[slot] || '';
  }

  var seedDrinks = (function () {
    try {
      var raw = JSON.parse(localStorage.getItem('splat3_seed_drinks') || 'null');
      if (Array.isArray(raw)) return raw;
    } catch (e) {}
    return null; // null 表示默认全选
  })();
  function setSeedDrinks(arr) {
    seedDrinks = (arr || []).slice();
    localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
    renderDrinkChips();
  }
  window.activeSeedDrinkList = function(){ return activeSeedDrinks(); };
  function activeSeedDrinks() {
    if (seedDrinks === null) return G.wheel.slice();
    return seedDrinks;
  }
  var GEAR_FILE_MAP = null;
  function gearFileOf(slot, name) {
    if (!GEAR_FILE_MAP && typeof GEAR_INDEX !== 'undefined') {
      GEAR_FILE_MAP = {};
      GEAR_INDEX.forEach(function (x) {
        GEAR_FILE_MAP[x.slot + ':' + x.name] = x.file;
      });
    }
    if (!GEAR_FILE_MAP) return null;
    var cn = storedSlot[slot];
    return GEAR_FILE_MAP[cn + ':' + name] || GEAR_FILE_MAP[slot + ':' + name] || null;
  }

  /* 种子预测的界面状态：切页面回来时保持原样 */
  var SEED_UI_KEY = 'splat3_seed_ui';
  function saveSeedUi() {
    try {
      var ui = {
        gearKey: $('#csGear') ? $('#csGear').value : '',
        seed: $('#csSeed') ? $('#csSeed').value : '',
        start: $('#csStart') ? $('#csStart').value : '0',
        slots: $('#csSlots') ? $('#csSlots').value : '10',
        reverse: seedReverse,
        tab: seedTab || 'list'
      };
      localStorage.setItem(SEED_UI_KEY, JSON.stringify(ui));
    } catch (e) {}
  }
  function loadSeedUi() {
    try {
      var raw = localStorage.getItem(SEED_UI_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function seedsChanged(db, keys, restored) {
    // 切回种子预测时，不再恢复变更前的起点和筛选路线。
    for (const state of Object.values(filters)) {
      state.lastHtml = '';
      state.lastShown = [];
    }
    const ui = loadSeedUi();
    if (ui && keys.has(ui.gearKey)) {
      const seed = db.gear[ui.gearKey].seed;
      ui.seed = seed == null ? '' : '0x' + seed.toString(16).toUpperCase();
      ui.start = '0';
      localStorage.setItem(SEED_UI_KEY, JSON.stringify(ui));
    }
    const selected = $('#csGear')?.value;
    if (restored && selected && keys.has(selected)) {
      const seed = db.gear[selected].seed;
      $('#csSeed').value = seed == null ? '' : '0x' + seed.toString(16).toUpperCase();
      $('#csStart').value = 0;
      $('#csHint').textContent = '';
      saveSeedUi();
      refreshSeedView();
    }
  }

  // 搜索列表只缓存装备信息。每次选中都重新读库，只有恢复页面时才保留试算输入。
  function selectSeedGear(c, preview) {
    var el = $('#csGearImg');
    if (!el) return;
    $('#csHint').textContent = '';
    $('#csGear').value = c ? c.key : '';
    $('#csGearSearch').value = c ? gearDisplayName(c.label) : '';
    const g = c && window.GEAR_DATA?.load().gear[c.key];
    $('#csSeed').value = preview ?? (g?.seed != null ? '0x' + g.seed.toString(16).toUpperCase() : '');
    renderCsGearSkills(g);
    if (!c) {
      el.innerHTML = '<span class="cs-gearimg-ph">?</span>';
      return;
    }
    var file = null;
    if (g && typeof GEAR_INDEX !== 'undefined') {
      for (var i = 0; i < GEAR_INDEX.length; i++) {
        if (GEAR_INDEX[i].slot === ({ head: '头', clothes: '身', shoes: '脚' })[g.slot] && GEAR_INDEX[i].name === g.name) {
          file = GEAR_INDEX[i].file;
          break;
        }
      }
    }
    el.innerHTML = file
      ? '<img src="' + img(file) + '" alt="">'
      : '<span class="cs-gearimg-ph">?</span>';

  }

  /* 装备当前技能构成：一个大圆 + 三个小圆，只做展示 */
  function renderCsGearSkills(g) {
    var box = $('#csGearSkills');
    if (!box) return;
    if (!g) { box.innerHTML = ''; return; }
    var main = g.main || '';
    /* 和装备库一致：数据里有几个副技能槽就显示几个，问号表示该孔未解锁 */
    var subs = (g.subs || []).slice(0, 3);
    var cir = function (id, big) {
      var key = (id && G.skills[id] && id !== 'Unknown') ? id : 'Unknown';
      var nm = (window.I18N && I18N.skill(id)) ||
        (G.skills[id] && (G.skills[id].name || G.skills[id].short)) || '';
      return '<span class="cs-cir' + (big ? ' big' : '') + '" title="' +
        esc(nm || (window.I18N && I18N.lang !== 'zh' ? 'Not unlocked' : '未解锁')) + '">' +
        '<img src="' + assetUrl('skill', key + '.png') + '"></span>';
    };
    box.innerHTML = cir(main, true) + subs.map(function (x) { return cir(x, false); }).join('');
  }

  function renderDrinkChips() {
    var el = $('#csDrinks');
    if (!el) return;
    var on = activeSeedDrinks();
    el.innerHTML = G.wheel.map(function (k) {
      return '<div class="chip drinkchip' + (on.indexOf(k) >= 0 ? ' on' : '') + '" data-sdrink="' + k + '">' +
        '<img src="' + assetUrl('skill', k + '.png') + '">' + esc(skillName(k)) + '</div>';
    }).join('') +
      '<button class="ghost" id="csDrinkAll" style="font-size:11px;padding:3px 8px">全选</button>' +
      '<button class="ghost" id="csDrinkNone" style="font-size:11px;padding:3px 8px">清空</button>';
    $$('#csDrinks .drinkchip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = chip.dataset.sdrink;
        var cur = activeSeedDrinks().slice();
        var i = cur.indexOf(v);
        if (i >= 0) cur.splice(i, 1); else cur.push(v);
        seedDrinks = cur;
        localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
        renderDrinkChips();
        refreshSeedView();
      });
    });
    $('#csDrinkAll').addEventListener('click', function () {
      seedDrinks = G.wheel.slice();
      localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
      renderDrinkChips();
      refreshSeedView();
    });
    $('#csDrinkNone').addEventListener('click', function () {
      seedDrinks = [];
      localStorage.setItem('splat3_seed_drinks', JSON.stringify(seedDrinks));
      renderDrinkChips();
      refreshSeedView();
    });
  }

  var seedTab = 'list';
  var seedMode = 'predict';
  var seedReverse = false;

  function setSeedDirection(reverse) {
    seedReverse = reverse;
    $$('#csDirection button').forEach(b=>{
      const on = (b.dataset.direction==='reverse') === reverse;
      b.classList.toggle('on',on);
      b.setAttribute('aria-pressed',String(on));
    });
  }

  function refreshSeedView() {
    var out = $('#csOut');
    if (!out) return;
    if (seedTab === 'list') updateSeed();
    else if (seedTab === 'timeline') {
      if (window.SEED_TIMELINE) window.SEED_TIMELINE.render(out, currentSeedState());
    } else if (seedTab === 'plan') {
      if (window.SEED_PLANNER) window.SEED_PLANNER.render(out, currentSeedState());
    }
  }

  function switchSeedTab(t, applyDefault) {
    seedTab = t;
    saveSeedUi();
    /* 起始槽位 / 技能槽数量只对「显示所有结果」和「时间线」有意义 */
    var sw = $('#csStartWrap'), sl = $('#csSlotsWrap');
    var hide = (t === 'plan');
    $('#csDirection').style.display = hide ? 'none' : '';
    if (sw) sw.style.display = hide ? 'none' : '';
    if (sl) sl.style.display = hide ? 'none' : '';
    var goBtn = $('#csGo');
    if (goBtn) goBtn.style.display = hide ? 'none' : '';
    $$('#csTabs .tab').forEach(function (x) { x.classList.remove('on'); });
    $$('#csTabs .tab').forEach(function (x) { if (x.dataset.stab === t) x.classList.add('on'); });
    var out = $('#csOut');
    if (!out) return;
    if (applyDefault) {
      setSeedDrinks(t === 'list' ? [] : G.wheel.slice());
    }
    if (t === 'list') updateSeed();
    else if (t === 'timeline') {
      if (window.SEED_TIMELINE) window.SEED_TIMELINE.render(out, currentSeedState());
      else out.innerHTML = '<div class="hint">时间线模块未加载。</div>';
    } else if (t === 'plan') {
      if (window.SEED_PLANNER) window.SEED_PLANNER.render(out, currentSeedState());
      else out.innerHTML = '<div class="hint">路线模块未加载。</div>';
    }
  }

  function switchSeedMode(m) {
    seedMode = m;
    $$('#csModes .tab').forEach(function (x) { x.classList.remove('on'); });
    $$('#csModes .tab').forEach(function (x) { if (x.dataset.smode === m) x.classList.add('on'); });
    var p = $('#csPredict'), f = $('#csFilter');
    if (p) p.style.display = m === 'predict' ? '' : 'none';
    if (f) f.style.display = m === 'filter' ? '' : 'none';
    $('#csRecover').hidden = m!=='recover';
    if(m==='recover') SeedRecovery.mount($('#csRecover'),gearChoices(),$('#csGear').value);
  }

  function searchBestGear(db, target, drink, maxSteps) {
    var out = [];
    var list = window.GEAR_DATA ? window.GEAR_DATA.list(db) : [];
    list.forEach(function (g) {
      if (g.seed == null || !g.brand) return;
      var need = target.filter(Boolean).length;
      if (!need) return;
      var baseSeed = g.seed;
      for (var start = 0; start <= maxSteps; start++) {
        if (start > 0) baseSeed = advance(baseSeed);
        var seq = rollSequence(baseSeed, g.brand, drink, target.length);
        var ok = true;
        for (var i = 0; i < target.length; i++) {
          if (!target[i]) continue;
          if (seq[i].skill !== target[i]) { ok = false; break; }
        }
        if (ok) { out.push({ gear: g, advance: start }); break; }
      }
    });
    out.sort(function (a, b) { return a.advance - b.advance; });
    return out;
  }

  function compareRoutes(a, b) {
    return a.cost - b.cost || a.advance - b.advance || a.drinkKinds - b.drinkKinds
      || a.drinks - b.drinks || a.chunks - b.chunks;
  }

  /* 在允许的饮料券集合里逐槽搜索路线（每步可以换不同的券） */
  const DIFFERENT = '*'; // 无序搜索中的一类目标，结果和存档只使用真实技能 ID。
  // 路线以清洗后的空槽开始。碎片按当时保留的同技能数计费，替换不推进种子。
  function searchRoute(seed, brandId, target, allowChunks, maxScan, drinkPool, fixedOrder, baseSubs, shared, reference, alternatives) {
    target = target.filter(x=>x && x!=='Unknown');
    if (!target.length) return null;
    const need=target.length, opts=[null,...(drinkPool || activeSeedDrinks())];
    const penalty=shared?.penalty ?? window.chunkPenalty?.() ?? 5;
    const unit=shared?.fest ? 3 : 10;
    const directCost=penalty*unit/10;
    const cache=shared?.rolls || new Map();
    const remaining={};
    for(const x of target) remaining[x]=(remaining[x]||0)+1;
    const groups=Object.keys(remaining);
    const steps=[], installed=[];
    let best=null, bound=shared?.best, base=seed>>>0;
    let limit=bound?.cost ?? Infinity;
    const minFirst=allowChunks ? Math.min(1,directCost) : 1;
    function visit(i,s,adv,cost,fragments,drinks,chunks) {
      const lower=cost+need-i-(i===0?1-minFirst:0);
      if (lower>limit || (lower===limit && bound && adv>bound.advance)) return;
      if (i===need) {
        const drinkCount={};
        for(const st of steps) if(st.drink) drinkCount[st.drink]=(drinkCount[st.drink]||0)+1;
        const rec={advance:adv,seedAfter:base,steps:steps.slice(),cost,drinks,chunks,hits:need-chunks,
          drinkKinds:Object.keys(drinkCount).length,drinkCount,fragments};
        // 在选出最优路线之前排除超限方案，避免它压掉同技能的无饮料路线。
        const budget=shared?.drinkBudget;
        if (budget && (drinks>budget.drinks || rec.drinkKinds>budget.drinkKinds)) return;
        if (alternatives) alternatives.push(rec);
        if (!bound || compareRoutes(rec,bound)<0) {
          best=bound=rec;
          if (!alternatives) limit=rec.cost;
        }
        return;
      }
      const choices=fixedOrder ? [target[i]] : groups;
      function fill(group,skill,next,price,amount,d) {
        remaining[group]--;
        installed.push(skill);
        visit(i+1,next,adv,cost+price,fragments+amount,drinks+(d?1:0),chunks+(amount?1:0));
        installed.pop();
        remaining[group]++;
      }
      const concrete=group=>group===DIFFERENT ? G.wheel.find(id=>id!==reference && !installed.includes(id)) : group;
      if (i===0 && allowChunks && cost+directCost+need-1<=limit) {
        for(const group of choices) {
          const skill=concrete(group);
          steps.push({t:'chunk',skill});
          fill(group,skill,s,directCost,unit,null);
          steps.pop();
        }
      }
      let outcomes=cache.get(s);
      if (!outcomes) {
        outcomes=opts.map(d=>nextRoll(s,brandId,d));
        cache.set(s,outcomes);
      }
      const canReplace=(i===0 ? allowChunks : allowChunks==='all') && cost+need-i+directCost<=limit;
      for(let k=0;k<opts.length;k++) {
        const d=opts[k], r=outcomes[k], drawn=r.skill;
        const group=reference && drawn!==reference ? DIFFERENT : drawn;
        const hit=fixedOrder ? group===target[i] : remaining[group]>0;
        if (!hit && !canReplace) continue;
        steps.push({t:'draw',drink:d,skill:drawn});
        if (hit) fill(group,drawn,r.seed,1,0,d);
        if (canReplace) for(const want of choices) {
          if (!remaining[want] || want===group) continue;
          const skill=concrete(want);
          const amount=unit*(1+installed.filter(x=>x===skill).length);
          steps.push({t:'chunk_replace',skill,replace:drawn});
          fill(want,skill,r.seed,1+penalty*amount/10,amount,d);
          steps.pop();
        }
        steps.pop();
      }
    }
    for (let adv=0;adv<=maxScan && adv+need-1+minFirst<=limit;adv++) {
      visit(0,base,adv,adv,0,0,0);
      if (alternatives && best && best.cost<=adv+need-1+minFirst) break;
      base=advance(base);
    }
    return best;
  }

  /* ================= 最优装备筛选 ================= */
  function newFilterState(quick) {
    return { quick: quick, circles: [2,1,1,1], skills: new Set(G.wheel), count: 10,
      main: null, subs: [null, null, null], drinks: G.wheel.slice(),
      allowChunks: true, anySlot: false, excludeDone: true, excludeTodo: true, fixedOrder: false, slots: [] };
  }
  var filters = { target: newFilterState(false), quick: newFilterState(true) };
  var filterState = filters.target;

  function quickTargets(skills, circles) {
    const marked = circles.slice(1).filter(v=>v!==2);
    return skills.map(reference=>({
      reference, target:marked.map(v=>v===1?reference:DIFFERENT)
    }));
  }

  function resultingSkills(steps) {
    const result=[];
    for(const step of steps){
      if(step.t==='chunk_replace')result[result.length-1]=step.skill;
      else result.push(step.skill);
    }
    return result;
  }

  // 每件装备只保留一条最优路线。× 按与参照技能不同的次数匹配，无需枚举所有实际技能组合。
  function fastestRoute(g, targets) {
    const shared = { rolls: new Map(), best: null, fest:GEAR_DATA.isFest(g) };
    for (const {reference,target} of targets) {
      if(reference){
        const main=filterState.circles[0];
        if(main!==2 && (!g.main || g.main==='Unknown' || (main===1)!==(g.main===reference)))continue;
        if(!target.length)return {gear:g,reference,advance:0,mainOnly:true,targetSubs:[]};
      }
      const route = searchRoute(g.seed, g.brand, target, filterState.allowChunks && (filterState.anySlot ? "all" : true), 30,
        filterState.drinks, !reference && filterState.fixedOrder, g.subs, shared, reference);
      if (!route) continue;
      shared.best = route;
      route.gear = g;
      route.reference = reference;
      route.targetSubs = reference ? resultingSkills(route.steps) : target.slice();
      if (route.cost === target.length && !route.drinks && !route.chunks && (!filterState.allowChunks || window.chunkPenalty()>=4)) break;
    }
    return shared.best;
  }

  function circleLabel(i,v){
    const position = i ? lang('小技能','Sub ')+i : lang('主技能','Main');
    return position+' · '+['',lang('相同','Same'),lang('任意','Any'),lang('不同','Different')][v];
  }
  function patternButton(v,i){
    return '<button type="button" class="cir '+(i?'small':'big')+' s'+v+'" data-pattern="'+i+
      '" aria-label="'+circleLabel(i,v)+'">'+['','✓','?','✕'][v]+'</button>';
  }

  /* 目标技能圆圈的选择窗：
     - 小技能（副技能池）一行
     - 大技能多一行：主技能专属，按头/身/脚用竖线分组
     允许连续点选：点第一个后自动跳到下一个圆圈，直到填满 */
  function skillPickDialog(current, cb, opts) {
    opts = opts || {};
    var rows = [{ ids: ['Unknown'].concat(SUB_POOL) }];
    if (opts.allowMain) {
      rows.push({ groups: [
        { ids: MAIN_GROUPS[0].ids },
        { ids: MAIN_GROUPS[1].ids },
        { ids: MAIN_GROUPS[2].ids }
      ] });
    }
    var extra =
      '<div class="sp-extra">' +
      '<div class="sp-line"><button class="ghost" id="spClear">设为不限</button>' +
      '<button class="ghost" id="spUnknown">设为 Unknown</button></div>' +
      '</div>';
    var overlay = window.SKILL_PICKER.open({
      title: opts.title || '选择技能',
      rows: rows,
      extraHtml: extra,
      multi: false,
      onPick: function (id) { cb(id === 'Unknown' ? 'Unknown' : id); }
    });
    var clr = overlay.querySelector('#spClear');
    if (clr) clr.addEventListener('click', function () { overlay.remove(); cb(null); });
    var unk = overlay.querySelector('#spUnknown');
    if (unk) unk.addEventListener('click', function () { overlay.remove(); cb('Unknown'); });
  }

  function filterCircleHtml(id, big, skill) {
    var key = (skill && skill !== 'Unknown' && G.skills[skill]) ? skill : 'Unknown';
    var anyLabel = (window.I18N && I18N.lang !== 'zh') ? 'Any' : '不限';
    return '<button class="ba-cell' + (big ? ' main' : '') + '" data-fc="' + id + '" title="' +
      esc(skill ? skillName(skill) : anyLabel) + '">' +
      '<img src="' + assetUrl('skill', key + '.png') + '"></button>';
  }

  /* 还原缓存结果后重新绑定「带入预测 / 展开详情 / 加入待完成」等事件 */
  function restoreFilterHandlers() {
    $$('#flOut .fl-better').forEach(badge=>{
      const tip=badge.querySelector('.fl-alt-tip');
      const hide=()=>{ tip.hidden=true; };
      const show=()=>{
        tip.hidden=false;
        const box=badge.getBoundingClientRect();
        const x=Math.max(8,Math.min(box.left,document.documentElement.clientWidth-tip.offsetWidth-8));
        const y=box.bottom+tip.offsetHeight+16<=innerHeight ? box.bottom+8 : box.top-tip.offsetHeight-8;
        tip.style.left=x+'px';
        tip.style.top=Math.max(8,y)+'px';
      };
      badge.onmouseenter=badge.onfocus=show;
      badge.onmouseleave=badge.onblur=hide;
      badge.onkeydown=e=>{ if(e.key==='Escape') hide(); };
    });
    $$('#flOut .fl-name').forEach(function (el) {
      el.style.cursor = 'pointer';
      if (el.dataset.bound) return;
      el.dataset.bound = '1';
      el.addEventListener('click', function () {
        var tr = el.closest('tr');
        var idx = tr.dataset.fi;
        var d = document.querySelector('.fl-detail[data-fd="' + idx + '"]');
        if (d) d.style.display = d.style.display === 'none' ? '' : 'none';
      });
    });
    $$('#flOut button[data-use2]').forEach(function (b) {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var r = filterState.lastShown && filterState.lastShown[+b.dataset.use2];
        if (!r) return;
        switchSeedMode('predict');
        selectSeedGear({key:r.gear.slot + ':' + r.gear.name, label:r.gear.name});
        var st = $('#csStart');
        if (st) st.value = r.advance || 0;
        var used = {};
        (r.steps || []).forEach(function (st2) { if (st2.t === 'draw' && st2.drink) used[st2.drink] = 1; });
        setSeedDrinks(Object.keys(used));
        setSeedDirection(false);
        saveSeedUi();
        switchSeedTab('list');
      });
    });
    $$('#flOut button[data-addtodo]').forEach(function (b) {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', function () {
        var r = filterState.lastShown && filterState.lastShown[+b.dataset.addtodo];
        if (r) showAddTodoDialog(r);
      });
    });
  }

  function renderFilter() {
    var el = $('#csFilter');
    if (!el) return;
    var drinkBoxes = G.wheel.map(function (k) {
      var on = filterState.drinks.indexOf(k) >= 0;
      return '<div class="chip drinkchip' + (on ? ' on' : '') + '" data-drink="' + k + '">' +
        '<img src="' + assetUrl('skill', k + '.png') + '">' + esc(skillName(k)) + '</div>';
    }).join('');

    var quick = filterState.quick;
    var en = window.I18N && I18N.lang !== 'zh';
    el.innerHTML =
      '<div class="seg" id="flModes" role="group" aria-label="' + lang('筛选方式','Filter mode') + '">' +
      '<button type="button" class="' + (quick ? '' : 'on') + '" aria-pressed="' + !quick + '" data-filter-mode="target">指定技能组合</button>' +
      '<button type="button" class="' + (quick ? 'on' : '') + '" aria-pressed="' + quick + '" data-filter-mode="quick">最快技能组合</button></div>' +
      '<div class="bar col">' +
      (quick ?
        '<div class="frow"><label>目标组合</label><div class="circles" id="flPattern">'+
        filterState.circles.map(patternButton).join('')+'</div><span class="hint">'+
        lang('✓ 与参照技能相同　✕ 与它不同　? 任意。大圆是主技能，小圆不分先后。',
          '✓ Same as reference　✕ Different　? Any. Main first, subs in any order.')+'</span></div>'
      : '<div class="frow"><label>目标技能</label>' +
      '<div class="filt-circles">' +
      filterCircleHtml('main', true, filterState.main) +
      filterCircleHtml('sub0', false, filterState.subs[0]) +
      filterCircleHtml('sub1', false, filterState.subs[1]) +
      filterCircleHtml('sub2', false, filterState.subs[2]) +
      '</div>' +
      '<label class="switchline" style="display:inline-flex;align-items:center;gap:8px;margin-left:12px">' +
      '<span class="sw"><input type="checkbox" id="flFixed"' + (filterState.fixedOrder ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>固定技能顺序</label>' +
      '</div>') +
      '<div class="frow"><label>部位</label><div class="grp" id="flSlots">' +
      [['head', '头'], ['clothes', '身'], ['shoes', '脚']].map(function (p2) {
        var on = filterState.slots.indexOf(p2[0]) >= 0;
        return '<div class="chip ' + (on ? 'on' : '') + '" data-flslot="' + p2[0] + '">' + p2[1] + '</div>';
      }).join('') + '</div></div>' +
      (quick ?
        '<div class="frow"><label>小技能</label><div class="drinkrow" id="flSkills">' +
        G.wheel.map(function (id) {
          var active = filterState.skills.has(id);
          return '<button class="chip' + (active ? ' on' : '') + '" aria-pressed="' + active + '" data-flskill="' + id + '">' +
            skillIcon(id,18) + esc(en ? I18N.skill(id) || skillName(id) : skillName(id)) + '</button>';
        }).join('') + '</div></div>' : '') +
      '<div class="frow"><label>饮料券</label><div class="drinkrow">' + drinkBoxes + '</div></div>' +
      '<div class="frow fl-toggles"><div class="fl-chunk-controls">' +
      '<label class="switchline">' +
      '<span class="sw"><input type="checkbox" id="flChunks"' + (filterState.allowChunks ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>允许使用碎片</label>' +
      '<select id="flChunkSlot" aria-label="碎片槽位"'+(filterState.allowChunks?'':' hidden')+'><option value="first">仅首槽</option><option value="all"'+(filterState.anySlot?' selected':'')+'>全部槽位</option></select>' +
      '</div><label class="switchline">' +
      '<span class="sw"><input type="checkbox" id="flExTodo"' + (filterState.excludeTodo ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>排除待完成装备</label>' +
      '<label class="switchline">' +
      '<span class="sw"><input type="checkbox" id="flExDone"' + (filterState.excludeDone ? ' checked' : '') + '>' +
      '<span class="sl"></span></span>排除已完成装备</label></div>' +
      '<div class="frow"><label for="flCount">显示数量</label>' +
      '<input type="number" id="flCount" value="' + filterState.count + '" min="1" max="100" style="width:70px">' +
      '<button class="primary" id="flGo">筛选</button>' +
      '<button class="ghost" id="flReset">重置条件</button></div>' +
      (quick ? '<div class="hint">' + (en
          ? 'Each selected skill is tried as a reference. Only marked subs count. Best route within 30 advances. Cost = advances + rolls + chunk penalty.'
          : '依次以选中的小技能为参照，问号不占制作步骤。每件装备只显示 30 次推进内代价最低的路线。代价 = 推进次数 + 抽取次数 + 碎片惩罚。') + '</div>' : '') +
      '</div><div id="flOut"></div>';

    $$('#flModes button').forEach(function (button) {
      button.onclick = function () {
        filterState = filters[button.dataset.filterMode];
        renderFilter();
      };
    });
    function clearResults() {
      filterState.lastHtml = '';
      filterState.lastShown = [];
      $('#flOut').innerHTML = '';
    }
    if (quick) {
      function refreshSkills(){
        clearResults();
        $$('#flSkills button').forEach(b=>{
          const on=filterState.skills.has(b.dataset.flskill);
          b.classList.toggle('on',on);
          b.setAttribute('aria-pressed',String(on));
        });
      }
      $$('#flSkills button').forEach(b=>b.onclick=()=>{
        const set=filterState.skills, id=b.dataset.flskill;
        if(set.has(id))set.delete(id); else set.add(id);
        refreshSkills();
      });
      $$('#flPattern button').forEach((button,i)=>{
        button.onclick=()=>{
          const v=filterState.circles[i];
          const next=v===2?1:v===1?3:2;
          filterState.circles[i]=next;
          button.classList.replace('s'+v,'s'+next);
          button.textContent=['','✓','?','✕'][next];
          button.setAttribute('aria-label',circleLabel(i,next));
          clearResults();
        };
      });
    }

    $$('[data-fc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.fc;
        var isMain = id === 'main';
        var startAt = isMain ? 0 : (+id.slice(3)) + 1;
        var anchor = b.closest('.frow') || b.parentNode;
        /* 主技能可选专属大技能（两行）；副技能只可能是通用技能（一行） */
        var rows = [{ ids: ['Unknown'].concat(SUB_POOL) }];
        if (isMain) {
          rows.push({ groups: [
            { ids: MAIN_GROUPS[0].ids },
            { ids: MAIN_GROUPS[1].ids },
            { ids: MAIN_GROUPS[2].ids }
          ] });
        }
        var writeAt = startAt;
        window.inlineSkillBar(anchor, rows, function (v) {
          if (writeAt > 3) return;
          clearResults();
          if (writeAt === 0) filterState.main = v || null;
          else filterState.subs[writeAt - 1] = v || null;
          /* 主技能已定，后面的槽位只可能是通用技能 → 展开条收成一行 */
          if (writeAt === 0) {
            var bar0 = document.querySelector('.inline-skillbar');
            if (bar0) {
              bar0.querySelectorAll('.sp-row').forEach(function (r, ri) { if (ri > 0) r.remove(); });
            }
          }
          /* 只刷新圆圈图标 */
          $$('[data-fc]').forEach(function (btn) {
            var bid = btn.dataset.fc;
            var val = bid === 'main' ? filterState.main : filterState.subs[+bid.slice(3)];
            var key = (val && val !== 'Unknown' && G.skills[val]) ? val : 'Unknown';
            var im = btn.querySelector('img');
            if (im) im.src = assetUrl('skill', key + '.png');
            var anyLabel = (window.I18N && I18N.lang !== 'zh') ? 'Any' : '不限';
            btn.title = (val && val !== 'Unknown') ? skillName(val) : anyLabel;
          });
          writeAt++;
          if (writeAt > 3) {
            var bar = document.querySelector('.inline-skillbar');
            if (bar) bar.remove();
          }
        });
      });
    });

    /* 切页面回来时还原上次的筛选结果 */
    if (filterState.lastHtml) {
      var outEl = $('#flOut');
      if (outEl) {
        outEl.innerHTML = filterState.lastHtml;
        restoreFilterHandlers();
      }
    }

    $$('#csFilter .drinkchip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        clearResults();
        var v = chip.dataset.drink;
        var i = filterState.drinks.indexOf(v);
        if (i >= 0) { filterState.drinks.splice(i, 1); chip.classList.remove('on'); }
        else { filterState.drinks.push(v); chip.classList.add('on'); }
      });
    });

    $('#flReset').addEventListener('click', function () {
      filterState = newFilterState(quick);
      filters[quick ? 'quick' : 'target'] = filterState;
      renderFilter();
    });

    $$('#flSlots .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        clearResults();
        var v = chip.dataset.flslot;
        var i = filterState.slots.indexOf(v);
        if (i >= 0) filterState.slots.splice(i, 1);
        else filterState.slots.push(v);
        chip.classList.toggle('on');
      });
    });
    var fc = $('#flChunks');
    if (fc) fc.addEventListener('change', function () { filterState.allowChunks = fc.checked; $('#flChunkSlot').hidden=!fc.checked; clearResults(); });
    $('#flChunkSlot').onchange=e=>{filterState.anySlot=e.target.value==='all'; clearResults();};
    var ex = $('#flExDone');
    if (ex) ex.addEventListener('change', function () { filterState.excludeDone = ex.checked; });
    var exTodo = $('#flExTodo');
    if (exTodo) exTodo.addEventListener('change', function () { filterState.excludeTodo = exTodo.checked; });
    var fixedSw = $('#flFixed');
    if (fixedSw) fixedSw.addEventListener('change', function () { filterState.fixedOrder = fixedSw.checked; });
    $$('#csFilter input[type=checkbox]').forEach(function (input) {
      input.addEventListener('change', clearResults);
    });
    $('#flGo').addEventListener('click', function () {
      clearResults();
      runFilter();
    });
    try {
      if (new URLSearchParams(location.search).get('sim') === 'runfilter') {
        setTimeout(function () {
          filterState.subs = ['MainInk_Save', 'MainInk_Save', null];
          runFilter();
          setTimeout(function () {
            var n = document.querySelector('.fl-name');
            if (n) n.click();
          }, 400);
        }, 500);
      }
    } catch (e) {}
  }

  function isTodoGear(g) {
    if (typeof GEARS === 'undefined' || !Array.isArray(GEARS)) return false;
    var cn = storedSlot[g.slot];
    return GEARS.some(function (x) { return x.name === g.name && x.slot === cn; });
  }

  function isDoneGear(g) {
    if (typeof DONE === 'undefined' || !Array.isArray(DONE)) return false;
    var cn = storedSlot[g.slot];
    return DONE.some(function (d) { return d.name === g.name && d.slot === cn; });
  }

  function subSlotBadge(g) {
    // 旧存档直接按装备原有槽数计算，问号和空位也各占一个槽。
    const count = g.subSlots ?? g.subs?.length;
    if (!Number.isInteger(count) || count < 0 || count >= 3) return '';
    const label = english() ? 'Only ' + count + (count === 1 ? ' sub slot' : ' sub slots') : '仅' + count + '个小技能槽';
    return '<span class="calc-rate fl-slots">' + label + '</span>';
  }

  function comboStepsTip(r,alt,id) {
    let seed=alt.seedAfter, position=alt.advance;
    const start=alt.advance
      ? lang('先推进 '+alt.advance+' 步','Advance '+alt.advance+' steps')
      : lang('从当前种子开始','Start at current seed');
    const steps=alt.steps.map((s,i)=>{
      const roll=nextRoll(seed,r.gear.brand,s.drink);
      seed=roll.seed;
      position+=roll.steps;
      const action=s.drink ? skillIcon(s.drink,19)+esc(drinkLabel(s.drink))+lang('饮料',' drink')
        : lang('不喝饮料','No drink');
      return '<li><span>'+(i+1)+'</span><span>'+action+'</span><span>→</span><span>'+
        skillIcon(roll.skill,19)+esc(drinkLabel(roll.skill))+'</span><b>'+seedPosition(position)+'</b></li>';
    }).join('');
    return '<div id="'+id+'" class="fl-alt-tip" role="tooltip" hidden>'+
      '<strong>'+esc(skillFullName(alt.skill))+' × '+alt.n+'</strong>'+
      '<div>'+lang('代价 '+alt.cost+'（原目标 '+r.cost+'）','Cost '+alt.cost+' (target '+r.cost+')')+'</div>'+
      '<p>'+start+' · <span class="mono">0x'+alt.seedAfter.toString(16).padStart(8,'0')+'</span></p>'+
      '<ol>'+steps+'</ol><small>'+lang('从空槽开始，右侧为相对当前种子的位置。','Start with empty slots. Offsets are relative to the current seed.')+'</small></div>';
  }

  function betterComboBadge(r,i) {
    if (r.mainOnly || !(r.cost > 2)) return '';
    const rolls = new Map();
    // 三同也满足两同，优先保留完整的三同提示。
    const alt = otherPlan(r.gear,r.targetSubs,3,rolls,r)
      || otherPlan(r.gear,r.targetSubs,2,rolls,r);
    if (!alt) return '';
    const label = lang('更优技能组合','Cheaper build');
    const id='fl-alt-tip-'+i;
    return '<div class="fl-better" tabindex="0" role="group" aria-label="'+label+'" aria-describedby="'+id+'">'+
      label+lang('：',': ')+comboHtml(r.gear.main,Array(alt.n).fill(alt.skill))+
      (alt.drinks ? '<span class="fl-needs-drink">'+lang('需饮料','Drink')+'</span>' : '')+
      comboStepsTip(r,alt,id)+'</div>';
  }

  function runFilter() {
    var db = window.GEAR_DATA ? window.GEAR_DATA.load() : null;
    var all = db ? window.GEAR_DATA.list(db).filter(function (g) { return g.seed != null && g.brand; }) : [];
    var quick = filterState.quick;
    if (!all.length) {
      $('#flOut').innerHTML = '<div class="hint">装备库里还没有带种子的装备。</div>';
      return;
    }
    /* 问号表示「不限」，不能被当成真实的 Unknown 技能去匹配 */
    var subs = filterState.subs.filter(function (x) { return x && x !== 'Unknown'; });
    if (filterState.main === 'Unknown') filterState.main = null;
    if (!quick && !filterState.main && !subs.length) {
      $('#flOut').innerHTML = '<div class="hint">至少指定一个主技能或小技能。</div>';
      return;
    }
    var n = Math.min(100, Math.max(1, Math.floor(+$('#flCount').value || 10)));
    filterState.count = n;
    $('#flCount').value = n;
    if (filterState.excludeTodo) {
      all = all.filter(function (g) { return !isTodoGear(g); });
    }
    if (filterState.excludeDone && typeof DONE !== 'undefined' && Array.isArray(DONE)) {
      all = all.filter(function (g) { return !isDoneGear(g); });
    }
    if (filterState.slots.length) {
      all = all.filter(function (g) { return filterState.slots.indexOf(g.slot) >= 0; });
    }
    // 主技能限制
    var candidates = filterState.main
      ? all.filter(function (g) { return g.main === filterState.main; })
      : all.slice();

    var totalMatched = candidates.length;
    if (filterState.main && !totalMatched) {
      $('#flOut').innerHTML = '<div class="hint">装备库里没有主技能是「' + esc(skillName(filterState.main)) + '」的装备。</div>';
      return;
    }

    var best = [];
    if (quick || subs.length) {
      var skills = G.wheel.filter(id=>filterState.skills.has(id));
      if(quick && !skills.length){
        $('#flOut').textContent = lang('请至少选择一种小技能。','Select at least one sub ability.');
        return;
      }
      var targets = quick ? quickTargets(skills,filterState.circles) : [{target:subs}];
      candidates.forEach(function (g) {
        var rec = fastestRoute(g, targets);
        if (rec) best.push(rec);
      });
      if(best.length && !best[0].mainOnly) best.sort(compareRoutes);
    } else {
      best = candidates.map(function (g) { return { gear: g, advance: 0, mainOnly: true }; });
    }

    if (!best.length) {
      $('#flOut').innerHTML = '<div class="hint">没有找到符合条件的装备。</div>';
      return;
    }
    var shown = best.slice(0, n);
    filterState.lastShown = shown;
    function gearImg(g) {
      var slotCn2 = storedSlot[g.slot];
      var file = null;
      if (typeof GEAR_INDEX !== 'undefined') {
        for (var i = 0; i < GEAR_INDEX.length; i++) {
          if (GEAR_INDEX[i].slot === slotCn2 && GEAR_INDEX[i].name === g.name) { file = GEAR_INDEX[i].file; break; }
        }
      }
      return file ? '<img class="fl-gearimg" src="' + img(file) + '">'
        : '<span class="fl-gearimg ph">?</span>';
    }
    var __flHtml = ('<div class="calc-note">' +
        ((window.I18N && I18N.lang !== 'zh')
          ? (totalMatched + ' candidates · ' + best.length + ' matches · top ' + shown.length + ' (click a name for steps)')
          : ('候选装备 ' + totalMatched + ' 件，符合要求 ' + best.length + ' 件，显示前 ' + shown.length + ' 件（点击装备名展开步骤）')) + '</div>' +
      '<table class="calc-table fl-table"><colgroup>' +
      '<col><col><col class="fl-count-col"><col class="fl-brand-col"><col>' +
      '<col class="fl-advance-col"><col class="fl-ticket-col"><col class="fl-count-col"><col>' +
      '</colgroup><thead><tr><th>装备</th><th>目标技能</th><th>代价</th><th>品牌</th><th>当前种子</th><th>需更新</th><th title="饮料生效时的技能抽取次数">饮料抽取</th><th>碎片</th><th>操作</th></tr></thead><tbody>' +
      shown.map(function (r, i) {
        var lines = [];
        if (!r.mainOnly) {
          var baseSeed3 = r.seedAfter;
          var n0 = 1;
          if (r.advance > 0) {
            lines.push(n0 + '. 更新 ' + r.advance + ' 次种子，从 <span class="mono">0x' +
              (baseSeed3 >>> 0).toString(16) + '</span> 开始（确保此时没有附加技能）');
          } else {
            lines.push(n0 + '. 从当前种子 <span class="mono">0x' +
              (r.gear.seed >>> 0).toString(16) + '</span> 直接开始（确保此时没有附加技能）');
          }
          n0++;
          r.steps.forEach(function (st) {
            var text;
            if (st.t === 'chunk' || st.t === 'chunk_replace') {
              text = st.replace
                ? ('使用' + skillIcon(st.skill, 18) + '碎片替换' + skillIcon(st.replace, 18) + '技能')
                : ('使用' + skillIcon(st.skill, 18) + '碎片 获得' + skillIcon(st.skill, 18) + '技能');
            } else if (st.drink) {
              text = '使用' + skillIcon(st.drink, 18) + '饮料券 获得' + skillIcon(st.skill, 18) + '技能';
            } else {
              text = '不使用饮料券 获得' + skillIcon(st.skill, 18) + '技能';
            }
            lines.push(n0 + '. ' + text);
            n0++;
          });
        } else {
          lines.push((window.I18N && I18N.lang !== 'zh')
            ? '1. Main ability matched, no sub abilities planned'
            : '1. 主技能匹配，暂无小技能规划');
        }
        if(r.reference && filterState.circles.some(v=>v!==2)){
          lines.unshift(lang('参照技能','Reference')+' · '+skillIcon(r.reference,18)+esc(skillFullName(r.reference)));
        }
        var rows = lines.map(function (t) { return '<div class="calc-note">' + t + '</div>'; }).join('');
        return '<tr class="fl-row" data-fi="' + i + '">' +
          '<td><div class="fl-name">' + gearImg(r.gear) + '<span class="fl-item-name">' + esc(gearDisplayName(r.gear.name)) + '</span>' +
          '<span class="calc-ap">' + esc(slotCn(r.gear.slot)) + '</span>' +
          '<span class="fl-badges">' + subSlotBadge(r.gear) +
          (isDoneGear(r.gear) ? '<span class="calc-rate">已完成装备</span>' : '') +
          (isTodoGear(r.gear) ? '<span class="calc-rate">待完成装备</span>' : '') + '</span>' +
          betterComboBadge(r,i) + '</div></td>' +
          '<td>' + comboHtml(r.gear.main, r.targetSubs) + '</td>' +
          '<td class="num fl-cost">' + (r.mainOnly ? '—' : r.cost) + '</td>' +
          '<td><span class="fl-brand">' +
            (r.gear.brand ? '<img src="' + assetUrl('brand', r.gear.brand + '.png') + '">' : '') +
            esc(brandDisplayName(r.gear.brand, (G.brands[r.gear.brand] || {}).name || '')) + '</span></td>' +
          '<td class="num mono">0x' + r.gear.seed.toString(16) + '</td>' +
          '<td class="num">' + (r.mainOnly ? '—' : r.advance) + '</td>' +
          '<td><span class="fl-drink">' + (function () {
            var dc = r.drinkCount || {};
            var keys = Object.keys(dc);
            if (!keys.length) return '<span class="hint">—</span>';
            return keys.map(function (k) {
              return '<span class="fl-dk">' + skillIcon(k, 16) + '×' + dc[k] + '</span>';
            }).join('');
          })() + '</span></td>' +
          '<td class="num">' + (r.fragments ? r.fragments : '—') + '</td>' +
          '<td><button class="ghost" data-use2="' + i + '">带入预测</button></td></tr>' +
          '<tr class="fl-detail" data-fd="' + i + '" style="display:none"><td colspan="9">' + rows +
          '<div style="margin-top:8px"><button class="primary" data-addtodo="' + i + '">编辑并加入待完成</button></div></td></tr>';
      }).join('') + '</tbody></table>');
    $('#flOut').innerHTML = __flHtml;
    filterState.lastHtml = __flHtml;

    try {
      if (new URLSearchParams(location.search).get('sim') === 'fl') {
        setTimeout(function () {
          var name = document.querySelector('.fl-name');
          if (name) name.click();
        }, 300);
      }
    } catch (e) {}
    restoreFilterHandlers();
  }

  function renderSeed() {
    var root = $('#calcSeedBody');
    if (!root) return;
    var choices = gearChoices();
    var opts = choices.map(function (c) {
      var dn = (window.I18N && I18N.lang !== 'zh') ? I18N.nGear(c.label) : c.label;
      return '<option value="' + esc(c.key) + '">' + esc(dn) + '（' + esc(slotCn(c.slot)) + '）</option>';
    }).join('');

    root.innerHTML =
      '<div class="tabs" id="csModes" style="margin-bottom:12px">' +
      '<div class="tab' + (seedMode === 'predict' ? ' on' : '') + '" data-smode="predict">装备种子预测</div>' +
      '<div class="tab' + (seedMode === 'filter' ? ' on' : '') + '" data-smode="filter">最优装备筛选</div>' +
      '<div class="tab" data-smode="recover">装备种子找回</div>' +
      '</div>' +
      '<div id="csPredict">' +
      '<div class="bar col">' +
      '<div class="frow" id="csRow1">' +
      '<div class="grp grow"><label>装备</label>' +
      '<span id="csGearImg" class="cs-gearimg"></span>' +
      '<div class="gsearch"><input type="text" id="csGearSearch" placeholder="搜索装备名…" style="width:220px">' +
      '<div class="gsearch-list" id="csGearList"></div></div>' +
      '<span id="csGearSkills" class="cs-cirs"></span>' +
      '<select id="csGear" style="display:none">' + opts + '</select></div>' +
      '<div class="grp"><label>当前种子</label>' +
      '<input type="text" id="csSeed" class="mono" placeholder="0x00000000" style="width:150px"></div>' +
      '</div>' +
      '<div class="frow"><div class="grp grow"><label>饮料券</label><div class="drinkrow" id="csDrinks"></div></div></div>' +
      '<div class="frow" id="csOptions">' +
      '<div class="seg" id="csDirection"><button data-direction="forward">正向</button><button data-direction="reverse">反向</button></div>' +
      '<div class="grp" id="csStartWrap"><label>起始槽位</label><input type="number" id="csStart" value="0" min="0" max="10000" style="width:80px"></div>' +
      '<div class="grp" id="csSlotsWrap"><label>技能槽数量</label><input type="number" id="csSlots" value="10" min="1" max="20" style="width:70px"></div>' +
      '<button class="primary" id="csGo">刷新</button>' +
      '<span class="hint" id="csHint"></span>' +
      '</div>' +
      '<div class="tabs" id="csTabs" style="margin:4px 0 0">' +
      '<div class="tab' + (seedTab === 'list' ? ' on' : '') + '" data-stab="list">显示所有结果</div>' +
      '<div class="tab' + (seedTab === 'timeline' ? ' on' : '') + '" data-stab="timeline">时间线</div>' +
      '<div class="tab' + (seedTab === 'plan' ? ' on' : '') + '" data-stab="plan">获取特定技能</div>' +
      '<button type="button" class="ghost" id="csSeedHistory" aria-haspopup="dialog" aria-controls="seedHistory">'+
        lang('装备种子历史','Gear seed history')+'</button>' +
      '</div>' +
      '</div>' +
      '<div id="csOut" class="calc-out"></div>' +
      '</div>' +
      '<div id="csFilter" style="display:none"></div><div id="csRecover" hidden></div>';

    renderFilter();
    (function(){
      var hide = (seedTab === 'plan');
      var sw = $('#csStartWrap'), sl = $('#csSlotsWrap');
      if (sw) sw.style.display = hide ? 'none' : '';
      if (sl) sl.style.display = hide ? 'none' : '';
      var gb = $('#csGo');
      if (gb) gb.style.display = hide ? 'none' : '';
    })();
    $('#csSeedHistory').onclick = () => SEED_SYNC.openHistory($('#csGear').value);
    $('#csGo').addEventListener('click', function () { refreshSeedView(); });
    $('#csSeed').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { saveSeedUi(); refreshSeedView(); }
    });
    $('#csSeed').addEventListener('input', function () {
      saveSeedUi();
      if (seedTab === 'plan') refreshSeedView();
    });
    $$('#csDirection button').forEach(b=>b.onclick=()=>{
      setSeedDirection(b.dataset.direction==='reverse');
      saveSeedUi();
      refreshSeedView();
    });
    for (const input of [$('#csStart'),$('#csSlots')]) input.onchange = ()=>{
      input.value = Math.max(+input.min,Math.min(+input.max,Math.floor(+input.value)));
      saveSeedUi();
      refreshSeedView();
    };
    $('#csGear').addEventListener('change', function () {
      selectSeedGear(choices.find(c=>c.key===this.value));
      saveSeedUi();
      refreshSeedView();
    });
    renderDrinkChips();
    if ($('#csGearSearch')) $('#csGearSearch').placeholder = '请输入装备名';
    (function initGearSearch() {
      var inp = $('#csGearSearch'), list = $('#csGearList'), sel = $('#csGear');
      if (!inp || !list || !sel) return;
      inp.value = '';
      function close() { list.style.display = 'none'; }
      function dispName(c) { return gearDisplayName(c.label); }
      function fill(q, show) {
        var hits = choices.filter(function (c) {
          if (!q) return true;
          return c.label.indexOf(q) >= 0 || slotCn(c.slot).indexOf(q) >= 0 || dispName(c).toLowerCase().indexOf(q.toLowerCase()) >= 0;
        }).slice(0, 200);
        list.innerHTML = hits.map(function (c) {
          var f = gearFileOf(c.slot, c.label);
          return '<div class="gsearch-item" data-key="' + esc(c.key) + '">' +
            (f ? '<img class="gs-ico" src="' + img(f) + '">'
               : '<span class="gs-ico ph">?</span>') +
            '<span class="gs-name">' + esc(dispName(c)) + '</span>' +
            '<span class="hint">' + esc(slotCn(c.slot)) + '</span></div>';
        }).join('') || '<div class="hint" style="padding:6px 10px">没有匹配</div>';
        list.querySelectorAll('.gsearch-item').forEach(function (it) {
          it.addEventListener('click', function () {
            var c = choices.filter(function (x) { return x.key === it.dataset.key; })[0];
            if (c) pick(c);
          });
        });
        list.style.display = show ? 'block' : 'none';
      }
      fill('', false);
      function pick(c) {
        close();
        sel.value = c.key;
        sel.dispatchEvent(new Event('change'));
      }
      inp.addEventListener('input', function () { fill(inp.value.trim(), true); });
      inp.addEventListener('focus', function () { fill('', true); });
      try {
        if (new URLSearchParams(location.search).get('sim') === 'gsearch') {
          setTimeout(function () { inp.focus(); }, 300);
        }
      } catch (e) {}
      document.addEventListener('click', function (e) {
        if (!e.target.closest || !e.target.closest('.gsearch')) close();
      });
    })();
    // 装备和种子一起恢复，避免拿列表第一件的种子预测另一件装备。
    var ui = loadSeedUi();
    setSeedDirection(!!ui?.reverse);
    var selected = ui && choices.find(function (c) { return c.key === ui.gearKey; });
    selectSeedGear(selected || choices[0], selected ? ui.seed : undefined);
    if (selected) {
      $('#csStart').value = ui.start || 0;
      $('#csSlots').value = ui.slots || 10;
      if (['list', 'timeline', 'plan'].includes(ui.tab)) seedTab = ui.tab;
    }

    $$('#csTabs .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        if (seedTab === t.dataset.stab) {
          seedTab = null;
          $$('#csTabs .tab').forEach(function (x) { x.classList.remove('on'); });
          $('#csOut').innerHTML = '<div class="hint">已收起，点上面的标签重新显示。</div>';
          return;
        }
        switchSeedTab(t.dataset.stab, true);
      });
    });
    $$('#csModes .tab').forEach(function (t) {
      t.addEventListener('click', function () { switchSeedMode(t.dataset.smode); });
    });
    var qtab = null, qmode = null;
    try {
      var q = new URLSearchParams(location.search);
      qtab = q.get('tab'); qmode = q.get('mode');
    } catch (e) {}
    if (qmode === 'filter' && seedMode !== 'filter') seedMode = 'filter';
    switchSeedMode(seedMode);
    switchSeedTab(qtab === 'timeline' || qtab === 'plan' ? qtab : (seedTab || 'list'), !!qtab || !selected);
  }

  function currentSeedState() {
    var choice = null, choices = gearChoices();
    for (var i = 0; i < choices.length; i++) {
      if (choices[i].key === $('#csGear').value) { choice = choices[i]; break; }
    }
    return {
      seed: parseSeed($('#csSeed').value),
      brandId: choice ? choice.brand : null,
      gearKey: choice ? choice.key : null,
      gearLabel: choice ? choice.label : '',
      drink: activeSeedDrinks()[0] || null,
      drinks: activeSeedDrinks().slice(),
      reverse: seedReverse,
      start: Math.max(0, Math.min(10000, Math.floor(+$('#csStart').value)||0)),
      slots: Math.max(1, Math.min(20, Math.floor(+$('#csSlots').value)||10))
    };
  }

  function parseSeed(v) {
    v = String(v || '').trim();
    if (!v) return null;
    var n = /^0x/i.test(v) ? parseInt(v, 16) : parseInt(v, 10);
    return isNaN(n) ? null : (n >>> 0);
  }

  function updateSeed() {
    var st = currentSeedState();
    if (st.seed == null) {
      $('#csOut').innerHTML = '<div class="hint">先填当前种子。种子可以手动输入，或在装备库里给这件装备填一次。</div>';
      return;
    }
    if (!st.brandId) {
      $('#csOut').innerHTML = '<div class="hint">这件装备在数据里没有品牌信息。</div>';
      return;
    }
    var brand = G.brands[st.brandId];
    var drinks = activeSeedDrinks();
    if (!drinks.length) drinks = [null];
    var multi = drinks.length > 1;

    const seeds = seedWindow(st);
    const start = st.reverse ? -st.start : st.start;
    const rows = [{position:start, seed:seeds[0], anchor:true}];
    drinks.forEach(function (d) {
      if (st.reverse) {
        // 不能由当前种子唯一还原饮料路径。每个候选起点独立向前试抽一次。
        for (let i=1; i<seeds.length; i++) {
          rows.push({drink:d, seed:seeds[i], position:start-i, r:nextRoll(seeds[i],st.brandId,d)});
        }
        return;
      }
      var seq = rollSequence(seeds[0], st.brandId, d, st.slots);
      seq.forEach(function (r) { rows.push({drink:d, seed:r.seed, position:start+r.offset, r:r}); });
    });

    const action = st.reverse ? lang('回退装备种子','Roll back gear seed') : lang('保存装备种子','Save gear seed');
    var body = rows.map(function (x) {
      const saveHex = '0x' + x.seed.toString(16);
      const ability = x.anchor
        ? (x.position === 0 ? lang('当前种子','Current seed') : lang('起始种子','Starting seed'))
        : skillIcon(x.r.skill, 24) + ' ' + esc(skillFullName(x.r.skill)) +
          (x.r.viaDrink ? ' <span class="calc-rate">饮料命中</span>' : '');
      return '<tr data-position="'+x.position+'"'+(x.anchor?' class="seed-anchor"':'')+'>' +
        (multi ? '<td>' + (x.drink ? skillIcon(x.drink, 18) + ' ' + esc(skillName(x.drink)) : '—') + '</td>' : '') +
        '<td class="num">' + seedPosition(x.position) + '</td>' +
        '<td>' + ability + '</td>' +
        '<td class="num mono">' + saveHex + '</td>' +
        '<td>' + (x.position === 0 ? '—' : '<button class="ghost" data-saveseed="' + saveHex +
          '" title="'+action+' · '+saveHex+'">' + action+'</button>') + '</td></tr>';
    }).join('');

    $('#csOut').innerHTML =
      '<div class="calc-note">' + (window.I18N && I18N.lang !== 'zh' ? 'Brand: ' : '品牌：') +
      '<b>' + esc(brand ? brandDisplayName(st.brandId, brand.name) : st.brandId) + '</b>' +
      '（' + esc(st.brandId) + '）· ' + (window.I18N && I18N.lang !== 'zh' ? 'usual: ' : '偏好：') +
      esc(skillName(brand && brand.usual)) + '（10）/ ' +
      esc(skillName(brand && brand.unusual)) + '（1）· ' +
      (window.I18N && I18N.lang !== 'zh' ? ('Drink Ticket: ' + (activeSeedDrinks().length || 'None'))
        : ('饮料券 ' + (activeSeedDrinks().length ? activeSeedDrinks().length + ' 张' : '无'))) + '</div>' +
      '<div class="seed-results"><table class="calc-table"><colgroup>' +
      (multi ? '<col style="width:16%">' : '') +
      '<col style="width:12%"><col><col style="width:19%"><col style="width:21%"></colgroup><thead><tr>' +
      (multi ? '<th>饮料券</th>' : '') +
      '<th>技能槽</th><th>装备能力</th><th>'+(st.reverse ? lang('反推种子','Prior seed') : '新种子')+
      '</th><th>操作</th></tr></thead><tbody>' +
      (body || '<tr><td colspan="'+(multi?5:4)+'" class="hint">没有结果</td></tr>') + '</tbody></table></div>' +
      '<div class="calc-note">' + lang('0 为当前种子。编号表示相对位置，不喝饮料或饮料命中推进 1 步，饮料未命中推进 2 步。',
        '0 is the current seed. No drink or a drink hit advances 1 step. A miss advances 2 steps.') +
      (multi ? '当前勾选多张饮料券，表格按「每种饮料各跑一遍」列出；取消到只剩一张可以得到单一序列。' : '') + '</div>';
    if (st.reverse) {
      $('#csOut .calc-note').textContent = lang('回退会将该行的「反推种子」写入装备库。装备能力是从该种子模拟的下一抽，无法确认当时是否喝了饮料。',
        'Roll back saves the prior seed in this row. The ability is a simulated next roll. Past drink use is unknown.');
    }

    $$('#csOut button[data-saveseed]').forEach(function (b) {
      b.addEventListener('click', function () {
        const db = window.GEAR_DATA?.load();
        const g = db?.gear[st.gearKey];
        if (!g) {
          $('#csHint').textContent = lang('装备库中没有这件装备，未保存','Gear not in library. Seed not saved.');
          return;
        }
        g.seed = parseInt(b.dataset.saveseed, 16) >>> 0;
        try {
          SEED_SYNC.saveExternal(db, st.reverse ? 'rewind' : 'predict');
        } catch (err) {
          $('#csHint').textContent = lang('保存失败，请检查本地存储空间','Save failed. Check browser storage.');
          return;
        }
        $('#csHint').textContent = (st.reverse ? lang('已回退至 ','Rolled back to ') : lang('已保存到装备库 ','Saved to library ')) + b.dataset.saveseed;
        $('#csSeed').value = b.dataset.saveseed;
        $('#csStart').value = 0;
        saveSeedUi();
        updateSeed();
      });
    });
  }

  /* ================= 视图挂载 ================= */
  var RENDERERS = {
    'calc-seed': renderSeed,
    'calc-build': renderBuild,
    'calc-object': renderObject
  };
  function renderView(view) {
    var fn = RENDERERS[view];
    if (fn) fn();
  }
  window.CALC = {
    views: VIEWS,
    register: function (view, fn) {
      RENDERERS[view] = fn;
      if (VIEWS.indexOf(view) < 0) VIEWS.push(view);
    },
    render: renderView,
    seedsChanged: seedsChanged,
    wselHtml,bindWsel,weaponClasses,skillFullName,
    filterPopularGear(main,subs) {
      if (main && !G.skills[main] || subs.length>3 || subs.some(s=>!G.wheel.includes(s))) return;
      filterState=filters.target=newFilterState(false);
      filterState.main=main;
      subs.forEach((s,i)=>filterState.subs[i]=s);
      seedMode='filter';
      $('.nav[data-view="calc-seed"]').click();
      runFilter();
      window.scrollTo(0,0);
    },
    usePopularBuild(rows,slot,weaponId) {
      if (builds[slot].some(row=>row.some(Boolean)) &&
          !confirm(lang('替换配装 '+(slot==='a'?1:2)+' 的现有技能？','Replace the abilities of build '+(slot==='a'?1:2)+'?'))) return;
      buildTab=slot;
      if(weaponId!=null)localStorage.setItem(WEAPON_KEY,weaponId);
      applyBuild(rows);
      $('.nav[data-view="calc-build"]').click();
      window.scrollTo(0,0);
    },
    addRoutes, applyBuild, gearImageFile:gearFileOf, compareRoutes, mainWeaponIcon, subWeaponIcon, specialWeaponIcon, weaponDisplayName, subDisplayName, specialDisplayName,
    searchRoute: searchRoute,
    nextRoll: nextRoll,
    rollSequence: rollSequence,
    advance: advance,
    previousSeed: previousSeed,
    seedWindow: seedWindow,
    seedPosition: seedPosition,
    skillName: skillName,
    skillIcon: skillIcon,
    typeIcon: typeIcon,
    pickSkill: skillPickDialog,
    showAddTodo: showAddTodoDialog,
    G: G
  };

  document.addEventListener('click', function (e) {
    var nav = e.target.closest ? e.target.closest('.nav') : null;
    if (nav && VIEWS.indexOf(nav.dataset.view) >= 0) renderView(nav.dataset.view);
  });

  // 支持用 #calc-seed 这类 hash 直接打开对应页
  function activateFromHash() {
    var h = String(location.hash || '').replace('#', '');
    if (VIEWS.indexOf(h) < 0) return;
    $$('.nav').forEach(function (x) { x.classList.toggle('active', x.dataset.view === h); });
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + h); });
    renderView(h);
  }
  try {
    if (new URLSearchParams(location.search).get('sim') === 'addtodo') {
      setTimeout(function () {
        var db = window.GEAR_DATA && window.GEAR_DATA.load();
        var g = db && window.GEAR_DATA.list(db)[0];
        if (g) showAddTodoDialog({ gear: g, advance: 0, drink: 'MainInk_Save', mainOnly: false, targetSubs: ['HumanMove_Up', 'SquidMove_Up'] });
      }, 500);
    }
  } catch (e) {}
  window.addEventListener('hashchange', activateFromHash);
  // 延迟到所有模块注册完再按 hash 激活
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(activateFromHash, 0); });
  else setTimeout(activateFromHash, 0);
})();

