import {employee} from "./model.mjs";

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
  return account.role==="admin" && typeof account.name==="string" &&
    tokenFormat.test(account.sessionHash) && account.expiresAt>Date.now() ? account : null;
}

function beginLogin() {
  const state = token();
  const next = "/finance-access?"+new URLSearchParams({app:"staff-status",state});
  return redirect(workflow+"/admin?"+new URLSearchParams({next}),cookie(stateCookie,state,300,true));
}

async function finishLogin(request, env, url) {
  const state = url.searchParams.get("state"), code = url.searchParams.get("code");
  const reset = cookie(stateCookie,"",0,true);
  if (!tokenFormat.test(state) || state!==readCookie(request,stateCookie) || !tokenFormat.test(code)) {
    return redirect("/?signin=retry",reset);
  }
  const account = await exchange(env,{action:"redeem",code,state});
  if (!account) return redirect("/?signin=retry",reset);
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
const fields = "id, name, store, role, employment, hired, contract, signed, contract_end AS contractEnd, issued, expires, revision";

async function handle(request, env) {
  const url = new URL(request.url);
  const {pathname} = url, {method} = request;
  if (pathname==="/login" && method==="GET") return beginLogin();
  if (pathname==="/session/complete" && method==="GET") return finishLogin(request,env,url);
  if (pathname==="/logout" && method==="POST") {
    if (request.headers.get("Origin")!==url.origin) return json({error:"앱에서 다시 시도해 주세요."},403);
    const value = readCookie(request,sessionCookie);
    if (value) await env.DB.prepare("DELETE FROM staff_sessions WHERE token_hash=?").bind(await hash(value)).run();
    return redirect("/",cookie(sessionCookie,"",0,true));
  }
  const dashboard = pathname==="/" || pathname==="/index.html";
  const editor = dashboard || pathname.startsWith("/api/") ? await getEditor(request,env) : null;
  if (pathname === "/api/employees" && method === "GET") {
    if (!editor) return json({error:"업무보드 Admin 계정으로 로그인해 주세요."},401);
    const {results} = await env.DB.prepare("SELECT " + fields + " FROM employees ORDER BY store, name, id").all();
    return json({editor:editor.name,employees:results});
  }
  const newEmployee = pathname === "/api/employees" && method === "POST";
  const updateMatch = method === "PUT" && pathname.match(/^\/api\/employees\/([0-9a-f-]{36})$/);
  if (newEmployee || updateMatch) {
    if (!editor || request.headers.get("Origin") !== url.origin) {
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
    const values = [row.name,row.store,row.role,row.employment,row.hired,row.contract,row.signed,row.contractEnd,
      row.issued,row.expires,Date.now(),editor.name];
    const statement = newEmployee
      ? env.DB.prepare("INSERT INTO employees (name,store,role,employment,hired,contract,signed,contract_end,issued,expires,updated_at,updated_by,id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING " + fields)
        .bind(...values,crypto.randomUUID())
      : env.DB.prepare("UPDATE employees SET name=?,store=?,role=?,employment=?,hired=?,contract=?,signed=?,contract_end=?,issued=?,expires=?,updated_at=?,updated_by=?,revision=revision+1 WHERE id=? AND revision=? RETURNING " + fields)
        .bind(...values,updateMatch[1],input.revision);
    const saved = await statement.first();
    return saved ? json({employee:saved},newEmployee ? 201 : 200) : json({error:"다른 사용자가 먼저 수정했습니다. 창을 닫고 새로고침한 뒤 다시 시도해 주세요."},409);
  }
  if (pathname.startsWith("/api/")) return json({error:"요청한 기능을 찾을 수 없습니다."},404);
  const asset = assets[dashboard ? (editor?"/index.html":"/login.html") : pathname];
  if (!asset || !["GET","HEAD"].includes(method)) return new Response("찾을 수 없는 페이지입니다.",{status:404,headers});
  const [type, content] = asset;
  return new Response(method === "HEAD" ? null : content,{headers:{...headers,"Content-Type":type}});
}

export default {
  async fetch(request, env) {
    try { return await handle(request,env); }
    catch { return json({error:"현황 저장소에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."},503); }
  }
};
