export const stores = ["카츠헤세드 옥정점", "카츠헤세드 민락점", "카츠헤세드 송리단길점", "카츠헤세드 어린이대공원점", "카츠헤세드 혜화대학로점", "카츠헤세드 동대문점", "카리스 성수점"];
export const employmentLabels = {active:"재직", leave:"휴직", retired:"퇴사"};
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

export function employee(value) {
  const {employment, contract} = value ?? {};
  if (!Object.hasOwn(employmentLabels, employment) || !Object.hasOwn(contractLabels, contract)) {
    throw new Error("재직 상태와 계약서 상태를 선택해 주세요.");
  }
  const hired = dateField(value.hired, "입사일");
  const signed = dateField(value.signed, "계약 체결일");
  const contractEnd = dateField(value.contractEnd, "계약 종료일");
  const issued = dateField(value.issued, "보건증 발급일");
  const expires = dateField(value.expires, "보건증 만료일");
  if (contract === "signed" && !signed) throw new Error("서명 완료인 경우 계약 체결일을 입력해 주세요.");
  if (issued && expires && issued > expires) throw new Error("보건증 만료일은 발급일 이후여야 합니다.");
  return {name:field(value.name, 60, "이름", true), store:field(value.store, 80, "매장명", true),
    role:field(value.role, 60, "담당 업무"), employment, hired, contract, signed, contractEnd, issued, expires};
}

function due(date, today) {
  if (!date) return null;
  const days = Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
  if (days < 0) return {key:"expired", label:"만료"};
  if (days <= 30) return {key:"soon", label:days === 0 ? "오늘 만료" : "만료 " + days + "일 전"};
  return null;
}

export function contractStatus(row, today) {
  if (row.contract === "signed") return due(row.contractEnd, today) ?? {key:"ok",label:"서명 완료"};
  return {key:"pending",label:contractLabels[row.contract]};
}

export function healthStatus(row, today) {
  if (!row.expires) return {key:"pending",label:row.issued ? "만료일 미입력" : "미등록"};
  return due(row.expires, today) ?? {key:"ok",label:"유효"};
}
