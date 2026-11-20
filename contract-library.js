"use strict";

const contractLibrary = document.querySelector("#contract-library");
const libraryContent = document.querySelector("#library-content");
const libraryOpeners = [...document.querySelectorAll("[data-library-kind]")];
const documentSidebar = document.querySelector("#document-sidebar");
const openDocumentSidebar = document.querySelector("#open-document-sidebar");
const closeDocumentSidebar = document.querySelector("#close-document-sidebar");
const sidebarNav = documentSidebar.querySelector("nav");
const orderEdit = document.querySelector("#document-order-edit");
const orderStatus = document.querySelector("#document-order-status");
const sidebarOrderKey = "hesed-contract.sidebar-order";
const sidebarKinds = libraryOpeners.map(button => button.dataset.libraryKind);
let sidebarOrder = sidebarKinds.slice();
let editingOrder = false;
let restoreSidebarFocus = false;

try {
  const saved = JSON.parse(localStorage.getItem(sidebarOrderKey));
  if (Array.isArray(saved)) sidebarOrder = [...new Set([...saved.filter(kind => sidebarKinds.includes(kind)),...sidebarKinds])];
} catch {}

const sidebarRows = new Map(libraryOpeners.map(button => {
  const kind = button.dataset.libraryKind;
  const makeArrow = (symbol,label,step) => {
    const arrow = addControl(symbol,() => moveDocumentList(kind,step));
    arrow.setAttribute("aria-label",button.textContent.trim() + " " + label);
    return arrow;
  };
  const up = makeArrow("↑","위로 이동",-1);
  const down = makeArrow("↓","아래로 이동",1);
  const actions = element("div",{className:"document-order-actions",hidden:true},up,down);
  const row = element("div",{className:"document-nav-item"},button,actions);
  return [kind,{row,button,actions,up,down}];
}));

function placeDocumentLists() {
  for (const [index,kind] of sidebarOrder.entries()) {
    const {row,actions,up,down} = sidebarRows.get(kind);
    actions.hidden = !editingOrder;
    up.disabled = index === 0;
    down.disabled = index === sidebarOrder.length - 1;
    sidebarNav.append(row);
  }
}
placeDocumentLists();

function moveDocumentList(kind,step) {
  const index = sidebarOrder.indexOf(kind);
  const next = index + step;
  if (next < 0 || next >= sidebarOrder.length) return;
  [sidebarOrder[index],sidebarOrder[next]] = [sidebarOrder[next],sidebarOrder[index]];
  try { localStorage.setItem(sidebarOrderKey,JSON.stringify(sidebarOrder)); } catch {}
  const active = document.activeElement;
  placeDocumentLists();
  const {up,down} = sidebarRows.get(kind);
  if (active === up || active === down) (active.disabled ? (active === up ? down : up) : active).focus();
  orderStatus.textContent = documentTypes[kind].list + "을(를) " + (next + 1) + "번째로 옮겼습니다.";
}

orderEdit.addEventListener("click",() => {
  editingOrder = !editingOrder;
  orderEdit.querySelector("span").textContent = editingOrder ? "완료" : "순서 변경";
  orderEdit.setAttribute("aria-label",editingOrder ? "순서 변경 완료" : "순서 변경");
  orderEdit.setAttribute("aria-pressed",String(editingOrder));
  placeDocumentLists();
});

const evaluationGuideDialog = document.querySelector("#evaluation-guide");
document.querySelector("#evaluation-guide-content").append(...evaluationGuideContent());
function openEvaluationGuide() {
  if (!evaluationGuideDialog.open) evaluationGuideDialog.showModal();
}
evaluationGuideOpener.addEventListener("click",openEvaluationGuide);

function setDocumentSidebar(open,focus = true) {
  documentSidebar.toggleAttribute("data-open",open);
  openDocumentSidebar.setAttribute("aria-expanded",String(open));
  if (focus) (open ? sidebarRows.get(sidebarOrder[0]).button : openDocumentSidebar).focus();
}
openDocumentSidebar.addEventListener("click",() => setDocumentSidebar(!documentSidebar.hasAttribute("data-open")));
closeDocumentSidebar.addEventListener("click",() => setDocumentSidebar(false));
documentSidebar.addEventListener("keydown",event => {
  if (event.key === "Escape" && documentSidebar.hasAttribute("data-open")) setDocumentSidebar(false);
});
const lastLibraryBrand = new Map();
let activeContractId = null;
let activeRevision = 0;
let libraryBrand = brands[0];
let libraryKind = "employment";
let libraryFilter = "";
let libraryRename = "";
let libraryDelete = "";
let storeToDelete = null;
let storeManagerOpen = false;
let libraryBusy = false;
let preferredStore = "";
let dirty = false;
let saveTimer = 0;
let savingContract;
let records = [];
const guestLibrary = document.documentElement.dataset.workspace === "guest";
const cloudLibrary = !guestLibrary && typeof teamApi !== "undefined";
let teamKey = "";
let retrySave;
const cloudRequest = (path,method,data) => teamApi.request(path,method,data);
const recordPath = id => "documents/" + encodeURIComponent(id);
const contractStoreName = state => stores.find(store => store.id === state.storeId)?.name || "";

const contractDb = new Promise((resolve,reject) => {
  const request = indexedDB.open(guestLibrary ? "hesed-guest-contract-library" : "hesed-contract-library",1);
  request.addEventListener("upgradeneeded",() => request.result.createObjectStore("contracts",{keyPath:"id"}));
  request.addEventListener("success",() => resolve(request.result));
  request.addEventListener("error",() => reject(request.error));
});
contractDb.catch(() => note("브라우저 저장소를 열 수 없어 계약서를 저장할 수 없습니다."));

const pendingDb = cloudLibrary ? new Promise((resolve,reject) => {
  const request = indexedDB.open("hesed-team-autosave",1);
  request.onupgradeneeded = () => request.result.createObjectStore("pending",{keyPath:"id"});
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}) : null;
pendingDb?.catch(() => {});

async function pendingTransaction(mode,action) {
  const db = await pendingDb;
  return new Promise((resolve,reject) => {
    const tx = db.transaction("pending",mode);
    const request = action(tx.objectStore("pending"));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

const storeDb = new Promise((resolve,reject) => {
  const request = indexedDB.open(guestLibrary ? "hesed-guest-contract-stores" : "hesed-contract-stores",1);
  request.addEventListener("upgradeneeded",() => request.result.createObjectStore("stores",{keyPath:"id"}));
  request.addEventListener("success",() => resolve(request.result));
  request.addEventListener("error",() => reject(request.error));
});
storeDb.catch(() => note("브라우저 저장소를 열 수 없어 새 매장을 불러올 수 없습니다."));

async function libraryTransaction(mode,action,table = "contracts") {
  const db = await (table === "stores" ? storeDb : contractDb);
  return new Promise((resolve,reject) => {
    const tx = db.transaction(table,mode);
    let result;
    tx.addEventListener("complete",() => resolve(result));
    tx.addEventListener("abort",() => reject(tx.error));
    tx.addEventListener("error",() => reject(tx.error));
    action(tx.objectStore(table),value => { result = value; });
  });
}

async function loadStoreRegistry() {
  const saved = cloudLibrary ? await cloudRequest("stores") : await libraryTransaction("readonly",(table,done) => {
    const request = table.getAll();
    request.onsuccess = () => done(request.result);
  },"stores");
  deletedStoreBrands.clear();
  for (const store of saved) {
    if (store.deleted) deletedStoreBrands.set(store.id,store.brand);
  }
  const overrides = new Map(saved.filter(store => !store.deleted).map(store => [store.id,store]));
  const builtIns = builtInStores.filter(store => !deletedStoreBrands.has(store.id)).map(store => {
    const current = overrides.get(store.id) || store;
    overrides.delete(store.id);
    return current;
  });
  stores.splice(0,stores.length,...builtIns,...[...overrides.values()].sort((a,b) => a.name.localeCompare(b.name,"ko")));
  refreshStoreOptions();
}

function readContracts() {
  if (cloudLibrary) return cloudRequest("documents");
  return libraryTransaction("readonly",(store,done) => {
    const request = store.getAll();
    request.onsuccess = () => done(request.result.sort((a,b) => b.updatedAt - a.updatedAt));
  });
}

function readContract(id) {
  if (cloudLibrary) return cloudRequest(recordPath(id));
  return libraryTransaction("readonly",(store,done) => {
    const request = store.get(id);
    request.onsuccess = () => done(request.result);
  });
}

async function updateCloudContract(id,transform) {
  const current = await readContract(id);
  const next = transform(current);
  if (next === undefined) return undefined;
  if (next === null) return cloudRequest(recordPath(id),"DELETE",{expected:current?.revision || 0});
  const changed = next.state !== current?.state;
  return cloudRequest(recordPath(id),"PUT",{expected:current?.revision || 0,locked:next.locked,
    ...(changed ? {state:next.state,storeName:contractStoreName(next.state)} : {})});
}

function updateContract(id,transform) {
  if (cloudLibrary) return updateCloudContract(id,transform);
  return libraryTransaction("readwrite",(store,done) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const next = transform(request.result);
      if (next === null) store.delete(id);
      else if (next) store.put(next);
      done(next);
    };
  });
}

async function cloudWriteDraft(state) {
  const documentId = activeContractId || crypto.randomUUID();
  const nonce = crypto.randomUUID();
  const pending = {id:teamKey + ":" + documentId,owner:teamKey,nonce,documentId,revision:activeRevision,state,time:Date.now()};
  if (teamKey) await pendingTransaction("readwrite",table => table.put(pending)).catch(() => {});
  let record;
  try {
    record = await cloudRequest(recordPath(documentId),"PUT",{expected:activeRevision,state,storeName:contractStoreName(state)});
  } catch (error) {
    if (error.status !== 409) throw error;
    const alternate = crypto.randomUUID();
    record = await cloudRequest(recordPath(alternate),"PUT",{expected:0,state,storeName:contractStoreName(state)});
    note("다른 사용자가 먼저 수정해 현재 작업은 별도 문서로 저장했습니다.");
  }
  if (teamKey) await pendingTransaction("readwrite",table => {
    const lookup = table.get(pending.id);
    lookup.onsuccess = () => {if (lookup.result?.nonce === nonce) table.delete(pending.id);};
    return lookup;
  }).catch(() => {});
  activeContractId = record.id;
  activeRevision = record.revision;
  if (!dirty) showModified(record.updatedAt,record.editedBy);
}
function writeDraft(state) {
  if (cloudLibrary) return cloudWriteDraft(state);
  const id = activeContractId || crypto.randomUUID();
  const revision = activeRevision;
  let forked = false;
  return updateContract(id,current => {
    forked = Boolean(revision && current?.revision !== revision);
    return {
      id:forked ? crypto.randomUUID() : id,
      revision:forked ? 1 : (current?.revision || 0) + 1,
      updatedAt:Date.now(),
      locked:!forked && Boolean(current?.locked),
      state
    };
  }).then(record => {
    activeContractId = record.id;
    activeRevision = record.revision;
    if (!dirty) showModified(record.updatedAt,record.editedBy);
    if (forked) note("다른 탭에서 변경되어 현재 작업은 별도 계약서로 저장했습니다.");
  });
}

function flushContract() {
  clearTimeout(saveTimer);
  if (savingContract) return savingContract;
  savingContract = (async () => {
    while (dirty) {
      dirty = false;
      const state = snapshot();
      try {
        await writeDraft(state);
      } catch (error) {
        dirty = true;
        throw error;
      }
    }
  })().finally(() => { savingContract = null; });
  return savingContract;
}

function saveFailed() {
  modifiedIndicator.hidden = false;
  modifiedIndicator.removeAttribute("datetime");
  modifiedIndicator.textContent = cloudLibrary ? "팀 저장소 연결 대기 중" : "브라우저 저장 실패";
  if (cloudLibrary && dirty) {
    clearTimeout(retrySave);
    retrySave = setTimeout(() => flushContract().catch(saveFailed),5000);
    note("서버에 저장하지 못해 자동으로 다시 시도합니다.");
  } else note("문서를 불러오거나 저장하지 못했습니다. 잠시 뒤 다시 시도하세요.");
}

function saveLater() {
  dirty = true;
  clearTimeout(saveTimer);
  modifiedIndicator.hidden = false;
  modifiedIndicator.removeAttribute("datetime");
  modifiedIndicator.textContent = "변경사항 저장 중…";
  if (!activeContractId) flushContract().catch(saveFailed);
  else saveTimer = setTimeout(() => flushContract().catch(saveFailed),180);
}
document.addEventListener("contract-change",saveLater);
document.addEventListener("visibilitychange",() => {
  if (document.visibilityState === "hidden") flushContract().catch(saveFailed);
});
window.addEventListener("pagehide",() => { if (dirty) flushContract().catch(saveFailed); });
window.addEventListener("online",() => { if (dirty) flushContract().catch(saveFailed); });
if (guestLibrary) {
  const teamLink = document.querySelector("#guest-team-link");
  teamLink?.addEventListener("click",event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    flushContract().then(() => {location.href = teamLink.href;}).catch(saveFailed);
  });
}

function openLibraryRecord(record) {
  activeContractId = record.id;
  activeRevision = record.revision;
  loadContract(record.state);
  showModified(record.updatedAt,record.editedBy);
  if (contractLibrary.open) contractLibrary.close();
}

function newLibraryRecord(storeId,state = blankContract,copy = false) {
  activeContractId = null;
  activeRevision = 0;
  showModified();
  loadContract(state,storeId);
  if (copy) {
    const previous = documentName.value.trim() || templateTitle();
    documentName.value = previous.slice(0,74) + " 복사본";
    updateDocumentTitle();
    checkpoint = snapshot();
  }
  dirty = true;
  contractLibrary.close();
  return flushContract();
}

async function libraryAction(action) {
  if (libraryBusy) return;
  libraryBusy = true;
  try {
    await flushContract();
    await action();
    if (contractLibrary.open) {
      const [saved] = await Promise.all([readContracts(),loadStoreRegistry().catch(() => {})]);
      records = saved;
      const focusedBrand = document.activeElement?.dataset.brand;
      renderLibrary();
      if (focusedBrand) libraryContent.querySelector('[data-brand="' + focusedBrand + '"]')?.focus();
    }
  } catch {
    saveFailed();
    if (contractLibrary.open) libraryContent.replaceChildren(element("p",{className:"error"},"문서 목록을 불러오지 못했습니다. 다시 시도하세요."));
  } finally {
    libraryBusy = false;
  }
}

function libraryButton(text,action,className = "tool") {
  return addControl(text,() => libraryAction(action),className);
}

const contractStamp = new Intl.DateTimeFormat("ko-KR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Seoul"});
const modifiedIndicator = document.querySelector("#contract-modified");
const editorIndicator = document.querySelector("#contract-editor-name");
function modificationTime(time,stamp) {
  time.dateTime = new Date(stamp).toISOString();
  time.textContent = "마지막 수정 " + contractStamp.format(stamp);
  return time;
}
function showModified(stamp,author) {
  editorIndicator.hidden = !author;
  editorIndicator.textContent = author ? "마지막 수정자 " + author : "";
  modifiedIndicator.hidden = !stamp;
  if (stamp) modificationTime(modifiedIndicator,stamp);
}
function libraryRow(record) {
  const kind = savedDocumentKind(record.state);
  const noun = documentTypes[kind].noun;
  const title = record.state.name.trim() || "제목 없는 " + noun;
  const store = stores.find(item => item.id === record.state.storeId);
  const brand = contractBrand(record.state.storeId,record.state.name);
  const savedStoreField = {resignation:resignationDepartment,evaluation:evaluation.store}[kind] || parties[0].values[0];
  const savedStoreName = record.storeName || record.state.fields?.[formValues.indexOf(savedStoreField)];
  const location = store?.name || (record.state.storeId ? savedStoreName : "") || brand.name;
  const info = element("div",{className:"contract-record-info"},
    element("strong",{},title),
    element("small",{},location," · ",modificationTime(element("time"),record.updatedAt)));
  if (record.editedBy) info.append(element("small",{className:"record-editor"},"마지막 수정자 " + record.editedBy));
  if (record.locked) info.append(element("span",{className:"lock-badge"},"삭제 잠금"));
  const actions = element("div",{className:"contract-record-actions"});
  if (libraryRename === record.id) {
    const field = element("input",{value:title,maxLength:80});
    const rename = element("form",{className:"contract-rename"},labeled(noun + " 이름",field),
      element("button",{className:"tool",type:"submit"},"저장"),
      addControl("취소",() => { libraryRename = ""; renderLibrary(); }));
    rename.addEventListener("submit",event => {
      event.preventDefault();
      const value = field.value.trim();
      if (!value) { field.focus(); return; }
      libraryAction(async () => {
        const next = await updateContract(record.id,current => current && ({
          ...current, revision:current.revision + 1,updatedAt:Date.now(),state:{...current.state,name:value}
        }));
        if (next?.id === activeContractId) {
          if (next.revision === activeRevision + 1) {
            activeRevision = next.revision;
            documentName.value = value;
            updateDocumentTitle();
            if (!storeSelect.value) render();
            showModified(next.updatedAt,next.editedBy);
            checkpoint = snapshot();
          } else {
            openLibraryRecord(next);
          }
        }
        libraryRename = "";
      });
    });
    return element("li",{className:"contract-record"},rename);
  }
  if (libraryDelete === record.id) {
    actions.append(element("small",{className:"delete-message"},"이 문서를 영구 삭제합니다."),
      libraryButton("완전 삭제 확인",async () => {
      const removed = await updateContract(record.id,current => current?.locked ? undefined : null);
      if (removed === null && activeContractId === record.id) {
        activeContractId = null;
        activeRevision = 0;
        showModified();
        loadContract(blankTemplates[kind]);
      }
      libraryDelete = "";
      if (removed === null) note("문서를 완전 삭제했습니다.");
    },"tool remove"),addControl("취소",() => { libraryDelete = ""; renderLibrary(); }));
  } else {
    actions.append(
      libraryButton("열기",async () => {
        const current = await readContract(record.id);
        if (current) openLibraryRecord(current);
      }),
      addControl("이름 변경",() => {
        libraryRename = record.id;
        libraryDelete = "";
        renderLibrary();
        libraryContent.querySelector(".contract-rename input").focus();
      }),
      libraryButton("복제",async () => {
        const current = await readContract(record.id);
        if (current) await newLibraryRecord("",current.state,true);
      }),
      libraryButton(record.locked ? "잠금 풀기" : "잠그기",async () => {
        const next = await updateContract(record.id,current => current && ({...current,locked:!current.locked}));
        if (!next) note("계약서를 찾을 수 없습니다.");
      }),
      addControl("완전 삭제",() => {
        libraryDelete = record.id;
        libraryRename = "";
        renderLibrary();
      },"tool remove",{disabled:record.locked})
    );
  }
  return element("li",{className:"contract-record"+(record.id === activeContractId ? " current" : "")},info,actions);
}

function storeEditor() {
  const brandSelect = dropdown(brands.map(brand => [brand.id,brand.name]),libraryBrand.id);
  const name = element("input",{required:true,maxLength:65,placeholder:"예: 카츠헤세드 새 매장"});
  const registration = element("input",{maxLength:24,placeholder:"000-00-00000"});
  const address = element("input",{maxLength:140});
  const owner = element("input",{maxLength:40});
  const submit = element("button",{type:"submit",className:"tool library-create"},"매장 저장");
  const error = element("p",{className:"error",hidden:true});
  error.setAttribute("role","alert");
  const form = element("form",{className:"new-store-form"},
    labeled("브랜드",brandSelect),labeled("상호명",name),labeled("사업자등록번호",registration),
    labeled("대표자",owner),labeled("소재지",address,{className:"store-address"}),
    element("div",{className:"property-actions store-address"},submit),error);
  form.addEventListener("submit",async event => {
    event.preventDefault();
    const storeName = name.value.trim();
    if (!storeName || libraryBusy) { if (!storeName) name.focus(); return; }
    const brand = brands.find(item => item.id === brandSelect.value);
    const store = {id:"store-" + crypto.randomUUID(),brand:brand.id,name:storeName,
      registration:registration.value.trim(),address:address.value.trim(),owner:owner.value.trim()};
    libraryBusy = true;
    submit.disabled = true;
    error.hidden = true;
    try {
      if (cloudLibrary) await cloudRequest("stores","PUT",store);
      else await libraryTransaction("readwrite",table => table.add(store),"stores");
      await loadStoreRegistry();
      libraryBrand = brand;
      libraryFilter = "";
      libraryRename = "";
      libraryDelete = "";
      preferredStore = store.id;
      form.closest("details").open = false;
      if (contractLibrary.open) {
        renderLibrary();
        libraryContent.querySelector(".store-templates select")?.focus();
      }
      note("매장을 저장했습니다.");
    } catch {
      error.textContent = "매장을 브라우저에 저장하지 못했습니다. 다시 시도하세요.";
      error.hidden = false;
    } finally {
      submit.disabled = false;
      libraryBusy = false;
    }
  });
  return element("details",{className:"store-editor"},element("summary",{},"＋ 매장 추가"),form);
}

function storeManager(locations) {
  const section = element("details",{className:"store-editor store-manager",open:storeManagerOpen},
    element("summary",{},"매장 관리"),
    element("p",{className:"hint"},"매장 삭제는 새 계약서의 선택지에서 숨깁니다. 완전 삭제는 매장 정보를 지우며, 이미 작성한 계약서는 계속 열 수 있습니다."));
  section.addEventListener("toggle",() => { if (section.isConnected) storeManagerOpen = section.open; });
  const list = element("ul",{className:"store-manager-list"});
  if (!locations.length) list.append(element("li",{className:"hint"},"관리할 매장이 없습니다."));
  for (const store of locations) {
    const actions = element("div",{className:"property-actions store-delete-actions"});
    async function changeStore(operation) {
      const brand = contractBrand(store.id);
      const permanent = operation === "permanent";
      if (cloudLibrary) {
        const latest = (await cloudRequest("stores")).find(item => item.id === store.id) || store;
        if (latest.deleted) throw new Error("이미 완전 삭제된 매장입니다.");
        await cloudRequest("stores","PUT",permanent ? {id:store.id,brand:brand.id,deleted:true} :
          {...latest,brand:brand.id,archived:operation === "archive"});
      } else await libraryTransaction("readwrite",table => {
        const request = table.get(store.id);
        request.onsuccess = () => {
          const current = request.result || store;
          if (current.deleted) return;
          table.put(permanent ? {id:store.id,brand:brand.id,deleted:true} :
            {...current,archived:operation === "archive"});
        };
      },"stores");
      if (permanent && libraryFilter === store.id) libraryFilter = "";
      storeToDelete = null;
      storeManagerOpen = true;
      note(permanent ? "매장을 완전 삭제했습니다." :
        operation === "archive" ? "새 계약서의 매장 선택지에서 삭제했습니다." : "매장을 복원했습니다.");
    }
    const askDelete = operation => {
      storeToDelete = {id:store.id,operation};
      storeManagerOpen = true;
      renderLibrary();
      libraryContent.querySelector(".store-delete-confirm")?.focus();
    };
    if (storeToDelete?.id === store.id) {
      const {operation} = storeToDelete;
      if (operation === "permanent") {
        actions.append(element("small",{className:"delete-message"},"삭제한 매장은 복원할 수 없습니다."));
      }
      actions.append(libraryButton(operation === "permanent" ? "완전 삭제 확인" : "삭제 확인",
        () => changeStore(operation),"tool remove store-delete-confirm"),
        addControl("취소",() => {storeToDelete = null; renderLibrary();}));
    } else {
      actions.append(store.archived ? libraryButton("복원",() => changeStore("restore")) :
        addControl("매장 삭제",() => askDelete("archive"),"tool remove"));
      actions.append(addControl("완전 삭제",() => askDelete("permanent"),"tool remove"));
    }
    list.append(element("li",{className:"store-manager-row"},
      element("span",{},store.name,store.archived ? " (삭제됨)" : ""),actions));
  }
  section.append(list);
  return section;
}

function listUsage(kind) {
  const {purpose,changes} = documentTypes[kind];
  const info = element("details",{className:"library-usage",open:true},
    element("summary",{},"사용 안내"),
    element("p",{},purpose),element("p",{},changes),
    element("p",{className:"hint"},"브랜드와 매장을 선택해 새 문서를 만드세요. 파란 항목을 누르면 해당 내용을 수정할 수 있으며, 변경사항은 자동 저장됩니다."));
  if (kind === "evaluation") info.append(addControl("작성 및 운영 안내",openEvaluationGuide));
  return info;
}

function renderLibrary() {
  lastLibraryBrand.set(libraryKind,libraryBrand);
  const categoryRecords = records.filter(({state}) => savedDocumentKind(state) === libraryKind);
  const noun = documentTypes[libraryKind].noun;
  const storeLabel = "새 " + noun + " 매장";
  const storeForm = libraryContent.querySelector(".store-editor:not(.store-manager)[open]") || storeEditor();
  const categories = element("div",{className:"library-brands"});
  categories.setAttribute("role","group");
  categories.setAttribute("aria-label","문서 브랜드");
  for (const brand of brands) {
    const category = addControl("",() => {
      libraryBrand = brand;
      libraryFilter = "";
      libraryRename = "";
      libraryDelete = "";
      storeToDelete = null;
      storeForm.open = false;
      renderLibrary();
      libraryContent.querySelector('[data-brand="' + brand.id + '"]').focus();
      libraryAction(async () => {});
    },"brand-tab");
    category.dataset.brand = brand.id;
    category.setAttribute("aria-pressed",String(brand === libraryBrand));
    const logo = brandImage(brand,"brand-tab-logo");
    logo.alt = "";
    const count = categoryRecords.filter(({state}) => contractBrand(state.storeId,state.name) === brand).length;
    category.append(logo,element("span",{},brand.name + " · " + count + "건"));
    categories.append(category);
  }

  const brandLocations = stores.filter(store => contractBrand(store.id) === libraryBrand);
  const locations = brandLocations.filter(store => !store.archived);
  const options = locations.map(store => [store.id,store.name]);
  const previousStore = preferredStore || libraryContent.querySelector(".store-templates select")?.value;
  preferredStore = "";
  const selectedStore = locations.length === 1 ? locations[0].id :
    locations.some(location => location.id === previousStore) ? previousStore : "";
  const store = dropdown(locations.length === 1 ? options : [["","매장 선택"],...options],
    selectedStore);
  if (locations.length > 1) store.options[0].disabled = true;
  const template = blankTemplates[libraryKind];
  const create = libraryButton("＋ " + libraryBrand.name + " " + documentTypes[libraryKind].create,async () => {
    const id = store.value;
    await loadStoreRegistry();
    if (!stores.some(location => location.id === id && !location.archived)) {
      note("사용 가능한 매장을 선택하세요.");
      return;
    }
    await newLibraryRecord(id,template);
  },"tool library-create");
  create.disabled = !store.value;
  store.addEventListener("change",() => { create.disabled = !store.value; });
  const templates = element("div",{className:"store-templates"},labeled(storeLabel,store),create);

  const filter = dropdown([["","전체 매장"],...brandLocations.map(location =>
    [location.id,location.name + (location.archived ? " (삭제됨)" : "")])],libraryFilter);
  filter.addEventListener("change",() => {
    libraryFilter = filter.value;
    libraryRename = "";
    libraryDelete = "";
    renderLibrary();
    libraryContent.querySelector('[aria-label="매장 필터"]').focus();
  });
  const visible = categoryRecords.filter(({state}) => contractBrand(state.storeId,state.name) === libraryBrand &&
    (!libraryFilter || state.storeId === libraryFilter));
  const saved = visible.length ? element("ul",{className:"contract-records"},...visible.map(libraryRow))
    : element("p",{className:"library-empty"},"저장된 " + noun + "가 없습니다.");
  libraryContent.replaceChildren(
    libraryContent.querySelector(".library-usage") || listUsage(libraryKind),
    categories,
    templates,
    storeForm,
    storeManager(brandLocations),
    element("div",{className:"library-filter"},element("h3",{},"저장한 " + noun),labeled("매장 필터",filter)),
    saved
  );
}

function openLibrary(button) {
  if (contractLibrary.open) return;
  libraryKind = button.dataset.libraryKind;
  restoreSidebarFocus = documentSidebar.hasAttribute("data-open");
  if (restoreSidebarFocus) setDocumentSidebar(false,false);
  document.querySelector("#library-title").textContent = documentTypes[libraryKind].list;
  contractLibrary.dataset.kind = libraryKind;
  libraryBrand = lastLibraryBrand.get(libraryKind) || contractBrand(storeSelect.value,documentName.value);
  preferredStore = "";
  libraryFilter = "";
  libraryRename = "";
  libraryDelete = "";
  storeToDelete = null;
  storeManagerOpen = false;
  libraryContent.replaceChildren(element("p",{className:"hint"},"계약서를 불러오는 중…"));
  button.setAttribute("aria-expanded","true");
  contractLibrary.showModal();
  libraryAction(async () => {});
}

libraryOpeners.forEach(button => button.addEventListener("click",() => openLibrary(button)));
contractLibrary.addEventListener("close",() => {
  for (const button of libraryOpeners) button.setAttribute("aria-expanded","false");
  if (restoreSidebarFocus) openDocumentSidebar.focus();
  restoreSidebarFocus = false;
});

async function importBrowserRecords() {
  const [localDocuments,localStores,remoteDocuments,remoteStores] = await Promise.all([
    libraryTransaction("readonly",(table,done) => {
      const request = table.getAll();
      request.onsuccess = () => done(request.result);
    }),
    libraryTransaction("readonly",(table,done) => {
      const request = table.getAll();
      request.onsuccess = () => done(request.result);
    },"stores"),
    readContracts(),cloudRequest("stores")
  ]);
  const remoteIds = new Set(remoteDocuments.map(record => record.id));
  const result = {documents:0,stores:0};
  for (const record of localDocuments) {
    if (remoteIds.has(record.id)) continue;
    try {
      await cloudRequest(recordPath(record.id),"PUT",{expected:0,locked:record.locked,
        state:record.state,storeName:contractStoreName(record.state)});
      result.documents++;
    } catch (error) {if (error.status !== 409) throw error;}
  }
  const storesById = new Map(remoteStores.map(store => [store.id,store]));
  for (const store of localStores) {
    const remote = storesById.get(store.id);
    if (remote && (!builtInStores.some(item => item.id === store.id) || remote.archived || remote.deleted)) continue;
    await cloudRequest("stores","PUT",{...store,brand:store.brand || contractBrand(store.id).id});
    result.stores++;
  }
  await loadStoreRegistry();
  return result;
}

async function initializeLibrary() {
  if (cloudLibrary) {
    const profile = await teamApi.account();
    teamKey = profile.key;
    const drafts = await pendingTransaction("readonly",table => table.getAll()).catch(() => []);
    const pending = drafts.filter(draft => draft.owner === teamKey).sort((a,b) => b.time - a.time);
    if (pending.length && !dirty && !activeContractId) {
      await loadStoreRegistry();
      const draft = pending[0];
      activeContractId = draft.documentId;
      activeRevision = draft.revision;
      loadContract(draft.state);
      dirty = true;
      await flushContract();
      return;
    }
  }
  const [result] = await Promise.all([readContracts(),loadStoreRegistry().catch(() => {})]);
  if (result.length && !dirty && !activeContractId && !contractLibrary.open) {
    const record = cloudLibrary ? await readContract(result[0].id) : result[0];
    if (record && !dirty && !activeContractId) openLibraryRecord(record);
  }
}
initializeLibrary().catch(saveFailed);
