const category=c=>typeof c==="string"&&c.length<=40&&c.trim()===c&&c.length>0;
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=1e12;
const valid=m=>m&&category(m.cat)&&typeof m.name==="string"&&m.name.trim()&&finite(m.price)&&m.price>=0&&finite(m.target)&&m.target>0&&m.target<=100&&typeof m.notes==="string"&&Array.isArray(m.rows)&&m.rows.every(r=>r&&typeof r.name==="string"&&(r.group===true||([r.weight,r.loss,r.price,r.qty].every(finite)&&r.weight>=0&&r.loss>=0&&r.price>=0&&(r.rate==null||finite(r.rate)))));
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'"};
const json=(x,status=200)=>Response.json(x,{status,headers});
const workflow = "https://hesed-workflow.wirysnail131.chatgpt.site";
const sessionCookie = "__Host-hesed-ingredient-cost";
const stateCookie = "__Host-hesed-ingredient-cost-state";
const tokenFormat = /^[a-f0-9]{64}$/;
const hex = bytes => Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,"0")).join("");
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async value => hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
function readCookie(request, key) {
  const part = (request.headers.get("Cookie") ?? "").split(";").map(value => value.trim())
    .find(value => value.startsWith(key+"="));
  const value = part?.slice(key.length+1);
  return tokenFormat.test(value) ? value : "";
}
const cookie = (key,value,age,lax=false) =>
  key+"="+value+"; Path=/; Secure; HttpOnly; SameSite="+(lax?"Lax":"Strict")+"; Max-Age="+age;

function redirect(location, ...cookies) {
  const result = new Headers({...headers,Location:location});
  for (const value of cookies) result.append("Set-Cookie",value);
  return new Response(null,{status:303,headers:result});
}

async function exchange(env, data) {
  if (!tokenFormat.test(env.COST_ACCESS_SECRET)) throw new Error("Missing workflow secret");
  const response = await fetch(workflow+"/internal/finance-access",{
    method:"POST",redirect:"manual",signal:AbortSignal.timeout(7000),
    headers:{Authorization:"Bearer "+env.COST_ACCESS_SECRET,"Content-Type":"application/json"},
    body:JSON.stringify(data)
  });
  if (response.status===401) return null;
  if (!response.ok) throw new Error("Workflow sign-in failed");
  const account = await response.json();
  return ["admin","staff"].includes(account.role) && typeof account.name==="string" &&
    tokenFormat.test(account.sessionHash) && account.expiresAt>Date.now() ? account : null;
}

function beginLogin(url) {
  const modes = {staff:"/employee",register:"/employee/register",admin:"/admin"};
  const mode = url.searchParams.get("mode") ?? "admin";
  if (!Object.hasOwn(modes,mode)) return redirect("/");
  const state = token();
  const next = "/finance-access?"+new URLSearchParams({app:"ingredient-cost",state});
  return redirect(workflow+modes[mode]+"?"+new URLSearchParams({next}),cookie(stateCookie,state,300,true));
}

async function finishLogin(request, env, url) {
  const state = url.searchParams.get("state"), code = url.searchParams.get("code");
  const reset = cookie(stateCookie,"",0,true);
  if (!tokenFormat.test(state) || state!==readCookie(request,stateCookie) || !tokenFormat.test(code)) {
    return redirect("/?signin=retry",reset);
  }
  const account = await exchange(env,{action:"redeem",code,state});
  if (!account) return redirect("/?signin=retry",reset);
  if (account.role!=="admin") return redirect("/?signin=admin",reset);
  const value = token(), oldToken = readCookie(request,sessionCookie), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM cost_sessions WHERE expires_at<=? OR token_hash=?").bind(now,oldToken?await hash(oldToken):""),
    env.DB.prepare("INSERT INTO cost_sessions VALUES (?,?,?)").bind(await hash(value),account.sessionHash,account.expiresAt)
  ]);
  // Allow the redirect from the central login domain to reach the authenticated page.
  return redirect("/",reset,cookie(sessionCookie,value,Math.floor((account.expiresAt-now)/1000),true));
}

async function getEditor(request, env) {
  const value = readCookie(request,sessionCookie);
  if (!value) return null;
  const entry = await env.DB.prepare("SELECT workflow_session FROM cost_sessions WHERE token_hash=? AND expires_at>?")
    .bind(await hash(value),Date.now()).first();
  return entry ? exchange(env,{action:"verify",sessionHash:entry.workflow_session}) : null;
}
export default {async fetch(req,env){
 const {DB}=env;
 const url=new URL(req.url),path=url.pathname;
 if(path==='/login'&&req.method==='GET')return beginLogin(url);
 if(path==='/session/complete'&&req.method==='GET')return finishLogin(req,env,url);
 if(path==='/logout'&&req.method==='POST'&&req.headers.get('Origin')===url.origin){
   const key=readCookie(req,sessionCookie);
   if(key)await DB.prepare('DELETE FROM cost_sessions WHERE token_hash=?').bind(await hash(key)).run();
   return redirect('/',cookie(sessionCookie,'',0,true));
 }
 if(path==='/account')return json({admin:(await getEditor(req,env))?.role==='admin'});
 if(path==='/layout' && req.method==='GET'){
  const row=await DB.prepare('SELECT rev,body FROM cost_layout WHERE id=?').bind(1).first();
  return json({...JSON.parse(row.body),rev:row.rev});
 }
 if(path==='/layout' && req.method==='PUT'){
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json')||(await getEditor(req,env))?.role!=='admin')return json({},403);
  const {rev,cats,ids}=await req.json().catch(()=>null)??{};
  if(!Number.isSafeInteger(rev)||!Array.isArray(cats)||!cats.length||cats.length>500||!cats.every(category)||
    !Array.isArray(ids)||ids.length>15000||!ids.every(id=>typeof id==='string'&&/^[-a-f0-9]{1,40}$/.test(id))||
    [ids,cats].some(a=>new Set(a).size!==a.length))return json({},400);
  const saved=await DB.prepare('UPDATE cost_layout SET body=?,rev=rev+1 WHERE id=1 AND rev=? RETURNING rev').bind(JSON.stringify({cats,ids}),rev).first();
  return saved?json(saved):json({},409);
 }
 if(path==='/api' && req.method==='GET'){
  const map=new Map(seed.map(m=>[m.id,{...m,rev:0}]));
  const {results}=await DB.prepare('SELECT * FROM recipes ORDER BY rowid').all();
  for(const r of results) if(r.body)map.set(r.id,{...JSON.parse(r.body),rev:r.rev,changed:r.changed});else map.delete(r.id);
  return json([...map.values()]);
 }
 if(path==='/api'&&req.method==='PUT'){
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({},403);
  if((await getEditor(req,env))?.role!=='admin')return json({},403);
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
 if(file?.[2])return new Response(Uint8Array.from(atob(file[1]),c=>c.charCodeAt(0)),{
   headers:{...headers,'Content-Type':file[0],'Cache-Control':'public, max-age=86400'}
 });
 return file?new Response(file[1],{headers:{...headers,'Content-Type':file[0]+'; charset=utf-8'}}):new Response('Not found',{status:404});
}};
