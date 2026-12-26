import base64,math,random,re
from lib import scene,TOOLS
import os
HERE=os.path.dirname(os.path.abspath(__file__)); DEPLOY=os.environ.get('DEPLOY_PAGE',HERE+'/../../deploy-page'); P=HERE+'/project/'; F=DEPLOY+'/static/fonts/'
src=open(DEPLOY+'/static/app.css').read().split('\n')
keep=[]
for l in src:
    if l.startswith('@font-face') or l.startswith('body{'): continue
    if l.startswith('/* The board'): break
    keep.append(l)
base='\n'.join(keep).replace('color-scheme:light dark;','color-scheme:light;',1).replace('.shell{','.page .shell{').replace('min-height:100vh','min-height:100%')
b64=lambda f:base64.b64encode(open(F+f,'rb').read()).decode()
css='body{margin:0}\n'+base+'''
.page.dark{color-scheme:dark}
.card{background:var(--surface);border-radius:4px;box-shadow:var(--e1)}
.feed li{display:grid;grid-template-columns:52px minmax(0,1fr);gap:12px;padding:10px 0;border-bottom:1px solid var(--border)}.feed li:first-child{padding-top:2px}.feed li:last-child{border:0}
.meter{display:block;height:7px;background:var(--neutral-soft);overflow:hidden;mask:repeating-linear-gradient(90deg,#000 0 6px,transparent 6px 8px)}.meter i{display:block;height:100%;background:var(--accent)}
.jack{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;border:2px solid currentColor;font-size:12px;line-height:1;font-weight:700;color:var(--accent)}
.jack.on{background:var(--accent);border-color:var(--accent);color:var(--equip)}.jack.free{color:var(--line);border-color:#44473d}.jack.ok{color:var(--ok)}.jack.warm{border-style:dashed}
.jack.stop{background:var(--warn);border-color:var(--warn);color:var(--equip)}
/* Rail */
.nav.pages{margin-top:16px;padding-top:16px;border-top:1px solid #2e3029}
.nav .n.busy{color:var(--on-equip)}.nav .n.ok{color:var(--ok)}
.foot{display:flex;justify-content:space-between}
/* The print rises from the bed: solid layers are printed, in the colour of the filament, dashed ones are still to come, the ring is the nozzle. */
.rise{position:relative;display:flex;flex-direction:column;align-items:center;border-bottom:2px solid var(--accent)}
.rise .todo{flex:none;width:18px;background:repeating-linear-gradient(#44473d 0 2px,transparent 2px 6px)}
.rise .done{flex:1;width:18px;background:repeating-linear-gradient(0deg,var(--fil,var(--accent)) 0 4px,transparent 4px 6px)}
.rise .todo{min-height:17px;max-height:calc(100% - 19px)}.rise .todo+.jack{margin:-17px 0;z-index:1;box-shadow:0 0 0 3px #0b0c09}.rise .jack{margin:3px 0;width:34px;height:34px}
/* Overview board */
.bays{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.bay{padding:16px 18px 18px;display:grid;grid-template-rows:auto auto auto auto 1fr;gap:12px;min-width:0}.bay+.bay{border-left:1px solid #2e3029}
.bay h2{display:flex;justify-content:space-between;gap:8px;font-weight:400}.bay h2 .link{color:var(--on-equip);font-weight:400}.bay h2 span{font-size:13px;line-height:24px;font-weight:700}
.view{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px}.view .cam{height:172px;width:100%;border-radius:2px}
.said{min-width:0}.said b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.said .line{display:flex;justify-content:space-between;gap:8px;font-size:13px}
.jacks{display:flex;flex-wrap:wrap;gap:10px;align-items:center;min-height:26px}
.bay .acts{align-self:end}.bay .acts .btn{flex:1}
.legend{display:flex;flex-wrap:wrap;gap:6px 22px;padding:12px 18px;border-top:1px solid #2e3029;font-size:13px;color:var(--muted)}.legend li{display:flex;align-items:center;gap:8px}.legend .jack{width:18px;height:18px;font-size:10px}
.need{display:grid;grid-template-columns:124px minmax(0,1fr) auto;gap:16px;align-items:center;padding:12px 18px;border-bottom:1px solid var(--rule)}.need:last-child{border:0}.need .badge{justify-self:start}
/* Today: what each printer did, does and will be done with */
.day{padding:12px 18px 10px}.lane{display:grid;grid-template-columns:92px minmax(0,1fr);gap:12px;align-items:center;min-height:44px}
.track{position:relative;height:28px;border-bottom:1px solid var(--border)}
.track i{position:absolute;bottom:0;height:16px;background:var(--accent)}.track i.bad{background:var(--danger)}.track i.held{background:var(--warn)}
.track i.rest{background:repeating-linear-gradient(90deg,var(--line) 0 2px,transparent 2px 6px)}
.track span{position:absolute;bottom:0;font-size:12px;line-height:16px;white-space:nowrap;padding-left:8px}
.track::after{content:"";position:absolute;left:59.4%;top:-8px;bottom:-9px;width:2px;background:var(--text)}
.hours{position:relative;height:18px;margin-left:104px;font-size:12px;color:var(--muted)}.hours span{position:absolute;transform:translateX(-50%)}.hours span:first-child{transform:none}.hours .end{transform:translateX(-100%)}.hours b{position:absolute;transform:translateX(-50%);color:var(--text)}
/* One printer */
.stage{display:grid;grid-template-columns:auto 56px minmax(0,1fr) 232px;gap:0 14px;padding:18px 0 0 20px}
.scale{position:relative;display:flex;flex-direction:column;justify-content:space-between;font-size:12px;line-height:14px;color:var(--muted);text-align:right}.scale b{position:absolute;right:0;top:calc(38% - 7px);white-space:nowrap;color:var(--on-equip)}
.stage .cam{width:100%;height:372px;border-radius:2px}
.stage .tall{height:372px}
.camtabs{display:flex;gap:18px;font-size:13px;padding:10px 0 12px;color:var(--muted)}.camtabs b{color:var(--on-equip)}
.stats{border-left:1px solid #2e3029;margin-top:-18px}.stats div{padding:12px 20px;border-bottom:1px solid #2e3029}.stats div:last-child{border:0}.stats dt{font-size:13px;color:var(--muted)}.stats dd{font-size:17px;line-height:24px;font-weight:700}.stats dd span{font-weight:400;font-size:13px;color:var(--muted)}
.dock{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));border-top:1px solid #2e3029}
.page .tool{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 12px;align-items:center;padding:12px 14px 12px 20px;border:0;background:none;text-align:left;cursor:pointer;color:var(--on-equip)}.tool+.tool{border-left:1px solid #2e3029}.tool:hover{background:#ffffff0d}.tool[aria-pressed=true]{background:#ffffff1f}
.tool .sub{display:flex;align-items:center;gap:6px;white-space:nowrap}.sw{width:10px;height:10px;flex:none;border:1px solid #8b8e82}
/* Temperatures: one line of the graph for each sensor, on its own scale */
.temps{padding:4px 0 8px}.temp{display:grid;grid-template-columns:112px minmax(0,1fr) 68px 84px;gap:16px;align-items:center;padding:8px 18px;border-bottom:1px solid var(--rule)}
.temp svg{display:block;width:100%;height:44px;overflow:visible}.temp .t{stroke:var(--line);stroke-dasharray:3 4;fill:none}.temp:nth-child(1){--s:light-dark(#257de0,#338ced)}.temp:nth-child(2){--s:light-dark(#f47230,#e76624)}.temp:nth-child(3){--s:light-dark(#00b894,#00a888)}.temp:nth-child(4){--s:light-dark(#f2a600,#d28e05)}
.temp .name{display:flex;align-items:center;gap:10px}.temp .name::before{content:"";width:10px;height:10px;flex:none;background:var(--s)}.temp .f{fill:var(--s);opacity:.16;stroke:none}.temp .u{stroke:var(--s);stroke-width:2;fill:none}.temp path{vector-effect:non-scaling-stroke}
.temp .now{text-align:right;font-weight:700;font-size:16px}
.page .field{width:100%;min-height:36px;border:0;border-bottom:1px solid var(--line);border-radius:4px 4px 0 0;background:var(--field);padding:0 10px;color:var(--text)}.temp .field{text-align:right}
.temp.ax{border:0;padding:4px 18px 0;font-size:12px;color:var(--muted)}.temp.ax div{display:flex;justify-content:space-between}
.bar{display:flex;flex-wrap:wrap;gap:8px;padding:10px 18px 4px;align-items:center}
.pad{padding:14px 18px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.page .grid4 .btn{padding:0}
.fan{display:grid;grid-template-columns:90px minmax(0,1fr) 40px;gap:12px;align-items:center;min-height:32px}.fan span:last-child{text-align:right}
.screen{padding:14px 20px;font-size:13px;line-height:20px}.screen span{color:var(--muted)}.page .ask{display:flex;gap:1ch;align-items:center;padding:0 20px;border-top:1px solid #2e3029}.page .ask input{flex:1;min-width:0;min-height:44px;border:0;background:none;color:var(--on-equip)}
.page .cols.wide{grid-template-columns:minmax(0,1fr) 380px}
/* More than three printers: four in a row, no buttons, the ones that need you first */
.camtabs .key{display:flex;align-items:center;gap:6px}.key i{width:10px;height:10px}
.bays.dense{grid-template-columns:repeat(4,minmax(0,1fr))}.page .dense .bay{border:0;border-left:1px solid #2e3029;border-bottom:1px solid #2e3029;margin:0 0 -1px -1px;color:var(--on-equip);text-decoration:none;grid-template-rows:none}.dense .bay:hover{background:#ffffff0d}.bays.dense{overflow:hidden;border-radius:4px}
.dense .view .cam{height:118px}.cam.none{display:grid;place-items:center;border:1px dashed #44473d;color:var(--muted);font-size:13px}
/* Macros: the groups are tabs on the print page and sections on the macro page */
.tabs{display:flex;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--border)}.page .tabs button{flex:none;min-height:40px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font-size:13px;cursor:pointer}.page .tabs button[aria-pressed=true]{color:var(--accent);border-color:var(--accent);font-weight:700}
.find{display:grid;grid-template-columns:320px minmax(0,1fr);gap:24px;align-items:end}.find .tabs{border:0}
.mlist>li{border-bottom:1px solid var(--rule)}.mlist>li:last-child{border:0}.mrow{display:grid;grid-template-columns:minmax(0,1fr) auto 88px;gap:16px;align-items:center;padding:10px 18px}.mlist>li:not(.open) .mrow:hover{background:var(--hover)}
.more{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 40px;padding:6px 18px 20px}.more h4{margin:0 0 8px;font-size:13px;line-height:20px;font-weight:400;color:var(--muted)}.more label{display:grid;gap:4px}.more code{display:block;margin:16px 0;padding:10px 14px;font:inherit}
.sub-macros{margin-bottom:18px}.sub-macros li{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--rule)}.sub-macros li::before{content:"└";color:var(--muted)}.sub-macros li .muted{margin-left:auto}.sub-macros .deep{padding-left:2.5ch}
.vars{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
.strip,.short{display:none}
@container(max-width:1100px){.page .cols,.page .cols.wide{grid-template-columns:minmax(0,1fr)}.page .shell{grid-template-columns:200px minmax(0,1fr)}.main{padding:28px 24px 40px}}
@container(max-width:760px){
.page .shell{grid-template-columns:minmax(0,1fr);align-content:start}
.rail{flex-flow:row wrap;align-items:center;padding:10px 0 0}.brand{padding:0 16px}.foot{margin:0 0 0 auto;padding:0 16px;gap:16px}.foot .clock{display:none}
.nav{order:1;flex:1 1 100%;min-width:0;display:flex;overflow-x:auto;scrollbar-width:none;margin-top:8px}.page .nav a{width:auto;flex:1 0 auto;justify-content:center;min-height:44px;padding:0 8px;gap:6px;white-space:nowrap}.nav a::before,.page .nav a[aria-current=page]::before{display:none}.nav .n{margin:0}
.nav.pages,.full{display:none}.short{display:inline}
.strip{display:flex;overflow-x:auto;scrollbar-width:none;background:var(--surface);box-shadow:var(--e1);padding:0 6px}.page .strip a{flex:none;display:flex;align-items:center;min-height:44px;padding:0 10px;color:var(--muted);text-decoration:none;border-bottom:2px solid transparent}.page .strip a[aria-current=page]{color:var(--accent);font-weight:700;border-color:var(--accent)}
.main{padding:20px 16px 32px;gap:28px}.page h1{font-size:23px;line-height:30px}.page .btn{min-height:44px}.head .acts,.head .acts .btn{flex:1 1 auto}
.bays{grid-template-columns:minmax(0,1fr)}.bay{padding:14px 14px 16px}.bay+.bay{border-left:0;border-top:1px solid #2e3029}.bay.first{order:-1}.bay.first+.bay{border-top:1px solid #2e3029}.bays .bay:first-child:not(.first){border-top:1px solid #2e3029}
.view .cam{height:150px}.bays.dense{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.bays.dense .bay:first-child{border-top:0}.page .dense .bay{order:0;padding:10px 12px 12px;gap:8px}.dense .view{grid-template-columns:34px minmax(0,1fr);gap:8px}.dense .view .cam{height:84px}.dense .rise .jack{width:32px;height:32px;font-size:11px}.dense .line{display:block}.dense .line .muted{display:none}.dense .rise .todo,.dense .rise .done{width:14px}.cols.wide>.stack{display:contents}.last{order:9}
.need{grid-template-columns:minmax(0,1fr);gap:8px;padding:14px}.need .acts .btn{flex:1}
.lane{grid-template-columns:minmax(0,1fr);gap:0;padding-top:6px}.hours{margin-left:0}.hours .odd{display:none}.day{padding:8px 14px 10px}
.stage{grid-template-columns:44px minmax(0,1fr);padding:14px 14px 0;gap:0 10px}.stage .scale{display:none}.stage .cam,.stage .tall{height:204px}.camtabs{gap:14px}
.stats{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr 1fr;margin:0 -14px;border-left:0;border-top:1px solid #2e3029}.stats div{padding:10px 8px 10px 14px;border:0}.stats dd{font-size:15px}.stats .wide{display:none}
.dock{grid-template-columns:repeat(3,minmax(0,1fr))}.page .tool{padding:10px 6px 10px 12px;gap:0 8px;min-height:60px}.dock .tool:nth-child(4){border-left:0}.dock .tool:nth-child(n+4){border-top:1px solid #2e3029}
.temp{grid-template-columns:minmax(0,1fr) auto 84px;gap:4px 12px;padding:10px 14px}.temp svg{grid-column:1/-1;grid-row:2;height:36px}.temp .field{min-height:44px}.temp.ax{grid-template-columns:minmax(0,1fr)}.temp.ax>span{display:none}
.bar{padding:10px 14px 4px}.pad{padding:14px}.find,.more{grid-template-columns:minmax(0,1fr)}.find{gap:8px}.mrow{grid-template-columns:minmax(0,1fr) 84px;padding:10px 14px}.asks{display:none}.more{padding:6px 14px 18px}.page .tabs button,.page .field{min-height:44px}.sub-macros li{padding:11px 0}}
/* Pragmasevka, SIL Open Font License, as in Switchboard and Launchpad. */
@font-face{font-family:Pragmasevka;font-weight:400;font-display:block;src:url(data:font/woff2;base64,%s) format("woff2")}
@font-face{font-family:Pragmasevka;font-weight:700;font-display:block;src:url(data:font/woff2;base64,%s) format("woff2")}
'''.replace('%s','@@')
css=css.replace('@@',b64('pragmasevka-regular.woff2'),1).replace('@@',b64('pragmasevka-bold.woff2'),1)
open(P+'theme.css','w').write(css)

btn=lambda t,k='':f'<button class="btn {k}">{t}</button>'
j=lambda k,t='':f'<span class="jack {k}">{t}</span>'
LOGO='<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M8 3h10v6l-5 5-5-5zM3 23h20M6 18.500h14"/></svg>'
PS3=[('All','','','Overview'),('2.4','62%','busy','Voron 2.4'),('V0.2','','','Voron V0.2'),('E3','paused','','VIRTU E3')]
def rail(cur,pgi=0,ps=PS3):
    a=''.join(f'<a href="#" {"aria-current=page" if i==cur else ""}><span class=full>{t}</span><span class=short>{s}</span>{f"<span class=\"n {c}\">{n}</span>" if n else ""}</a>' for i,(s,n,c,t) in enumerate(ps))
    pg=''.join(f'<a href="#" {"aria-current=page" if i==pgi else ""}>{x}</a>' for i,x in enumerate(PAGES)) if cur else ''
    if cur: a=a.replace('aria-current=page','aria-current=true style="color:var(--on-equip);font-weight:700"')
    return f'<aside class="equip rail"><a class="brand btn-less" href="#" style="text-decoration:none">{LOGO}Planar</a>{f'<nav class="nav" aria-label="Printers">{a}</nav>' if len(ps)>1 else ''}{f"<nav class=\"nav {'pages' if len(ps)>1 else ''}\" aria-label=\"Pages\">{pg}</nav>" if cur else ""}<div class="foot"><span class="ok">● live</span><span class="clock">17:30</span></div></aside>'
PAGES=['Print','Files','Macros','G-code','Tune','History','Console','Machine']
def rise(todo,mark,fil='#4b8df0',cls=''):
    return f'<div class="rise {cls}" style="--fil:{fil}" role="img" aria-label="Height of the print">{f"<i class=todo style=\"height:{todo}%\"></i>" if todo else ""}{mark}<i class="done"></i></div>'
def bay(name,state,tone,kind,shaft,b,l1,l2,jacks,temps,acts,cls=''):
    return f'<section class="bay {cls}"><h2><a href="#" class="link">{name}</a><span class="{tone}">{state}</span></h2><div class="view">{shaft}{scene(kind,"").replace("<svg ","<svg class=cam ",1)}</div><div class="said"><b>{b}</b><div class="line"><span>{l1}</span><span class="muted">{l2}</span></div></div><div class="jacks">{jacks}<span class="muted" style="font-size:13px">{temps}</span></div><div class="acts">{acts}</div></section>'
T=['on','','','warm','','free']
def need(b,k,t,s,a): return f'<div class="need"><span class="badge {k}">{b}</span><div><b>{t}</b><span class="sub">{s}</span></div><div class="acts">{a}</div></div>'
X=lambda h:100*(h-8)/16
def seg(a,b,c=''): return f'<i class="{c}" style="left:{X(a):.1f}%;width:{X(b)-X(a):.1f}%"></i>'
def lab(a,t,c=''): return f'<span class="{c}" style="left:{X(a):.1f}%">{t}</span>'
def overview():
    states=['on','warm','free','warm','','']
    six=j('','0')+j('','1')+j('on','2')+j('warm','3')+j('','4')+j('free','5')
    bays=bay('Voron 2.4','Printing','','print',rise(38,j('on','62%')),'dock_brackets_x6','1 h 12 min left','done 18:42',six,'T2 245°, bed 100°',btn('Pause')+btn('Open'))\
     +bay('Voron V0.2','✔ Ready','ok','empty','<div class="rise" role="img" aria-label="The bed is free" style="justify-content:flex-end">'+j('ok','✔')+'</div>','The bed is free','Last: idler_arm','done 11:05',j('','0'),'nozzle 24°, bed 23°',btn('Preheat')+btn('Print a file','primary'))\
     +bay('VIRTU E3','⚠ Paused','warn','pause',rise(69,j('stop','31%'),'#d9664a'),'cable_duct_long','Filament ran out','since 16:58',j('stop','0'),'nozzle 210°, bed 60°',btn('Load filament')+btn('Resume','primary'),'first')
    leg=''.join(f'<li>{j(k,"")}{t}</li>' for k,t in (('on','Tool in use'),('warm','Warming up'),('','Has filament'),('free','Empty'),('stop','Needs you')))
    lanes=[('Voron 2.4',seg(8.33,12.83)+seg(15.55,17.5)+seg(17.5,18.7,'rest')+lab(18.7,'done 18:42')),
           ('Voron V0.2',seg(9.67,11.08)+lab(17.6,'free','muted')),
           ('VIRTU E3',seg(9,10.17,'bad')+lab(10.17,'✖ came loose','danger')+seg(15.33,16.97)+seg(16.97,17.5,'held')+lab(17.6,'⚠ 3 h 38 min to go','warn'))]
    hrs=''.join(f'<span class="{"end" if h==24 else "odd" if h%4 else ""}" style="left:{X(h)}%">{h:02d}:00</span>' for h in (8,10,12,14,16,20,22,24))+f'<b style="left:{X(17.5):.1f}%">17:30</b>'
    hrs=hrs.replace('<span class="" style="left:50.0%">16:00</span>','<span class="odd" style="left:50.0%">16:00</span>')
    day='<div class="card day">'+''.join(f'<div class="lane"><span>{n}</span><div class="track">{t}</div></div>' for n,t in lanes)+f'<div class="hours" aria-hidden="true" style="margin-top:10px">{hrs}</div></div>'
    feed=''.join(f'<li><span class="muted">{t}</span><div>{a}<span class="sub">{b}</span></div></li>' for t,a,b in (('16:58','cable_duct_long paused','VIRTU E3'),('15:33','dock_brackets_x6 started','Voron 2.4'),('12:50','skirt_panels done, 4 h 30 min','Voron 2.4'),('11:05','idler_arm done, 1 h 25 min','Voron V0.2'),('10:10','hook_test came loose','VIRTU E3')))
    needs=need('⚠ Paused','warn','VIRTU E3: filament ran out','cable_duct_long waits at 31%. The bed stays at 60° for 28 more minutes.',btn('Load filament'))+need('↑ To commit','','Voron 2.4: 2 new calibration values','Bed PID and z_offset. They are not in git yet.',btn('Show values'))
    return rail(0)+f'<main class="main"><header class="head"><div><h1><span class="prompt cursor">Overview</span></h1><p class="muted">1 printing, 1 ready, 1 waits for you</p></div></header><section class="equip" aria-label="Printers"><div class="bays">{bays}</div><ul class="legend">{leg}</ul></section><div class="cols"><div class="stack"><section><div class="sh"><h2>Needs you</h2><span class="badge warn">2</span></div><div class="card">{needs}</div></section><section><div class="sh"><h2>Today</h2></div>{day}</section></div><section><div class="sh"><h2>Recent</h2><a href="#" class="link end">History</a></div><ul class="feed">{feed}</ul></section></div></main>'
def spark(f,lo,hi,tg,seed):
    random.seed(seed); Y=lambda t:42-40*(t-lo)/(hi-lo)
    d='M'+'L'.join(f'{i*5} {Y(f(i)+random.uniform(-.004,.004)*(hi-lo)):.1f}' for i in range(121))
    return f'<svg viewBox="0 0 600 44" preserveAspectRatio="none" role="img" aria-label="Last 20 minutes">'+(f'<path class="t" d="M0 {Y(tg):.1f}H600"/>' if tg else '')+f'<path class="f" d="{d}V44H0Z"/><path class="u" d="{d}"/></svg>'
def strips(c): return '<nav class="strip" aria-label="Pages">'+''.join(f'<a href="#" {"aria-current=page" if i==c else ""}>{x}</a>' for i,x in enumerate(PAGES))+'</nav>'
def tabs(l,c): return '<div class="tabs" role="group" aria-label="Macro groups">'+''.join(f'<button aria-pressed="{"true" if i==c else "false"}">{n}</button>' for i,n in enumerate(l))+'</div>'
# Every macro: its group, what it asks for, what it runs, and its variables.
G=[('Filament',4,[('Load filament','Heats the nozzle and feeds until it comes out','temp, length'),('Unload filament','Shapes the tip and pulls the filament out','temp, length'),('Change filament','Pauses, parks and waits for you',''),('Purge','Pushes some filament into the bucket','length')]),
   ('Calibrate',5,[('Bed PID','About 8 minutes','temp'),('Nozzle PID','For the tool on the shuttle, about 5 minutes','temp'),('Shapers','Measures both axes, loud','axis'),('Tool offsets','Probes all six tools',''),('Level bed','Gantry first, then a new mesh','')]),
   ('Care',3,[('Clean nozzle','Heats, then wipes on the brush','temp'),('Service position','Head in front, gantry half way up',''),('Dry filament','Bed as a dryer, lid closed','temp, hours')])]
def macros():
    fld=lambda n,v,d:f'<label><span>{n}</span><input class="field" value="{v}"><span class="sub">{d}</span></label>'
    detail=f'''<div class="more"><form class="ask2"><h4>Asks for</h4><div class="grid2">{fld("Temp","240","220 if left empty")}{fld("Length","","50 if left empty")}</div><code class="equip"><span><span class="muted">$</span> LOAD_FILAMENT TEMP=240</span></code><div class="acts">{btn("Run","primary")}{btn("Unpin")}</div></form>
<div><h4>Runs these too</h4><ul class="sub-macros"><li><a href="#" class="link">_HEAT_FOR_FILAMENT</a><span class="muted">temp</span></li><li><a href="#" class="link">_PARK</a><span class="muted">lift</span></li><li class="deep"><a href="#" class="link">_RETRACT</a><span class="muted">length</span></li></ul>
<h4>Variables</h4><div class="vars"><label><span>_PARK x</span><input class="field" value="−1"></label><label><span>_PARK y</span><input class="field" value="−1"></label></div><p class="sub">A change here lasts until Klipper restarts. To keep it, change it in git.</p></div></div>'''
    o=''
    for g,n,l in G:
        rows=''.join(f'<li class="{"open" if m=="Load filament" else ""}"><div class="mrow"><div><a href="#" class="link name">{m}</a>{" <span class=badge>pinned</span>" if m in ("Load filament","Unload filament","Clean nozzle","Tool offsets") else ""}<span class="sub">{d}</span></div><span class="muted asks">{a}</span>{btn("Close" if m=="Load filament" else "Run…" if a else "Run")}</div>{detail if m=="Load filament" else ""}</li>' for m,d,a in l)
        o+=f'<section><div class="sh"><h2>{g}</h2><span class="muted">{n}</span></div><ul class="card mlist">{rows}</ul></section>'
    return rail(1,2)+f'<div>{strips(2)}<main class="main"><header class="head"><div><h1><span class="prompt cursor">Macros</span></h1><p class="muted">12 on Voron 2.4, and 9 helpers they run</p></div></header><div class="find"><input class="field" aria-label="Find a macro" placeholder="Find a macro">{tabs(["All","Pinned","Filament","Calibrate","Care","Helpers"],0)}</div>{o}</main></div>'
CT={False:'<b>&gt; Bed</b><span>Nozzle</span><span>G-code</span><span style="margin-left:auto">15 fps</span>',True:'<span>Bed</span><span>Nozzle</span><b>&gt; G-code</b><span class="key" style="margin-left:auto"><i style="background:#d28e05"></i>wall</span><span class="key"><i style="background:#e76624"></i>infill</span>'}
MANY=[('VIRTU E3','E3','⚠ Paused','warn','pause',31,'#d9664a','cable_duct_long','Filament ran out',''),('Ender','End','✖ No answer','danger','',0,'','Not reachable','Seen 16:12',''),('Voron 2.4','2.4','62%','','print',62,'#4b8df0','dock_brackets_x6','1 h 12 min left','18:42'),('Trident','Tri','14%','','print',14,'#3fb865','spool_holder','5 h 20 min left','22:50'),('Mini A','A','88%','','print',88,'#f0b429','clip_x40','22 min left','17:52'),('Mini B','B','35%','','print',35,'#f4f5f6','clip_x40','2 h 5 min left','19:35'),('Voron V0.2','V0.2','✔ Ready','ok','empty',0,'','The bed is free','Last: idler_arm','11:05'),('Mini C','C','✔ Ready','ok','empty',0,'','The bed is free','Last: clip_x40','14:20')]
def many():
    o=''
    for n,_,st,tone,k,p,fil,f,l1,l2 in MANY:
        shaft=rise(100-p,j('stop' if tone=='warn' else 'on',str(p)+'%'),fil) if p else '<div class="rise" style="justify-content:flex-end">'+(j('ok','✔') if k else j('free','✖'))+'</div>'
        cam=scene(k,'').replace('<svg ','<svg class=cam ',1) if k else '<div class="cam none">No picture</div>'
        o+=f'<a href="#" class="bay"><h2><span class="nm">{n}</span><span class="{tone}">{st}</span></h2><div class="view">{shaft}{cam}</div><div class="said"><b>{f}</b><div class="line"><span>{l1}</span><span class="muted">{l2}</span></div></div></a>'
    ps=[PS3[0]]+[(b,s if '%' in s else {'warn':'paused','ok':'','danger':'gone'}[t],'busy' if '%' in s else '',a) for a,b,s,t,*_ in MANY]
    needs=need('⚠ Paused','warn','VIRTU E3: filament ran out','cable_duct_long waits at 31%.',btn('Load filament'))+need('✖ No answer','danger','Ender does not answer','Last seen at 16:12. The others are not affected.',btn('Try again'))
    return rail(0,0,ps)+f'<main class="main"><header class="head"><div><h1><span class="prompt cursor">Overview</span></h1><p class="muted">4 printing, 2 ready, 2 need you</p></div></header><section class="equip" aria-label="Printers"><div class="bays dense">{o}</div></section><section><div class="sh"><h2>Needs you</h2><span class="badge warn">2</span></div><div class="card">{needs}</div></section></main>'
def gview():
    # The G-code as it is printed: layers so far in the filament's colour, this layer by kind of line, the rest as an outline.
    I=lambda x,y,z:(320+(x-y)*.87,232+(x+y)*.44-z)
    P=lambda pts,z,c='Z':'M'+'L'.join('%.1f %.1f'%I(x,y,z) for x,y in pts)+c
    A=[(-90,-60),(90,-60),(90,60),(20,60),(20,0),(-90,0)]; o=[]
    for k in range(-5,6): o.append(f'<path d="{P([(k*32,-160),(k*32,160)],0,"")}{P([(-160,k*32),(160,k*32)],0,"")}" stroke="#2a2d25" fill="none"/>')
    n=24
    for k in range(n): o.append(f'<path d="{P(A,k*3.4)}" fill="#4b8df0" fill-opacity="{.10 if k<n-1 else .22}" stroke="#4b8df0" stroke-opacity="{.45+.5*k/n:.2f}"/>')
    z=n*3.4; inf=''
    for t in range(-140,150,9):
        pts=[(x,x-t) for x in range(-86,88,2) if -56<x-t<56 and not(x<22 and x-t>-4)]
        if len(pts)>1: inf+=P([pts[0],pts[-1]],z,'')
    o.append(f'<path d="{inf}" stroke="#e76624" stroke-width="1.6" fill="none"/><path d="{P(A,z)}" stroke="#d28e05" stroke-width="2" fill="none"/><path d="{P(A,130)}" stroke="#8b8e82" stroke-dasharray="3 5" fill="none"/>')
    for x,y in A: o.append(f'<path d="M%.1f %.1fL%.1f %.1f" stroke="#8b8e82" stroke-dasharray="3 5" opacity=".6"/>'%(*I(x,y,z),*I(x,y,130)))
    x,y=I(60,20,z); o.append(f'<path d="M{x-5:.1f} {y-12:.1f}h10l-5 12z" fill="#ecede7"/><path d="M{x-9:.1f} {y-30:.1f}h18v18h-18z" fill="#cbd5e1"/>')
    return '<svg class="cam" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label="G-code view of the print" style="display:block;background:#131411">'+''.join(o)+'</svg>'
def printer(gc=False,solo=False):
    st=''.join(f'<div class="{c}"><dt>{a}</dt><dd>{b}</dd></div>' for a,b,c in (('Time left','1 h 12 min',''),('Done at','18:42',''),('Layer','74 <span>of 120</span>',''),('Speed','182 <span>mm/s</span>',''),('Flow','14.2 <span>mm³/s</span>',''),('Filament','21.4 <span>m</span>','')))
    kinds=['','','on','warm','','free']; names=['PLA','PLA','ABS','PETG','ASA','Empty']
    tools=''.join(f'<button class="tool" aria-pressed="{"true" if i==2 else "false"}">{j(kinds[i],str(i))}<span><b>{t}°</b><span class="sub"><i class="sw" style="background:{c if i<5 else "none"}"></i>{names[i]}</span></span></button>' for i,(n,c,t) in enumerate(TOOLS))
    tt=''
    for n,now,g,f,lo,hi,s in (('T2 nozzle','244.8°','245',lambda i:245 if i>42 else 150+95*max(0,(i-22)/20) if i>22 else 150,120,260,1),('T3 nozzle','150.1°','150',lambda i:150+95*math.exp(-max(0,i-30)/14),120,260,2),('Bed','100.0°','100',lambda i:100,60,115,3),('Chamber','48.2°','',lambda i:48-6*math.exp(-i/40),38,52,4)):
        tt+=f'<div class="temp"><span class="name">{n}</span>{spark(f,lo,hi,float(g) if g else 0,s)}<span class="now">{now}</span>'+(f'<input class="field" aria-label="{n} target" value="{g}">' if g else '<span class="muted" style="text-align:right">no heater</span>')+'</div>'
    tt+='<div class="temp ax"><span></span><div><span>20 min ago</span><span>10</span><span>now</span></div></div>'
    mac=''.join(btn(m) for m in ('Load filament…','Unload filament…','Clean nozzle…','Tool offsets'))
    fan=''.join(f'<div class="fan"><span>{n}</span><span class="meter"><i style="width:{v}%"></i></span><span>{v}%</span></div>' for n,v in (('Part fan',60),('Nevermore',80),('Case light',40)))
    strip=strips(0)
    rl=rail(1,0,PS3[1:2] if solo else PS3)
    return rl+f'''<div>{strip}<main class="main"><header class="head"><div><h1><span class="prompt cursor">Voron 2.4</span></h1><p class="muted">Printing dock_brackets_x6</p></div><div class="acts">{btn("Pause","primary")}{btn("Cancel print")}{btn("Emergency stop","bad")}</div></header>
<section class="equip" aria-label="Print"><div class="stage"><div class="scale tall"><span style="min-width:56px">24 mm</span><b>14.8 mm</b><span>bed</span></div><div class="tall" style="display:grid">{rise(38,j("on","62%"))}</div><div>{gview() if gc else scene("print","").replace("<svg ","<svg class=cam ",1)}<div class="camtabs">{CT[gc]}</div></div><dl class="stats">{st}</dl></div><div class="dock">{tools}</div></section>
<div class="cols wide"><div class="stack"><section><div class="sh"><h2>Temperatures</h2></div><div class="card temps">{tt}<div class="bar">{btn("PLA")}{btn("PETG")}{btn("ABS")}{btn("Cool down")}</div></div></section>
<section class="last"><div class="sh"><h2>Console</h2><a href="#" class="link end">All output</a></div><div class="equip"><div class="screen"><span>17:28:04</span> SELECT_TOOL T=2<br><span>17:28:19</span> Tool 2 is on the shuttle<br><span>17:28:20</span> M104 T3 S150</div><label class="ask"><span class="muted">$</span><input aria-label="G-code" placeholder="G-code"></label></div></section></div>
<div class="stack"><section><div class="sh"><h2>Macros</h2><a href="#" class="link end">All 12</a></div><div class="card">{tabs(["Pinned","Filament","Calibrate","Care"],0)}<div class="pad grid2">{mac}</div></div></section><section><div class="sh"><h2>Nozzle height</h2><b class="end">−0.020 mm</b></div><div class="card pad"><div class="grid4">{btn("−0.01")}{btn("−0.005")}{btn("+0.005")}{btn("+0.01")}</div><p class="sub" style="margin-top:10px">Moving the axes comes back when the print ends.</p></div></section><section><div class="sh"><h2>Fans and lights</h2></div><div class="card pad">{fan}</div></section></div></div></main></div>'''
def out(f,title,w,h,body,dark):
    body=body.replace('class="link end"','class="link end"')
    open(P+f+'.dc.html','w').write(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="./theme.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0}}
</style>
</helmet>
<div class="page{" dark" if dark else ""}" style="min-height:{h}px"><div class="shell" style="min-height:{h}px">{body}</div></div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{ renderVals() {{ return {{}}; }} }}
</script>
</body>
</html>
''')
import sys
H=dict(zip('o p op pp m mp y yp'.split(),map(int,sys.argv[1:9])))
o,p,m=overview(),printer(),macros()
B=[('Main','Overview, dark',1440,H['o'],o,1),('OverviewLight','Overview, light',1440,H['o'],o,0),('Printer','One printer, dark',1440,H['p'],p,1),('PrinterLight','One printer, light',1440,H['p'],p,0),('OverviewPhone','Overview, phone',390,H['op'],o,1),('PrinterPhone','One printer, phone',390,H['pp'],p,1),('Macros','Macros, dark',1440,H['m'],m,1),('MacrosLight','Macros, light',1440,H['m'],m,0),('MacrosPhone','Macros, phone',390,H['mp'],m,1),
('PrinterGcode','One printer, G-code view',1440,H['p'],printer(gc=True),1),('OverviewMany','Eight printers',1440,H['y'],many(),1),('OverviewManyPhone','Eight printers, phone',390,H['yp'],many(),1),('PrinterOnly','A single printer: no overview, no list',1440,H['p'],printer(solo=True),1)]
for b in B: out(*b)
