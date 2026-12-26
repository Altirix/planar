// A 640x480 JPEG stream at 5 fps, standing in for ustreamer.
const http=require('http'),fs=require('fs');const j=fs.readFileSync(__dirname+'/cam.jpg');
http.createServer((q,r)=>{if(/snapshot/.test(q.url)){r.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':j.length});return r.end(j)}
r.writeHead(200,{'Content-Type':'multipart/x-mixed-replace; boundary=f'});const s=()=>r.write(`--f\r\nContent-Type: image/jpeg\r\nContent-Length: ${j.length}\r\n\r\n`)&&r.write(j)&&r.write('\r\n');s();const t=setInterval(s,200);q.on('close',()=>clearInterval(t))}).listen(8080,'127.0.0.1')
