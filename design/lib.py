import json,math,random
import os
R=os.path.dirname(os.path.abspath(__file__))+'/project/'
def page(path,title,w,h,bg,ink,body,fixed=False,extra='',link='inherit'):
    root=(f'width:{w}px;height:{h}px;overflow:hidden;' if fixed else 'width:100%;min-height:100%;')+f'box-sizing:border-box;background:{bg};color:{ink};font:14px/1.4 system-ui,-apple-system,\'Segoe UI\',Roboto,sans-serif;'
    open(R+path,'w').write(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0;background:{bg}}}
a{{color:{link};text-decoration:none}}a:hover{{text-decoration:underline}}
button,input{{font:inherit}}
{extra}
</style>
</helmet>
<div style="{root}">{body}</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{ renderVals() {{ return {{}}; }} }}
</script>
</body>
</html>
''')
TOOLS=[('T0','#e5484d',38),('T1','#3fb865',41),('T2','#4b8df0',245),('T3','#f0b429',150),('T4','#f4f5f6',36),('T5','#3b4147',35)]
def scene(kind,style,light='#cfd8de'):
    # A drawn stand-in for a camera picture: bed, gantry, toolhead and a part.
    part={'print':'<g><path d="M250 268l70-22 70 22-70 24z" fill="#5b9df5"/><path d="M250 268v-44l70-22v44z" fill="#2f6fd0"/><path d="M390 268v-44l-70-22v44z" fill="#4584e4"/><path d="M250 224l70-22 70 22-70 24z" fill="#7fb4fb"/><path d="M250 268l70 24v-44l-70-24z" fill="#3a7bdc"/><path d="M390 268l-70 24v-44l70-24z" fill="#5592ee"/><path d="M430 276l44-14 44 14-44 15zM430 276v-26l44 15v26zM518 276v-26l-44 15v26z" fill="#3a7bdc"/><path d="M430 250l44-14 44 14-44 15z" fill="#7fb4fb"/></g>',
     'empty':'','pause':'<g><path d="M285 262c0-9 16-16 35-16s35 7 35 16v-60c0-9-16-16-35-16s-35 7-35 16z" fill="#c9563c"/><ellipse cx="320" cy="202" rx="35" ry="16" fill="#ee8a6c"/><ellipse cx="320" cy="202" rx="22" ry="9" fill="#a8432c"/><path d="M285 262c0 9 16 16 35 16s35-7 35-16v-60c0 9-16 16-35 16s-35-7-35-16z" fill="#d9664a"/></g>'}[kind]
    x,y={'print':(332,206),'empty':(110,120),'pause':(520,118)}[kind]
    return f'''<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Drawn stand-in for the camera picture" style="display:block;{style}"><rect width="640" height="360" fill="#20262b"/><path d="M0 0h640v250H0z" fill="#2b3238"/><path d="M0 0h54v360H0zM586 0h54v360h-54z" fill="#171c20"/><path d="M60 0h520v8H60z" fill="{light}" opacity=".85"/><path d="M60 8h520l-60 120H120z" fill="{light}" opacity=".07"/><path d="M150 232h340l90 92H60z" fill="#11161a"/><path d="M150 232h340l90 92H60z" fill="none" stroke="#3b454d" stroke-width="2"/><path d="M129 253h382M105 278h430M80 304h480M235 232l-40 92M320 232v92M405 232l40 92" stroke="#273038" stroke-width="1.5"/>{part}<path d="M40 {y-78}h560v16H40z" fill="#8d989f"/><path d="M40 {y-66}h560v4H40z" fill="#5f6a71"/><g transform="translate({x} {y})"><path d="M-32-96h64v62l-14 14h-36l-14-14z" fill="#0c1013"/><path d="M-32-96h64v62l-14 14h-36l-14-14z" fill="none" stroke="#434e56" stroke-width="2"/><circle cy="-64" r="17" fill="#1f272c" stroke="#56626a" stroke-width="2"/><path d="M-9-20H9L3-4h-6z" fill="#d8a13c"/></g></svg>'''
def chart(w,h,line,ink,cols,y0=34):
    random.seed(4); W=w-y0
    X=lambda i:y0+W*i/120; Y=lambda t:8+(h-28)*(1-t/280)
    o=[f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="Temperatures of the last 20 minutes" style="display:block;width:100%;height:auto">']
    for t in (0,100,200): o.append(f'<path d="M{y0} {Y(t):.1f}H{w}" stroke="{line}"/><text x="{y0-6}" y="{Y(t)+4:.1f}" text-anchor="end" font-size="11" fill="{ink}">{t}°</text>')
    for m,i in ((15,30),(10,60),(5,90)): o.append(f'<text x="{X(i):.0f}" y="{h-3}" text-anchor="middle" font-size="11" fill="{ink}">{m} min ago</text>')
    def ser(f,c): o.append(f'<path d="M'+'L'.join(f'{X(i):.1f} {Y(f(i)+random.uniform(-.7,.7)):.1f}' for i in range(121))+f'" fill="none" stroke="{c}" stroke-width="2" stroke-linejoin="round"/>')
    ser(lambda i:245 if i>42 else 150+95*max(0,(i-22)/20) if i>22 else 150,cols[0])
    ser(lambda i:245 if i<30 else 150+95*math.exp(-(i-30)/14),cols[1])
    ser(lambda i:100,cols[2]); ser(lambda i:48-6*math.exp(-i/40),cols[3])
    return ''.join(o)+'</svg>'
