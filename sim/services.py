# A camera (MJPEG) on 8080 and a small Spoolman on 7912.
import io,json,time,threading
from http.server import *
from PIL import Image,ImageDraw
F=[]
for i in range(30):
    im=Image.new('RGB',(1280,720),(38,42,48)); d=ImageDraw.Draw(im)
    d.polygon([(200,620),(1080,620),(940,360),(340,360)],fill=(70,74,82)); x=400+i*14
    d.rectangle((560,430,720,540),fill=(214,72,56)); d.rectangle((0,170,1280,200),fill=(120,124,130)); d.rectangle((x,140,x+130,330),fill=(24,26,30)); d.polygon([(x+45,330),(x+85,330),(x+65,372)],fill=(200,160,70))
    b=io.BytesIO(); im.save(b,'JPEG',quality=80); F.append(b.getvalue())
class Cam(BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def do_GET(s):
        if 'snapshot' in s.path:
            b=F[int(time.time()*15)%30]; s.send_response(200); s.send_header('Content-Type','image/jpeg'); s.send_header('Content-Length',len(b)); s.end_headers(); s.wfile.write(b); return
        s.send_response(200); s.send_header('Content-Type','multipart/x-mixed-replace; boundary=f'); s.end_headers()
        try:
            while 1:
                b=F[int(time.time()*15)%30]; s.wfile.write(b'--f\r\nContent-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n'%len(b)+b+b'\r\n'); time.sleep(1/15)
        except OSError: pass
V={'id':1,'name':'Polymaker'}
S=[{'id':i+1,'remaining_weight':w,'used_weight':1000-w,'used_length':1,'archived':False,'filament':{'id':i+1,'name':n,'material':m,'color_hex':c,'vendor':V,'weight':1000,'density':1.04,'diameter':1.75}} for i,(n,m,c,w) in enumerate([('ASA Red','ASA','d23b2f',812.4),('ABS Black','ABS','1c1c1c',240.0),('PETG Blue','PETG','2d6cdf',55.5)])]
class Sp(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(s,*a): pass
    def out(s,v,c=200):
        b=json.dumps(v).encode(); s.send_response(c); s.send_header('Content-Type','application/json'); s.send_header('Content-Length',len(b)); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        p=s.path.split('?')[0].rstrip('/')
        if p.endswith('/health'): s.out({'status':'healthy'})
        elif p.endswith('/info'): s.out({'version':'0.22'})
        elif p.endswith('/spool'): s.out(S)
        elif '/spool/' in p:
            m=[x for x in S if str(x['id'])==p.split('/')[-1]]; s.out(m[0] if m else {'message':'none'},200 if m else 404)
        else: s.out({},404)
    def do_PUT(s): s.rfile.read(int(s.headers.get('Content-Length',0))); s.out(S[0])
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1',8080),Cam).serve_forever,daemon=True).start()
ThreadingHTTPServer(('127.0.0.1',7912),Sp).serve_forever()
