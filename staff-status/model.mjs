export const brands = {hesed:"카츠헤세드",karis:"카리스"};
export const employmentLabels = {active:"재직",leave:"휴직",retired:"퇴사"};
export const contractTypes = {insured:"4대보험",freelance:"3.3%(프리랜서)"};
export const contractLabels = {missing:"미작성", draft:"작성 중", signed:"서명 완료"};
const formatDay = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"});
export const todayInSeoul = () => formatDay.format(new Date());

function field(value, limit, label, required = false) {
  if (typeof value !== "string" || value.length > limit || (required && !value.trim())) {
    throw new Error(label + "을(를) 확인해 주세요.");
  }
  return value.trim();
}

function dateField(value, label) {
  if (value === "") return "";
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(label + " 날짜를 확인해 주세요.");
  }
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) {
    throw new Error(label + " 날짜를 확인해 주세요.");
  }
  return value;
}

export function expiryFromIssue(issued) {
  if (!issued) return "";
  const [year,month,day] = issued.split("-").map(Number);
  const endOfMonth = new Date(Date.UTC(year+1,month,0)).getUTCDate();
  return (year+1)+"-"+issued.slice(5,7)+"-"+String(Math.min(day,endOfMonth)).padStart(2,"0");
}

export function directoryRows(value) {
  if (!Array.isArray(value) || value.length>300) throw new Error("매장 목록을 확인해 주세요.");
  const names = new Set();
  return value.map(store => {
    const name = field(store?.name,80,"매장명",true);
    if (names.has(name) || !Object.hasOwn(brands,store.brand) || typeof store.archived!=="boolean") {
      throw new Error("중복된 매장명이나 매장 정보를 확인해 주세요.");
    }
    names.add(name);
    return {name,brand:store.brand,archived:store.archived};
  });
}

export function employee(value) {
  const {employment, contract} = value ?? {};
  if (!Object.hasOwn(employmentLabels, employment) || !Object.hasOwn(contractLabels, contract)) {
    throw new Error("재직 상태와 계약서 상태를 선택해 주세요.");
  }
  const hired = dateField(value.hired, "입사일");
  const signed = dateField(value.signed ?? "", "최초 계약 체결일") || hired;
  const phone = field(value.phone ?? "",40,"연락처");
  const email = field(value.email ?? "",254,"이메일");
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error("이메일 주소를 확인해 주세요.");
  const renewed = dateField(value.renewed ?? "", "계약 갱신일");
  if (signed && renewed && renewed < signed) throw new Error("계약 갱신일은 최초 계약 체결일보다 빠를 수 없습니다.");
  const contractEnd = expiryFromIssue(renewed || signed) || dateField(value.contractEnd ?? "", "계약 종료일");
  const issued = dateField(value.issued, "보건증 발급일");
  const expires = issued ? expiryFromIssue(issued) : dateField(value.expires ?? "", "보건증 만료일");
  const contractType = value.contractType ?? "";
  if (contractType && !Object.hasOwn(contractTypes,contractType)) throw new Error("계약 구분을 확인해 주세요.");
  const insuredOn = contractType==="insured" ? dateField(value.insuredOn ?? "","4대보험 가입일") : "";
  if (contract === "signed" && !signed) throw new Error("서명 완료인 경우 최초 계약 체결일을 입력해 주세요.");
  if (issued && expires && issued > expires) throw new Error("보건증 만료일은 발급일 이후여야 합니다.");
  return {name:field(value.name, 60, "이름", true), store:field(value.store, 80, "매장명", true),
    role:field(value.role, 60, "담당 업무"), employment, hired, phone, email, notes:field(value.notes ?? "",2000,"특이사항"), contract, signed, renewed, contractEnd, contractType, insuredOn, issued, expires};
}

export function due(date, today) {
  if (!date) return null;
  const days = Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
  if (days < 0) return {key:"expired", label:"만료"};
  if (days <= 30) return {key:"soon", label:days === 0 ? "오늘 만료" : "만료 " + days + "일 전"};
  return null;
}

export function contractStatus(row, today) {
  const end = due(row.contractEnd,today);
  if (end) return {...end,label:end.label.replace("만료","계약 종료")};
  if (row.renewed && row.renewed >= today) {
    const renewal = due(row.renewed,today);
    if (renewal) return {...renewal,label:renewal.label.replace("만료","갱신")};
  }
  if (row.contract === "signed") return {key:"ok",label:"서명 완료"};
  return {key:"pending",label:contractLabels[row.contract]};
}

export function healthStatus(row, today) {
  if (!row.expires) return {key:"pending",label:row.issued ? "만료일 미입력" : "미등록"};
  return due(row.expires, today) ?? {key:"ok",label:"유효"};
}
