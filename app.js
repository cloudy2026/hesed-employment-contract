"use strict";

const form = document.querySelector("#editor");
const paper = document.querySelector("#paper");
const documentName = document.querySelector("#document-name");
const editorTitle = "근로계약 관련 편집기";
function updateDocumentTitle() {
  const name = documentName.value.trim();
  document.title = name ? name + " | " + editorTitle : editorTitle;
}
const headingMode = document.querySelector("#document-kind");
const evaluationGuideOpener = document.querySelector("#evaluation-guide-open");
const storeSelect = document.querySelector("#contract-store");
const wageWarning = document.querySelector("#wage-warning");
const storePrompt = new Option("매장 선택","");
storePrompt.disabled = true;
function refreshStoreOptions(chosen = storeSelect.value) {
  storeSelect.replaceChildren(storePrompt,...brands.map(brand => element("optgroup",{label:brand.name},
    ...stores.filter(store => (!store.archived || store.id === chosen) && contractBrand(store.id) === brand)
      .map(store => {
        const option = new Option(store.name + (store.archived ? " (삭제됨)" : ""),store.id);
        option.disabled = Boolean(store.archived);
        return option;
      }))));
  if (chosen && !stores.some(store => store.id === chosen)) {
    const removed = new Option("삭제된 매장",chosen);
    removed.disabled = true;
    storeSelect.append(removed);
  }
  storeSelect.value = chosen;
}
refreshStoreOptions();
const inspector = document.querySelector("#inspector");
const inspectorContent = document.querySelector("#inspector-content");
const inspectorTitle = document.querySelector("#inspector-title");
const inspectorContext = document.querySelector("#inspector-context");
const inspectorGuide = document.querySelector("#inspector-guide");
const openInspectorButton = document.querySelector("#open-inspector");
const writingItemsButton = document.querySelector("#writing-items");
const sectionListButton = document.querySelector("#section-list");
const documentFormatButton = document.querySelector("#document-format");
const fieldNavigation = document.querySelector("#field-navigation");
const textFormat = document.querySelector("#text-format");
const picker = document.querySelector("#section-picker");
const undoButton = document.querySelector("#undo");
const redoButton = document.querySelector("#redo");
const employmentSections = ["cover","1","2","3","4","5","6","7","8","9","10","11","sign"];
const parttimeSections = ["cover","1","2","3","4","5","6","sign"];
const freelanceSections = ["cover",...freelanceArticles.map(([id]) => id),"sign"];
const resignationSections = ["cover","resign-profile","resign-reason","resign-pledge","resign-sign"];
const sectionsByKind = {employment:employmentSections,parttime:parttimeSections,freelance:freelanceSections,resignation:resignationSections,evaluation:evaluationSections};
let documentKind = "employment";
const isParttime = () => documentKind === "parttime";
const isFreelance = () => documentKind === "freelance";
const isResignation = () => documentKind === "resignation";
const isEvaluation = () => documentKind === "evaluation";
const templateSections = () => sectionsByKind[documentKind];
const templateTitle = () => documentTypes[documentKind].title;
const freelancePartyNames = ["위탁인 (갑)","프리랜서 (을)"];
const allTemplateSections = new Set(Object.values(sectionsByKind).flat());
function partyDisplayName(index) {
  if (isFreelance()) return freelancePartyNames[index];
  if (isResignation() && index === 1) return "신청인 (본인)";
  if (isEvaluation() && index === 1) return "평가자";
  return parties[index].name;
}
const writingGroups = [
  {types:["cover","1"],title:"기본 정보",description:"사업장 구분과 계약 시작일"},
  {types:["2"],title:"담당업무",description:"직무와 세부 업무"},
  {types:["3"],title:"근무시간",description:"근무일, 휴게시간, 고정 연장근로"},
  {types:["4","5"],title:"급여 · 휴가",description:"월 급여, 수당, 휴일 및 휴가"},
  {types:["sign"],title:"당사자 정보 · 서명",description:"체결일, 사업주와 근로자 정보"}
];
const freelanceWritingGroups = [
  {types:["cover"],title:"계약 당사자",description:"위탁인 회사명과 프리랜서 성명"},
  {types:["service","fee"],title:"위탁 내용 · 수수료",description:"위탁업무, 이행장소, 계약기간, 금액 및 계좌번호"},
  {types:["sign"],title:"체결일 · 인적사항 · 서명",description:"갑·을 정보와 서명"}
];
const writingGroupsByKind = {
  employment:writingGroups,
  parttime:[
    {types:["cover","1"],title:"기본 정보",description:"사업장 인원과 계약기간"},
    {types:["3"],title:"근무시간",description:"평일·주말, 출퇴근 및 휴게시간"},
    {types:["4"],title:"시급 · 임금 지급",description:"법정 최저시급, 약정 시급과 지급일"},
    {types:["sign"],title:"당사자 정보 · 서명",description:"체결일, 사업주와 근로자 정보"}
  ],
  freelance:freelanceWritingGroups,evaluation:evaluationWritingGroups,
  resignation:[
    {types:["resign-profile"],title:"신청인 정보",description:"소속, 직책, 이름, 날짜와 연락처"},
    {types:["resign-reason"],title:"사직 사유",description:"해당하는 사유 한 가지를 선택"},
    {types:["resign-sign"],title:"제출일 · 서명 · 수신처",description:"사직서 제출일, 신청인 서명과 받는 곳"}
  ]
};
const activeWritingGroups = () => writingGroupsByKind[documentKind];
const insertedTypes = [
  ["text", "글 문단", "특약이나 안내 문구"],
  ["table", "표", "항목과 내용을 담는 표"],
  ["photo", "사진", "첨부 자료 또는 이미지"],
  ["space", "여백", "조항 사이 간격"]
];
const typeNames = Object.fromEntries(insertedTypes.map(([id,name]) => [id,name]));
let selection = null;
const newSection = id => ({id,type:id,style:{},overrides:{}});
let blocks = employmentSections.map(newSection);
let copiedBlock = null;
let manualPageBreaks = null;
const defaultTypography = {lineSpacing:160,tracking:0};
let documentTypography = {...defaultTypography};
let sequence = 0;
let noticeTimer;
const controls = new Map();
const custom = "custom";
const source = "source";
const structured = "structured";
const blank = "________________";
const scopeOptions = [
  "(상시근로자 5인 미만 사업장 / 고정 연장근로수당 포함)",
  "(상시근로자 5인 이상 사업장 / 고정 연장근로수당 포함)"
];
const roleOptions = Object.keys(roles);
const clockOptions = Array.from({length:96}, (_, slot) => {
  const time = String(Math.floor(slot / 4)).padStart(2,"0") + ":" + String(slot % 4 * 15).padStart(2,"0");
  return [time,time];
});
const minimumGross = 2500000;
const maximumGross = 5000000;
const amountOptions = Array.from({length:26},(_,index) => minimumGross + index * 100000);
const automatic = "automatic";
const durationOptions = Array.from({length:49},(_,index) => [String(index / 2),index / 2 + "시간"]);
const currentYear = () => Number(new Intl.DateTimeFormat("en",{timeZone:"Asia/Seoul",year:"numeric"}).format());
const fivePlusLeave = [
  "1. 주 2일 휴무 중 1일은 유급주휴일, 1일은 무급휴무일로 하며, 유급주휴일은 사전 근무표에 지정한다.",
  "2. 관공서 공휴일 및 대체공휴일과 노동절(5월 1일)은 관계 법령에 따라 유급휴일로 보장한다.",
  "3. 휴일근로가 발생하는 경우 관계 법령에 따른 가산수당을 지급한다. 법정 요건에 따라 휴일대체 또는 보상휴가를 실시할 수 있다.",
  "4. 계속 근로기간 1년 미만인 근로자는 1개월 개근 시 1일의 유급휴가를 부여한다.",
  "5. 1년간 80% 이상 출근한 근로자에게는 15일의 연차유급휴가를 부여하며, 이후 근속기간에 따른 가산휴가는 근로기준법 제60조에 따른다.",
  "6. 연차휴가 사용 및 미사용수당 정산은 관계 법령에 따른다."
];
const partyFields = [
  ["상호명","사업자등록번호","소재지","대표자"],
  ["성명","주민등록번호","주소","연락처"]
];

function element(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, options);
  node.append(...children);
  return node;
}

function group(title, open = false) {
  const fields = element("div", {className:"section-fields"});
  const summary = element("summary", {}, title);
  const group = element("details", {open,hidden:true}, summary, fields);
  form.append(group);
  return fields;
}

function registerControl(label, control, node) {
  controls.set(label,{control,node,group:node.closest("details")});
}

function labeled(label, field, options = {}) {
  field.setAttribute("aria-label", label);
  return element("label", options, label, field);
}

function input(label, type = "text", placeholder = "") {
  return element("input", {type, placeholder, autocomplete:"off"});
}

function dropdown(options, value) {
  const select = element("select");
  for (const [key,text] of options) select.append(element("option", {value:key, textContent:text}));
  select.value = value;
  return select;
}

function choice(parent, label, options, settings = {}) {
  const {initial = options[0][0], fallback = () => "", multiline = false, panel, panelModes = [structured], onCommit, placeholder = "내용을 직접 입력하세요"} = settings;
  const select = dropdown([...options,[custom,"직접 입력"]], initial);
  const field = multiline ? element("textarea", {rows:4, placeholder}) : input(label,"text",placeholder);
  field.dataset.draft = "";
  const committed = element("input",{type:"hidden",value:""});
  const preset = element("input",{type:"hidden",value:initial});
  const applied = element("input",{type:"hidden",value:""});
  const apply = addControl("작성 완료",() => {
    editNow(() => {
      committed.value = field.value.trim();
      applied.value = "1";
      onCommit?.(committed.value);
    });
    status.textContent = "계약서에 반영했습니다.";
  });
  const status = element("p",{className:"hint",textContent:"작성 완료를 누르면 계약서에 반영됩니다."});
  status.setAttribute("role","status");
  const direct = element("div",{className:"manual-entry"},labeled(label + " 직접 입력",field),apply,status);
  const container = element("div",{className:"control"},labeled(label,select),direct,committed,preset,applied);
  parent.append(container);
  registerControl(label,select,container);
  if (panel) direct.after(panel);
  function refresh() {
    direct.hidden = select.value !== custom;
    if (panel) panel.hidden = !panelModes.includes(select.value);
    field.value = committed.value;
    status.textContent = "작성 완료를 누르면 계약서에 반영됩니다.";
  }
  function choose(value) {
    select.value = value;
    if (value !== custom) {
      preset.value = value;
      applied.value = "";
    }
    refresh();
  }
  refresh();
  select.addEventListener("change",() => choose(select.value));
  field.addEventListener("input",() => { status.textContent = "작성 완료를 누르면 계약서에 반영됩니다."; });
  field.addEventListener("keydown",event => {
    if (event.key !== "Enter" || (multiline && !(event.ctrlKey || event.metaKey))) return;
    event.preventDefault();
    apply.click();
  });
  controls.get(label).refresh = refresh;
  return {
    select, choose,
    get mode() { return select.value === custom ? preset.value : select.value; },
    get isManual() { return select.value === custom && applied.value === "1"; },
    get value() { return this.isManual ? committed.value : fallback(this.mode); }
  };
}

function providedControl(parent,label,field) {
  const row = labeled(label,field);
  parent.append(row);
  if (row.closest("details")) registerControl(label,field,row);
  return field;
}

function directInput(parent, label, type = "text", placeholder = "", attributes = {}) {
  const field = input(label,type,placeholder);
  Object.assign(field, attributes);
  return providedControl(parent,label,field);
}

function dateString(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return year + "년 " + Number(month) + "월 " + Number(day) + "일";
}

function seoulDate() {
  const parts = new Intl.DateTimeFormat("en",{
    timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"
  }).formatToParts();
  const get = type => parts.find(part => part.type === type).value;
  return get("year") + "-" + get("month") + "-" + get("day");
}

function dateChoice(parent, label, useToday = false, onChange) {
  const calendar = element("div", {className:"structured"});
  const date = directInput(calendar, label + " 달력", "date","",{
    value:useToday ? seoulDate() : ""
  });
  const select = choice(parent, label, [[structured,"달력에서 날짜 선택"]], {
    panel:calendar, fallback:() => dateString(date.value), onCommit:onChange, placeholder:"예: 2026년 12월 1일"
  });
  if (onChange) date.addEventListener("input",() => onChange(date.value));
  return {get value() {return select.value;},
    setCalendar(value) {
      date.value = value;
      select.choose(structured);
    },
    applyDefault(fresh) {
      if (useToday && select.select.value === structured && (fresh || !date.value)) date.value = seoulDate();
    },
    get year() {
      const match = select.value.match(/(?:^|\D)(20\d{2})(?=\D|$)/);
      return match ? Number(match[1]) : null;
    }
  };
}

function timeRange(start, end, prefix) {
  const startField = dropdown(clockOptions,start);
  const endField = dropdown([...clockOptions,["24:00","24:00"]],end);
  return {
    wrapper:element("div",{className:"split"},labeled(prefix + " 시작",startField),labeled(prefix + " 종료",endField)),
    get minutes() { return durationInMinutes(startField.value,endField.value); },
    get text() { return startField.value + " ~ " + endField.value; }
  };
}

function durationInMinutes(start,end) {
  const minutes = value => {
    const [hour,minute] = value.split(":").map(Number);
    return hour * 60 + minute;
  };
  const difference = minutes(end) - minutes(start);
  return difference < 0 ? difference + 1440 : difference;
}

function typedDuration(value) {
  const match = value.match(/\b((?:[01]?\d|2[0-3]):[0-5]\d)\s*[~～–—-]\s*((?:[01]?\d|2[0-3]):[0-5]\d|24:00)\b/);
  return match ? durationInMinutes(match[1],match[2]) : null;
}

function elapsed(minutes) {
  const remainder = minutes % 60;
  const hours = Math.floor(minutes / 60);
  return hours + "시간" + (remainder ? " " + remainder + "분" : "");
}

function localSign(parent, label) {
  const file = element("input", {type:"file", accept:"image/png,image/webp,image/jpeg"});
  const error = element("p", {className:"error",hidden:true});
  error.setAttribute("role","status");
  const removeWhite = element("button", {className:"small-button",type:"button",textContent:"흰 배경 제거"});
  const clear = element("button", {className:"small-button",type:"button",textContent:"이미지 삭제"});
  const actions = element("div", {className:"signature-actions",hidden:true},removeWhite,clear);
  let url = "", originalUrl = "", revision = 0, width = 110;
  const size = sizeInput(30,200,width,next => editNow(() => {width = next;}));
  size.dataset.volatile = "";
  const sizeLabel = labeled("서명 이미지 너비 (px)",size,{hidden:true});
  const labelNode = labeled(label,file);
  const container = element("div",{className:"control"},labelNode,actions,sizeLabel,error);
  parent.append(container);
  registerControl(label,file,container);
  function setImage(next, original = originalUrl) {
    url = next;
    originalUrl = original;
    actions.hidden = !url;
    sizeLabel.hidden = !url;
  }
  function message(text) {
    error.textContent = text;
    error.hidden = !text;
  }
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    if (!selected) return;
    message("");
    const version = ++revision;
    if (!["image/png","image/webp","image/jpeg"].includes(selected.type) || selected.size > 12 * 1024 * 1024) {
      file.value = "";
      message("12MB 이하 PNG, WebP 또는 JPG 이미지를 선택하세요.");
      return;
    }
    try {
      const next = await imageData(selected);
      await loadImage(next);
      if (revision !== version) return;
      editNow(() => setImage(next,next));
    } catch {
      if (revision === version) message("이미지를 열 수 없습니다. 다른 파일을 선택해 주세요.");
    }
  });
  clear.addEventListener("click", () => {
    revision++;
    file.value = "";
    message("");
    editNow(() => setImage("",""));
  });
  removeWhite.addEventListener("click", async () => {
    const version = ++revision;
    message("");
    try {
      const image = await loadImage(originalUrl);
      const scale = Math.min(1,1400 / Math.max(image.naturalWidth,image.naturalHeight));
      const canvas = element("canvas", {
        width:Math.max(1,Math.round(image.naturalWidth * scale)),
        height:Math.max(1,Math.round(image.naturalHeight * scale))
      });
      const context = canvas.getContext("2d",{willReadFrequently:true});
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const pixels = context.getImageData(0,0,canvas.width,canvas.height);
      stripWhite(pixels);
      context.putImageData(pixels,0,0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/png"));
      if (!blob) throw new Error("PNG");
      const next = await imageData(blob);
      if (revision === version) editNow(() => setImage(next));
    } catch {
      if (revision === version) message("흰 배경을 처리할 수 없습니다. 투명 배경 이미지를 첨부해 주세요.");
    }
  });
  return {
    get url() {return url;},
    get width() {return width;},
    snapshot() {return {url,originalUrl,width};},
    restore(state) {
      revision++;
      file.value = "";
      message("");
      width = state?.width ?? 110;
      size.value = String(width);
      setImage(state?.url || "",state?.originalUrl || "");
    }
  };
}

function imageData(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.addEventListener("load",() => resolve(reader.result),{once:true});
    reader.addEventListener("error",() => reject(reader.error),{once:true});
    reader.readAsDataURL(blob);
  });
}

function loadImage(url) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img);
}

function stripWhite({data,width,height}) {
  const size = width * height;
  const queued = new Uint8Array(size);
  const queue = new Int32Array(size);
  let read = 0, write = 0;
  function add(pixel) {
    if (queued[pixel]) return;
    queued[pixel] = 1;
    const i = pixel * 4;
    const low = Math.min(data[i],data[i+1],data[i+2]);
    const high = Math.max(data[i],data[i+1],data[i+2]);
    if (data[i+3] < 10 || (low >= 223 && high - low < 22)) {
      queue[write++] = pixel;
      data[i+3] = 0;
    }
  }
  for (let x = 0; x < width; x++) {add(x); add(size-width+x);}
  for (let y = 0; y < height; y++) {add(y*width); add(y*width+width-1);}
  while (read < write) {
    const pixel = queue[read++];
    const x = pixel % width;
    if (x > 0) add(pixel-1);
    if (x < width-1) add(pixel+1);
    if (pixel >= width) add(pixel-width);
    if (pixel < size-width) add(pixel+width);
  }
}

const basics = group("사업장 · 계약기간",true);
const scope = choice(basics,"사업장 구분",scopeOptions.map((text,index) => [String(index),text]),{
  fallback:index => scopeOptions[Number(index)], placeholder:"사업장 조건을 입력하세요"
});
const startDate = dateChoice(basics,"근로계약 시작일");
const period = choice(basics,"근로계약기간",[[source,"기간의 정함 없음"]],{
  fallback:() => "부터 기간의 정함이 없는 근로계약으로 한다.",multiline:true,
  placeholder:"예: 부터 2027년 11월 30일까지 근로계약으로 한다."
});

const tasks = group("근무장소 · 담당업무",true);
const role = choice(tasks,"담당업무",roleOptions.map(text => [text,text]),{
  initial:"주방 관리",fallback:value => roles[value].title
});
const duties = choice(tasks,"세부 담당업무",[[source,"선택한 직무의 기본 업무"],["blank","빈칸으로 두기"]],{
  multiline:true,fallback:value => value === source ? roles[role.mode].duties.join("\n") : "",
  placeholder:"업무를 한 줄에 하나씩 작성하세요"
});
role.select.addEventListener("change",() => {
  if (role.select.value !== custom && duties.select.value !== custom) duties.choose(source);
});

const work = group("근무일 · 근로시간 · 휴게시간",true);
const dayOptions = Array.from({length:31},(_,index) => [String(index + 1),index + 1 + "일"]);
const workDays = dropdown(dayOptions,"5");
const offDays = dropdown(dayOptions,"2");
const weekPanel = element("div",{className:"structured split"},labeled("근무일수",workDays),labeled("휴일수",offDays));
const schedulePresets = {"five":[5,2],"six":[6,1]};
function scheduleDays(mode) {
  return schedulePresets[mode] || [Number(workDays.value),Number(offDays.value)];
}
const schedule = choice(work,"근무일 및 휴일",[
  ["five","주 5일 근무, 주 2일 휴무"],["six","주 6일 근무, 주 1일 휴무"],[structured,"근무·휴일 일수 선택"]
],{
  panel:weekPanel,fallback:mode => {
    const [days,off] = scheduleDays(mode);
    const unit = days + off > 7 ? "월" : "주";
    return unit + " " + days + "일 근무, " + unit + " " + off + "일 휴무";
  }
});
function weeklyDays() {
  if (schedule.isManual) {
    const work = schedule.value.match(/주\s*([1-7])\s*일(?:간)?\s*근무/);
    const off = schedule.value.match(/주\s*([1-7])\s*일(?:간)?\s*휴무/);
    if (work) return [Number(work[1]),off ? Number(off[1]) : 7 - Number(work[1])];
  }
  const [days,off] = scheduleDays(schedule.mode);
  return days + off > 7 ? [days * 12 / 52.14,off * 12 / 52.14] : [days,off];
}
const workPresets = {"shift21":"10:00 ~ 21:00","shift22":"10:00 ~ 22:00"};
const storeWorkPresets = new Map([
  ["okjeong","shift21"],["children","shift21"],["hyehwa","shift21"],["dongdaemun","shift21"],
  ["millak","shift22"],["songri","shift22"]
]);
const restPresets = {"break60":"15:00 ~ 16:00","break90":"15:00 ~ 16:30"};
const clockChoices = presets => [...Object.entries(presets),[structured,"24시간 기준으로 선택"]];
const regularTime = timeRange("10:00","21:00","근로");
const actual = element("output",{className:"calculated-value"});
const regularPanel = element("div",{className:"structured"},regularTime.wrapper,
  element("p",{className:"hint"},"1일 실제 근로시간 ",actual));
const workTime = choice(work,"근로시간",clockChoices(workPresets),{
  panel:regularPanel,fallback:mode => (workPresets[mode] || regularTime.text) +
    " (1일 실제 근로 " + elapsed(actualMinutes()) + ")"
});
const restTime = timeRange("15:00","16:00","휴게");
const restLength = element("output",{className:"calculated-value"});
const restPanel = element("div",{className:"structured"},restTime.wrapper,element("p",{className:"hint"},"휴게시간 ",restLength));
const rest = choice(work,"휴게시간",clockChoices(restPresets),{
  panel:restPanel,fallback:mode => (restPresets[mode] || restTime.text) +
    " (" + elapsed(restMinutes()) + ")"
});
function chosenDuration(setting,presets,range) {
  const clock = setting.isManual ? setting.value : presets[setting.mode] || "";
  return typedDuration(clock) ?? range.minutes;
}
function restMinutes() { return chosenDuration(rest,restPresets,restTime); }
function actualMinutes() { return Math.max(0,chosenDuration(workTime,workPresets,regularTime) - restMinutes()); }
function calculatedOvertime() {
  const hours = actualMinutes() / 60;
  const [days] = weeklyDays();
  const daily = Math.max(0,hours - 8);
  const weekly = Math.max(daily * days,hours * days - 40);
  return [Number(daily.toFixed(3)),Number(weekly.toFixed(3))];
}

const overtime = group("고정 연장근로");
const overtimeDate = element("input",{type:"date"});
const overtimeDaily = dropdown(durationOptions,"2");
const overtimeWeekly = dropdown(durationOptions,"10");
const overtimeManual = element("div",{className:"split"},labeled("1일 연장근로",overtimeDaily),labeled("주 연장근로",overtimeWeekly));
const overtimeSummary = element("p",{className:"hint"});
const overtimePanel = element("div",{className:"structured"},labeled("적용 시작일 (선택)",overtimeDate),overtimeSummary,overtimeManual);
const overtimeTerms = choice(overtime,"고정 연장근로",[[automatic,"근무조건에 따라 자동 계산"],[structured,"연장근로시간 직접 선택"]],{
  panel:overtimePanel,panelModes:[automatic,structured],multiline:true,
  fallback:mode => {
    const [daily,weekly] = mode === structured ? [overtimeDaily.value,overtimeWeekly.value] : calculatedOvertime();
    return (overtimeDate.value ? dateString(overtimeDate.value) + "부터 " : "") +
      "1일 " + hoursLabel(daily) + ", 주 " + hoursLabel(weekly);
  }
});

const wages = group("월 급여 · 임금 구성");
const grossPay = moneyControl(wages,"월 급여 (세전)",amountOptions,minimumGross,maximumGross);
// Preserve the positions of two legacy fields in stored contracts.
const previousWageYear = element("input",{type:"hidden"});
wages.append(previousWageYear,element("input",{type:"hidden"}));
const isLarge = () => scope.isManual ? /5인\s*이상/.test(scope.value) : scope.mode === "1";
const yearForWage = () => startDate.year || Number(previousWageYear.value) || currentYear();
function hoursLabel(hours) {
  const minutes = Math.round(Number(hours) * 60);
  return elapsed(minutes);
}
function weeklyOvertimeHours() {
  const manual = overtimeTerms.isManual && overtimeTerms.value.match(/주\s*(\d+(?:\.\d+)?)\s*시간(?:\s*(\d+)\s*분)?/);
  if (manual) return Number(manual[1]) + Number(manual[2] || 0) / 60;
  return overtimeTerms.mode === structured ? Number(overtimeWeekly.value) : calculatedOvertime()[1];
}
const mealAmount = () => Math.min(10000000,Math.max(0,Math.trunc(Number(mealField.value))));
const wageResult = () => calculateWages(grossPay.value ? Number(grossPay.value) : null,
  yearForWage(),weeklyOvertimeHours(),isLarge(),mealAmount(),mealIncludedInMinimum());
const mealIncludedInMinimum = () => yearForWage() >= 2024 && cashMealIncluded.checked;

const signer = group("계약 체결일 · 인적사항 · 서명");
const agreementDate = dateChoice(signer,"계약 체결일",true);
const parties = partyFields.map((fields,index) => {
  const name = ["사업주 (갑)","근로자 (을)"][index];
  const block = element("fieldset",{className:"subfields"},element("legend",{},name));
  signer.append(block);
  const values = fields.map(label => directInput(block,label,label === "연락처" ? "tel" : "text","",{
    ...(label === "주민등록번호" || label === "사업자등록번호" ? {inputMode:"numeric"} : {}),
    ...(label === "주민등록번호" ? {spellcheck:false} : {})
  }));
  const signature = localSign(block,name + " 서명 또는 인");
  return {name,fields,values,signature,legend:block.querySelector("legend")};
});

// Append new fields after existing fields to retain saved browser drafts.
const mealGroup = group("식대");
const mealField = moneyControl(mealGroup,"식대 금액 (원)",[mealAllowance],0,10000000,mealAllowance);
const serviceFields = group("위탁 업무 · 계약기간");
const serviceDescription = providedControl(serviceFields,"위탁 업무 범위",element("textarea",{rows:4}));
const servicePeriod = directInput(serviceFields,"위탁 계약기간","text","예: 2026년 12월 1일부터 2026년 12월 31일까지");
const feeFields = group("위탁료 · 지급 방법");
const serviceFee = directInput(feeFields,"위탁료 (세전)","text","예: 건당 100,000원");
const feeSchedule = directInput(feeFields,"지급 기준 및 방법","text","예: 업무 검수 후 익월 10일 계좌이체");
const delegationFields = group("위탁 내용 · 수수료");
const serviceLocation = directInput(delegationFields,"이행장소");
const serviceStart = dateChoice(delegationFields,"위탁 계약 시작일");
const serviceEnd = dateChoice(delegationFields,"위탁 계약 종료일");
const paymentAccount = directInput(delegationFields,"계좌번호","text","은행 · 계좌번호");
const payoutDay = directInput(delegationFields,"수수료 지급일","number","1~31",{min:1,max:31,step:1});

const resignationProfile = group("신청인 정보");
const resignationDepartment = directInput(resignationProfile,"소속");
const resignationPosition = directInput(resignationProfile,"직책","text","예: 홀 매니저 (Floor Manager)");
const resignationBirth = dateChoice(resignationProfile,"생년월일");
const resignationHire = dateChoice(resignationProfile,"입사일자");
const resignationExit = dateChoice(resignationProfile,"퇴사(예정)일");
const resignationReasonGroup = group("사직 사유");
const resignationReason = providedControl(resignationReasonGroup,"사직 사유",
  dropdown([["","선택 안 함"],...resignationReasons],""));
const resignationFooter = group("제출일 · 수신처");
const resignationDate = dateChoice(resignationFooter,"제출일",true);
const resignationRecipient = directInput(resignationFooter,"수신처","text","상호명 또는 받는 사람");
const evaluation = createEvaluationControls();
const mealAccountingGroup = group("식대 산입 방식");
const mealMinimumField = "매월 급여로 지급하는 식대를 최저임금 산정에 포함";
const cashMealIncluded = providedControl(mealAccountingGroup,mealMinimumField,
  element("input",{type:"checkbox",checked:true}));

function moneyControl(parent,label,amounts,min,max,initial = "") {
  const gross = amounts.length > 1;
  const lastKey = "hesed-contract.last-gross";
  const value = element("input",{type:"hidden",value:String(initial)});
  const toggle = addControl("",() => panel.hidden ? open() : close(),"tool money-toggle");
  toggle.setAttribute("aria-label",label);
  const options = element("div",{className:"money-options"});
  options.setAttribute("role","group");
  options.setAttribute("aria-label",label + " 선택 항목");
  const manual = element("input",{type:"number",inputMode:"numeric",min,max,step:1});
  manual.dataset.draft = "";
  const error = element("p",{className:"error",hidden:true});
  error.setAttribute("role","status");
  const apply = addControl("적용",() => {
    const amount = manual.valueAsNumber;
    if (!Number.isSafeInteger(amount) || amount < min || amount > max) {
      error.textContent = won.format(min) + "원부터 " + won.format(max) + "원 사이의 금액을 입력하세요.";
      error.hidden = false;
      manual.focus();
      return;
    }
    choose(amount);
  });
  const manualBox = element("div",{className:"money-manual",hidden:true},labeled("직접 입력 (원)",manual),apply,error);
  const direct = addControl("직접 입력",() => {
    manualBox.hidden = !manualBox.hidden;
    if (!manualBox.hidden) {
      manual.value = value.value;
      error.hidden = true;
      manual.focus();
    }
  });
  direct.setAttribute("aria-expanded","false");
  direct.addEventListener("click",() => direct.setAttribute("aria-expanded",String(!manualBox.hidden)));
  const panel = element("div",{className:"money-panel",hidden:true},options,direct,manualBox);
  const container = element("div",{className:"control"},
    element("span",{className:"money-label"},label),toggle,value,panel);
  parent.append(container);
  registerControl(label,toggle,container);
  const buttons = amounts.map(amount => {
    const button = addControl((gross ? "" : "기본 ") + won.format(amount) + "원",() => choose(amount),"money-option");
    button.dataset.amount = String(amount);
    options.append(button);
    return button;
  });
  function refresh() {
    toggle.textContent = value.value === "" ? "금액 선택" : won.format(Number(value.value)) + "원";
    for (const button of buttons) button.setAttribute("aria-pressed",String(button.dataset.amount === value.value));
    close();
  }
  function choose(amount) {
    editNow(() => { value.value = String(amount); });
    if (gross) {
      try { localStorage.setItem(lastKey,String(amount)); } catch {}
    }
    refresh();
    toggle.focus({preventScroll:true});
  }
  function close() {
    panel.hidden = true;
    manualBox.hidden = true;
    direct.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-expanded","false");
  }
  function open() {
    panel.hidden = false;
    toggle.setAttribute("aria-expanded","true");
    let amount = Number(value.value);
    if (!value.value && gross) {
      try { amount = Number(localStorage.getItem(lastKey)) || 3500000; } catch { amount = 3500000; }
    }
    const index = amounts.reduce((nearest,item,index) =>
      Math.abs(item - amount) < Math.abs(amounts[nearest] - amount) ? index : nearest,0);
    const option = buttons[index];
    const center = Math.max(0,(options.clientHeight - option.offsetHeight) / 2);
    if (gross) options.style.setProperty("--money-scroll-space",center + "px");
    options.scrollTop = option.offsetTop - center;
  }
  manual.addEventListener("input",() => {error.hidden = true;});
  manual.addEventListener("keydown",event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    apply.click();
  });
  options.addEventListener("keydown",event => {
    const offset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!offset) return;
    const target = buttons[buttons.indexOf(event.target) + offset];
    if (!target) return;
    event.preventDefault();
    target.focus();
  });
  controls.get(label).refresh = refresh;
  controls.get(label).open = open;
  refresh();
  return value;
}

function edit(value, placeholder = blank, field) {
  if (!field) return element("span",{className:"editable"},value.trim() || placeholder);
  const node = element("button",{type:"button",className:"editable field-hit"},value.trim() || placeholder);
  node.dataset.field = field;
  node.setAttribute("aria-label",field + " 편집: " + (value.trim() || "빈칸"));
  return node;
}
function paragraph(...content) { return element("p",{},...content); }
function section(index, ...content) {
  const title = original[index].replace(/^제\s*(\d+)\s*조\s*[\[(]?\s*/,"제$1조 ").replace(/[\])]$/,"");
  return element("section",{},element("h3",{},title),...content);
}
function fixed(...indices) {
  return indices.map(index => paragraph(original[index]));
}
function lines(text) {
  return text.split(/\n+/).map(line => line.trim()).filter(Boolean);
}
function moneyTable(result) {
  const amount = value => value == null ? "—" : won.format(value);
  const year = yearForWage();
  const minimum = minimumWages[year];
  const meal = mealAmount();
  const showMealBasis = year >= 2024 && meal > 0;
  const roleName = role.mode === "주방 관리" ? "주방" : role.mode;
  const computed = result && !result.required ? result : null;
  const rows = [
    ["기본급",minimum ? minimumBasePay(minimum,meal,mealIncludedInMinimum()) : null,
      minimalWageDetail(minimum)],
    ["고정 추가근로수당",computed?.overtime,
      computed ? "통상시급 약 " + hourlyWon.format(computed.ordinary) + "원 × 월 " +
        won.format(computed.monthly) + "시간 (" + computed.multiplier.toFixed(1) + "배)" : "월 급여와 고정 연장근로 기준"],
    ["직무수당",computed?.duty,roleName + " 관리직무 수행에 대한 월 정액"],
    ["식대",meal,element("span",{},meal ? "매월 급여에 포함해 지급" : "식대 지급 없음",
      ...(showMealBasis ? [" · ",edit(mealIncludedInMinimum() ? "최저임금 산정에 포함" : "최저임금 산정에 미포함",
        blank,mealMinimumField)] : [])),"식대 금액 (원)"]
  ];
  if (isLarge()) rows.push(["연차수당 선지급액",computed?.leave,"통상시급 × 8시간 × 연 15일 ÷ 12개월"]);
  rows.push(["합계",computed?.total,""]);
  const body = element("tbody");
  for (const [label,value,detail,field] of rows) {
    const numeric = field ? edit(amount(value),"—",field) : amount(value);
    const row = element("tr",{},element("th",{scope:"row"},label),
      element("td",{className:"numeric"},numeric),element("td",{},detail));
    if (label === "합계") row.classList.add("total-row");
    body.append(row);
  }
  return element("div",{className:"wage-table-scroll"},element("table",{className:"wage-table payroll-table"},
    element("colgroup",{},...["wage-item","wage-amount","wage-detail"].map(className => element("col",{className}))),
    element("thead",{},
    element("tr",{},element("th",{scope:"col"},"항목"),element("th",{scope:"col"},"금액(원)"),element("th",{scope:"col"},"내역"))),body));
}

function minimalWageDetail(minimum) {
  if (!minimum) return "계약 시작일 확인 필요";
  const formula = won.format(minimum) + "원 × 209시간(주휴)";
  const deduction = mealIncludedInMinimum() && mealAmount() ? " − 식대 " + won.format(mealAmount()) + "원" : "";
  return element("span",{className:"wage-base-detail"},formula + deduction);
}

function wageClauses(result) {
  const large = isLarge();
  const calculated = result && !result.required;
  const weekly = weeklyOvertimeHours();
  const monthly = won.format(Number((weekly * 4.345).toFixed(3)));
  const rate = large ? "1.5배" : "1.0배";
  const ordinary = calculated
    ? "(기본급 " + won.format(result.base) + "원 + 직무수당 " + won.format(result.duty) + "원 + 식대 " +
      won.format(mealAmount()) + "원) ÷ 209시간 = 약 " + hourlyWon.format(result.ordinary) + "원"
    : "(기본급 + 직무수당 + 식대) ÷ 209시간";
  return [
    "2. 통상시급 산정: " + ordinary + "으로 한다.",
    "3. " + (large ? "상시근로자 5인 이상" : "상시근로자 5인 미만") + " 사업장 기준으로 주 " + hoursLabel(weekly) + ", 월평균 " + monthly + "시간에 통상시급의 " + rate + "를 적용한다. 약정 초과 근로는 별도로 정산한다.",
    ...(large ? ["4. 연차수당 선지급액은 연차 15일을 기준으로 통상시급 × 8시간 × 15일 ÷ 12개월로 산정한다."] : []),
    original[54].replace("5일근로자","5일 근로자"),original[55]
  ];
}

function signatureHit(index,name,placeholder = blank) {
  const party = parties[index];
  const image = party.signature.url ? element("img",{
    src:party.signature.url,alt:name + " 서명",className:"signature-image",width:party.signature.width
  }) : placeholder;
  if (party.signature.url) image.dataset.signatureParty = index;
  const hit = element("button",{type:"button",className:"editable field-hit"},image);
  hit.dataset.field = party.name + " 서명 또는 인";
  hit.setAttribute("aria-label",name + " 서명 또는 인 편집");
  return hit;
}

function signatureTable() {
  const head = element("thead",{},element("tr",{},...parties.map(party => element("th",{scope:"col"},party.name))));
  const body = element("tbody");
  for (let i = 0; i < 4; i++) {
    body.append(element("tr",{},...parties.map(party =>
      element("td",{},element("div",{className:"party-entry"},
        element("span",{className:"party-label"},party.fields[i]),edit(party.values[i].value,blank,party.fields[i]))))));
  }
  body.append(element("tr",{className:"sign-row"},...parties.map((party,index) =>
    element("td",{},element("div",{className:"party-entry"},
      element("span",{className:"party-label"},"서명 또는 인"),signatureHit(index,party.name))))));
  return element("table",{className:"parties"},head,body);
}

function freelanceSignatureTable() {
  const fields = [
    [[2,"주소"],[0,"회사명"],[3,"대표자"]],
    [[2,"주소"],[1,"주민번호"],[0,"성명"],[3,"연락처"]]
  ];
  const columns = element("colgroup",{},...["group","label","value","stamp"].map(name =>
    element("col",{className:"freelance-" + name})));
  const bodies = fields.map((entries,partyIndex) => {
    const party = parties[partyIndex];
    const body = element("tbody");
    for (const [row,[index,label]] of entries.entries()) {
      const withStamp = partyIndex === 0 ? index === 3 : index === 0;
      const tr = element("tr");
      if (row === 0) tr.append(element("th",{scope:"rowgroup",rowSpan:entries.length},partyIndex === 0 ? "(갑)" : "(을)"));
      tr.append(element("th",{scope:"row"},label),element("td",{colSpan:withStamp ? 1 : 2},
        edit(party.values[index].value,blank,party.fields[index])));
      if (withStamp) tr.append(element("td",{className:"freelance-stamp-cell"},
        signatureHit(partyIndex,freelancePartyNames[partyIndex],"(인)")));
      body.append(tr);
    }
    return body;
  });
  return element("table",{className:"parties freelance-parties"},columns,...bodies);
}

function contractCover(title,scheme = "",condition) {
  return element("header",{className:"contract-cover"},
    element("div",{className:"cover-title"},
      brandImage(contractBrand(storeSelect.value,documentName.value),"contract-logo"),
      element("h2",{},title + (scheme ? " " : ""),scheme ? element("span",{className:"cover-scheme"},scheme) : "")),
    element("div",{className:"cover-rule",ariaHidden:"true"}),...(condition ? [condition] : []));
}

function signedSection() {
  return element("section",{},element("p",{className:"agreement-date"},"계약 체결일 ",
    edit(agreementDate.value,"____년 __월 __일","계약 체결일")),isFreelance() ? freelanceSignatureTable() : signatureTable());
}

function freelanceContractSections() {
  const periodPlaceholder = "____년 __월 __일";
  const start = serviceStart.value;
  const end = serviceEnd.value;
  const service = [
    paragraph("1. 위탁업무의 내용: ",edit(serviceDescription.value,blank,"위탁 업무 범위")),
    paragraph("2. 이행장소: ",edit(serviceLocation.value,blank,"이행장소")),
    paragraph("3. 계약금액: ",edit(serviceFee.value,blank,"위탁료 (세전)")),
    paragraph("4. 계약기간: ",edit(start,periodPlaceholder,"위탁 계약 시작일")," ~ ",
      edit(end,periodPlaceholder,"위탁 계약 종료일"),", “회사”와 “프리랜서”의 합의 하에 본 계약기간은 연장 될 수 있다."),
    paragraph("5. 지불방법: 사업소득자 통장 입금(사업소득세 공제)"),
    paragraph("계좌번호: ",edit(paymentAccount.value,blank,"계좌번호"))
  ];
  if (servicePeriod.value.trim() && !(start && end)) {
    service.splice(4,0,paragraph("기존 계약기간 기재: ",edit(servicePeriod.value,blank,"위탁 계약기간")));
  }
  const articles = freelanceArticles.map(([id,title,contents],index) => {
    let copy = contents.map(text => paragraph(text));
    if (id === "service") copy.push(...service);
    if (id === "fee") {
      const day = payoutDay.validity.valid ? payoutDay.value : "";
      copy = [paragraph(contents[0],edit(day,"__", "수수료 지급일"),contents[1])];
      if (feeSchedule.value.trim()) copy.push(paragraph("기존 지급 조건: ",edit(feeSchedule.value,blank,"지급 기준 및 방법")));
    }
    return [id,element("section",{},element("h3",{},"제" + (index + 1) + "조(" + title + ")"),...copy)];
  });
  return {
    cover:element("section",{},contractCover(freelanceTitle),paragraph(
      "위탁인(이하 ‘회사’) ",edit(parties[0].values[0].value,blank,"상호명"),
      "와 사업소득자(이하 ‘프리랜서’) ",edit(parties[1].values[0].value,blank,"성명"),
      "는 아래와 같이 프리랜서 업무위탁계약을 체결한다.")),
    ...Object.fromEntries(articles),
    sign:signedSection()
  };
}

function resignationContractSections() {
  const name = () => edit(parties[1].values[0].value,blank,"성명");
  const datePlaceholder = "____년 __월 __일";
  const row = (...pairs) => element("tr",{},...pairs.flatMap(([label,field]) => [
    element("th",{scope:"row"},label),element("td",{colSpan:pairs.length === 1 ? 3 : 1},field)
  ]));
  const columns = element("colgroup",{},...["label","value","label","value"].map(role =>
    element("col",{className:"resign-col-" + role})));
  const profile = element("table",{className:"resign-profile-table",ariaLabel:"신청인 정보"},columns,element("tbody",{},
    row(["소속",edit(resignationDepartment.value,blank,"소속")],["직책",edit(resignationPosition.value,blank,"직책")]),
    row(["성명",name()],["생년월일",edit(resignationBirth.value,datePlaceholder,"생년월일")]),
    row(["입사 일자",edit(resignationHire.value,datePlaceholder,"입사일자")],
      ["퇴사 예정일",edit(resignationExit.value,datePlaceholder,"퇴사(예정)일")]),
    row(["연락처",edit(parties[1].values[3].value,blank,"연락처")])));
  const choices = resignationReasons.map(([value,label]) => {
    const selected = resignationReason.value === value;
    const hit = edit(selected ? "[✓]" : "[　]",blank,"사직 사유");
    hit.classList.add("resign-check");
    hit.dataset.styleKey = "reason-" + value;
    hit.dataset.resignationReason = value;
    hit.setAttribute("aria-pressed",String(selected));
    hit.setAttribute("aria-label",label);
    return element("p",{className:"resign-reason-option"},hit,element("span",{},label));
  });
  return {
    cover:element("section",{className:"resign-cover"},contractCover("사직서")),
    "resign-profile":element("section",{ariaLabel:"신청인 정보"},profile),
    "resign-reason":element("section",{},element("div",{className:"resign-reason-card"},
      element("h3",{},"사직 사유"),element("div",{className:"resign-reason-body"},...choices,
        element("p",{className:"resign-reason-detail"},"* 구체적 사유: 상호 원만한 협의에 따라 위 일자로 근로관계를 종료하고 사직하고자 합니다.")))),
    "resign-pledge":element("section",{},element("div",{className:"resign-pledge-card"},
      element("h3",{},"퇴직 및 서약 사항"),...resignationPledges.map(text => paragraph(text)))),
    "resign-sign":element("section",{className:"resign-sign"},
      element("p",{className:"agreement-date"},edit(resignationDate.value,datePlaceholder,"제출일")),
      element("div",{className:"resign-applicant"},element("strong",{},"신청인 (본인): "),name()," ",
        signatureHit(1,partyDisplayName(1),"(서명 또는 인)")),
      element("p",{className:"resign-recipient"},edit(resignationRecipient.value,blank,"수신처")," 귀중"))
  };
}

function contractSections() {
  if (isParttime()) return parttimeContractSections();
  if (isFreelance()) return freelanceContractSections();
  if (isResignation()) return resignationContractSections();
  if (isEvaluation()) return evaluationContractSections();
  const title = contractCover("표준 근로계약서","(포괄임금제)",
    element("p",{className:"condition"},edit(scope.value,blank,"사업장 구분")));
  const dutyLines = lines(duties.value);
  const dutiesBlock = findBlock("2");
  const gross = grossPay.value ? won.format(Number(grossPay.value)) + "원" : "";
  const result = wageResult();
  const selectedRole = roles[role.mode];
  const rawRest = rest.value.replace(/,?\s*매장 영업상황에 따라 탄력적 운영\)?$/, "");
  const restClock = rawRest.replace(/\)$/, "") +
    (rest.isManual && !rawRest.includes("(") && typedDuration(rawRest) != null ? " (" + elapsed(restMinutes()) : "");
  const workText = workTime.isManual && typedDuration(workTime.value) != null && !workTime.value.includes("실제 근로")
    ? workTime.value + " (1일 실제 근로 " + elapsed(actualMinutes()) + ")" : workTime.value;
  const overtimeText = overtimeTerms.value.replace(/(?:의 연장근로에 동의하며, 해당 연장근로수당은 제4조에 따라 지급한다\.?)$/, "");
  const wageIntro = isLarge() ? "1. \"을\"의 월 급여는 기본급, 고정 추가근로수당, 직무수당, 식대 및 연차수당 선지급액을 포함한 "
    : original[30].split("세전")[0];
  const leave = [...(isLarge() ? fivePlusLeave : original.slice(58,61))];
  const [,weeklyOff] = weeklyDays();
  if (weeklyOff === 1) leave[0] = "1. 주 1일 휴무는 유급주휴일로 하며, 유급주휴일은 사전 근무표에 지정한다.";
  else if (weeklyOff !== 2) leave[0] = "1. 유급주휴일은 관계 법령에 따라 부여하며 사전 근무표에 지정한다.";
  return {
    cover:element("section",{},title,element("p",{className:"cover-intro"},original[3])),
    "1":section(5,paragraph("근로계약기간: ",edit(startDate.value,"____년 __월 __일","근로계약 시작일")," ",
      edit(period.value,"기간 문구 입력","근로계약기간")),
      ...fixed(7),paragraph(original[8]+" "+original[9])),
    "2":section(10,paragraph(original[11]),paragraph("담당업무: ",edit(role.value,blank,"담당업무")),
      paragraph(selectedRole.intro || "“을”의 담당업무는 다음과 같다."),
      dutyLines.length ? element("ul",{},...dutyLines.map((line,index) => {
        const dutyKey = JSON.stringify([role.mode,index,line]);
        const text = dutiesBlock?.dutyEdits?.[dutyKey] ?? line;
        const hit = edit(text,blank,"세부 담당업무");
        hit.dataset.styleKey = "duty-" + index;
        hit.dataset.dutyKey = dutyKey;
        hit.dataset.dutyNumber = String(index + 1);
        hit.dataset.dutyText = text;
        hit.setAttribute("aria-label","세부 담당업무 " + (index + 1) + "번째 줄 편집");
        return element("li",{},hit);
      })) : paragraph(edit("",blank,"세부 담당업무"))),
    "3":section(22,paragraph("1. 근무일 및 휴일: ",edit(schedule.value.replace(/\s*\(근무\s*요일은 매장 스케줄에 따라 변동\)$/, ""),blank,"근무일 및 휴일"),
      " (근무요일은 매장 스케줄에 따라 변동)"),
      paragraph("2. 근로시간: ",edit(workText,blank,"근로시간")),
      paragraph("3. 휴게시간: ",edit(restClock,blank,"휴게시간"),
        (restClock.includes("(") ? ", " : " (") + "매장 영업상황에 따라 탄력적 운영)"),
      paragraph("4. 고정 연장근로: 근로자는 ",edit(overtimeText,blank,"고정 연장근로"),
        "의 연장근로에 동의하며, 해당 연장근로수당은 제4조에 따라 지급한다."),
      ...fixed(27,28)),
    "4":section(29,paragraph(wageIntro,"세전 ",edit(gross,"________ 원","월 급여 (세전)"),"으로 한다."),moneyTable(result),
      ...wageClauses(result).map(line => paragraph(line))),
    "5":section(57,...leave.map(line => paragraph(line))),
    "6":section(65,...fixed(66,67,68,69,70)),
    "7":section(71,...fixed(72,73),paragraph(original[74]+" "+original[75]),...fixed(76,77)),
    "8":section(79,...fixed(80,81,82)),
    "9":section(83,paragraph(original[84]+" "+original[85]),...fixed(86,87)),
    "10":section(89,...fixed(90),paragraph(original[91]+" "+original[92]),...fixed(93,94,95,96,97,98,99)),
    "11":section(101,paragraph(original[102]+" "+original[103]),...fixed(104,105,106)),
    sign:signedSection()
  };
}

function addControl(label, callback, className = "tool", options = {}) {
  const button = element("button",{type:"button",className,textContent:label,...options});
  button.addEventListener("click",callback);
  return button;
}

function blockName(block,node) {
  return block.overrides.heading || (block.type === "cover" ? (documentKind === "employment" ? "표준 근로계약서" : templateTitle()) :
    (block.type === "eval-page-two" ? "평가표 2쪽" : node?.querySelector("h3,h2")?.textContent) ||
    ({"sign":"계약 체결일 및 서명","resign-profile":"신청인 정보","resign-sign":"제출일 및 서명"}[block.type] ||
      typeNames[block.type] || "문서 제목"));
}

function decorateText(block,node) {
  const editable = !allTemplateSections.has(block.type);
  const items = [...node.querySelectorAll("h2,h3,p")].filter(item =>
    !item.querySelector("button") && !item.classList.contains("condition"));
  for (const [index,item] of items.entries()) {
    const heading = /H[23]/.test(item.tagName);
    const key = heading ? "heading" : block.type === "cover" ? "p2" : "p" + index;
    const text = item.textContent;
    const override = block.overrides[key];
    const style = block.textStyle?.[key];
    if (!editable) {
      if (override != null) {
        if (block.type === "cover" && heading) {
          item.firstChild.textContent = override.replace(/\s*\(포괄임금제\)\s*$/,"") + " ";
        } else item.textContent = override;
      }
      if (style) {
        const span = element("span",{className:"static-copy"},...item.childNodes);
        item.replaceChildren(span);
        applyTextStyle(span,style);
      }
      continue;
    }
    const button = element("button",{type:"button",className:"text-hit",textContent:(override ?? text) || "내용 입력"});
    button.classList.toggle("field-selected",selection?.id === block.id && selection.copy === key);
    button.dataset.copy = key;
    button.dataset.original = text;
    item.replaceChildren(button);
    applyTextStyle(button,style);
  }
}

function customSection(block) {
  const node = element("section");
  if (block.type === "space") {
    node.classList.add("spacer");
    node.style.setProperty("--space-size",(block.height ?? 32) + "px");
  } else if (block.type === "text") {
    node.append(element("h3",{},"추가 조항"),paragraph("본문을 입력하세요."));
  } else if (block.type === "table") {
    node.append(element("h3",{},"추가 표"));
    node.append(editableTable(block));
  } else if (block.type === "photo") {
    const image = block.image ? element("img",{className:"attachment",src:block.image,alt:"첨부 이미지"}) : "사진 첨부";
    if (block.image) node.classList.add("has-photo");
    const upload = element("button",{type:"button",className:"attachment-hit"},image);
    if (block.style.imageWidth != null) upload.style.setProperty("--image-width",block.style.imageWidth + "%");
    upload.dataset.attachment = "";
    node.append(upload);
  }
  return node;
}

function blockControls(block,name,index) {
  const bar = element("div",{className:"block-bar"});
  const settingsName = name + " 섹션 설정";
  const select = addControl(settingsName,() => selectBlock(block.id),"block-name",{title:settingsName});
  select.draggable = true;
  select.addEventListener("dragstart",event => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/x-hesed-section",block.id);
  });
  select.setAttribute("aria-label",settingsName);
  const actions = element("div",{className:"block-actions"},
    addControl("위로",() => moveBlock(block.id,-1),"tool",{disabled:index === 0}),
    addControl("아래로",() => moveBlock(block.id,1),"tool",{disabled:index === blocks.length-1}),
    addControl("복사",() => copyBlock(block),"tool"),
    addControl("삭제",() => deleteBlock(block.id),"tool remove"));
  bar.append(select);
  return element("div",{className:"block-chrome"},bar,actions);
}

function applyContractTypography(target) {
  target.style.setProperty("--contract-line-height",String(documentTypography.lineSpacing / 100));
  target.style.setProperty("--contract-tracking",documentTypography.tracking + "px");
}

function render() {
  applyContractTypography(paper);
  document.body.dataset.contractKind = documentKind;
  headingMode.textContent = documentTypes[documentKind].preview;
  evaluationGuideOpener.hidden = !isEvaluation();
  for (const opener of document.querySelectorAll("[data-library-kind]")) {
    if (opener.dataset.libraryKind === documentKind) opener.setAttribute("aria-current","true");
    else opener.removeAttribute("aria-current");
  }
  actual.value = elapsed(actualMinutes());
  restLength.value = elapsed(restMinutes());
  const result = wageResult();
  const [daily,weekly] = calculatedOvertime();
  overtimeManual.hidden = overtimeTerms.mode !== structured;
  overtimeSummary.hidden = overtimeTerms.mode !== automatic;
  overtimeSummary.textContent = "근무조건 기준 1일 " + hoursLabel(daily) + " · 주 " + hoursLabel(weekly);
  const warnings = [];
  if (grossPay.value && !result) warnings.push("기본급을 산정하려면 고시된 최저임금 연도의 계약 시작일을 입력하세요.");
  if (result?.required) warnings.push("입력한 월 급여로는 기본급·식대·수당을 충당할 수 없습니다. 필요한 금액은 " + won.format(result.required) + "원입니다.");
  if (isLarge() && Math.max(weeklyOvertimeHours(),weekly) > 12) {
    warnings.push("연장근로가 주 12시간을 초과합니다. 근무조건을 확인하세요.");
  }
  const visibleWarnings = isParttime() ? parttimeWarnings() : documentKind === "employment" ? warnings : [];
  wageWarning.hidden = !visibleWarnings.length;
  wageWarning.textContent = visibleWarnings.join(" ");
  const originals = contractSections();
  const articles = blocks.map((block,index) => {
    const node = originals[block.type] ?? customSection(block);
    const name = blockName(block,node);
    decorateText(block,node);
    const style = block.style;
    node.classList.add("block");
    node.classList.toggle("selected",selection?.id === block.id);
    node.dataset.id = block.id;
    node.dataset.name = name;
    const background = style.background || "white";
    node.dataset.background = background;
    if (/^#[0-9a-f]{6}$/i.test(background)) {
      const channels = background.slice(1).match(/../g).map(pair => parseInt(pair,16) / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      const lightness = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
      node.dataset.background = "custom";
      node.dataset.contrast = lightness < 0.18 ? "light" : "dark";
      node.style.setProperty("--section-bg",background);
    }
    if (block.type === "cover" && style.imageWidth != null) {
      node.style.setProperty("--logo-width",style.imageWidth + "px");
    }
    node.dataset.align = style.align || "default";
    if (style.fontSize != null) node.style.setProperty("--block-font",style.fontSize + "px");
    if (style.top != null) node.style.setProperty("--block-top",style.top + "px");
    if (style.bottom != null) node.style.setProperty("--block-bottom",style.bottom + "px");
    if (style.lineSpacing != null) node.style.setProperty("--section-line-height",String(style.lineSpacing / 100));
    if (style.tracking != null) node.style.setProperty("--section-tracking",style.tracking + "px");
    for (const field of node.querySelectorAll("[data-field]")) {
      field.dataset.styleKey ||= "field:" + field.dataset.field;
      const key = field.dataset.styleKey;
      applyTextStyle(field,block.textStyle?.[key]);
      if (selection?.id === block.id && selection.field === field.dataset.field && selection.styleKey === key) {
        field.classList.add("field-selected");
      }
    }
    decorateTable(block,node);
    decorateImages(block,node);
    const chrome = blockControls(block,name,index);
    const insert = addControl("＋ 여기에 섹션 추가",() => openPicker(index+1),"insert between");
    insert.addEventListener("dragover",event => {
      if (event.dataTransfer.types.includes("text/x-hesed-section")) event.preventDefault();
    });
    insert.addEventListener("drop",event => {
      const id = event.dataTransfer.getData("text/x-hesed-section");
      const from = blocks.findIndex(block => block.id === id);
      if (from < 0) return;
      event.preventDefault();
      const to = from <= index ? index : index + 1;
      if (from !== to) moveBlock(id,to-from);
    });
    return element("article",{className:"block-wrap"},element("div",{className:"block-frame"},chrome,node),insert);
  });
  paper.replaceChildren(element("section",{className:"paper-page"},element("div",{className:"page-sheet"},...articles)));
  updateHistoryButtons();
  document.dispatchEvent(new Event("contract-rendered"));
}

const undoStack = [];
const redoStack = [];
const recordLimit = 60;
const parttimeFields = createParttimeControls();
const formValues = [...form.querySelectorAll("input:not([type=file],[data-draft],[data-volatile]),select,textarea:not([data-draft])")];

function snapshot() {
  return {
    version:12,
    kind:documentKind,
    typography:{...documentTypography},
    pageBreaks:manualPageBreaks?.slice() ?? null,
    blocks:structuredClone(blocks),
    fields:formValues.map(field => field.type === "checkbox" ? field.checked : field.value),
    name:documentName.value,
    storeId:storeSelect.value,
    signatures:parties.map(party => party.signature.snapshot())
  };
}
const blankContract = snapshot();
const blankTemplates = {
  employment:blankContract,
  parttime:{...blankContract,kind:"parttime",name:documentTypes.parttime.title,blocks:parttimeSections.map(newSection)},
  freelance:{...blankContract,kind:"freelance",name:freelanceTitle,blocks:freelanceSections.map(newSection)},
  resignation:{...blankContract,kind:"resignation",name:documentTypes.resignation.title,blocks:resignationSections.map(newSection)},
  evaluation:{...blankContract,kind:"evaluation",name:documentTypes.evaluation.title,
    blocks:evaluationSections.map(newSection),pageBreaks:["eval-page-two"]}
};
let checkpoint = blankContract;
let textCheckpoint;

function updateHistoryButtons() {
  undoButton.disabled = !undoStack.length;
  redoButton.disabled = !redoStack.length;
}

function remember(coalesce = false) {
  if (!coalesce) {
    undoStack.push(checkpoint);
    if (undoStack.length > recordLimit) undoStack.shift();
  }
  checkpoint = snapshot();
  redoStack.length = 0;
  updateHistoryButtons();
  document.dispatchEvent(new Event("contract-change"));
}

function editNow(callback) {
  textCheckpoint = null;
  callback();
  remember();
  render();
}

function upgradeFreelanceSections(saved) {
  const originals = new Map();
  const insertions = new Map();
  let anchor = "";
  for (const block of saved) {
    if (freelanceSections.includes(block.id) && block.id === block.type) {
      anchor = block.id;
      originals.set(anchor,block);
    } else {
      if (!insertions.has(anchor)) insertions.set(anchor,[]);
      insertions.get(anchor).push(block);
    }
  }
  return [...(insertions.get("") || []),...freelanceSections.flatMap(id => [
    originals.get(id) || newSection(id),...(insertions.get(id) || [])
  ])];
}

function restore(state,fresh = false) {
  documentKind = savedDocumentKind(state);
  blocks = structuredClone(isFreelance() && (state.version ?? 0) < 7 ? upgradeFreelanceSections(state.blocks) : state.blocks);
  manualPageBreaks = Array.isArray(state.pageBreaks) ? state.pageBreaks.slice() : null;
  documentTypography = {...defaultTypography,...state.typography};
  for (const [index,field] of formValues.entries()) {
    const value = state.fields[index] ?? blankContract.fields[index];
    if (field.type === "checkbox") field.checked = value;
    else field.value = value;
  }
  // Preserve the breakdown of existing documents until their author changes the basis.
  if (!fresh && (state.version ?? 0) < 11) cashMealIncluded.checked = false;
  if (!state.version && overtimeTerms.select.value === structured && overtimeDaily.value === "2" && overtimeWeekly.value === "10") {
    overtimeTerms.choose(automatic);
  }
  if (fresh || isFreelance() || (state.version ?? 0) < 3) agreementDate.applyDefault(fresh);
  if (isResignation()) resignationDate.applyDefault(fresh);
  if (isEvaluation()) {
    evaluation.date.applyDefault(fresh);
    if ((state.version ?? 0) < 10) upgradeEvaluationFields();
  }
  for (const item of controls.values()) item.refresh?.();
  refreshStoreOptions(state.storeId || "");
  parties.forEach((party,index) => {
    const name = partyDisplayName(index);
    party.legend.textContent = name;
    const item = controls.get(party.name + " 서명 또는 인");
    const label = item.node.querySelector("label");
    label.firstChild.textContent = name + " 서명 또는 인";
    item.control.setAttribute("aria-label",name + " 서명 또는 인");
    party.signature.restore(state.signatures?.[index]);
  });
  documentName.value = state.name;
  updateDocumentTitle();
  checkpoint = snapshot();
  textCheckpoint = null;
  if (!selection || !blocks.some(block => block.id === selection.id) || selection.copy || selection.cell || selection.duty) home();
  else if (selection.image) openImageSettings(selection.id,selection.image);
  else if (selection.field) openField(selection.id,selection.field,false,selection.styleKey,false);
  else selectBlock(selection.id);
}

function historyStep(from,to) {
  if (!from.length) return;
  to.push(checkpoint);
  restore(from.pop());
  document.dispatchEvent(new Event("contract-change"));
}

function employerValues(store) {
  return [store.name,store.registration,store.address,store.owner];
}

function populateEmployer(store) {
  const values = employerValues(store);
  parties[0].values.forEach((field,index) => { field.value = values[index]; });
}

function updateStoreFields(store,previous) {
  if (isResignation() || isEvaluation()) {
    const defaults = isEvaluation() ? [evaluation.store] : [resignationDepartment,resignationRecipient];
    for (const field of defaults) {
      if (!field.value.trim() || field.value === previous?.name) field.value = store?.name ?? "";
    }
  } else if (store) populateEmployer(store);
  else if (previous) {
    employerValues(previous).forEach((value,index) => {
      const field = parties[0].values[index];
      if (field.value === value) field.value = "";
    });
  }
  const shift = storeWorkPresets.get(store?.id);
  if ((documentKind === "employment" || isParttime()) && shift) workTime.choose(shift);
}

function loadContract(state,storeId) {
  selection = null;
  copiedBlock = null;
  undoStack.length = 0;
  redoStack.length = 0;
  restore(state,state === blankTemplates[savedDocumentKind(state)]);
  if (storeId) {
    const store = stores.find(item => item.id === storeId);
    storeSelect.value = storeId;
    updateStoreFields(store);
    documentName.value = store.name + " " + templateTitle();
    updateDocumentTitle();
    checkpoint = snapshot();
    render();
  }
  sequence = Math.max(0,...blocks.map(block => Number(block.id.replace(/^custom-/,"")) || 0));
  document.querySelector("#preview").scrollTop = 0;
  setInspectorOpen(false);
}

function note(message) {
  const node = document.querySelector("#notice");
  node.textContent = message;
  node.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {node.hidden = true;},3200);
}

function setInspectorOpen(open) {
  inspector.dataset.open = String(open);
  openInspectorButton.setAttribute("aria-expanded",String(open));
}

function clearInspector(title,context = "",tab = "writing") {
  textCheckpoint = null;
  inspectorTitle.textContent = title;
  inspectorContext.textContent = context;
  showInspectorGuide("");
  inspectorContent.replaceChildren();
  textFormat.replaceChildren();
  fieldNavigation.replaceChildren();
  fieldNavigation.hidden = true;
  writingItemsButton.setAttribute("aria-pressed",String(tab === "writing"));
  sectionListButton.setAttribute("aria-pressed",String(tab === "sections"));
  documentFormatButton.setAttribute("aria-pressed",String(tab === "format"));
  setInspectorOpen(true);
  inspector.scrollTop = 0;
  for (const group of form.querySelectorAll("details")) group.hidden = true;
}

function showInspectorGuide(text) {
  inspectorGuide.textContent = text;
  inspectorGuide.hidden = !text;
}

const fieldGuides = {
  "사업장 구분":"5인 미만·이상 중 선택하세요. 연장근로 가산율, 임금표와 휴일·휴가 조항이 함께 바뀝니다.",
  "근로계약 시작일":"달력에서 시작일을 선택하세요. 제1조에 날짜가 들어가고, 해당 연도의 최저임금이 기본급에 반영됩니다.",
  "근로계약기간":"기본 문구를 선택하거나 기간을 입력한 뒤 작성 완료를 누르세요. 제1조의 계약기간 설명이 바뀝니다.",
  "담당업무":"직무를 선택하세요. 제2조의 기본 업무 목록과 임금표의 직무수당 직무가 바뀝니다.",
  "세부 담당업무":"직무 기본값을 고르거나 전체 업무를 한 줄에 하나씩 입력하세요. 한 줄만 고치려면 미리보기에서 해당 줄을 누르세요.",
  "근무일 및 휴일":"주 5일·6일을 선택하거나 근무일과 휴일을 지정하세요. 자동 계산 모드에서는 주간 연장근로와 수당도 바뀝니다.",
  "근로시간":"기본 근로시간이 등록된 매장을 선택하면 출퇴근 시간이 채워집니다. 시간을 직접 고칠 수 있고, 휴게시간을 빼서 실제 근로시간을 계산합니다.",
  "휴게시간":"휴게 시작과 종료 시간을 고르세요. 휴게시간과 실제 근로시간이 함께 바뀝니다.",
  "고정 연장근로":"근무조건으로 자동 계산하거나 시간을 직접 선택하세요. 제3조 연장근로 문구와 제4조 수당 산정에 반영됩니다.",
  "월 급여 (세전)":"250만~500만 원에서 선택하거나 금액을 직접 입력해 적용하세요. 수당, 임금 합계와 산정 문구를 다시 계산합니다.",
  "식대 금액 (원)":"월 급여에 포함해 지급하는 식대 금액을 입력하세요. 실제 지급하는 식대가 없으면 0원을 입력하세요.",
  [mealMinimumField]:"2024년 이후 매월 실제 지급하는 정액 식대에 적용하세요. 급여와 함께 계좌로 지급하는 식대도 포함할 수 있습니다. 비과세 표기만 있고 지급하지 않는 식대나 실비 정산은 산입 대상에서 제외됩니다.",
  "계약 체결일":"한국 시간 기준 오늘이 기본입니다. 달력에서 고른 날짜는 계약서 마지막 서명란 위에 표시됩니다.",
  "수수료 지급일":"익월 지급일을 1일부터 31일 사이에서 입력하면 제9조에 반영됩니다.",
  "이행장소":"업무를 수행할 장소를 입력하면 제3조에 반영됩니다.",
  "계좌번호":"입금받을 은행과 계좌번호를 입력하면 제3조에 반영됩니다.",
  "사직 사유":"본문의 파란 체크 칸을 누르거나 여기에서 해당하는 사유 한 가지를 선택하세요.",
  "소속":"선택한 매장이 기본으로 들어갑니다. 소속을 직접 수정할 수 있습니다.",
  "수신처":"선택한 매장이 기본으로 들어갑니다. 받는 곳의 이름을 바꿀 수 있습니다.",
  "제출일":"한국 시간 기준 오늘 날짜가 기본입니다. 달력에서 제출일을 바꿀 수 있습니다."
};

function displayFieldLabel(label) {
  if (isFreelance() && label === "상호명") return "위탁인 회사명";
  if (isFreelance() && label === "위탁료 (세전)") return "계약금액";
  if (label.endsWith("서명 또는 인")) {
    const index = parties.findIndex(party => label.startsWith(party.name));
    if (index !== -1) return partyDisplayName(index) + " 서명 또는 인";
  }
  return label;
}

function writingGuide(label) {
  if (isParttime()) {
    if (label === parttimeScopeLabel) return "상시근로자 수를 선택하세요. 휴일·휴가 문구와 연장근로 한도 확인에 반영됩니다.";
    if (label === parttimeScheduleLabel) return "평일은 월~금 5일, 주말은 토·일 2일입니다. 선택하면 휴무일과 제5조 유급주휴일도 바뀝니다.";
    if (label === parttimeWageLabel) return "비워 두면 계약 시작 연도의 고시 최저시급을 적용합니다. 더 높은 약정 시급은 숫자로 입력하세요.";
    if (label === parttimePayDayLabel) return "근무한 달의 다음 달 임금 지급일을 선택하세요.";
  }
  if (isEvaluation()) {
    if (label.endsWith("번 평가 점수")) return "1~5점 버튼을 누르거나 소수 첫째 자리까지 직접 입력하세요. 관찰하지 못한 항목은 비워 두고 사유를 기록하세요.";
    if (label.endsWith("횟수")) return "1~10회 버튼으로 입력할 수 있습니다. 0회 또는 10회를 넘는 횟수는 직접 입력하세요.";
    if (label === "담당 직무") return "근로계약서에 쓰는 직무 중 하나를 선택하세요. 기타를 고르면 직무명을 직접 입력할 수 있습니다.";
    if (label === "수습 시작일") return "시작일을 입력하면 기본 3개월의 수습 종료일과 개월 수가 채워집니다.";
    if (label.endsWith("평가 영역") || label.endsWith("세부 평가 항목")) return "현재 평가표의 문구를 수정합니다. 값을 비우면 기본 문구가 표시됩니다.";
    if (label.endsWith("행 일자")) return "달력에서 고르거나 연·월·일을 입력하면 기록의 일자 칸에 반영됩니다.";
    if (label === "평가 대상 성명" || label === "평가 일자") return "입력한 내용은 평가표 1쪽과 2쪽에 함께 표시됩니다.";
    if (label === "최종 결정") return "평가 내용과 기록을 검토한 뒤 한 가지를 직접 선택하세요. 점수만으로 결정이 자동 선택되지 않습니다.";
  }
  if (isResignation() && label === "성명") return "성명을 입력하면 신청인 정보와 하단 서명란에 함께 표시됩니다.";
  if (isResignation() && label === "연락처") return "연락 가능한 전화번호를 입력하면 신청인 정보에 표시됩니다.";
  if (isFreelance() && label === "성명") return "프리랜서 성명을 입력하면 첫 문장과 하단 을 서명란에 함께 반영됩니다.";
  if (isFreelance() && label === "상호명") return "매장을 선택하면 위탁인 회사명과 하단 갑의 회사명이 함께 채워집니다.";
  if (fieldGuides[label]) return fieldGuides[label];
  if (label.endsWith("서명 또는 인")) return "서명 이미지를 첨부하면 해당 당사자 칸에 들어갑니다. 첨부한 이미지를 누르면 위치와 크기를 바꿀 수 있어요.";
  if (partyFields[0].includes(label)) return "선택한 매장의 정보가 기본으로 들어갑니다. 여기서 수정한 값은 현재 계약서의 " + (isFreelance() ? "위탁인란" : "사업주란") + "에 반영됩니다.";
  if (partyFields[1].includes(label)) return "값을 입력하면 현재 계약서 하단의 " + (isFreelance() ? "프리랜서란" : "근로자란") + "에 반영됩니다.";
  return "선택한 계약서 항목에 반영됩니다. 직접 입력에 작성 완료 버튼이 있으면 눌러 적용하세요.";
}

function writingEntries(group) {
  return blocks.filter(block => group.types.includes(block.type)).flatMap(({id}) => {
    const hits = viewBlock(id)?.querySelectorAll("[data-field]") ?? [];
    const labels = new Set([...hits].map(hit => hit.dataset.field));
    return [...labels].map(label => ({id,label}));
  });
}

function listButton(title,callback,description) {
  const button = addControl("",callback,"list-row");
  const label = element("span",{className:"list-label"},element("strong",{},title));
  if (description) label.append(element("small",{},description));
  button.append(label,element("span",{className:"list-chevron",ariaHidden:"true"}));
  return button;
}

function home() {
  selection = null;
  clearInspector("계약서 작성","항목을 선택하면 입력하는 곳과 계약서의 해당 위치를 바로 볼 수 있어요.");
  render();
  const list = element("div",{className:"block-list"});
  for (const group of activeWritingGroups()) {
    if (!writingEntries(group).length) continue;
    list.append(listButton(group.title,() => showWritingGroup(group),group.description));
  }
  if (list.childElementCount) inspectorContent.append(list);
  else inspectorContext.textContent = "섹션 목록에서 계약서 조항을 다시 추가할 수 있어요.";
}

function showWritingGroup(group) {
  selection = null;
  clearInspector(group.title,group.description);
  const list = element("div",{className:"block-list"});
  for (const {id,label} of writingEntries(group)) {
    list.append(listButton(displayFieldLabel(label),() => openField(id,label,true)));
  }
  inspectorContent.append(list);
  render();
  inspectorTitle.focus({preventScroll:true});
}

function showList() {
  selection = null;
  clearInspector("섹션 목록","제목이나 본문을 눌러 문구를 수정하고, 섹션 설정에서 순서와 모양을 바꿀 수 있어요.","sections");
  const list = element("nav",{className:"block-list"});
  for (const node of paper.querySelectorAll(".block")) {
    list.append(listButton(node.dataset.name,() => selectBlock(node.dataset.id,true)));
  }
  inspectorContent.append(addControl("＋ 섹션 추가",() => openPicker(blocks.length)),list);
  render();
}

function findBlock(id) {
  return blocks.find(block => block.id === id);
}

function viewBlock(id) {
  return [...paper.querySelectorAll(".block")].find(node => node.dataset.id === id);
}

function typographyInputs(values,section,save) {
  const fields = [
    ["줄 간격 (%)","lineSpacing",100,300,1],
    ["자간 (px)","tracking",-2,6,.1]
  ].map(([label,key,min,max,step]) => {
    const field = element("input",{type:"number",min,max,step,value:values[key] ?? "",
      placeholder:section ? String(documentTypography[key]) : String(defaultTypography[key])});
    field.addEventListener("change",() => {
      const raw = field.valueAsNumber;
      const number = Number.isFinite(raw) ? Math.min(max,Math.max(min,raw)) :
        section ? null : defaultTypography[key];
      field.value = number ?? "";
      save({[key]:number});
    });
    return labeled(section ? "섹션 " + label : label,field);
  });
  return element("div",{className:"split"},...fields);
}

function showDocumentFormat() {
  selection = null;
  clearInspector("문서 서식","","format");
  showInspectorGuide("줄 간격은 문서 전체의 행 높이입니다. 160%는 글자 크기의 1.6배입니다. 자간은 글자 사이의 간격이며 0px에서 글꼴 기본 간격을 사용합니다. 변경하면 미리보기와 인쇄에 함께 적용됩니다.");
  const fields = typographyInputs(documentTypography,false,
    patch => editNow(() => Object.assign(documentTypography,patch)));
  inspectorContent.append(fields,addControl("서식 기본값 복원",() => {
    editNow(() => { documentTypography = {...defaultTypography}; });
    showDocumentFormat();
  }));
  render();
}

function sectionProps(block) {
  const props = element("div",{className:"section-fields"});
  const currentBackground = block.style.background || "white";
  const swatches = [
    ["white","기본","#ffffff"],["grey","연회색","#f1f2f4"],["yellow","연노랑","#fff3c3"],
    ["#e7efff","연파랑"],["#e7f4e9","연초록"],["#f8e9ef","연분홍"],
    ["#eae5f8","연보라"],["black","검정","#20242d"]
  ];
  props.append(element("fieldset",{},element("legend",{},"배경색"),paletteField("배경색",swatches,currentBackground,
    background => editNow(() => {block.style.background = background;}))));
  for (const [label,id,value,min,max] of [
    ["본문 글자 크기 (px)","fontSize",15,10,30],
    ["위 여백 (px)","top",13,0,100],
    ["아래 여백 (px)","bottom",13,0,100]
  ]) {
    const number = element("input",{type:"number",min,max,value:block.style[id] ?? value});
    props.append(labeled(label,number));
    number.addEventListener("change",() => {
      if (number.value === "") return;
      number.value = Math.max(min,Math.min(max,Number(number.value)));
      editNow(() => {block.style[id] = Number(number.value);});
    });
  }
  props.append(typographyInputs(block.style,true,patch => editNow(() => Object.assign(block.style,patch))));
  if (block.type === "cover" || block.type === "photo") {
    const logo = block.type === "cover";
    props.append(labeled(logo ? "로고 너비 (px)" : "사진 너비 (%)",
      sizeInput(logo ? 50 : 20,logo ? 300 : 100,block.style.imageWidth ?? (logo ? 150 : 100),
        width => editNow(() => {
          block.style.imageWidth = width;
          const image = block.imageLayouts?.[logo ? "logo" : "photo"];
          if (image) delete image.width;
        }))));
  }
  const index = blocks.indexOf(block);
  props.append(element("div",{className:"property-actions"},
    addControl("위로",() => moveBlock(block.id,-1),"tool",{disabled:index === 0}),
    addControl("아래로",() => moveBlock(block.id,1),"tool",{disabled:index === blocks.length-1}),
    addControl("복사",() => copyBlock(block)),
    addControl("삭제",() => deleteBlock(block.id),"tool remove")));
  return props;
}

function selectBlock(id, scroll = false) {
  const block = findBlock(id);
  if (!block) return;
  const node = viewBlock(id);
  selection = {id};
  clearInspector((node?.dataset.name || blockName(block)) + " 섹션 설정","","sections");
  showInspectorGuide("배경, 크기, 여백과 글 간격은 이 섹션에만 적용됩니다. 줄 간격이나 자간을 비우면 문서 기본값을 사용합니다.");
  inspectorContent.append(sectionProps(block));
  insertSectionImages(inspectorContent,block);
  if (block.type === "space") {
    const height = element("input",{type:"number",min:8,max:200,value:block.height ?? 32});
    height.addEventListener("change",() => {
      if (height.value === "") return;
      height.value = Math.max(8,Math.min(200,Number(height.value)));
      editNow(() => {block.height = Number(height.value);});
    });
    inspectorContent.append(labeled("여백 높이 (px)",height));
  }
  if (block.type === "cover") inspectorContent.append(addControl("로고 설정",() => openImageSettings(id,"logo")));
  if (block.type === "photo") {
    if (block.image) inspectorContent.append(addControl("사진 설정",() => openImageSettings(id,"photo")));
    else attachmentField(block);
  }
  render();
  if (scroll) viewBlock(id)?.scrollIntoView({block:"center",behavior:"smooth"});
}

function openField(id,label,scroll = false,styleKey = "",focus = true) {
  const item = controls.get(label);
  if (!item?.group) return;
  const matching = [...(viewBlock(id)?.querySelectorAll("[data-field]") ?? [])].find(hit => hit.dataset.field === label);
  styleKey ||= matching?.dataset.styleKey || "field:" + label;
  selection = {id,field:label,styleKey};
  clearInspector(displayFieldLabel(label),viewBlock(id)?.dataset.name);
  showInspectorGuide(writingGuide(label));
  item.group.hidden = false;
  item.group.open = true;
  item.group.classList.add("inspector-group");
  for (const previous of form.querySelectorAll(".active-control")) previous.classList.remove("active-control");
  item.node.classList.add("active-control");
  const formatting = textFormatting(findBlock(id),styleKey);
  textFormat.replaceChildren(formatting);
  render();
  const group = activeWritingGroups().find(group => group.types.includes(findBlock(id)?.type));
  if (group) {
    const entries = writingEntries(group);
    const index = entries.findIndex(entry => entry.id === id && entry.label === label);
    fieldNavigation.append(addControl("목록으로",() => showWritingGroup(group),"tool back-to-fields"));
    for (const [offset,title] of [[-1,"이전 항목"],[1,"다음 항목"]]) {
      const entry = entries[index + offset];
      fieldNavigation.append(addControl(title,() => openField(entry.id,entry.label,true),"tool",{disabled:!entry}));
    }
    fieldNavigation.hidden = false;
  }
  if (scroll) {
    const field = viewBlock(id)?.querySelector(".field-selected");
    const mobile = matchMedia("(max-width: 800px)").matches;
    field?.scrollIntoView({block:mobile ? "start" : "center"});
  }
  if (focus && item.control.type !== "file") {
    item.control.focus({preventScroll:true});
    item.open?.();
  }
}

const textColors = [
  ["","기본"],["#111111","검정"],["#5b6059","회색"],["#163e7c","파랑"],["#176248","초록"],
  ["#9c302a","빨강"],["#865616","갈색"],["#6e3e8b","보라"]
];

function sizeInput(min,max,value,onChange) {
  const size = element("input",{type:"number",min,max,value,step:1});
  size.addEventListener("change",() => {
    if (size.value === "") return;
    size.value = String(Math.max(min,Math.min(max,Math.round(Number(size.value)))));
    onChange(Number(size.value));
  });
  return size;
}

function paletteField(label,colors,value,onChange) {
  const defaultSwatch = colors.find(([id]) => id === value);
  const fallback = defaultSwatch?.[2] || (value?.startsWith("#") ? value : "#111111");
  const picker = element("input",{type:"color",value:fallback});
  const palette = element("div",{className:"color-palette"});
  palette.setAttribute("role","group");
  palette.setAttribute("aria-label",label + " 팔레트");
  function choose(id,color) {
    if (color) picker.value = color;
    for (const swatch of palette.children) swatch.setAttribute("aria-pressed",String(swatch.dataset.color === id));
    onChange(id);
  }
  for (const [id,name,color = id] of colors) {
    const swatch = addControl(color ? "" : name,() => choose(id,color),"swatch",{title:name});
    swatch.setAttribute("aria-label",label + " " + name);
    swatch.setAttribute("aria-pressed",String(value === id));
    swatch.dataset.color = id;
    if (color) swatch.style.setProperty("--swatch",color);
    palette.append(swatch);
  }
  picker.addEventListener("change",() => choose(picker.value,picker.value));
  return element("div",{className:"palette-row"},palette,labeled(label + " 직접 선택",picker));
}

function applyTextStyle(button,style) {
  if (!style) return;
  if (style.size) button.style.fontSize = style.size + "px";
  if (style.weight || style.bold) button.style.fontWeight = style.weight || "750";
  if (style.font) button.dataset.font = style.font;
  if (style.color) {
    button.dataset.customColor = "";
    button.style.setProperty("--text-color",style.color);
  }
  if (style.align) button.parentElement.style.textAlign = style.align;
}

function textFormatting(block,key,collapsed = true) {
  const current = block.textStyle?.[key] || {};
  const font = dropdown([["sans","고딕 (프리텐다드)"],["serif","명조 (조선일보)"]],current.font || "sans");
  const weight = dropdown([["400","보통"],["500","중간"],["700","굵게"],["800","아주 굵게"]],current.weight || (current.bold ? "800" : "700"));
  const align = dropdown([["","기본"],["left","왼쪽"],["center","가운데"],["right","오른쪽"],["justify","양쪽"]],current.align || "");
  const size = element("input",{type:"number",min:8,max:60,value:current.size ?? "",placeholder:"기본 크기"});
  function apply(update) {
    const target = findBlock(block.id);
    if (!target) return;
    editNow(() => {
      target.textStyle ||= {};
      target.textStyle[key] = {...target.textStyle[key],...update};
    });
  }
  for (const [property,field] of [["font",font],["weight",weight],["align",align]]) {
    field.addEventListener("change",() => apply({[property]:field.value}));
  }
  size.addEventListener("change",() => {
    if (size.value) size.value = Math.max(8,Math.min(60,Number(size.value)));
    apply({size:Number(size.value) || null});
  });
  return element("details",{className:"text-formatting",open:!collapsed},
    element("summary",{},"선택한 글자 서식"),
    element("div",{className:"format-fields"},
      element("p",{className:"hint"},"글꼴과 굵기는 선택한 문구에, 정렬은 해당 줄에 적용됩니다. 인쇄할 때 글자색은 기본 파란색이며, 여기에서 다른 색을 고를 수 있습니다."),
      element("div",{className:"split"},labeled("글꼴",font),labeled("굵기",weight)),
      element("div",{className:"split"},labeled("정렬",align),labeled("글자 크기 (px)",size)),
      paletteField("인쇄 글자색",textColors,current.color || "",color => apply({color}))));
}

function editDutyLine(id,hit) {
  const block = findBlock(id);
  const {dutyKey,dutyNumber,dutyText,styleKey} = hit.dataset;
  selection = {id,field:"세부 담당업무",styleKey,duty:true};
  clearInspector("세부 담당업무 · " + dutyNumber + "번째 줄",viewBlock(id)?.dataset.name);
  showInspectorGuide("선택한 줄만 바뀝니다. 내용을 고친 후 작성 완료를 누르면 제2조에 반영됩니다.");
  const input = element("textarea",{rows:3,value:dutyText});
  const save = addControl("작성 완료",() => {
    editNow(() => {
      block.dutyEdits ||= {};
      block.dutyEdits[dutyKey] = input.value.trim().replace(/\s*\n\s*/g," ");
    });
    note("업무 내용을 저장했습니다.");
  });
  inspectorContent.append(labeled("선택한 업무 내용",input),
    element("div",{className:"property-actions"},save,
      addControl("전체 업무 설정",() => openField(id,"세부 담당업무"))),
    textFormatting(block,styleKey));
  render();
  input.focus({preventScroll:true});
}

function editCopy(id,key,initial) {
  const block = findBlock(id);
  if (!block) return;
  selection = {id,copy:key};
  const isTitle = key === "heading";
  const label = isTitle ? "제목" : "본문";
  clearInspector(label,viewBlock(id)?.dataset.name,"sections");
  showInspectorGuide("내용을 고친 뒤 작성 완료를 누르면 선택한 부분에 반영됩니다. 글꼴과 정렬은 아래의 서식에서 바꿀 수 있어요.");
  const field = element("textarea",{className:"copy-text",rows:isTitle ? 2 : 4,value:block.overrides[key] ?? initial});
  const save = addControl("작성 완료",() => {
    editNow(() => {block.overrides[key] = field.value;});
    note("계약서에 반영했습니다.");
  });
  inspectorContent.append(labeled(label + " 편집",field),save,textFormatting(block,key,false));
  render();
  field.focus({preventScroll:true});
}

function attachmentField(block) {
  const field = element("input",{type:"file",accept:"image/png,image/webp,image/jpeg"});
  const row = element("div",{className:"control"},labeled("사진 파일",field));
  inspectorContent.append(row);
  let version = 0;
  field.addEventListener("change",async () => {
    const file = field.files[0];
    if (!file) return;
    if (!["image/png","image/webp","image/jpeg"].includes(file.type) || file.size > 12 * 1024 * 1024) {
      note("12MB 이하 PNG, WebP 또는 JPG 사진을 선택하세요.");
      return;
    }
    const selected = ++version;
    try {
      const url = await imageData(file);
      await loadImage(url);
      if (selected !== version || !blocks.includes(block)) return;
      editNow(() => {block.image = url;});
      if (selection?.id === block.id) openImageSettings(block.id,"photo");
    } catch {
      note("사진 파일을 열 수 없습니다.");
    }
  });
}

function moveBlock(id,delta) {
  const index = blocks.findIndex(block => block.id === id);
  const end = index + delta;
  if (index < 0 || end < 0 || end >= blocks.length) return;
  editNow(() => {[blocks[index],blocks[end]] = [blocks[end],blocks[index]];});
  selectBlock(id,true);
}

function deleteBlock(id) {
  editNow(() => {blocks = blocks.filter(block => block.id !== id);});
  home();
  note("섹션을 삭제했습니다. 되돌리기로 복구할 수 있어요.");
}

function copyBlock(block) {
  copiedBlock = structuredClone(block);
  if (allTemplateSections.has(block.type)) {
    const node = viewBlock(block.id);
    const title = node.querySelector("h2,h3")?.textContent || node.dataset.name;
    const children = [...node.querySelectorAll("p,li,tr")].map(item => item.tagName === "TR"
      ? [...item.cells].map(cell => cell.textContent.trim()).join("  |  ")
      : item.textContent.trim());
    copiedBlock = {type:"text",style:{...block.style},overrides:{heading:title,p1:children.join("\n")}};
  }
  note(allTemplateSections.has(block.type)
    ? "현재 조항을 글 문단으로 복사했습니다."
    : "섹션을 복사했습니다. 섹션 추가에서 붙여넣으세요.");
}

function insert(at,type) {
  const id = "custom-" + ++sequence;
  const block = type === "paste" ? {...structuredClone(copiedBlock),id} : {id,type,style:{},overrides:{}};
  if (picker.open) picker.close();
  editNow(() => {blocks.splice(at,0,block);});
  selectBlock(id,true);
}

function openPicker(at) {
  const row = document.querySelector("#section-types");
  row.replaceChildren();
  for (const [id,title,detail] of copiedBlock ? [...insertedTypes,["paste","복사한 섹션 붙여넣기","현재 위치에 새 섹션으로 추가"]] : insertedTypes) {
    const item = addControl("",() => insert(at,id),"picker-type");
    item.append(element("strong",{},title),element("span",{},detail));
    row.append(item);
  }
  const missing = templateSections().filter(id => !findBlock(id));
  if (missing.length) {
    const originals = contractSections();
    for (const id of missing) {
      const block = newSection(id);
      const addBack = addControl(blockName(block,originals[id]) + " 다시 추가",() => {
        picker.close();
        editNow(() => {blocks.splice(at,0,block);});
        selectBlock(id,true);
      },"picker-type");
      row.append(addBack);
    }
  }
  if (!picker.open) picker.showModal();
}

paper.addEventListener("click",event => {
  const block = event.target.closest(".block");
  if (!block) return;
  const {id} = block.dataset;
  const hit = event.target.closest("button");
  if (hit?.dataset.imageChoice) openImageSettings(id,hit.dataset.imageChoice);
  else if (hit?.dataset.cell) editTableCell(id,hit.dataset.cell);
  else if (hit?.dataset.dutyKey) editDutyLine(id,hit);
  else if (hit?.dataset.evalChoice) {
    const {control} = controls.get(hit.dataset.field);
    const value = hit.dataset.evalChoice;
    editNow(() => {control.value = control.value === value ? "" : value;});
    openField(id,hit.dataset.field,false,hit.dataset.styleKey,false);
  }
  else if (hit?.dataset.resignationReason) {
    const value = hit.dataset.resignationReason;
    editNow(() => {resignationReason.value = resignationReason.value === value ? "" : value;});
    openField(id,hit.dataset.field,false,hit.dataset.styleKey,false);
  }
  else if (hit?.dataset.field) openField(id,hit.dataset.field,false,hit.dataset.styleKey);
  else if (hit?.dataset.copy) editCopy(id,hit.dataset.copy,hit.dataset.original);
  else if (hit?.hasAttribute("data-attachment")) {
    selectBlock(id);
    inspectorContent.querySelector("input[type=file]")?.focus();
  }
});

form.addEventListener("submit",event => event.preventDefault());
form.addEventListener("input",event => {
  const control = event.target;
  if ((control.hasAttribute("data-draft") || control.hasAttribute("data-volatile")) || control.type === "file" || control.type === "checkbox" || control.tagName === "SELECT") return;
  remember(textCheckpoint === control);
  textCheckpoint = control;
  render();
});
form.addEventListener("change",event => {
  const control = event.target;
  if (control.hasAttribute("data-draft") || control.hasAttribute("data-volatile")) return;
  if (control.type === "checkbox" || control.tagName === "SELECT") remember();
  textCheckpoint = null;
  render();
});
storeSelect.addEventListener("change",() => {
  const previous = stores.find(store => store.id === checkpoint.storeId);
  const store = stores.find(item => item.id === storeSelect.value);
  const defaultName = blankTemplates[documentKind].name;
  const useDefaultName = !documentName.value || documentName.value === defaultName ||
    documentName.value === previous?.name + " " + templateTitle();
  editNow(() => {
    updateStoreFields(store,previous);
    if (useDefaultName) {
      documentName.value = store ? store.name + " " + templateTitle() : defaultName;
      updateDocumentTitle();
    }
  });
});
documentName.addEventListener("input",() => {
  updateDocumentTitle();
  remember(textCheckpoint === documentName);
  textCheckpoint = documentName;
  if (!storeSelect.value) render();
});
documentName.addEventListener("blur",() => {textCheckpoint = null;});
undoButton.addEventListener("click",() => historyStep(undoStack,redoStack));
redoButton.addEventListener("click",() => historyStep(redoStack,undoStack));
document.addEventListener("keydown",event => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key !== "z" && key !== "y") return;
  if (event.target.closest("input,textarea,[contenteditable=true]")) return;
  event.preventDefault();
  if (key === "y" || event.shiftKey) historyStep(redoStack,undoStack);
  else historyStep(undoStack,redoStack);
});
writingItemsButton.addEventListener("click",home);
sectionListButton.addEventListener("click",showList);
documentFormatButton.addEventListener("click",showDocumentFormat);
openInspectorButton.addEventListener("click",() => {
  if (inspector.dataset.open === "true") {
    setInspectorOpen(false);
  } else {
    home();
    inspectorTitle.focus({preventScroll:true});
  }
});
document.querySelector("#close-inspector").addEventListener("click",() => {
  setInspectorOpen(false);
  if (openInspectorButton.getClientRects().length) openInspectorButton.focus({preventScroll:true});
});
document.querySelector("#add-end").addEventListener("click",() => openPicker(blocks.length));
home();
setInspectorOpen(false);
