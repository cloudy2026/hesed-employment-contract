import {stores, employmentLabels, todayInSeoul, employee, contractStatus, healthStatus} from "./model.mjs";

const byId = id => document.getElementById(id);
const dialog = byId("editor"), form = byId("edit-form"), message = byId("message");
let data = [], storeFilter = "", current = null, ready = false, busy = false, loadSequence = 0;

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
const availableStores = () => [...new Set([...stores,...data.map(record => record.store)])];
const labelDate = date => date ? date.replaceAll("-", ". ") : "—";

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
  const tiles = ["", ...availableStores()].map(store => {
    const records = store ? active.filter(record => record.store === store) : active;
    const pending = records.filter(record => contractStatus(record,today).key !== "ok" || healthStatus(record,today).key !== "ok").length;
    const button = make("button",store || "전체 매장","store");
    button.type = "button";
    button.setAttribute("aria-pressed",String(store === storeFilter));
    button.append(make("small","재직 " + records.length + "명 · 서류 확인 " + pending + "명"));
    button.onclick = () => {
      storeFilter = store;
      render();
      byId("stores").querySelector('[aria-pressed="true"]')?.focus();
    };
    return button;
  });
  byId("stores").replaceChildren(...tiles);
}
function render() {
  const today = todayInSeoul();
  const employment = byId("employment").value, pending = byId("pending").value;
  const query = byId("query").value.trim().toLocaleLowerCase("ko");
  renderStores(today);
  const selected = data.filter(record =>
    (!storeFilter || record.store === storeFilter) &&
    (employment === "all" || (employment ? record.employment === employment : record.employment !== "retired")) &&
    (!query || [record.name,record.role,record.store].some(value => value.toLocaleLowerCase("ko").includes(query))) &&
    (!pending || (pending === "contract" ? contractStatus(record,today) : healthStatus(record,today)).key !== "ok"));
  selected.sort((left,right) => left.store.localeCompare(right.store,"ko") || left.name.localeCompare(right.name,"ko"));
  byId("list-title").textContent = storeFilter || "전체 매장";
  byId("count").textContent = selected.length + "명";
  byId("empty").hidden = selected.length > 0;
  byId("rows").replaceChildren(...selected.map(record => {
    const tr = make("tr"), person = make("td"), contract = make("td"), certificate = make("td"), action = make("td");
    person.append(make("strong",record.name));
    if (record.role) person.append(make("small",record.role,"secondary"));
    contract.append(tag(contractStatus(record,today)));
    if (record.signed) contract.append(make("small","체결 " + labelDate(record.signed),"secondary"));
    if (record.contractEnd) contract.append(make("small","종료 " + labelDate(record.contractEnd),"secondary"));
    certificate.append(tag(healthStatus(record,today)));
    if (record.issued) certificate.append(make("small","발급 " + labelDate(record.issued),"secondary"));
    if (record.expires) certificate.append(make("small","만료 " + labelDate(record.expires),"secondary"));
    const edit = make("button","수정");
    edit.type = "button";
    edit.id = "employee-" + record.id;
    edit.setAttribute("aria-label",record.name + " 수정");
    edit.onclick = () => open(record);
    action.append(edit);
    tr.append(person,make("td",record.store),make("td",employmentLabels[record.employment]),
      make("td",labelDate(record.hired)),contract,certificate,action);
    return tr;
  }));
}

function open(record = null) {
  current = record;
  form.reset();
  byId("store-list").replaceChildren(...availableStores().map(store => new Option(store,store)));
  form.elements.store.value = storeFilter;
  if (record) for (const [name,value] of Object.entries(record)) {
    if (form.elements.namedItem(name)) form.elements.namedItem(name).value = value;
  }
  byId("dialog-title").textContent = record ? "직원·서류 현황 수정" : "직원 등록";
  byId("error").hidden = true;
  dialog.showModal();
  form.elements.name.focus();
}
async function load() {
  const sequence = ++loadSequence;
  try {
    const result = await request("/api/employees");
    if (sequence !== loadSequence || dialog.open || busy) return;
    data = result.employees;
    byId("account").textContent = result.editor;
    byId("add").disabled = false;
    ready = true;
    render();
    setMessage("");
  } catch (error) { if (!ready) setMessage(error.message); }
}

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
for (const id of ["query","employment","pending"]) byId(id).addEventListener("input",() => { if (ready) render(); });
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
document.addEventListener("visibilitychange",() => { if (document.visibilityState === "visible" && !dialog.open && !busy) load(); });
