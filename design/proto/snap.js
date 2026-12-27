// Writes what each board shows at its own size into its file, so it is there before the script runs.
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');const fs=require('fs');const D=__dirname+'/../project/';const css=fs.readFileSync(D+'theme.css','utf8');
(async()=>{const b=await chromium.launch();const L=JSON.parse(fs.readFileSync(__dirname+'/boards.json'));
const one=async f=>{let s=fs.readFileSync(D+f+'.dc.html','utf8');const [,w,h]=s.match(/"width":(\d+),"height":(\d+)/);const p=await b.newPage({viewport:{width:+w,height:+h}});p.on('pageerror',e=>console.log(f,e.message));
await p.setContent('<!doctype html><style>body{margin:0}'+css+'</style>'+s.match(/<\/helmet>([\s\S]*?)<\/x-dc>/)[1]);await p.addScriptTag({path:D+'proto.js'});await p.evaluate(()=>{Proto.mount(document.querySelector('.page'))});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(100);
const html=await p.evaluate(()=>document.querySelector('.page').innerHTML);await p.screenshot({path:`/tmp/${f}.png`});await p.close();
fs.writeFileSync(D+f+'.dc.html',s.replace(/<!--SNAP-->[\s\S]*?(?=<\/div>\n<\/x-dc>)|<!--SNAP-->/,()=>html.replace(/\{\{/g,'{ {')))};
while(L.length)await Promise.all(L.splice(0,6).map(one));await b.close()})()
