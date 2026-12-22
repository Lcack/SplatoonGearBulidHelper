"""Collect public Sendou builds for the local offline analyzer. No account or cookies needed."""
from pathlib import Path
from bisect import bisect_left
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import collections, json, time, requests, threading, sys, re

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://sendou.ink/builds/'
CODES = 'ISM ISS IRU RSU SSU SCU SS SPU QR QSJ BRU RES SRU IA OG LDE T CB NS H TI RP SJ OS DR'.split()
ALIASES = {45:40,47:40,46:41,48:41,205:200,1015:1010,1115:1110,2015:2010,3005:3000,4015:4010,5015:5010,6005:6000,7015:7010,8005:8000}
MODES = ['SZ','TC','RM','CB','TW']
DAY = datetime.now(timezone.utc).date().isoformat()
CACHE = ROOT / 'screenshots' / ('sendou-all-'+DAY)
CACHE.mkdir(exist_ok=True, parents=True)
local=threading.local()
lock=threading.Lock()
after=0

def fetch(slug, page, verify=False):
    global after
    if not hasattr(local,'session'):
        local.session=requests.Session()
    # The plain list header uses cached counts. A non-restrictive AP filter
    # requests the live count, including all legal builds (3*10 + 9*3 = 57).
    params={'abilities':'ISM-max57'} if verify else {}
    if page>1: params['page']=page
    for attempt in range(4):
        with lock:
            time.sleep(max(0,after-time.monotonic()))
            after=time.monotonic()+0.25
        try:
            r=local.session.get(BASE+slug+'.data',params=params,timeout=24)
            if r.status_code==429:
                with lock: after=time.monotonic()+max(60,int(r.headers.get('Retry-After','60')))
            r.raise_for_status()
            raw=r.json()
            return raw['features/builds/routes/builds.$slug']['data']
        except (requests.RequestException,KeyError,ValueError) as e:
            if attempt==3 or (isinstance(e,requests.HTTPError) and r.status_code in (403,404)):raise
            time.sleep(2**attempt)

def extract_flags(builds,weapon):
    flags=[]
    for b in builds:
        if b['isPrivate']:continue
        tier=b['plusTier'] or 0
        top=any(w['isTop500'] for w in b['weapons']
                if ALIASES.get(w['weaponSplId'],w['weaponSplId'])==weapon)
        if top or tier:flags.append([b['id'],int(top),tier])
    return flags

def read_page(weapon,slug,page,refresh=False):
    dest=CACHE/f'{weapon}-{page}.json'
    if not refresh and dest.exists(): return json.loads(dest.read_text('utf-8'))
    result=fetch(slug,page,refresh)
    if result['weaponId']!=weapon or result['currentPage']!=page:raise ValueError('Unexpected page')
    rows=[]
    for b in result['builds']:
        if b['isPrivate']:continue
        # Keep no author, title, text, links or account identifiers. Build ID only for local deduplication.
        rows.append([b['id'],b['updatedAt'],b['abilities'],b['modes'] or [],
                     sorted({ALIASES.get(w['weaponSplId'],w['weaponSplId']) for w in b['weapons']})])
    item=[result['filteredBuildsCount'] if refresh else result['buildsCount'],result['pagesCount'],rows,
          extract_flags(result['builds'],weapon)]
    dest.write_text(json.dumps(item),'utf8')
    return item

def download(pair):
    weapon,slug=pair
    first=read_page(weapon,slug,1)
    total,pages,rows=first[:3]
    ids={b[0] for b in rows}
    for p in range(2,pages+1):
        ids.update(b[0] for b in read_page(weapon,slug,p)[2])
    if len(ids)==total:return total
    check=fetch(slug,1,True)
    expected=check['filteredBuildsCount']
    if check['weaponId']!=weapon or expected is None:
        raise ValueError(f'Cannot verify public count for {weapon}')
    if expected==len(ids) and pages==check['pagesCount']:
        first[0]=expected
        (CACHE/f'{weapon}-1.json').write_text(json.dumps(first),'utf8')
        return expected
    # A change in the ranked list during pagination can shift later pages.
    total,pages=read_page(weapon,slug,1,True)[:2]
    for p in range(2,pages+1):read_page(weapon,slug,p,True)
    return total

def slugs():
    src=Path(sys.argv[1] if len(sys.argv)>1 else 'E:/Splatoon/sendou.ink-main')
    names=json.loads((src/'locales/en/weapons.json').read_text('utf8'))
    game=json.loads((ROOT/'data/game_data.js').read_text('utf8').split('const GAME_DATA = ')[1].split(';\n')[0])
    return {w['id']:re.sub(r'[^a-z0-9 -]','',names['MAIN_'+str(w['id'])].lower()).replace(' ','-')
            for w in game['weapons'] if w['id'] not in ALIASES}

def load_flags(pair):
    """Sendou lists owners by Plus tier, then per-kit Top 500, then unranked.
    Read through the first unranked-only page, keeping no player identifiers.
    """
    wid,slug=pair
    dest=CACHE/'flags'/f'{wid}.json'
    if dest.exists():return json.loads(dest.read_text('utf8'))
    dest.parent.mkdir(exist_ok=True)
    flags=[]
    page=1
    while True:
        result=fetch(slug,page)
        if result['weaponId']!=wid or result['currentPage']!=page:raise ValueError((wid,page))
        before=len(flags)
        flags.extend(extract_flags(result['builds'],wid))
        if len(flags)==before or page>=result['pagesCount']:break
        page+=1
    dest.write_text(json.dumps(flags),'utf8')
    return flags


PATCHES = [('All','1970-01-01'),('2.0.0','2022-11-30'),('3.0.0','2023-02-28'),('4.0.0','2023-05-31'),
           ('5.0.0','2023-08-30'),('6.0.0','2023-11-29'),('7.0.0','2024-02-21'),('8.0.0','2024-05-30'),
           ('9.0.0','2024-08-29'),('10.0.0','2025-06-11'),('11.0.0','2026-01-28'),('11.0.1','2026-02-10'),('11.1.0','2026-03-18'),
           ('11.2.0','2026-06-10'),('11.3.0','2026-08-19'),('12.0.0','2026-11-18')]
PATCH_STARTS = [datetime.fromisoformat(d).replace(tzinfo=timezone.utc).timestamp() for _,d in PATCHES]

def package(weapons):
    builds={}
    missing=[]
    skipped=collections.Counter()
    top=collections.defaultdict(set)
    plus={}
    for wid in weapons:
        first=CACHE/f'{wid}-1.json'
        if not first.exists():
            missing.append(wid)
            continue
        total,pages=json.loads(first.read_text('utf8'))[:2]
        ids=set()
        flags=[]
        legacy=False
        for i in range(1,max(1,pages)+1):
            path=CACHE/f'{wid}-{i}.json'
            if not path.exists():
                missing.append(wid)
                continue
            page=json.loads(path.read_text('utf8'))
            if len(page)==4:flags.extend(page[3])
            else:legacy=True
            for b in page[2]:
                if wid not in b[4]:raise ValueError((wid,b[4]))
                ids.add(b[0])
                if b[0] not in builds or b[1]>builds[b[0]][1]:builds[b[0]]=b
        if len(ids)!=total:
            raise ValueError(f'Public list changed for weapon {wid}: expected {total}, got {len(ids)}. Refresh cached pages for this kit.')
        if legacy:flags=load_flags((wid,weapons[wid]))
        for bid,flag,tier in flags:
            if bid not in ids:raise ValueError(f'Outdated player group for weapon {wid}')
            if flag:top[bid].add(wid)
            if tier:plus[bid]=tier
    if missing:raise ValueError('Missing pages for '+str(set(missing)))
    rows=[]
    for key in sorted(builds):
        _,ts,parts,modes,weapon_ids=builds[key]
        if len(parts)!=3 or any(len(a)!=4 for a in parts):
            skipped['incomplete']+=1
            continue
        if parts[1][0]=='AD':
            skipped['doubler']+=1
            continue
        mains=[r[0] for r in parts]
        subs=[s for r in parts for s in r[1:]]
        if any(s not in CODES[:14] for s in subs) or any(s not in CODES for s in mains):
            skipped['unknown']+=1
            continue
        if any(s not in CODES[:14]+allowed for s,allowed in zip(mains,[CODES[14:18],CODES[18:22],CODES[22:]])):
            raise ValueError(mains)
        if not weapon_ids or not all(n in weapons for n in weapon_ids):raise ValueError(weapon_ids)
        # No personal metadata or build IDs in the public file. Only the patch interval is needed.
        patch=bisect_left(PATCH_STARTS,ts)-1
        mask=sum(1<<i for i,mode in enumerate(MODES) if mode in modes)
        abilities=''.join(chr(65+CODES.index(s)) for s in mains+subs)
        # One bit per listed kit, never transfer a Top 500 flag to other kits.
        top_mask=sum(1<<i for i,w in enumerate(weapon_ids) if w in top.get(key,()))
        row=[weapon_ids,patch,mask,abilities]
        if top_mask or key in plus:row.extend([top_mask,plus.get(key,0)])
        rows.append(row)
    snapshot=dict(asOf=DAY,patches=[p[0] for p in PATCHES],aliases=ALIASES,
                  slugs=weapons,excluded=sum(skipped.values()),rows=rows)
    print('Total',len(builds),'kept',len(rows),'excluded',skipped,'missing',len(set(missing)))
    (ROOT/'data/sendou-builds.js').write_text('// Public builds from https://sendou.ink/builds · scripts/import_sendou.py\nwindow.SENDOU_BUILDS='+
        json.dumps(snapshot,separators=(',',':'))+';\n',encoding='utf8')

if __name__=='__main__':
    weapons=slugs()
    print(DAY,len(weapons),flush=True)
    errors=[]
    with ThreadPoolExecutor(max_workers=5) as pool:
        jobs={pool.submit(download,w):w for w in weapons.items()}
        for i,job in enumerate(as_completed(jobs)):
            try:
                job.result()
                if i%10==0:print('finished',i+1,len(list(CACHE.glob('*.json'))),flush=True)
            except Exception as e:
                print(jobs[job],repr(e),flush=True)
                errors.append(jobs[job])
                if len(errors)>6:
                    for j in jobs:j.cancel()
                    break
    if errors:sys.exit(1)
    package(weapons)

