"""Render the five illustrated manuals from capture-guide.cjs screenshots, without network access."""
from pathlib import Path
import random,math,sys,re,json,zipfile
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageEnhance, ImageFilter, ImageChops
sys.stdout.reconfigure(encoding='utf-8')
proj=Path(__file__).resolve().parents[1]
src=proj/'screenshots/guide-work'
out=proj/'screenshots/小红书使用手册'
out.mkdir(exist_ok=True)
meta=json.loads((src/'shots.json').read_text('utf-8'))
game=Path('E:/Splatoon/splat3-main/images')
fonts=Path('E:/Splatoon/字体')
stickers=sorted((game/'zakka').glob('*Sticker*.png'))
W=1440
M=72
B=W-2*M
ink='#19172A'
body='#302E42'
violet='#582AD6'
pink='#FF2878'
lime='#E0FE25'
white='#FFFFFF'
L=Image.Resampling.LANCZOS
@lru_cache(None)
def font(sz,bold,latin):
    return ImageFont.truetype(str(fonts/('SPLATOON2.OTF' if latin else '华康新综艺体W%d-P.ttf'%(9 if bold else 7))),sz)
def runs(s,sz,b=True):
    for t in re.findall(r'[A-Za-z0-9./+]+|[^A-Za-z0-9./+]+',s):
        la=t[0].isascii() and t[0] not in ' ?!|（）'
        f=font(round(sz*(.91 if la else 1)),b,la)
        yield t,f,f.getlength(t)
def width(s,sz,b=True):return sum(w for t,f,w in runs(s,sz,b))
def label(d,x,y,s,sz,col=ink,b=True,center=False,maxw=None,sw=0,sc=None):
    if maxw:
        while width(s,sz,b)>maxw:sz-=1
    w=width(s,sz,b)
    if center:x-=w/2
    for t,f,l in runs(s,sz,b):
        bounds=f.getbbox(t)
        d.text((round(x),round(y-(bounds[1]+bounds[3])/2)),t,font=f,fill=col,stroke_width=sw,stroke_fill=sc or col)
        x+=l
    return x
def place(im,obj,x,y):
    im.paste(obj,(round(x-obj.width/2),round(y-obj.height/2)),obj)
def photo(p,w,r=0):
    obj=Image.open(p).convert('RGBA')
    obj=obj.crop(obj.getbbox())
    obj=obj.resize((w,round(w*obj.height/obj.width)),L)
    return obj.rotate(r,resample=Image.Resampling.BICUBIC,expand=True)
def splat(im,x,y,r,col,seed):
    rng=random.Random(seed)
    a=Image.new('RGBA',(r*4,r*4));d=ImageDraw.Draw(a)
    def dot(x,y,w):d.ellipse((x-w,y-w,x+w,y+w),fill=col)
    k=2*r
    dot(k,k,r*.87)
    for i in range(13):
        t=i*math.pi*2/13+rng.uniform(-.08,.08)
        length=r*rng.uniform(.85,1.32)
        over=rng.random()>.58
        sz=r*rng.uniform(.06,.15)
        dx=math.cos(t);dy=math.sin(t)
        for q in range(19):
            z=q/18
            dist=r*.65+(length-r*.65)*z
            dot(k+dx*dist,k+dy*dist,r*.33*(1-z)**2+sz*(.45+z**6*.6))
        if over:dot(k+dx*length*1.32,k+dy*length*1.32,sz*.64)
    place(im,a,x,y)
def tape(s,sz,fg,bg,angle):
    w=round(width(s,sz))+60;h=int(sz*1.68)
    a=Image.new('RGBA',(w,h));d=ImageDraw.Draw(a)
    d.polygon([(6 if i%2 else 0,h*i/12) for i in range(13)]+[(w-(6 if i%2 else 0),h*i/12) for i in reversed(range(13))],bg)
    label(d,w/2,h/2-1,s,sz,fg,center=True)
    return a.rotate(angle,resample=Image.Resampling.BICUBIC,expand=True)
def hero(im,i):
    icons=['assets/gear/*五分割帽*','weapon/Wst_Shooter_Normal_00.png','assets/gear/*海马鞋 黄色*','food/GearPowerTicketBase.png','assets/badge/*Var*']
    s=icons[i-1]
    obj=photo(next((proj if s.startswith('assets') else game).glob(s)),[277,304,233,297,237][i-1])
    if i==4:
        skill=photo(next(proj.glob('assets/skills/HumanMove*')),117)
        place(obj,skill,113,75)
    obj=ImageOps.expand(obj,25)
    obj=obj.rotate([10,14,-11,14,10][i-1],resample=Image.Resampling.BICUBIC,expand=True)
    a=obj.getchannel('A').point(lambda x:255 if x>95 else 0).filter(ImageFilter.MaxFilter(21))
    bg=Image.new('RGBA',obj.size,'white');bg.putalpha(a)
    bg.alpha_composite(obj)
    shadow=Image.new('RGBA',obj.size,ink);shadow.putalpha(a)
    splat(im,1219,208,165,'#783CFF',20+i)
    place(im,shadow,1215,214);place(im,bg,1210,203)
def bg(i,h):
    rng=random.Random(831+i)
    im=Image.new('RGB',(W,h),'white')
    for y in range(0,h,830):
        paper=Image.open(game/'manual'/('ManualBG_%02d.png'%(rng.choice([0,2,0,2])))).convert('RGB').resize((W,860),L)
        paper=Image.blend(Image.new('RGB',paper.size,'white'),paper,.27)
        if rng.choice([0,1]):paper=ImageOps.mirror(paper)
        mask=Image.new('L',paper.size,255);d=ImageDraw.Draw(mask)
        for a in range(30):d.line((0,a,W,a),round(255*a/30))
        im.paste(paper,(0,y),mask)
    choices=[7,8,10,11,12,16,17,18,19,25,26,28,29,33,34,35,38,42,44,45,47,50,51,53,54,55,56,57,59,62,64,70,74,77,84,85,87,88,89,91,96,97,98,99,101]
    for y in range(80,h,212):
        x=rng.choice([rng.randint(-40,120),rng.randint(1290,1480),rng.randint(230,1210)])
        index=rng.choice(choices)
        st=photo(stickers[index],rng.randint(155,345),rng.randint(-40,40))
        if st.height>305:st.thumbnail((295,295),L)
        st=ImageEnhance.Color(st).enhance(.14)
        opacity=rng.uniform(.085,.16)
        st.putalpha(st.getchannel('A').point(lambda a:int(a*opacity)))
        place(im,st,x,y+rng.randint(-40,40))
    return im
class Page:
    def __init__(self,i,title,sub,chapter):
        self.i=i;self.blocks=[];self.y=420;self.n=0
        def header(im,d):
            place(im,tape('SPLATOON 3',42,lime,ink,3),237,92)
            label(d,426,90,'装备制作手册',43)
            label(d,720,90,'%02d / 05'%i,43,violet)
            size=105
            while width(title,size)>985:size-=1
            tw=width(title,size)
            d.polygon([(65,232),(tw+110,218),(tw+93,270),(78,277)],lime)
            label(d,75,200,title,size,ink,sw=2)
            label(d,77,331,sub,42,body,False,maxw=1020)
            hero(im,i)
            d.line((M,397,W-M,397),ink,4)
            for x in range(1160,1360,25):d.polygon([(x,397),(x+12,378),(x+24,378),(x+12,397)],ink)
        self.blocks.append(header)
        self.chapter=chapter
    def step(self,title,desc):
        self.n+=1;n=self.n
        y=self.y+62
        def draw(im,d):
            splat(im,M+47,y,48,lime,self.i*23+n)
            label(d,M+47,y-2,str(n),54,ink,center=True)
            label(d,M+125,y,title,59,ink,maxw=B-120)
        self.blocks.append(draw)
        self.y=y+52
        self.lines(desc)
    def lines(self,s,x=M,w=B,sz=40,y=None,gap=25):
        lines=s.split('\n')
        step=round(sz*1.43)
        top=self.y if y is None else y
        def draw(im,d):
            for j,line in enumerate(lines):
                segs=line.split('*')
                def total(z):return sum(width(t,z,bool(k%2)) for k,t in enumerate(segs))
                z=sz
                while total(z)>w:z-=1
                if z<sz-3:print('tight',z,line)
                xx=x
                for k,t in enumerate(segs):
                    if t:xx=label(d,xx,top+(j+.5)*step,t,z,violet if k%2 else body,bool(k%2))
        self.blocks.append(draw)
        if y is None:self.y+=len(lines)*step+gap
    def shot(self,name,crop=None,marks=(),w=B,x=M,gap=46,at=None):
        info=meta[name];left,top,right,bottom=crop or (0,0,info['width'],info['height'])
        pad=18
        scale=(w-2*pad)/(right-left)
        h=round((bottom-top)*scale)+pad*2
        y=at if at is not None else self.y
        def draw(im,d):
            obj=Image.open(src/(name+'.png')).convert('RGB')
            obj=obj.crop((left*2,top*2,right*2,bottom*2)).resize((w-pad*2,h-pad*2),L)
            frame=Image.new('RGB',(w,h),'#191A1C')
            frame.paste(obj,(pad,pad))
            fd=ImageDraw.Draw(frame)
            for m in marks:
                xx,yy,ww,hh=info['rects'][m] if type(m)==int else m
                xx=pad+(xx-left)*scale;yy=pad+(yy-top)*scale
                rect=(max(4,xx-7),max(4,yy-7),min(w-5,xx+ww*scale+7),min(h-5,yy+hh*scale+7))
                fd.rounded_rectangle(rect,radius=17,outline=pink,width=6)
            mask=Image.new('L',(w,h))
            ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1),radius=26,fill=255)
            d.rounded_rectangle((x+6,y+10,x+w+6,y+h+10),radius=26,fill='#C9C5DA')
            im.paste(frame,(x,y),mask)
        self.blocks.append(draw)
        if at is None:self.y+=h+gap
        return h
    def side(self,name,title,txt,crop=None,marks=(),w=691,flip=False):
        y=self.y
        h=self.shot(name,crop,marks,w,W-M-w if flip else M,at=y)
        x=M if flip else M+w+45
        avail=B-w-45
        cnt=txt.count('\n')+1
        rh=cnt*55+92
        shift=max(0,(h-rh)//2)
        def note(im,d):
            lab=tape(title,38,white,violet,2)
            place(im,lab,x+lab.width/2,y+shift+36)
        self.blocks.append(note)
        self.lines(txt,x,avail,38,y+shift+94)
        self.y+=max(h,rh)+50
    def end(self,name,tip):
        y=self.y
        im=bg(self.i,y+215);d=ImageDraw.Draw(im)
        for b in self.blocks:b(im,d)
        d.line((M,y+5,W-M,y+5),ink,4)
        place(im,tape('TIP',36,ink,lime,3),M+67,y+71)
        label(d,M+159,y+70,tip,37,ink,maxw=B-165)
        label(d,M,y+155,'GEAR GUIDE   /   '+self.chapter,29,violet)
        label(d,W-M-354,y+155,'示例存档   ·   %02d / 05'%self.i,30,body)
        dest=out/('%02d-%s.png'%(self.i,name))
        im.save(dest,compress_level=5)
        im.thumbnail((372,2500),L);im.save(src/f'page{self.i}.png')
        print(dest.name,y+215)
        return dest

def first():
    p=Page(1,'导入你的装备库','从首页出发，先把游戏里的装备带进来。','START')
    p.step('首页的路线图可以直接点','先点路线图左侧的*导入 JSON*，跳到设置。已有数据时，\n想按整套技能配装就选*配装*，想查某件装备就选*预测装备*。')
    p.shot('home',marks=[0])
    p.step('第一次导入，选「观星数据」','点*导入装备 JSON*，选择观星导出的装备文件。\n要换设备，先*导出全部数据*，再到新设备点*导入全部数据*。')
    p.shot('settings',(0,0,706,252),[0,1])
    p.lines('分享截图前，确认 *SeedKey* 旁的眼睛带斜线。点眼睛可临时查看。')
    p.shot('masked',(0,0,706,122),[0])
    p.step('在装备库里找一件装备','按名称搜索，或用部位、技能和品牌筛选。右上角的*全装备*\n会按头、身、脚分列缺少的装备，并显示已知的获取方式。')
    p.shot('gears',(0,0,706,378),[0,1],gap=32)
    p.shot('missing',(0,0,893,266),gap=54)
    p.step('点开卡片，核对种子','大圆是主技能，小圆是小技能。技能下方的进度条显示装备经验。')
    p.side('card','读懂经验条','这顶单车帽已积累 *1209* 点。\n下一个小技能共需 *2000* 点，\n还差 *791* 点经验。',marks=[0])
    p.side('edit','查看历史','点右下角的*种子历史*，\n查看网页记录过的变更。\n手动改种子前，先核对装备。',marks=[(415,234,88,35)],flip=True,w=723)
    return p.end('首页与装备库','导出全部数据可保留种子变更记录。存档请自己保管。')
def second():
    p=Page(2,'自动配装怎么用','先试技能，再从装备库里挑出能做的一套。','BUILD')
    p.step('配装分析里先选武器、填技能','点左侧圆圈，再从下方挑技能。右侧会更新武器参数。\n想比较两套配置，分别填好*配装 1* 和 *配装 2*，再点*对比*。')
    p.shot('build',(0,0,966,548),[0])
    p.step('点「自动配装器」，选一种偏好','*集中技能*优先把相同小技能放在同一件上，适合想做三同、两同的人。\n*最低成本*优先降低总代价，匹配的成品可以直接复用。')
    p.shot('auto',marks=[(21,68,154,31),0,1])
    p.side('auto','只做其中一件','点装备名，展开具体操作。\n先核对起始种子和空槽，\n再点*仅将这件加入待完成*。\n整套都要做就点底部按钮。',(24,202,401,394),[0],w=734)
    p.step('对物分析，比较要打几下','选武器后切换主武器、副武器或大招。横着看同一行，\n比较有无*对物*时的破坏次数。图中螃蟹坦克从 *14* 次降到 *11* 次。')
    p.shot('object',(0,0,806,346),[(6,213,794,37)])
    p.step('对枪分析，比较射程和爆风','选好武器，收起选单。曲线表示弹道，爆破枪末端的虚线圈\n表示爆风范围。切换*地面*和*跳跃*，可以比较两种射击方式。')
    p.shot('comp',(0,0,806,598),[(47,339,100,27),(292,445,88,61)])
    return p.end('配装工具与自动配装','应用到配装分析会更新分析面板，加入待完成才会建立制作任务。')
def third():
    p=Page(3,'种子预测怎么选','查单件、筛全库、找回种子。','SEED')
    p.step('有指定装备，先看「装备种子预测」','搜装备名，核对当前种子。*时间线*里，0 是现在的位置。\n不喝饮料或饮料命中前进 1 步，饮料未命中前进 2 步。')
    p.shot('timeline',(0,0,846,502),[1,(216,299,114,36)])
    p.step('想在这件上做三走速，点「获取特定技能」','选可用饮料，再把三个目标小技能都填成*走速*。点*查询结果*，\n检查每条路线的预推进、饮料和碎片，再选*编辑并加入待完成*。')
    p.shot('plan',(0,0,554,311),[0,1])
    p.step('装备不限，用「指定技能组合」','进入*最优装备筛选*。主技能留问号，三个小圆都选走速，\n选好部位和可用饮料后点*筛选*。点结果里的装备名可展开步骤。')
    p.shot('target',(0,0,846,645),[(79,57,175,48),0,(8,435,153,37)])
    p.step('只在意组合形状，选「最快技能组合」','大圆管主技能，三个小圆不分先后。点击圆圈切换规则。\n下方*小技能*一行决定拿哪些技能作参照，可同时选择多个。')
    for i,(name,caption) in enumerate([('same','三同，做 0.3'),('any','两同，第三个不限'),('diff','两同，另一个必须不同')]):
        x=M+i*440
        p.shot(name,w=360,x=x+28,at=p.y)
        p.blocks.append(lambda im,d,x=x,t=caption,y=p.y:label(d,x+208,y+157,t,36,ink,center=True,maxw=423))
    p.y+=218
    p.lines('勾要和参照技能相同，叉要和它不同。*问号不限制，也不增加步骤。*')
    p.shot('quick',(0,0,846,585),[0,(10,168,65,30)])
    p.step('预测和实战对不上，用「装备种子找回」','选装备，核对初始种子。按获得顺序，逐行填入连续几次的\n饮料和实际小技能。点*查找种子*，再点候选行展开前后 5 步。')
    p.shot('recover',(0,0,846,635),[0,(13,483,109,30)])
    return p.end('种子预测与找回','候选是最后一次抽取后的种子。结果有多个时，再补一条连续记录。')
def fourth():
    p=Page(4,'一张饮料券怎么排','把头、身、脚分开看，找出哪一件还要打最久。','CRAFT')
    p.step('待完成装备，先核对目标','从配装器或种子预测加入的装备会出现在这里，也能点*录入装备*。\n先核对目标技能和操作顺序。游戏里做完一步，网页上再勾一步。')
    p.shot('pending',(0,0,916,542),[(540,55,104,35),(12,435,211,86)])
    p.step('制作步骤里，按部位看饮料','打开*装备制作步骤*，依次点*按操作分类*、*按部位分列*。\n再选一种饮料，比如这里的*走速*，下方就会显示分部位估算。')
    p.shot('todo',(0,0,916,632),[0,1,2])
    p.step('同一局能练三件，别把三列直接相加','选走速后，头部约 *11* 局、身体约 *17* 局、鞋子约 *1* 局。\n先对照每件的步骤。需要不喝饮料的那件，可以先换下来。')
    p.shot('stats',marks=[(2,29,293,88)],gap=42)
    p.side('detail','点局数看明细','图中头部有两次走速操作，\n分别约 *1* 局和 *10* 局。\n中间还要不喝饮料练一次，\n这部分不算进走速局数。',w=703)
    p.step('按自己的对局调整经验估算','在*设置*的*对局经验*里填不喝饮料时的每局基础装备经验。\n以两星装备为例，填 *1000*，喝技能饮料后会按每局 *1500* 点估算。')
    p.shot('xp',marks=[0])
    return p.end('待完成装备与制作步骤','局数只是估算。快升级时看游戏经验条，确认饮料再进下一局。')
def fifth():
    p=Page(5,'收藏常用配装','给常用配装贴上模式和武器标签，下次直接搜。','FAVORITES')
    p.step('先在「已完成装备」里挑成品','用部位、名称或技能缩小范围。想找同技能的装备，\n也可以点*技能构成*旁的圆圈，按主技能和小技能的关系筛选。')
    p.shot('done',(0,0,916,504),[(88,286,161,42)])
    p.step('进「配装收藏夹」，点「添加配装」','点头、身、脚的选择栏，分别从已完成装备里挑一件。\n候选太多时，在弹出的搜索框里输入装备名。')
    p.shot('empty',(0,0,916,42),[0],gap=30)
    p.shot('picking',(0,0,680,492),[(20,109,636,49),(30,329,609,70)])
    p.step('给这一套加上图标和文字标签','例如取名*区域跑速装*。在对战模式里点*真格区域*，再搜*快速炸弹*，\n点对应图标。想加自己的分类，输入*常用*，点*添加文字标签*。')
    p.shot('tags',marks=[0,1])
    p.step('保存后，按名字或技能找回来','输入*区域*或*快速炸弹*，也能匹配相应的图标标签。\n再点技能行的*走速*，就能继续缩小范围。')
    p.shot('favs',(0,0,916,248),[1,(318,112,66,29)],gap=40)
    p.side('set','成套查看','头、身、脚的技能都在一张卡里。\n底部是这套配装的标签。\n想换其中一件，点右上角*编辑*。',w=658)
    return p.end('已完成装备与配装收藏夹','收藏夹也会随「导出全部数据」一起备份。')
pages=[first,second,third,fourth,fifth]
if __name__=='__main__':
    paths=[p() for p in pages]
    preview=Image.new('RGB',(5*382+10,10+max(Image.open(src/f'page{i}.png').height for i in range(1,6))+10),'#DBDCE5')
    for i in range(5):preview.paste(Image.open(src/f'page{i+1}.png'),(10+i*382,10))
    preview.thumbnail((1550,2150),L)
    preview.save(out.parent/'手册总览.jpg',quality=91)
    preview.thumbnail((1110,1550),L)
    preview.save(src/'preview.png')
    with zipfile.ZipFile(out.parent/'装备制作手册-五张长图.zip','w') as z:
        for t in paths:z.write(t,t.name)
