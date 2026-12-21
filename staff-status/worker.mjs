import {employee,directoryRows,expiryFromIssue} from "./model.mjs";

// build.mjs supplies the assets map.
const headers = {
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
  "X-Robots-Tag":"noindex, nofollow",
  "Referrer-Policy":"no-referrer",
  "Content-Security-Policy":"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};

function json(value, status = 200) {
  return Response.json(value,{status,headers});
}
const workflow = "https://hesed-workflow.wirysnail131.chatgpt.site";
const sessionCookie = "__Host-hesed-staff-status";
const stateCookie = "__Host-hesed-staff-status-state";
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
  if (!tokenFormat.test(env.STAFF_STATUS_ACCESS_SECRET)) throw new Error("Missing workflow secret");
  const response = await fetch(workflow+"/internal/finance-access",{
    method:"POST",redirect:"manual",signal:AbortSignal.timeout(7000),
    headers:{Authorization:"Bearer "+env.STAFF_STATUS_ACCESS_SECRET,"Content-Type":"application/json"},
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
  const next = "/finance-access?"+new URLSearchParams({app:"staff-status",state});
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
    env.DB.prepare("DELETE FROM staff_sessions WHERE expires_at<=? OR token_hash=?").bind(now,oldToken?await hash(oldToken):""),
    env.DB.prepare("INSERT INTO staff_sessions VALUES (?,?,?)").bind(await hash(value),account.sessionHash,account.expiresAt)
  ]);
  // Allow the redirect from the central login domain to reach the authenticated page.
  return redirect("/",reset,cookie(sessionCookie,value,Math.floor((account.expiresAt-now)/1000),true));
}

async function getEditor(request, env) {
  const value = readCookie(request,sessionCookie);
  if (!value) return null;
  const entry = await env.DB.prepare("SELECT workflow_session FROM staff_sessions WHERE token_hash=? AND expires_at>?")
    .bind(await hash(value),Date.now()).first();
  return entry ? exchange(env,{action:"verify",sessionHash:entry.workflow_session}) : null;
}
const fields = "id, name, phone, email, renewed, notes, store, role, employment, hired, contract, signed, contract_end AS contractEnd, contract_type AS contractType, insured_on AS insuredOn, issued, expires, revision";
const readDirectory = async env => {
  const row = await env.DB.prepare("SELECT revision,payload FROM staff_store_directory WHERE id=1").first();
  return {revision:row.revision,stores:JSON.parse(row.payload)};
};
const normalizedEmployee = row => ({...row,signed:row.signed||row.hired,
  contractEnd:expiryFromIssue(row.renewed||row.signed||row.hired)||row.contractEnd,
  expires:row.issued?expiryFromIssue(row.issued):row.expires});

function sameOrigin(request,url) {
  const origin = request.headers.get("Origin");
  return origin===url.origin || ((!origin || origin==="null") && request.headers.get("Sec-Fetch-Site")==="same-origin");
}

async function updateDirectory(request,env) {
  const raw=await request.text();
  if (raw.length>45000) return json({error:"매장 목록이 너무 깁니다."},413);
  let input, stores;
  try {
    input=JSON.parse(raw);
    stores=directoryRows(input.stores);
  } catch(error) {
    return json({error:error instanceof SyntaxError?"매장 목록을 확인해 주세요.":error.message},400);
  }
  const current=await readDirectory(env);
  const names=new Set(stores.map(store=>store.name));
  if (current.revision!==input.revision || current.stores.some(store=>!names.has(store.name))) {
    return json({error:"매장 목록이 변경됐습니다. 새로고침한 뒤 다시 시도해 주세요."},409);
  }
  const saved=await env.DB.prepare("UPDATE staff_store_directory SET payload=?, revision=revision+1 WHERE id=1 AND revision=? RETURNING revision")
    .bind(JSON.stringify(stores),input.revision).first();
  return saved?json({stores,revision:saved.revision}):json({error:"매장 목록이 변경됐습니다. 새로고침한 뒤 다시 시도해 주세요."},409);
}

async function handle(request, env) {
  const url = new URL(request.url);
  const {pathname} = url, {method} = request;
  if (pathname==="/login" && method==="GET") return beginLogin(url);
  if (pathname==="/session/complete" && method==="GET") return finishLogin(request,env,url);
  if (pathname==="/logout" && method==="POST") {
    if (!sameOrigin(request,url)) return redirect("/");
    const value = readCookie(request,sessionCookie);
    if (value) await env.DB.prepare("DELETE FROM staff_sessions WHERE token_hash=?").bind(await hash(value)).run();
    return redirect("/",cookie(sessionCookie,"",0,true));
  }
  const dashboard = pathname==="/" || pathname==="/index.html";
  const identity = dashboard || pathname.startsWith("/api/") ? await getEditor(request,env) : null;
  const editor = identity?.role==="admin"?identity:null;
  if (pathname==="/api/stores" && method==="PUT") {
    if (!editor || !sameOrigin(request,url)) return json({error:"편집 권한을 확인해 주세요."},403);
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) return json({error:"입력 형식을 확인해 주세요."},415);
    return updateDirectory(request,env);
  }
  if (pathname==="/api/order" && method==="PUT") {
    if (!editor || !sameOrigin(request,url)) return json({error:"편집 권한을 확인해 주세요."},403);
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) return json({error:"입력 형식을 확인해 주세요."},415);
    const {ids,revision}=await request.json().catch(()=>null) ?? {};
    const {results}=await env.DB.prepare("SELECT id FROM employees").all();
    const unique=new Set(Array.isArray(ids)?ids:[]);
    if (!Array.isArray(ids)||!Number.isSafeInteger(revision)||ids.length!==results.length||
        unique.size!==ids.length||results.some(row=>!unique.has(row.id))) {
      return json({error:"직원 목록이 변경됐습니다. 새로고침 후 다시 시도해 주세요."},409);
    }
    const saved=await env.DB.prepare("UPDATE staff_order SET ids=?,revision=revision+1 WHERE id=1 AND revision=? RETURNING revision")
      .bind(JSON.stringify(ids),revision).first();
    return saved ? json(saved) : json({error:"순서가 변경됐습니다. 새로고침 후 다시 시도해 주세요."},409);
  }
  if (pathname === "/api/employees" && method === "GET") {
    if (!editor) return json({error:"업무보드 Admin 계정으로 로그인해 주세요."},401);
    const [{results},directory,order] = await Promise.all([
      env.DB.prepare("SELECT " + fields + " FROM employees ORDER BY store, name, id").all(),
      readDirectory(env),
      env.DB.prepare("SELECT ids,revision FROM staff_order WHERE id=1").first()
    ]);
    const ranks=new Map(JSON.parse(order.ids).map((id,i)=>[id,i]));
    results.sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity));
    return json({editor:editor.name,orderRevision:order.revision,employees:results.map(normalizedEmployee),directory});
  }
  const retiredAction=method==="POST" && pathname.match(/^\/api\/employees\/([0-9a-f-]{36})\/(restore|purge)$/);
  if (retiredAction) {
    if (!editor || !sameOrigin(request,url)) return json({error:"편집 권한을 확인해 주세요."},403);
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) return json({error:"입력 형식을 확인해 주세요."},415);
    const {revision,name,store}=await request.json().catch(()=>null) ?? {};
    if (!Number.isSafeInteger(revision)||typeof name!=="string"||typeof store!=="string") return json({error:"직원 정보를 확인해 주세요."},400);
    const match=" WHERE id=? AND revision=? AND name=? AND store=? AND employment='retired'";
    const args=[retiredAction[1],revision,name,store];
    const remove=retiredAction[2]==="purge";
    const result=remove
      ? await env.DB.prepare("DELETE FROM employees"+match+" RETURNING id").bind(...args).first()
      : await env.DB.prepare("UPDATE employees SET employment='active',revision=revision+1,updated_at=?,updated_by=?"+match+" RETURNING "+fields)
          .bind(Date.now(),editor.name,...args).first();
    if (!result) return json({error:"퇴사자 정보가 변경되었습니다. 새로고침 후 다시 확인해 주세요."},409);
    return json(remove?{deleted:true}:{employee:normalizedEmployee(result)});
  }
  const newEmployee = pathname === "/api/employees" && method === "POST";
  const updateMatch = method === "PUT" && pathname.match(/^\/api\/employees\/([0-9a-f-]{36})$/);
  if (newEmployee || updateMatch) {
    if (!editor || !sameOrigin(request,url)) {
      return json({error:"편집 권한을 확인해 주세요."},403);
    }
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
      return json({error:"입력 형식을 확인해 주세요."},415);
    }
    const raw = await request.text();
    if (raw.length > 6000) return json({error:"입력 내용이 너무 깁니다."},413);
    let input, row;
    try {
      input = JSON.parse(raw);
      row = employee(input);
      if (updateMatch && (!Number.isSafeInteger(input.revision) || input.revision < 1)) {
        throw new Error("최신 현황을 불러온 후 다시 수정해 주세요.");
      }
    } catch (error) {
      return json({error:error instanceof SyntaxError ? "입력 내용을 확인해 주세요." : error.message},400);
    }
    const existing = updateMatch ? await env.DB.prepare("SELECT store,phone,email,renewed,notes,contract_type AS contractType,insured_on AS insuredOn FROM employees WHERE id=?")
      .bind(updateMatch[1]).first() : null;
    if (updateMatch && !existing) return json({error:"직원 정보를 찾을 수 없습니다."},404);
    if (row.store!==existing?.store) {
      const {stores}=await readDirectory(env);
      if (!stores.some(store=>store.name===row.store&&!store.archived)) {
        return json({error:"현재 등록된 매장을 선택해 주세요."},400);
      }
    }
    if (input.renewed==null && existing?.renewed) row.contractEnd=expiryFromIssue(existing.renewed);
    const values = [row.name,row.store,row.role,row.employment,row.hired,row.contract,row.signed,row.contractEnd,
      row.issued,row.expires,input.contractType==null?existing?.contractType??"":row.contractType,
      input.contractType==null?existing?.insuredOn??"":row.insuredOn,
      ...["phone","email","renewed","notes"].map(key=>input[key]==null ? existing?.[key]??"" : row[key]),
      Date.now(),editor.name];
    const statement = newEmployee
      ? env.DB.prepare("INSERT INTO employees (name,store,role,employment,hired,contract,signed,contract_end,issued,expires,contract_type,insured_on,phone,email,renewed,notes,updated_at,updated_by,id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING " + fields)
        .bind(...values,crypto.randomUUID())
      : env.DB.prepare("UPDATE employees SET name=?,store=?,role=?,employment=?,hired=?,contract=?,signed=?,contract_end=?,issued=?,expires=?,contract_type=?,insured_on=?,phone=?,email=?,renewed=?,notes=?,updated_at=?,updated_by=?,revision=revision+1 WHERE id=? AND revision=? RETURNING " + fields)
        .bind(...values,updateMatch[1],input.revision);
    const saved = await statement.first();
    return saved ? json({employee:saved},newEmployee ? 201 : 200) : json({error:"다른 사용자가 먼저 수정했습니다. 창을 닫고 새로고침한 뒤 다시 시도해 주세요."},409);
  }
  if (pathname.startsWith("/api/")) return json({error:"요청한 기능을 찾을 수 없습니다."},404);
  const asset = assets[dashboard ? (editor?"/index.html":"/login.html") : pathname];
  if (!asset || !["GET","HEAD"].includes(method)) return new Response("찾을 수 없는 페이지입니다.",{status:404,headers});
  const [type, content] = asset;
  const notice = url.searchParams.get("signin");
  const loginNotice = notice==="admin" ? "직원·서류 현황은 Admin 계정으로 볼 수 있습니다."
    : notice==="retry" ? "로그인 시간이 만료됐습니다. 다시 로그인해 주세요." : "";
  const output = dashboard && !editor && loginNotice ? content.replace("<!-- login-notice -->",
    '<p class="message" role="status">'+loginNotice+"</p>") : content;
  return new Response(method === "HEAD" ? null : output,{
    headers:{...headers,"Content-Type":type,...(dashboard&&editor?{"Referrer-Policy":"same-origin"}:{})}
  });
}

export default {
  async fetch(request, env) {
    try { return await handle(request,env); }
    catch { return json({error:"현황 저장소에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."},503); }
  }
};
