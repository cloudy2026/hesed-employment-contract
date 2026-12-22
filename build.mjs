import {existsSync,readdirSync,readFileSync as read,writeFileSync,mkdirSync} from 'node:fs';
const assets={};
for(const [f,t] of Object.entries({'index.html':'text/html','app.js':'text/javascript','style.css':'text/css','hesed.svg':'image/svg+xml'})) assets['/'+f]=[t,read(f,'utf8')];
for(const f of readdirSync('media')){
 const type=f.endsWith('.jpg')?'image/jpeg':f.endsWith('.woff2')?'font/woff2':null;
 if(type)assets['/media/'+f]=[type,read('media/'+f).toString('base64'),true];
}
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+',seed='+read(existsSync('seed.json')?'seed.json':'seed.example.json','utf8')+';\n'+read('worker.mjs','utf8'));
