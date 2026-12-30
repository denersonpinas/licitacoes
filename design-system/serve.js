const http=require('http'),fs=require('fs'),path=require('path');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
http.createServer((q,s)=>{const p=decodeURIComponent(q.url.split('?')[0]);const f=path.join(__dirname,p==='/'?'preview-local.html':p);
if(!f.startsWith(__dirname)){s.writeHead(403);return s.end()}
fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':types[path.extname(f)]||'text/plain'});s.end(d)})}).listen(4173,'127.0.0.1');
