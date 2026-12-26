"""The interface's own look: what a print is made of is the picture. python3 own.py (after setting the heights at the end)"""
import sys,math,random,re
sys.argv=['h.py']+'1092 1264 2480 2258 1448 2046 844 1350'.split()
import h
from h import scene,spark,tabs,gview,P,j,btn,PAGES
FIL={'red':'#e5484d','green':'#3fb865','blue':'#4b8df0','yellow':'#f0b429','white':'#f4f5f6','coral':'#d9664a'}
css='''
/* ---- The interface's own look. Each page fits one screen: the panes share the height, long lists scroll inside their pane. */
.ic{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.iq{display:inline-flex}
.scr{display:grid;grid-template-columns:176px minmax(0,1fr)}.scr>*{min-width:0;min-height:0}
.scr .btn{gap:8px;min-height:38px;padding:0 12px}.page .scr .btn.sq{width:38px;padding:0;flex:none}
.side1{overflow-y:auto;scrollbar-width:none;display:flex;flex-direction:column;padding:14px 0 12px;border-radius:0}.side1 .brand{padding:0 16px;font-size:15px}
.side1 nav{display:grid;margin-top:14px}.side1 nav+nav{margin-top:10px;padding-top:10px;border-top:1px solid #2e3029}
.page .side1 nav a{display:flex;align-items:center;gap:10px;min-height:34px;padding:0 16px;color:var(--muted);text-decoration:none}.page .side1 nav a:hover{color:var(--on-equip);background:#ffffff0d}.page .side1 nav a[aria-current]{color:var(--on-equip);background:#ffffff1f;box-shadow:inset 3px 0 var(--accent)}.side1 .n{margin-left:auto;color:var(--warn);font-weight:700}
.side1 .foot{padding:0 16px;margin-top:auto}
.ring{width:18px;height:18px;flex:none;transform:rotate(-90deg)}
.pane{display:grid;gap:12px;padding:12px 16px 16px;min-height:0;align-content:stretch}
.hd{display:flex;align-items:center;gap:14px;min-height:38px}.page .hd h1{font-size:20px;line-height:28px}.hd .acts{margin-left:auto;flex-wrap:nowrap}
.tally{display:flex;gap:22px;align-items:center;margin-left:auto}.tally span{display:flex;gap:7px;align-items:center;color:var(--muted)}.tally b{color:var(--text);font-size:16px}.tally .free,.tally .free b{color:var(--ok)}.tally .warn,.tally .warn b{color:var(--warn)}
.git{display:inline-flex;gap:5px;align-items:center;font-size:12px;line-height:18px;font-weight:700;color:var(--accent);border:1px solid #44473d;border-radius:4px;padding:0 6px}.git .ic{width:14px;height:14px}
.free{color:var(--ok)}
/* A core of the print: a bar for each layer, as wide as the layer takes, in the colour of its filament. Printed is bright, the rest is dim. */
.view2{position:relative;display:grid;grid-template-columns:var(--cw,52px) minmax(0,1fr);gap:10px;min-height:0}.view2>*{position:relative;min-height:0}.core,.view2 .cam{position:absolute;inset:0;width:100%;height:100%}.view2 .cam{border-radius:2px}.view2.bare{grid-template-columns:minmax(0,1fr)}
.cam.none{display:grid;place-items:center;border:1px dashed #44473d;color:var(--danger);font-size:20px}
.tiles{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));min-height:0;overflow:hidden}
.tl{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:24px minmax(120px,1fr) auto auto auto;gap:12px;padding:14px 16px 16px;min-width:0;min-height:0;color:var(--on-equip);border-left:1px solid #2e3029;margin-left:-1px}
.tl h2,.hd h1,.ph h2{white-space:nowrap}.tl h2 .end{min-width:0}.tl h2{display:flex;align-items:center;gap:10px}.tl h2 .end{margin-left:auto;font-size:13px;font-weight:400;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.big{display:flex;align-items:baseline;justify-content:space-between;line-height:36px;white-space:nowrap}.big b{font-size:36px;letter-spacing:-.03em}.big b small{font-size:19px;color:var(--muted)}.big span{font-size:21px}.big span small{font-size:13px;color:var(--muted);margin-right:8px}.big .free{color:var(--ok)}
.alarm{display:flex;align-items:center;gap:10px;min-height:36px;padding:0 12px;border-radius:4px;background:#3a2a17;color:#f2a45c;font-weight:700}.alarm span{margin-left:auto;font-weight:400}
.mid{display:grid;gap:12px;align-content:start;min-height:112px}
.spools{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}.spool{display:grid;justify-items:center;gap:2px;font-size:12px;line-height:16px;color:var(--muted)}.spool svg{width:38px;height:44px;overflow:visible}.spool.on{color:var(--on-equip);font-weight:700}
.heats{display:grid;gap:6px}.heat,.gauge{display:grid;grid-template-columns:18px minmax(0,1fr) 40px;gap:10px;align-items:center;color:var(--muted)}.heat b,.gauge b{text-align:right;color:var(--on-equip)}
.hb{position:relative;height:8px;background:#2a2c26}.hb i{position:absolute;inset:0 auto 0 0;background:color-mix(in oklab,#64748b,#ff7038 var(--h))}.hb u{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--on-equip)}
.gauge{grid-template-columns:18px minmax(0,1fr) 88px}.gauge small{font-weight:400;color:var(--muted);font-size:12px}.gauge .hb i{background:var(--accent)}
.tl .acts{display:flex;flex-wrap:nowrap}.tl .acts .btn:not(.sq){flex:1}
/* The day: a block for each print in its filament's colour, then the queue */
.scr .day{padding:8px 16px 8px}.scr .lane{min-height:34px}.scr .track{height:30px;border:0;background:linear-gradient(var(--border),var(--border)) 0 100%/100% 1px no-repeat}.scr .track i{height:22px;bottom:4px;background:var(--c);color:#131411;font-style:normal;font-size:12px;line-height:22px;padding:0 6px;overflow:hidden;white-space:nowrap;border-radius:2px;box-shadow:inset 0 0 0 1px #0000002e}.scr .track i.todo{background:color-mix(in srgb,var(--c) 30%,var(--surface));color:var(--text)}.scr .track i.q{background:none;border:1px dashed var(--c);line-height:20px;color:var(--text)}.scr .track i.x{background:repeating-linear-gradient(135deg,var(--c) 0 4px,transparent 4px 8px)}.scr .track span{bottom:4px;line-height:22px;padding-left:6px}.scr .track::after{top:-4px;bottom:-4px}
.scr .hours{margin-top:4px}
/* One printer */
.work{display:grid;grid-template-columns:minmax(0,1fr) 316px;gap:12px;min-height:0}.col{display:grid;gap:12px;min-height:0;min-width:0}
.st{display:grid;grid-template-columns:minmax(0,1fr) 236px;min-height:0}.st .view2{--cw:80px}.st .left{display:grid;grid-template-rows:minmax(150px,1fr) 32px;padding:12px 14px 0 16px;min-height:0}.camtabs{align-items:center;white-space:nowrap;padding:0 0 0 90px}
.st .right{border-left:1px solid #2e3029;display:grid;align-content:space-between;gap:10px;padding:12px 16px}.map{display:block;width:100%;max-width:204px;margin:0 auto}
.odock{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));border-top:1px solid #2e3029}.page .otool{display:flex;gap:10px;align-items:center;padding:7px 10px;border:0;background:none;color:var(--on-equip);text-align:left;cursor:pointer;min-width:0}.otool+.otool{border-left:1px solid #2e3029}.otool:hover{background:#ffffff0d}.otool[aria-pressed=true]{background:#ffffff1f}.otool svg{width:40px;height:46px;flex:none;overflow:visible}.otool b{font-size:15px}.otool small{display:block;color:var(--muted);font-size:12px;line-height:16px;white-space:nowrap}
.pn{display:grid;align-content:start}.ph{display:flex;align-items:center;gap:8px;padding:8px 14px 4px}.page .ph h2{font-size:14px}.ph>:nth-child(2){margin-left:auto}.page .ph .btn{min-height:30px;padding:0 10px;font-size:13px}
.ht{display:grid;grid-template-columns:86px minmax(0,1fr) 62px 62px;gap:12px;align-items:center;padding:3px 14px}.ht .name{display:flex;gap:8px;align-items:center}.ht .name .ic{color:var(--s)}.ht .sp svg{display:block;width:100%;height:32px;overflow:visible}.ht path{vector-effect:non-scaling-stroke}.ht .t{stroke:var(--line);stroke-dasharray:3 4;fill:none}.ht .u{stroke:var(--s);stroke-width:2;fill:none}.ht .f{fill:var(--s);opacity:.16}.ht>b{text-align:right}.page .ht .field{min-height:32px;text-align:right}
.ht:nth-of-type(1){--s:light-dark(#257de0,#338ced)}.ht:nth-of-type(2){--s:light-dark(#f47230,#e76624)}.ht:nth-of-type(3){--s:light-dark(#00b894,#00a888)}.ht:nth-of-type(4){--s:light-dark(#f2a600,#d28e05)}
.in{padding:8px 14px 12px}.scr .tabs button{min-height:36px!important;padding:0 12px!important}
.slide{display:grid;grid-template-columns:18px minmax(0,1fr) 40px;gap:12px;align-items:center;min-height:30px;color:var(--muted)}.slide b{color:var(--text);text-align:right}.rail2{position:relative;height:6px;background:var(--neutral-soft);border-radius:3px}.rail2 i{position:absolute;inset:0 auto 0 0;background:var(--accent);border-radius:3px}.rail2 u{position:absolute;top:-6px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:var(--accent);border:3px solid var(--surface);box-sizing:border-box}
.con{overflow:hidden;display:grid;grid-template-rows:minmax(0,1fr) auto;min-height:0}.con .screen{min-height:0;max-height:100%;padding:10px 14px;overflow:auto;align-self:end}.page .con .ask{padding:0 14px}.page .con .ask input{min-height:38px}
/* Macros */
.mg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) 340px;gap:12px;min-height:0}.mg .card{align-content:start;display:grid}.mg .card .ph{padding:10px 14px 8px}.page .mb{display:flex;align-items:center;gap:8px;min-height:42px;padding:0 14px;border:0;border-top:1px solid var(--rule);background:none;color:var(--text);cursor:pointer;text-align:left}.mb:hover{background:var(--hover)}.mb .muted{margin-left:auto;font-size:13px}.page .mb[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 16%,transparent);box-shadow:inset 3px 0 var(--accent)}
.sheet{padding:14px;display:grid;gap:14px;align-content:start}.sheet label{display:grid;gap:4px;font-size:13px;color:var(--muted)}.sheet code{display:block;padding:9px 12px;font:inherit}.page .sheet h3{font-size:13px;font-weight:400;color:var(--muted)}.sheet .acts .btn:first-child{flex:1}
.tree li{display:flex;gap:10px;padding:5px 0;border-bottom:1px solid var(--rule)}.tree li::before{content:"└";color:var(--muted)}.tree .deep{padding-left:2.5ch}.tree .muted{margin-left:auto}
.only,.ptabs{display:none}.side3{display:contents}.tl .acts.only{display:none}.pane{flex:1}.three{grid-template-rows:auto minmax(0,1fr) auto}.stage1,.mac1,.many1{grid-template-rows:auto minmax(0,1fr)}
/* ---- Sizes. The page is a size container, so these rules look at its width, height and shape. */
.page{container-type:size;height:100vh;overflow:hidden}.scr{height:100%}.st,.odock,.work .equip,.st .left{min-width:0}.odock{container:dock/inline-size}.tiles{overflow-y:auto}.spools{container-type:normal}
.side1 .tag{display:none}
@container dock (max-width:880px){.page .otool{padding:7px 8px;gap:8px}.otool .g{display:none}}
@container dock (max-width:640px){.page .otool{display:grid;justify-items:center;gap:0;padding:6px 0;text-align:center}.otool small{display:none}.otool svg{width:36px;height:42px}.otool b{font-size:13px}}
/* 4:3 and small laptops: the rail turns into icons */
@container (max-width:1300px){.scr{grid-template-columns:72px minmax(0,1fr)}.side1 .brand{justify-content:center;padding:0;font-size:0;gap:0}.page .side1 nav a{flex-direction:column;gap:2px;justify-content:center;min-height:46px;padding:4px 2px;font-size:11px;line-height:14px;position:relative}.side1 .full{display:none}.side1 .short{display:inline}.side1 .n{position:absolute;right:12px;top:4px}.side1 .foot{justify-content:center;padding:0}.side1 .clock{display:none}
.work{grid-template-columns:minmax(0,1fr) 288px}.st{grid-template-columns:minmax(0,1fr) 208px}.mg{grid-template-columns:repeat(3,minmax(0,1fr)) 288px}.mb .muted{display:none}.scr .tabs button{padding:0 9px!important}}
@container (max-width:1300px) and (max-height:700px){.page .side1 nav a{min-height:38px}.side1 nav+nav{margin-top:4px;padding-top:4px}.side1 nav{margin-top:6px}}
@container (max-width:1100px){.pane{padding:8px 12px 12px;gap:10px}.tl{padding:12px}.tl .acts .btn{padding:0 8px}.view2{--cw:40px}.tl .spools{gap:0}.big b{font-size:32px}.big span{font-size:18px}.big span small{margin-right:5px}.work,.col{gap:10px}.tl .spool svg{width:34px}}
@container (max-height:740px){.map{max-width:150px}.st .right{gap:6px;padding:8px 14px}.ht .sp svg{height:26px}.page .ht .field{min-height:28px}.mid{min-height:104px;gap:8px}.tl{gap:8px;padding-top:10px;padding-bottom:12px}}
@container (orientation:landscape) and (max-height:690px) and (min-height:521px){.st .map{display:none}.st .left{padding-top:8px;grid-template-rows:minmax(0,1fr) 26px}.page .otool{padding:3px 8px}.ht{padding-top:1px;padding-bottom:1px}.page .ht .field{min-height:25px}.ph{padding-top:5px}.page .ph .btn{min-height:28px}.in{padding:6px 12px 8px}.page .scr .btn{min-height:32px}.slide{min-height:26px}.pane{padding-top:6px;gap:8px}.col{gap:8px}.mid{min-height:0}.tl{grid-template-rows:22px minmax(80px,1fr) auto auto auto;gap:6px}.scr .lane{min-height:28px}.scr .day{padding:4px 14px}.big{line-height:28px}.big b{font-size:28px}.many .tl{grid-template-rows:22px minmax(50px,1fr) 28px!important}}
/* Portrait: phones and upright tablets. The printers go on top, the panes under each other. */
@container ((max-width:1100px) and (orientation:portrait)) or ((max-width:760px) and (min-height:521px)){
.scr{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.page .scr .btn{min-height:44px}.page .scr .btn.sq{width:44px}
.side1{padding:0}.side1 .brand,.side1 .foot,.side1 nav+nav{display:none}.side1.solo1{display:none}.side1.solo1+div{grid-row:2}.side1 nav{margin:0;display:flex;overflow-x:auto;scrollbar-width:none}.page .side1 nav a{flex:1 0 auto;flex-direction:row;justify-content:center;min-height:46px;padding:0 9px;gap:7px;font-size:14px}.page .side1 nav a[aria-current]{box-shadow:inset 0 -3px var(--accent)}.side1 .n{position:static;margin:0}
.strip{display:flex;flex:none;overflow-x:auto;scrollbar-width:none;background:var(--surface);box-shadow:var(--e1);padding:0 6px}.page .strip a span{display:none}.page .strip a[aria-current] span{display:inline}.page .strip a{flex:1 1 auto;justify-content:center;gap:8px;display:flex;align-items:center;min-height:44px;padding:0 6px;white-space:nowrap;color:var(--muted);text-decoration:none;border-bottom:2px solid transparent}.page .strip a[aria-current=page]{color:var(--accent);font-weight:700;border-color:var(--accent)}
.pane{padding:8px;gap:8px}.hd.solo,.wide-only{display:none!important}.only,.tl .acts.only{display:flex}.pane.three,.pane.stage1{grid-template-rows:minmax(0,1fr) auto}.pane.many1{grid-template-rows:minmax(0,1fr)}
.tiles{grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(min-content,1fr)}.tl{margin:0 0 -1px;border-left:0;border-bottom:1px solid #2e3029;grid-template-columns:minmax(0,1fr) 126px;grid-template-rows:22px minmax(74px,1fr) auto;gap:6px 12px;padding:8px 12px}.tl.first{order:-1}
.tl h2{grid-column:1/-1}.tl .view2{grid-row:2;grid-column:1;--cw:38px}.tl .side3{grid-row:2;grid-column:2;display:grid;align-content:space-between;gap:4px}.tl .big{display:grid;line-height:26px}.tl .big b{font-size:28px}.tl .big span{font-size:17px}.tl .mid{grid-column:1/-1;min-height:0;gap:6px}.tl .spools{gap:0}.tl .spool{display:flex;align-items:center;gap:3px;font-size:11px}.tl .spool svg{width:24px;height:30px;flex:none}.tl .heats{grid-template-columns:1fr 1fr;gap:12px}.tl .alarm{min-height:30px}.tl .acts{gap:6px}.page .tl .acts .btn{padding:0;gap:0}.tl .acts .btn:not(.sq){font-size:0}
.scr .day{padding:4px 10px}.scr .lane{grid-template-columns:34px minmax(0,1fr);min-height:22px;padding:0;gap:8px}.lane .full{display:none}.lane .short{display:inline}.scr .track{height:20px}.scr .track i{height:14px;bottom:3px;font-size:0;padding:0}.scr .track span{bottom:0}.scr .hours{margin-left:42px;margin-top:2px}.hours .odd{display:none}
.tiles.many{grid-template-columns:1fr 1fr;grid-auto-rows:minmax(150px,1fr)!important}.many .tl{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:20px minmax(0,1fr) 28px!important;border-left:1px solid #2e3029;padding:8px 10px}.many .tl .view2{--cw:26px;gap:6px}.many .tl h2{gap:6px;font-size:14px}.many .tl .big{display:flex;grid-column:1;grid-row:3;line-height:26px}.many .tl .big b{font-size:22px}.many .tl .big b small{font-size:14px}.many .tl .big span{font-size:15px}.many .tl .big span small,.many .tl h2 .end{display:none}
.work{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}.work>.col:last-child{display:none}.st{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}.st .left{padding:8px 8px 0;grid-template-rows:minmax(80px,1fr) 30px}.st .left .view2{--cw:52px}.camtabs{padding:0 0 0 62px}.st .right{border:0;border-top:1px solid #2e3029;padding:8px 12px;gap:6px}.st .map{display:none}.gs{display:grid;gap:2px}
.ptabs{display:flex;border-bottom:1px solid var(--border)}.page .ptabs button{flex:1 1 0;display:grid;place-items:center;min-height:44px;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted)}.page .ptabs button[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
.page .ht{grid-template-columns:78px minmax(0,1fr) 58px 58px;gap:8px;padding:3px 10px}.page .ht .field{min-height:38px}.ph.heat-h h2{display:none}.ph.heat-h{padding:8px 10px}.page .ph.heat-h .btn{flex:1;min-height:40px;padding:0 6px}.ph.heat-h>:nth-child(2){margin-left:0}
.stopbar .acts .btn:not(.sq){flex:1}.stopbar .acts{width:100%;margin:0;flex-wrap:nowrap}
.mg{grid-template-columns:minmax(0,1fr);gap:0;align-content:start;position:relative;overflow-y:auto}.mg .card{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:none;box-shadow:none}.mg .card .ph{grid-column:1/-1;padding:6px 4px 0}.page .mg .mb{border:1px solid var(--line);border-radius:4px;min-height:44px;padding:0 10px}.mac1{position:relative}.mg{position:static}.page .mg .sheet{position:absolute;grid-template-columns:minmax(0,1fr);left:0;right:0;bottom:0;background:var(--surface);box-shadow:0 -8px 24px #000a;border-radius:10px 10px 0 0;gap:10px;padding:12px}.sheet .xtra{display:none}.find{grid-template-columns:minmax(0,1fr);gap:4px}.page .find .field{min-height:44px}}
@container (min-width:700px) and (orientation:portrait){.page .strip a span{display:inline}}
/* An upright tablet has room for all the controls */
@container (min-width:700px) and (max-width:1100px) and (min-height:1000px) and (orientation:portrait){.mg{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.mg .card:not(.sheet){grid-template-columns:minmax(0,1fr)}.work{grid-template-rows:minmax(0,1fr) auto}.work>.col:last-child{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto!important}.con{height:150px}.ptabs{display:none}.tl{grid-template-columns:minmax(0,1fr) 200px}.tl .spool svg{width:32px;height:38px}.tl .spool{font-size:13px}.tiles.many{grid-auto-rows:minmax(0,1fr)!important}.st .left .view2{--cw:80px}.camtabs{padding-left:90px}.sheet .xtra{display:block}}
/* Small phones */
@container (max-width:760px) and (max-height:740px) and (min-height:521px){.three .day,.tl .heats{display:none}.pane.three{grid-template-rows:minmax(0,1fr)}.gs{grid-template-columns:repeat(3,auto);justify-content:space-between}.gs .hb{display:none}.page .gs .gauge{grid-template-columns:18px auto;gap:6px}.gs .gauge b{min-width:0}.st .left{grid-template-rows:minmax(56px,1fr) 24px}.page .otool{padding:2px 0}.big{line-height:28px}.big b{font-size:26px}.page .ptabs button{min-height:40px}.page .ht .field{min-height:32px}.page .ph.heat-h .btn{min-height:36px}.ph.heat-h{padding:4px 8px}.sheet .tree,.sheet h3{display:none}}
@container (max-width:400px){.camtabs .key{display:none}}
@container (min-width:1301px) and (max-width:1420px){.mb .muted{display:none}}
@container (max-width:350px){.page .mg .mb{font-size:12px;padding:0 6px}.page .side1 nav a{padding:0 6px}.page .ht{grid-template-columns:62px minmax(0,1fr) 52px 48px}.tl .spool{display:grid;gap:0}.page .ph.heat-h .btn{font-size:12px}.page .ph.heat-h .btn .ic{display:none}.camtabs{gap:9px}.camtabs .key:last-child{display:none}.gs .gauge small{display:none}.tl{grid-template-columns:minmax(0,1fr) 112px}.tl .big span small{margin-right:3px;font-size:12px}.tl .big span{font-size:15px}}
@container (max-width:760px) and (max-height:660px) and (min-height:521px){.ph.heat-h{display:none}}
@container (max-width:760px) and (max-height:600px) and (min-height:521px){.st .gs,.ht:nth-of-type(4){display:none}}
/* A phone on its side: the picture on the left, one pane of controls on the right */
@container ((orientation:landscape) and (max-height:520px)) or ((orientation:landscape) and (min-width:761px) and (max-width:960px) and (max-height:690px)){
.scr{grid-template-columns:60px minmax(0,1fr)}.side1{overflow-y:auto;scrollbar-width:none;padding:4px 0}.side1 .brand,.side1 .foot,.side1 .clock{display:none}.side1 nav{margin:0}.side1 nav+nav{margin-top:2px;padding-top:2px}
.hd.solo{display:none}.pane{padding:6px 8px;gap:6px}.three .day,.tl .mid,.tl h2 .end{display:none}.pane.three,.pane.many1{grid-template-rows:minmax(0,1fr)}.pane.stage1{grid-template-rows:minmax(0,1fr) auto}.pane.mac1{grid-template-rows:auto minmax(0,1fr)}
.tl{grid-template-rows:22px minmax(60px,1fr) auto auto;padding:8px 10px}.big{line-height:26px}.big b{font-size:24px}.big span{font-size:16px}.many .tl{padding:4px 8px;gap:3px;grid-template-rows:20px minmax(0,1fr) 22px!important}.many .tl .big{line-height:22px}.many .tl .big b{font-size:18px}.many .tl .big b small,.many .tl .big span small{display:none}.many .tl .big span{font-size:14px}.many .tl .view2{--cw:22px;gap:6px}.many .tl .end{display:none}
.work{grid-template-columns:minmax(0,1fr)}.work>.col:last-child{display:none}.work>.col:first-child{grid-template-columns:minmax(0,1fr) minmax(0,.85fr);grid-template-rows:minmax(0,1fr)!important}.st{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}.st .left{padding:6px 6px 0;grid-template-rows:minmax(0,1fr) 24px}.st .left .view2{--cw:40px}.camtabs{padding-left:50px}.st .right{border:0;padding:0 10px 2px}.st .map,.st .gs{display:none}.page .otool{padding:2px 0}
.ptabs{display:flex;border-bottom:1px solid var(--border)}.page .ptabs button{flex:1 1 0;display:grid;place-items:center;min-height:38px;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted)}.page .ptabs button[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}.ph.heat-h h2{display:none}.page .ph.heat-h .btn{flex:1;padding:0 4px}.page .ht{grid-template-columns:72px minmax(0,1fr) 54px 50px;gap:8px;padding:2px 10px}
.stopbar{display:flex}.stopbar .acts{width:100%;margin:0;flex-wrap:nowrap}.stopbar .acts .btn:not(.sq){flex:1}.page .scr .btn{min-height:36px}
.mg{grid-template-columns:repeat(3,minmax(0,1fr)) 220px;gap:6px;overflow-y:auto}.page .mb{min-height:38px;padding:0 8px;font-size:13px}.sheet{padding:8px;gap:8px}.sheet code,.sheet .xtra,.sheet .tree,.sheet h3{display:none}.find{grid-template-columns:180px minmax(0,1fr);gap:10px}}
@container (orientation:landscape) and (max-width:840px) and (max-height:520px){.page .tl .acts .btn:not(.sq){font-size:0;gap:0;padding:0}.camtabs .key{display:none}.page .ht{grid-template-columns:54px minmax(0,1fr) 52px 46px;gap:6px}.mg{grid-template-columns:repeat(3,minmax(0,1fr)) 180px}.page .mb{font-size:12px;padding:0 5px}.tl .big span small{display:none}}
@container (orientation:landscape) and (max-width:960px) and (min-height:521px) and (max-height:690px){.mg{grid-template-columns:repeat(3,minmax(0,1fr)) 200px}.page .mb{font-size:12px;padding:0 6px}.page .tl .acts .btn{padding:0 6px}.page .tl .acts .btn:not(.sq){gap:4px;font-size:13px}.page .tl .acts .btn.sq{width:34px}}
@container (orientation:landscape) and (min-width:961px) and (max-height:620px){.side1 .brand,.side1 .foot{display:none}.side1{padding:2px 0}.page .side1 nav a{min-height:36px;padding:2px}.side1 nav,.side1 nav+nav{margin-top:2px}}
'''
I={'wave':'<path d="M2 10h2l2-6 3 13 3-10 2 5 1-2h3"/>','power':'<path d="M6 5a7 7 0 1 0 8 0M10 2.500V10"/>','home':'<path d="M3 9.500L10 3l7 6.500M5 8.500V17h10V8.500"/>','folder':'<path d="M2 5h6l2 2h8v9H2z"/>','mesh':'<path d="M3 3h14v14H3zM3 10h14M10 3v14"/>','past':'<path d="M4 6a7.500 7.500 0 1 1-1.500 4M4 2.500V6h3.500M10 6v4l3 2"/>','chip':'<path d="M5 5h10v10H5zM8 2v3M12 2v3M8 15v3M12 15v3M2 8h3M2 12h3M15 8h3M15 12h3"/>','layers':'<path d="M10 3l8 4-8 4-8-4zM2 11l8 4 8-4M2 14.500l8 4 8-4"/>','macro':'<path d="M3 4h14v12H3zM8 8l4 2-4 2z"/>','move':'<path d="M10 2v16M2 10h16M7.500 4.500L10 2l2.500 2.500M7.500 15.500L10 18l2.500-2.500M4.500 7.500L2 10l2.500 2.500M15.500 7.500L18 10l-2.500 2.500"/>','term':'<path d="M2 4h16v12H2zM5 8l2.500 2L5 12M10 13h4"/>','pause':'<path d="M7 4v12M13 4v12"/>','play':'<path d="M6 4l10 6-10 6z" fill="currentColor"/>','x':'<path d="M5 5l10 10M15 5L5 15"/>','stop':'<path d="M7 2.500h6L17.500 7v6L13 17.500H7L2.500 13V7zM10 6v5M10 13.800v.2"/>',
'nozzle':'<path d="M5 3h10v7l-3.500 3.500V17h-3v-3.500L5 10z"/>','bed':'<path d="M2 15h16M4 11c1.500-1.500 1.500-3 0-4.500M10 11c1.500-1.500 1.500-3 0-4.500M16 11c1.500-1.500 1.500-3 0-4.500"/>','box':'<path d="M3 3h14v14H3zM3 7h14"/>','add':'<path d="M10 4v12M4 10h12"/>','heat':'<path d="M10 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z"/>',
'load':'<path d="M10 2v10M6 8l4 4 4-4M4 17h12"/>','clock':'<circle cx="10" cy="10" r="7.500"/><path d="M10 6v4l3 2"/>','spool':'<circle cx="10" cy="10" r="7.500"/><circle cx="10" cy="10" r="2.500"/>','ok':'<path d="M4 10l4 4 8-9"/>','git':'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="15" r="2"/><circle cx="14" cy="7" r="2"/><path d="M6 7v6M14 9c0 3-8 1-8 4"/>',
'speed':'<path d="M3 15a7.500 7.500 0 1 1 14 0M10 12l4-5"/>','flow':'<path d="M10 2c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z"/>','fan':'<circle cx="10" cy="10" r="2"/><path d="M10 8c-2-3 0-6 3-5 1 2-1 4-3 5M12 10c3-2 6 0 5 3-2 1-4-1-5-3M10 12c2 3 0 6-3 5-1-2 1-4 3-5M8 10c-3 2-6 0-5-3 2-1 4 1 5 3"/>','air':'<path d="M2 7h10a2.500 2.500 0 1 0-2.500-2.500M2 11h13a2.500 2.500 0 1 1-2.500 2.500M2 15h6"/>','light':'<path d="M7 14a5.500 5.500 0 1 1 6 0v2H7zM8 18.500h4"/>','warn':'<path d="M10 3l8 14H2zM10 8v4M10 14.500v.2"/>'}
ic=lambda n:f'<svg class="ic" viewBox="0 0 20 20" aria-hidden="true">{I[n]}</svg>'
sq=lambda n,t,k='':f'<button class="btn sq {k}" aria-label="{t}" title="{t}">{ic(n)}</button>'
ib=lambda n,t,k='':f'<button class="btn {k}">{ic(n)}{t}</button>'
def ring(p,c): return f'<svg class="ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.500" fill="none" stroke="#44473d" stroke-width="4"/>'+(f'<circle cx="10" cy="10" r="7.500" fill="none" stroke="{c}" stroke-width="4" stroke-dasharray="{p*.471:.1f} 99"/>' if p else '')+'</svg>'
def spool(n,c,left,on=False,warm=False):
    C=2*math.pi*16
    a=f'<circle cx="22" cy="22" r="16" fill="none" stroke="#2e3029" stroke-width="8"/>'
    if c: a+=f'<circle cx="22" cy="22" r="16" fill="none" stroke="{c}" stroke-width="8" stroke-dasharray="{C*left/100:.1f} 200" transform="rotate(-90 22 22)"/>'
    if on: a+='<path d="M16 45h12l-6 7z" fill="#ecede7"/>'
    if warm: a+='<path d="M16 46h12l-6 6z" fill="none" stroke="#ecede7" stroke-width="1.500" stroke-dasharray="2 2"/>'
    return f'<svg viewBox="0 0 44 52" role="img" aria-label="Tool {n}, {str(left)+" percent of the spool left" if c else "empty"}">{a}<text x="22" y="27" text-anchor="middle" font-size="14" font-weight="700" fill="{"#ecede7" if c else "#8b8e82"}">{n}</text></svg>'
def core(col,at,n=60,seed=1,w=52,plain=False):
    random.seed(seed); o=[]; H=300; k=H/n
    for i in range(n):
        wd=w*(.62+.3*math.sin(i/7+seed)*.6+random.uniform(-.06,.06)); 
        if i<3: wd=w*.98
        done=i<n*at/100; c=col(i/n)
        o.append(f'<rect x="{w-wd:.1f}" y="{H-(i+1)*k+.6:.1f}" width="{wd:.1f}" height="{k-1.2:.1f}" fill="{c}" opacity="{1 if done else .24}"/>')
    y=H*(1-at/100); o.append(f'<path d="M0 {y:.1f}H{w}" stroke="#ecede7" stroke-width="2" vector-effect="non-scaling-stroke"/>')
    return f'<svg class="core" viewBox="0 0 {w} {H}" preserveAspectRatio="none" role="img" aria-label="{at} percent of the layers are printed">{"".join(o)}</svg>'
C24=lambda f:FIL['yellow'] if f>.8 else FIL['white'] if .2<f<.25 else FIL['blue']
def heat(i,now,tg,mx,n):
    return f'<div class="heat"><span aria-label="{n}" role="img" class="iq">{ic(i)}</span><div class="hb"><i style="width:{100*now/mx:.0f}%;--h:{max(0,min(100,(now-25)/(mx*.8-25)*100)):.0f}%"></i>'+(f'<u style="left:{100*tg/mx:.0f}%"></u>' if tg else '')+f'</div><b>{now}°</b></div>'
cam=lambda k:scene(k,'').replace('<svg ','<svg class=cam ',1)
v2=lambda k,co,cw='':f'<div class="view2 {"" if co else "bare"}" {cw}>'+(f'<div>{co}</div>' if co else '')+f'<div>{cam(k) if k and k!="g" else gview() if k else "<div class=\"cam none\">✖</div>"}</div></div>'
AM='#f2a45c'
PS=[('All','Overview',None,''),('2.4','Voron 2.4',62,FIL['blue']),('V0.2','Voron V0.2',0,''),('E3','VIRTU E3',31,AM)]
PI=['nozzle','folder','macro','layers','wave','past','term','chip']
def shell(cur,body,pg=0,ps=PS):
    one=len(ps)==1
    a=''.join(f'<a href="#" {"aria-current=true" if i==cur else ""}>{ring(p,c) if p is not None else ic("box")}<span class="full">{t}</span><span class="short">{s}</span>'+('<span class="n" aria-label="Needs you">!</span>' if c==AM else '')+'</a>' for i,(s,t,p,c) in enumerate(ps))
    pgs=''.join(f'<a href="#" {"aria-current=page" if i==pg else ""}>{ic(PI[i])}<span class="full">{x}</span><span class="short">{x.replace("Bed ","").capitalize()}</span></a>' for i,x in enumerate(PAGES)) if cur or one else ''
    strip='<nav class="strip" aria-label="Pages">'+''.join(f'<a href="#" aria-label="{x}" {"aria-current=page" if i==pg else ""}>{ic(PI[i])}<span>{x}</span></a>' for i,x in enumerate(PAGES))+'</nav>' if pgs else ''
    return f'<div class="equip side1{' solo1' if one else ''}"><a class="brand" href="#" style="text-decoration:none">{h.LOGO}Planar</a>'+('' if one else f'<nav aria-label="Printers">{a}</nav>')+(f'<nav aria-label="Pages">{pgs}</nav>' if pgs else '')+f'<div class="foot"><span class="ok">● live</span><span class="clock">17:30</span></div></div><div style="display:flex;flex-direction:column;min-height:0">{strip}{body}</div>'
big=lambda p,left,at:f'<div class="big"><b>{p}<small>%</small></b><span><small>{left}</small>{at}</span></div>'
free=lambda t:f'<div class="big"><b class="free">Free</b><span><small>since</small>{t}</span></div>'
SP=[(0,'red',80,38,0,0),(1,'green',45,41,0,0),(2,'blue',62,245,1,0),(3,'yellow',28,150,0,1),(4,'white',91,36,0,0),(5,'',0,35,0,0)]
def spools(l): return '<div class="spools">'+''.join(f'<div class="spool {"on" if on else ""}">{spool(n,FIL.get(c),left,on,w)}{t}°</div>' for n,c,left,t,on,w in l)+'</div>'
def seg(a,b,c,t='',k=''): return f'<i class="{k}" style="left:{h.X(a):.1f}%;width:{h.X(b)-h.X(a)-.2:.1f}%;--c:{FIL[c]}" title="{t}">{t}</i>'
def tile(name,file,view,bg,mid,acts,cls=''):
    return f'<section class="tl {cls}"><h2>{name}<span class="end">{file}</span></h2>{view}<div class="side3">{bg}<div class="acts only">{acts}</div></div><div class="mid">{mid}</div><div class="acts wide-only">{acts}</div></section>'
def overview():
    git=f'<span class="git" title="2 calibration values are not in git yet">{ic("git")}2</span>'
    b=tile('Voron 2.4'+git,'dock_brackets_x6',v2('print',core(C24,62)),big(62,'1 h 12','18:42'),spools(SP)+'<div class="heats">'+heat('bed',100,100,120,'Bed')+heat('box',48,0,120,'Chamber')+'</div>',ib('pause','Pause')+sq('x','Cancel print'))
    b+=tile('Voron V0.2','<span class="free">✔</span>',v2('empty',''),free('11:05'),spools([(0,'green',73,24,0,0)])+'<div class="heats">'+heat('bed',23,0,120,'Bed')+'</div>',ib('add','Print','primary')+sq('heat','Preheat'))
    b+=tile('VIRTU E3','cable_duct_long',v2('pause',core(lambda f:FIL['coral'],31,seed=3)),big(31,'3 h 38','<span class="warn" title="Paused">'+ic('pause')+'</span>'),f'<div class="alarm">{ic("warn")}Filament ran out<span>32 min</span></div><div class="heats">'+heat('nozzle',210,210,280,'Nozzle')+heat('bed',60,60,120,'Bed')+'</div>',ib('load','Load')+ib('play','Resume','primary')+sq('x','Cancel print'),'first')
    lanes=[('2.4','Voron 2.4',seg(8.33,12.83,'white','skirt_panels')+seg(15.55,17.5,'blue','dock_brackets')+seg(17.5,18.7,'blue','','todo')+seg(18.8,20.6,'red','tool_dock','q')+seg(20.7,23.2,'red','tool_dock','q')),
      ('V0.2','Voron V0.2',seg(9.67,11.08,'green','idler_arm')),
      ('E3','VIRTU E3',seg(9,10.17,'coral','','x')+'<span class="danger" style="left:%.1f%%">✖</span>'%h.X(10.17)+seg(15.33,16.97,'coral','cable_duct')+seg(17.55,21.1,'coral','','todo'))]
    hrs=''.join(f'<span class="{"end" if x==24 else "odd" if x%4 or x==16 else ""}" style="left:{h.X(x)}%">{x:02d}</span>' for x in (8,10,12,14,16,20,22,24))+f'<b style="left:{h.X(17.5):.1f}%">17:30</b>'
    day='<div class="card day" role="group" aria-label="Today">'+''.join(f'<div class="lane"><span><span class="full">{n}</span><span class="short">{sh}</span></span><div class="track">{t}</div></div>' for sh,n,t in lanes)+f'<div class="hours" aria-hidden="true">{hrs}</div></div>'
    tally=f'<div class="tally" aria-label="Today"><span title="Prints done today">{ic("ok")}<b>2</b></span><span title="Failed today">{ic("x")}<b>1</b></span><span title="Hours printed today">{ic("clock")}<b>10.6</b>h</span><span title="Filament used today">{ic("spool")}<b>214</b>g</span></div>'
    return shell(0,f'<main class="pane three"><header class="hd solo"><h1>Today</h1>{tally}</header><div class="equip tiles" style="--n:3">{b}</div>{day}</main>')
def bedmap():
    o='<rect x="4" y="4" width="192" height="192" fill="#131411" stroke="#44473d"/>'
    for y in range(6):
        for x in range(6):
            v=math.sin(x*.9)*math.cos(y*.7); o+=f'<rect x="{4+x*32}" y="{4+y*32}" width="32" height="32" fill="{"#e76624" if v>0 else "#338ced"}" opacity="{abs(v)*.22:.2f}"/>'
    for i,(x,y) in enumerate(((40,52),(84,52),(128,52),(40,104),(84,104),(128,104))):
        s='fill="#4b8df0"' if i!=5 else 'fill="none" stroke="#8b8e82" stroke-dasharray="3 3"'
        o+=f'<path d="M{x} {y}h32v14h-18v22h-14z" {s} opacity=".95"/>'
    return f'<svg class="map" viewBox="0 0 200 200" role="img" aria-label="The bed from above: six parts, one of them skipped, and the nozzle">{o}<path d="M100 0v200M0 66h200" stroke="#ecede7" opacity=".35"/><circle cx="100" cy="66" r="6" fill="#ecede7" stroke="#0b0c09" stroke-width="2"/></svg>'
def gauge(i,v,u,p,n): return f'<div class="gauge"><span class="iq" role="img" aria-label="{n}" title="{n}">{ic(i)}</span><div class="hb"><i style="width:{p}%"></i></div><b>{v} <small>{u}</small></b></div>'
def printer(gc=False,solo=False):
    tools=''.join(f'<button class="otool" aria-pressed="{"true" if on else "false"}">{spool(n,FIL.get(c),left,on,w)}<span><b>{t}°</b><small>{m.split()[0]}<span class="g"> {' '.join(m.split()[1:])}</span></small></span></button>' for (n,c,left,t,on,w),m in zip(SP,('PLA 800 g','PLA 450 g','ABS 620 g','PETG 280 g','ASA 910 g','empty')))
    tt=''
    for n,i,now,g,f,lo,hi,s in (('T2','nozzle','244.8°','245',lambda i:245 if i>42 else 150+95*max(0,(i-22)/20) if i>22 else 150,120,260,1),('T3','nozzle','150.1°','150',lambda i:150+95*math.exp(-max(0,i-30)/14),120,260,2),('Bed','bed','100.0°','100',lambda i:100,60,115,3),('Air','box','48.2°','',lambda i:48-6*math.exp(-i/40),38,52,4)):
        tt+=f'<section class="ht"><span class="name">{ic(i)}{n}</span><div class="sp">{spark(f,lo,hi,float(g) if g else 0,s)}</div><b>{now}</b>'+(f'<input class="field" aria-label="{n} target" value="{g}">' if g else '<span></span>')+'</section>'
    slide=lambda i,v,n:f'<div class="slide"><span class="iq" role="img" aria-label="{n}" title="{n}">{ic(i)}</span><div class="rail2"><i style="width:{v}%"></i><u style="left:{v}%"></u></div><b>{v}%</b></div>'
    mac=''.join(btn(m) for m in ('Load…','Unload…','Clean…','Tool offsets'))
    ct=h.CT[gc].replace('&gt; ','')
    acts=f'<div class="acts">{ib("pause","Pause","primary")}{sq("x","Cancel print")}{ib("stop","Stop","bad")}</div>'
    pt='<div class="ptabs" role="group" aria-label="Controls">'+''.join(f'<button aria-pressed="{"true" if k==0 else "false"}" aria-label="{t}">{ic(i)}</button>' for k,(i,t) in enumerate((('heat','Heat'),('macro','Macros'),('move','Move and nozzle height'),('fan','Fans and lights'),('term','Console'))))+'</div>'
    body=f'''<main class="pane stage1"><header class="hd solo"><h1>Voron 2.4</h1><span class="muted">dock_brackets_x6</span>{acts}</header>
<div class="work"><div class="col" style="grid-template-rows:minmax(0,1fr) auto"><div class="equip" style="display:grid;grid-template-rows:minmax(0,1fr) auto"><div class="st"><div class="left">{v2("g" if gc else "print",core(C24,62,n=100,w=80),'style="--cw:80px"' if 0 else '')}<div class="camtabs">{ct}</div></div><div class="right">{big(62,"1 h 12","18:42")}{bedmap()}<div class="gs">{gauge("layers","74","/ 120",62,"Layer")}{gauge("speed","182","mm/s",61,"Speed")}{gauge("flow","14.2","mm³/s",59,"Flow")}</div></div></div><div class="odock">{tools}</div></div>
<div class="card pn">{pt}<div class="ph heat-h"><h2>Heat</h2>{btn("PLA")}{btn("PETG")}{btn("ABS")}{ib("x","Cool")}</div>{tt}<div style="height:8px"></div></div></div>
<div class="col" style="grid-template-rows:auto auto auto minmax(0,1fr)"><div class="card pn">{tabs(["Pinned","Filament","Calibrate","Care"],0)}<div class="in grid2" style="padding-top:12px">{mac}</div></div>
<div class="card pn"><div class="ph"><h2>Nozzle height</h2><b>−0.020 mm</b></div><div class="in grid4">{btn("−.01")}{btn("−.005")}{btn("+.005")}{btn("+.01")}</div></div>
<div class="card in">{slide("fan",60,"Part fan")}{slide("air",80,"Nevermore")}{slide("light",40,"Case light")}</div>
<div class="equip con"><div class="screen"><span>17:28:04</span> SELECT_TOOL T=2<br><span>17:28:19</span> Tool 2 is on the shuttle<br><span>17:28:20</span> M104 T3 S150</div><label class="ask"><span class="muted">&gt;</span><input aria-label="G-code" placeholder="G-code"></label></div></div></div><div class="only stopbar">{acts}</div></main>'''
    return shell(0 if solo else 1,body,0,PS[1:2] if solo else PS)
def many():
    o=''
    for n,s,st,tone,k,p,fil,f,l1,l2 in h.MANY:
        bg=f'<div class="big"><b>{p}<small>%</small></b><span>{l2 or "<span class=warn>"+ic("warn")+"</span>"}</span></div>' if p else free(l2) if k else '<div class="big"><b class="danger">Gone</b><span><small>since</small>16:12</span></div>'
        o+=f'<a href="#" class="tl" style="text-decoration:none;grid-template-rows:24px minmax(80px,1fr) auto">'+f'<h2>{n}<span class="end">{f if p else ""}</span></h2>{v2(k,core(lambda _,c=fil:c,p,seed=len(n)) if p else "")}{bg}</a>'
    ps=[PS[0]]+[(s,n,p,AM if tone in('warn','danger') else fil) for n,s,st,tone,k,p,fil,*_ in h.MANY]
    tally=f'<div class="tally"><span title="Printing">{ic("play")}<b>4</b></span><span class="free" title="Free">{ic("ok")}<b>2</b></span><span class="warn" title="Need you">{ic("warn")}<b>2</b></span></div>'
    return shell(0,f'<main class="pane many1"><header class="hd solo"><h1>Now</h1>{tally}</header><div class="equip tiles many" style="--n:4;grid-auto-rows:minmax(0,1fr)">{o}</div></main>',0,ps)
def macros():
    o=''
    for g,n,l in h.G:
        o+=f'<div class="card"><div class="ph"><h2>{g}</h2></div>'+''.join(f'<button class="mb" aria-pressed="{"true" if m=="Load filament" else "false"}" title="{d}">{m}{"…" if a else ""}<span class="muted">{a}</span></button>' for m,d,a in l)+'</div>'
    f=lambda n,v,ph='':f'<label>{n}<input class="field" value="{v}" placeholder="{ph}"></label>'
    sheet=f'<div class="card sheet"><h2>Load filament</h2><div class="grid2">{f("Temp","240")}{f("Length","","50")}</div><code class="equip"><span><span class="muted">&gt;</span> LOAD_FILAMENT TEMP=240</span></code><div class="acts">{ib("play","Run","primary")}{btn("Unpin")}</div><div><h3>Runs</h3><ul class="tree"><li><a href="#" class="link">_HEAT_FOR_FILAMENT</a><span class="muted">temp</span></li><li><a href="#" class="link">_PARK</a><span class="muted">lift</span></li><li class="deep"><a href="#" class="link">_RETRACT</a><span class="muted">length</span></li></ul></div><div class="xtra"><h3 style="margin-bottom:8px">Variables, until Klipper restarts</h3><div class="grid2">{f("_PARK x","−1")}{f("_PARK y","−1")}</div></div></div>'
    return shell(1,f'<main class="pane mac1"><div class="find"><input class="field" aria-label="Find a macro" placeholder="Find a macro">{tabs(["All","Pinned","Filament","Calibrate","Care","Helpers"],0)}</div><div class="mg">{o}{sheet}</div></main>',2)
t=open(P+'theme.css').read()
i=t.index('/* Pragmasevka, SIL'); open(P+'theme.css','w').write(t[:i]+css+t[i:])
def out(f,ti,w,hh,b,d):
    h.out(f,ti,w,hh,b,d); q=P+f+'.dc.html'; x=open(q).read()
    x=x.replace(f'<div class="shell" style="min-height:{hh}px">','<div class="scr">').replace(f' style="min-height:{hh}px">','>',1); open(q,'w').write(x)
o,p,m=overview(),printer(),macros()
D,F=810,844
for a in [('Main','Overview, dark',1440,D,o,1),('OverviewLight','Overview, light',1440,D,o,0),('Printer','One printer, dark',1440,D,p,1),('PrinterLight','One printer, light',1440,D,p,0),('OverviewPhone','Overview, phone',390,F,o,1),('PrinterPhone','One printer, phone',390,F,p,1),('Macros','Macros, dark',1440,D,m,1),('MacrosLight','Macros, light',1440,D,m,0),('MacrosPhone','Macros, phone',390,F,m,1),('Overview43','Overview, 4:3',1024,768,o,1),('Printer43','One printer, 4:3',1024,768,p,1),('PrinterGcode','G-code view',1440,D,printer(True),1),('PrinterOnly','A single printer',1440,D,printer(solo=True),1),('OverviewMany','Eight printers',1440,D,many(),1),('OverviewManyPhone','Eight printers, phone',390,F,many(),1)]: out(*a)
