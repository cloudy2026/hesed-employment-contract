import {brands,employmentLabels,contractTypes,todayInSeoul,employee,due,expiryFromIssue,contractStatus,healthStatus} from "./model.mjs";

const byId = id => document.getElementById(id);
const dialog = byId("editor"), form = byId("edit-form"), message = byId("message");
const storeDialog = byId("store-editor"), storeForm = byId("store-form");
let data = [], directory = {stores:[],revision:0}, storeFilter = "", brandFilter = "hesed", current = null;
let ready = false, busy = false, loadSequence = 0;

function make(tag, text = "", className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}
function setMessage(text) {
  message.textContent = text;
  message.hidden = !text;
}
const availableStores = () => directory.stores.filter(store=>!store.archived);
function selectBranch() {
  const stores=availableStores();
  const selected=stores.find(s=>s.name===storeFilter) ?? stores.find(s=>s.brand===brandFilter) ?? stores[0];
  storeFilter=selected?.name ?? "";
  brandFilter=selected?.brand ?? "hesed";
  byId("add").disabled=!selected;
}
const labelDate = date => date ? date.replaceAll("-", ". ") : "—";
const branchLabel = store => store.name.startsWith(brands[store.brand]+" ")
  ? store.name.slice(brands[store.brand].length+1) : store.name;

async function request(path, options) {
  const response = await fetch(path, {cache:"no-store", ...options});
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error ?? "서버에 연결할 수 없습니다.");
  return body;
}
function tag(status) {
  const badge = make("span",status.label,"tag");
  badge.dataset.level = status.key;
  return badge;
}
function renderStores(today) {
  const active = data.filter(record => record.employment === "active");
  function tile(label,brand,store) {
    const records = active.filter(record => record.store===store);
    const pending = records.filter(record => contractStatus(record,today).key !== "ok" || healthStatus(record,today).key !== "ok").length;
    const button = make("button",label,"store");
    button.type = "button";
    button.setAttribute("aria-pressed",String(brand===brandFilter && store===storeFilter));
    button.append(make("small","재직 " + records.length + "명 · 서류 확인 " + pending + "명"));
    button.onclick = () => {
      storeFilter = store;
      brandFilter = brand;
      render();
      byId("stores").querySelector('[aria-pressed="true"]')?.focus();
    };
    return button;
  }
  const groups = Object.entries(brands).map(([brand,label]) => {
    const group = make("section","","store-group");
    group.setAttribute("aria-label",label);
    const heading = make("h3",label);
    group.append(heading,...availableStores().filter(store=>store.brand===brand)
      .map(store=>tile(branchLabel(store),brand,store.name)));
    return group;
  });
  byId("stores").replaceChildren(...groups);
}
let orderRevision;
async function swap(a,b) {
  if (busy) return;
  busy=true;
  loadSequence++;
  const next=data.slice();
  const i=data.indexOf(a), j=data.indexOf(b);
  [next[i],next[j]]=[b,a];
  try {
    const result=await request("/api/order",{method:"PUT",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({ids:next.map(row=>row.id),revision:orderRevision})});
    orderRevision=result.revision;
    data=next;
    render();
    setMessage("직원 순서를 저장했습니다.");
  } catch(error) { setMessage(error.message); }
  finally { busy=false; }
}
let employment="active";
const tabs=document.querySelectorAll(".employment-tabs button");
for (const tab of tabs) tab.onclick=()=>{
  if (!ready || busy) return;
  employment=tab.dataset.status;
  for (const id of ["query","role-filter","pending"]) byId(id).value="";
  render();
  setMessage("");
};

async function retiredAction(record,remove) {
  if (busy) return;
  const who=record.store+" · "+record.name+" ("+(record.role||"업무 미지정")+", 입사 "+labelDate(record.hired)+")";
  if (remove) {
    const typed=prompt(who+"\n이 직원의 연락처, 계약·보건증 정보와 특이사항을 모두 삭제합니다. 복구할 수 없습니다.\n완전삭제하려면 직원 이름을 입력하세요.");
    if (typed===null) return;
    if (typed.trim()!==record.name) return setMessage("이름이 일치하지 않아 삭제하지 않았습니다.");
  } else if (!confirm(who+"\n기존 기록을 유지하고 재직자로 복귀시킬까요?")) return;
  busy=true;
  loadSequence++;
  try {
    const result=await request("/api/employees/"+record.id+(remove?"/purge":"/restore"),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({revision:record.revision,name:record.name,store:record.store})
    });
    data=remove?data.filter(row=>row.id!==record.id):data.map(row=>row.id===record.id?result.employee:row);
    if (current?.id===record.id) {current=null;form.reset();}
    render();
    setMessage(remove?"퇴사자 기록을 완전히 삭제했습니다.":record.name+" 님이 재직자 목록으로 복귀했습니다.");
  } catch(error) {setMessage(error.message);}
  finally {busy=false;}
}

function render() {
  const today = todayInSeoul();
  const pending = byId("pending").value;
  const query = byId("query").value.trim().toLocaleLowerCase("ko");
  selectBranch();
  renderStores(today);
  const staff=data.filter(r=>r.store===storeFilter);
  const retired=staff.filter(r=>r.employment==="retired").length;
  const labels={active:"재직자 "+(staff.length-retired),retired:"퇴사자 "+retired,all:"전체 "+staff.length};
  for (const tab of tabs) {
    tab.textContent=labels[tab.dataset.status];
    tab.setAttribute("aria-pressed",String(tab.dataset.status===employment));
  }
  byId("hesed-logo").hidden = brandFilter==="karis";
  byId("karis-logo").hidden = brandFilter==="hesed";
  const roles=["사장","점장","주방","홀","아르바이트","other"];
  const category=r=>roles.includes(r.role)?r.role:"other";
  const filter=byId("role-filter").value;
  const selected = data.filter(record =>
    (!filter || category(record)===filter) &&
    record.store === storeFilter &&
    (employment === "all" || record.employment===employment || (employment==="active"&&record.employment==="leave")) &&
    (!query || [record.name,record.role,record.store].some(value => value.toLocaleLowerCase("ko").includes(query))) &&
    (!pending || (pending === "contract" ? contractStatus(record,today) : healthStatus(record,today)).key !== "ok"));

  byId("list-title").textContent = storeFilter || "매장 관리에서 지점을 추가해 주세요";
  byId("count").textContent = selected.length + "명";
  byId("empty").hidden = selected.length > 0;
  const rows=[];
  for (const role of roles) {
    const group=selected.filter(row=>category(row)===role);
    if (!group.length) continue;
    const header=make("tr"), title=make("th",(role==="other"?"기타 · 미지정":role)+"  ·  "+group.length+"명","role-title");
    title.colSpan=7;
    header.append(title);
    rows.push(header);
    group.forEach((record,index) => {
      const tr = make("tr"), person = make("td"), contract = make("td"), certificate = make("td"), action = make("td");
      const contractType = make("td",contractTypes[record.contractType] ?? "—");
      if (record.insuredOn) contractType.append(make("small","가입 "+labelDate(record.insuredOn),"secondary"));
      person.append(make("strong",record.name));
      if (group.length>1) {
        const controls=make("div","","move");
        for (const step of [-1,1]) {
          const button=make("button",step<0?"↑":"↓");
          button.type="button";
          button.setAttribute("aria-label",record.name+(step<0?" 위로":" 아래로"));
          button.disabled=!group[index+step];
          button.onclick=()=>swap(record,group[index+step]);
          controls.append(button);
        }
        person.append(controls);
      }
      if (role==="other" && record.role) person.append(make("small",record.role,"secondary"));
      contract.append(tag(contractStatus(record,today)));
      if (record.signed) contract.append(make("small","최초 체결 " + labelDate(record.signed),"secondary"));
      if (record.renewed) contract.append(make("small","갱신 " + labelDate(record.renewed),"secondary "+(record.renewed>=today?due(record.renewed,today)?.key??"":"")));
      if (record.contractEnd) contract.append(make("small","종료 " + labelDate(record.contractEnd),"secondary "+(due(record.contractEnd,today)?.key??"")));
      certificate.append(tag(healthStatus(record,today)));
      if (record.issued) certificate.append(make("small","발급 " + labelDate(record.issued),"secondary"));
      if (record.expires) certificate.append(make("small","만료 " + labelDate(record.expires),"secondary "+(due(record.expires,today)?.key??"")));
      const edit = make("button","수정");
      edit.type = "button";
      edit.id = "employee-" + record.id;
      edit.setAttribute("aria-label",record.name + " 수정");
      edit.onclick = () => open(record);
      action.append(edit);
      if (record.notes) {
        const note=make("button","특이사항","note-link");
        note.type="button";
        note.setAttribute("aria-label",record.name+" 특이사항 보기 및 수정");
        note.onclick=()=>{
          if (busy) return;
          open(record);
          form.elements.notes.focus();
          form.elements.notes.scrollIntoView({block:"nearest"});
        };
        action.append(note);
      }
      if (record.employment==="retired") {
        const restore=make("button","복귀","restore");
        const purge=make("button","완전삭제","purge");
        restore.type=purge.type="button";
        restore.onclick=()=>retiredAction(record,false);
        purge.onclick=()=>retiredAction(record,true);
        action.append(restore,purge);
      }
      tr.append(person,make("td",employmentLabels[record.employment]),
        make("td",labelDate(record.hired)),contractType,contract,certificate,action);
      rows.push(tr);
    });
  }
  byId("rows").replaceChildren(...rows);
}

function syncDates() {
  const fields=form.elements;
  fields.contractEnd.value=expiryFromIssue(fields.renewed.value||fields.signed.value||fields.hired.value);
}
form.elements.hired.oninput=()=>{
  form.elements.signed.value=form.elements.hired.value;
  syncDates();
};
form.elements.signed.oninput=syncDates;
form.elements.renewed.oninput=syncDates;
function open(record = null) {
  if (busy) return;
  current = record;
  form.reset();
  const storeOptions=availableStores().map(store=>new Option(store.name,store.name));
  if (record && !storeOptions.some(option=>option.value===record.store)) {
    storeOptions.push(new Option(record.store+" (목록에서 숨김)",record.store));
  }
  form.elements.store.replaceChildren(new Option("매장을 선택하세요",""),...storeOptions);
  for (const name of ["role","employment"]) {
    const control=form.elements[name];
    control.querySelector("[data-legacy]")?.remove();
    if (record?.[name] && ![...control.options].some(option=>option.value===record[name])) {
      const option=new Option((name==="role"?record.role:employmentLabels[record.employment])+" (기존)",record[name]);
      option.dataset.legacy="";
      control.append(option);
    }
  }
  form.elements.store.value = storeFilter;
  if (record) for (const [name,value] of Object.entries(record)) {
    if (form.elements.namedItem(name)) form.elements.namedItem(name).value = value;
  }
  syncInsurance();
  byId("dialog-title").textContent = record ? "직원·서류 현황 수정" : "직원 등록";
  byId("error").hidden = true;
  dialog.showModal();
  form.elements.name.focus();
}
async function load() {
  const sequence = ++loadSequence;
  try {
    const result = await request("/api/employees");
    if (sequence !== loadSequence || dialog.open || storeDialog.open || busy) return;
    orderRevision=result.orderRevision;
    data = result.employees;
    directory = result.directory;
    byId("account").textContent = result.editor;
    byId("manage-stores").disabled = false;
    ready = true;
    render();
    setMessage("");
  } catch (error) { if (!ready) setMessage(error.message); }
}

function syncInsurance() {
  const insured = form.elements.contractType.value==="insured";
  byId("insured-field").hidden = !insured;
  form.elements.insuredOn.disabled = !insured;
}
form.elements.contractType.addEventListener("change",syncInsurance);
form.elements.issued.addEventListener("input",() => {
  form.elements.expires.value = expiryFromIssue(form.elements.issued.value);
});

async function saveDirectory(stores) {
  if (busy) return false;
  const error=byId("store-error");
  error.hidden=true;
  busy=true;
  loadSequence++;
  try {
    directory=await request("/api/stores",{
      method:"PUT",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({stores,revision:directory.revision})
    });
    render();
    showStoreManager();
    setMessage("매장 목록을 저장했습니다.");
    return true;
  } catch(reason) {
    error.textContent=reason.message;
    error.hidden=false;
    return false;
  } finally { busy=false; }
}

function showStoreManager() {
  function action(label,accessible,callback,disabled=false) {
    const button=make("button",label);
    button.type="button";
    button.disabled=disabled;
    button.setAttribute("aria-label",accessible);
    button.onclick=callback;
    return button;
  }
  const sections=Object.entries(brands).map(([brand,label])=>{
    const part=make("section","","manage-brand");
    const group=availableStores().filter(store=>store.brand===brand);
    part.append(make("h3",label));
    function move(store,sibling) {
      const next=[...directory.stores];
      const from=next.indexOf(store), to=next.indexOf(sibling);
      [next[from],next[to]]=[next[to],next[from]];
      saveDirectory(next);
    }
    function showRow(store,index) {
      const row=make("div","","manage-store");
      const controls=make("div","","actions store-actions");
      if (!store.archived) controls.append(
        action("↑",store.name+" 위로",()=>move(store,group[index-1]),index===0),
        action("↓",store.name+" 아래로",()=>move(store,group[index+1]),index===group.length-1)
      );
      controls.append(action(store.archived?"복원":"삭제",store.name+(store.archived?" 복원":" 삭제"),()=>{
        if (!store.archived && !confirm(store.name+"을(를) 매장 목록에서 삭제할까요? 직원 기록은 유지되며 매장을 복원하면 다시 볼 수 있습니다.")) return;
        saveDirectory(directory.stores.map(item=>item===store?{...item,archived:!item.archived}:item));
      }));
      row.append(make("span",branchLabel(store)),controls);
      return row;
    }
    if (group.length) part.append(...group.map(showRow));
    else part.append(make("p","등록된 매장이 없습니다.","message"));
    const archived=directory.stores.filter(store=>store.brand===brand&&store.archived);
    if (archived.length) {
      const details=make("details");
      details.append(make("summary","삭제한 매장 "+archived.length+"곳"),...archived.map(showRow));
      part.append(details);
    }
    return part;
  });
  byId("store-manager").replaceChildren(...sections);
}

storeForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const brand=storeForm.elements.brand.value, branch=storeForm.elements.branch.value.trim();
  if (!branch) return;
  const name=branch.startsWith(brands[brand]+" ")?branch:brands[brand]+" "+branch;
  const existing=directory.stores.find(store=>store.name===name);
  if (existing && !existing.archived) {
    byId("store-error").textContent="이미 등록된 매장입니다.";
    byId("store-error").hidden=false;
    return;
  }
  const next=existing?directory.stores.map(store=>store===existing?{...store,archived:false}:store)
    :[...directory.stores,{name,brand,archived:false}];
  if (await saveDirectory(next)) storeForm.elements.branch.value="";
});
byId("manage-stores").onclick=()=>{
  byId("store-error").hidden=true;
  storeForm.elements.brand.value=brandFilter||"hesed";
  showStoreManager();
  storeDialog.showModal();
  storeForm.elements.branch.focus();
};
byId("close-stores").onclick=()=>{ if (!busy) storeDialog.close(); };
storeDialog.addEventListener("cancel",event=>{ if (busy) event.preventDefault(); });

form.addEventListener("submit",async event => {
  event.preventDefault();
  if (busy) return;
  const error = byId("error");
  error.hidden = true;
  busy = true;
  loadSequence++;
  byId("save").disabled = true;
  try {
    const record = employee(Object.fromEntries(new FormData(form)));
    const result = await request(current ? "/api/employees/" + current.id : "/api/employees",{
      method:current ? "PUT" : "POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...record,revision:current?.revision})
    });
    data = current ? data.map(row => row.id === result.employee.id ? result.employee : row) : [...data,result.employee];
    dialog.close();
    render();
    (byId("employee-" + result.employee.id) ?? byId("add")).focus();
    setMessage("직원 현황을 저장했습니다.");
  } catch (reason) {
    error.textContent = reason.message;
    error.hidden = false;
  } finally {
    busy = false;
    byId("save").disabled = false;
  }
});

for (const id of ["close","cancel"]) byId(id).onclick = () => { if (!busy) dialog.close(); };
dialog.addEventListener("cancel",event => { if (busy) event.preventDefault(); });
byId("add").onclick = () => open();
for (const id of ["query","pending","role-filter"]) byId(id).addEventListener("input",() => { if (ready) render(); });
try { if (localStorage.getItem("hesed-staff-theme") === "light") document.documentElement.dataset.theme = "light"; } catch {}
const theme = byId("theme");
function updateThemeLabel() {
  theme.textContent = document.documentElement.dataset.theme === "light" ? "블랙 모드" : "라이트 모드";
}
theme.onclick = () => {
  const value = document.documentElement.dataset.theme === "light" ? "black" : "light";
  document.documentElement.dataset.theme = value;
  try { localStorage.setItem("hesed-staff-theme",value); } catch {}
  updateThemeLabel();
};
updateThemeLabel();
load();
document.addEventListener("visibilitychange",() => { if (document.visibilityState === "visible" && !dialog.open && !storeDialog.open && !busy) load(); });
