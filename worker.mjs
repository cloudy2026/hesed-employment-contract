const types=new Set(['카츠','소스 카츠','파스타','사이드','소스','반찬','에이드','하이볼','배민','배민1','요기요','요기패스','쿠팡이츠']);
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=1e12;
const valid=m=>m&&types.has(m.cat)&&typeof m.name==="string"&&m.name.trim()&&finite(m.price)&&m.price>=0&&finite(m.target)&&m.target>0&&m.target<=100&&typeof m.notes==="string"&&Array.isArray(m.rows)&&m.rows.every(r=>r&&typeof r.name==="string"&&(r.group===true||([r.weight,r.loss,r.price,r.qty].every(finite)&&r.weight>=0&&r.loss>=0&&r.price>=0&&(r.rate==null||finite(r.rate)))));
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'"};
const json=(x,status=200)=>Response.json(x,{status,headers});
export default {async fetch(req,{DB}){
 const url=new URL(req.url),path=url.pathname;
 if(path==='/api' && req.method==='GET'){
  const map=new Map(seed.map(m=>[m.id,{...m,rev:0}]));
  const {results}=await DB.prepare('SELECT * FROM recipes ORDER BY rowid').all();
  for(const r of results) if(r.body)map.set(r.id,{...JSON.parse(r.body),rev:r.rev,changed:r.changed});else map.delete(r.id);
  return json([...map.values()]);
 }
 if(path==='/api'&&req.method==='PUT'){
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({},403);
  const raw=await req.text();
  if(raw.length>500000)return json({},413);
  let payload; try{payload=JSON.parse(raw)}catch{return json({},400)} const {id,rev,menu}=payload??{};
  if(typeof id!=='string'||!/^[-a-f0-9]{1,40}$/.test(id)||!Number.isSafeInteger(rev)||rev<0||(menu!==null&&(!valid(menu)||id!==menu.id)))return json({},400);
  const body=menu===null?null:JSON.stringify(menu), now=Date.now();
  const saved=rev===0?await DB.prepare('INSERT OR IGNORE INTO recipes VALUES(?,?,1,?) RETURNING rev,changed').bind(id,body,now).first()
    :await DB.prepare('UPDATE recipes SET body=?,rev=rev+1,changed=? WHERE id=? AND rev=? RETURNING rev,changed').bind(body,now,id,rev).first();
  return saved?json(saved):json({},409);
 }
 const file=assets[path==='/'?'/index.html':path];
 return file?new Response(file[1],{headers:{...headers,'Content-Type':file[0]+'; charset=utf-8'}}):new Response('Not found',{status:404});
}};
