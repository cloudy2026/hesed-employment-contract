"use strict";

const parttimeScopeLabel = "아르바이트 사업장 구분";
const parttimeScheduleLabel = "아르바이트 근무일 및 휴무일";
const parttimeWageLabel = "아르바이트 시급 (원)";
const parttimePayDayLabel = "아르바이트 임금 지급일";
const parttimeSchedules = {
  weekday:{label:"평일 근무",days:5,detail:"월요일~금요일 주 5일 근무, 토요일·일요일 주 2일 휴무",holiday:"일요일"},
  weekend:{label:"주말 근무",days:2,detail:"토요일·일요일 주 2일 근무, 월요일~금요일 주 5일 휴무",holiday:"월요일"}
};
const parttimeDuties = [
  "고객을 맞이하고 대기 순서 및 좌석을 안내한다.",
  "주문을 확인하고 음식과 음료를 제공하며 필요한 식기와 물품을 준비한다.",
  "테이블을 정리하고 식기 회수, 홀 청소 및 위생 관리에 협조한다.",
  "담당자의 안내에 따라 포스(POS) 주문 입력과 결제 업무를 돕는다.",
  "품절, 제공 지연, 고객 불편 또는 안전사고를 담당자에게 알린다.",
  "홀 비품 보충과 영업 준비·마감을 보조한다."
];

function createParttimeControls() {
  const fields = group("아르바이트 근무 및 시급");
  const schedules = Object.entries(parttimeSchedules).map(([key,value]) => [key,value.label]);
  const scope = providedControl(fields,parttimeScopeLabel,dropdown([["0","상시근로자 5인 미만"],["1","상시근로자 5인 이상"]],"0"));
  const schedule = providedControl(fields,parttimeScheduleLabel,dropdown(schedules,"weekday"));
  const hourly = directInput(fields,parttimeWageLabel,"number","비워 두면 법정 최저시급",{
    min:"1",step:"1"
  });
  const payday = providedControl(fields,parttimePayDayLabel,dropdown([["","선택"],...Array.from({length:31},
    (_,i) => [String(i + 1),"다음 달 " + (i + 1) + "일"])],""));
  return {scope,schedule,hourly,payday};
}

const parttimeLarge = () => parttimeFields.scope.value === "1";

function calculateParttimeTerms() {
  const schedule = parttimeSchedules[parttimeFields.schedule.value] || parttimeSchedules.weekday;
  const year = startDate.year || currentYear();
  const minimum = minimumWages[year];
  const entered = Number(parttimeFields.hourly.value);
  const rate = minimum ? Math.max(minimum,Number.isSafeInteger(entered) ? entered : 0) : null;
  const daily = actualMinutes();
  const weekly = daily * schedule.days;
  const minimumRest = daily >= 480 ? 60 : daily >= 240 ? 30 : 0;
  const plannedOvertime = Math.max(Math.max(0,daily - 480) * schedule.days,weekly - 2400);
  return {schedule,year,minimum,entered,rate,daily,weekly,minimumRest,plannedOvertime};
}

function parttimeWarnings() {
  const terms = calculateParttimeTerms();
  const warnings = [];
  if (!terms.minimum) warnings.push("계약 시작 연도의 고시 최저시급이 등록되어야 시급이 표시됩니다.");
  if (terms.entered > 0 && terms.entered < terms.minimum) warnings.push("입력한 시급이 고시 최저시급보다 낮아 계약서에는 최저시급을 적용했습니다.");
  if (restMinutes() < terms.minimumRest) warnings.push("실제 근로시간에 필요한 휴게시간은 1일 " + elapsed(terms.minimumRest) + " 이상입니다.");
  if (!terms.daily) warnings.push("출퇴근 시간과 휴게시간을 확인하세요.");
  if (parttimeLarge() && terms.plannedOvertime > 720) warnings.push("상시 5인 이상 사업장은 이 시간표에서 주 12시간 연장근로 한도를 넘습니다. 근로시간이나 휴게시간을 조정하세요.");
  return warnings;
}

function parttimeContractSections() {
  const {schedule,year,minimum,rate,daily,weekly} = calculateParttimeTerms();
  const store = stores.find(item => item.id === storeSelect.value);
  const employerLocation = parties[0].values[2].value;
  const workLocation = [store?.name,employerLocation].filter(Boolean).join(" · ");
  const workText = workTime.value.replace(/\s*\(1일 실제 근로 .*\)$/, "");
  const breakText = rest.value.replace(/\s*\([^)]*\)$/, "");
  const scopeLabel = parttimeLarge() ? "(상시근로자 5인 이상 사업장)" : "(상시근로자 5인 미만 사업장)";
  const date = edit(startDate.value,"____년 __월 __일","근로계약 시작일");
  const term = edit(period.value,"기간 문구 입력","근로계약기간");
  const makeSection = (number,title,...content) => element("section",{},
    element("h3",{},"제" + number + "조 " + title),...content);
  const row = (label,value,detail) => element("tr",{},element("th",{scope:"row"},label),
    element("td",{},value),element("td",{},detail));
  const leave = parttimeLarge()
    ? "관공서 공휴일·대체공휴일과 연차유급휴가는 사업장 규모, 소정근로시간, 출근율 등 관계 법령의 적용 요건에 따라 부여한다."
    : "휴일과 휴가는 사업장 규모, 소정근로시간 및 관계 법령의 적용 요건에 따라 부여한다.";
  const payText = parttimeFields.payday.value ? parttimeFields.payday.value + "일" : "__일";
  return {
    cover:element("section",{},contractCover("아르바이트 근로계약서","(시급제)",
      element("p",{className:"condition"},edit(scopeLabel,blank,parttimeScopeLabel))),
      element("p",{className:"cover-intro"},original[3])),
    "1":makeSection(1,"근로계약기간",paragraph(date," ",term)),
    "2":makeSection(2,"근무장소 및 담당업무",
      paragraph("근무장소: ",workLocation || "선택한 사업장 소재지 매장"),
      paragraph("담당업무: 홀 서빙"),
      element("ul",{},...parttimeDuties.map(duty => element("li",{},duty)))),
    "3":makeSection(3,"근무일·근로시간 및 휴게시간",
      paragraph("1. 근무일 및 휴무일: ",edit(schedule.label + " · " + schedule.detail,blank,parttimeScheduleLabel)),
      paragraph("2. 근로시간: ",edit(workText,blank,"근로시간")," (휴게시간 제외 1일 ",elapsed(daily),", 주 ",elapsed(weekly),")"),
      paragraph("3. 휴게시간: ",edit(breakText,blank,"휴게시간")," (",elapsed(restMinutes()),"). 휴게시간은 자유롭게 이용한다."),
      paragraph("4. 근로시간과 휴게시간의 변경은 사전에 협의한다. 연장근로는 동의를 받아 관계 법령에서 정한 한도 내에서 실시한다.")),
    "4":makeSection(4,"임금 및 구성항목",
      element("table",{className:"payroll-table parttime-payroll"},
        element("colgroup",{},...["wage-item","wage-amount","wage-detail"].map(className => element("col",{className}))),
        element("thead",{},element("tr",{},...["항목","금액(원)","내역"].map(label => element("th",{scope:"col"},label)))),
        element("tbody",{},
          row("기본 시급",edit(rate ? won.format(rate) + "원" : "고시 확인",blank,parttimeWageLabel),
            minimum ? year + "년 고시 최저시급 " + won.format(minimum) + "원 이상" : "해당 연도 고시 후 확정"),
          row("기본 임금","시급 × 근로시간","휴게시간을 제외한 해당 임금 기간의 근로시간으로 산정"),
          row("유급주휴","요건 충족 시 별도","소정근로시간과 출근 요건에 따라 지급"),
          row("연장·야간·휴일근로","해당 시 별도","실제 근로를 정산하고 법정 가산 적용 시 가산수당 지급"))),
      paragraph("1. 임금은 매월 1일부터 말일까지 정산하여 다음 달 ",edit(payText,blank,parttimePayDayLabel),
        "에 근로자 명의 계좌로 이체한다. 지급일이 휴일이면 직전 영업일에 지급한다."),
      paragraph("2. 근로를 제공한 날에 적용되는 법정 최저임금 이상을 지급하며, 법정 최저임금이 올라 약정 시급을 초과하면 인상분을 반영한다."),
      paragraph("3. 임금 지급 시 임금명세서를 교부한다. 세금과 사회보험료는 관계 법령이 허용하는 범위에서 공제한다.")),
    "5":makeSection(5,"휴일 및 휴가",
      paragraph("1. 4주 평균 1주 소정근로시간이 15시간 이상(4주 미만 근무 시 그 기간을 평균)이고 해당 주 소정근로일을 개근하면 ",schedule.holiday,"을 유급주휴일로 한다."),
      paragraph("2. 노동절은 관계 법령에 따른 유급휴일이다. ",leave)),
    "6":makeSection(6,"사회보험 및 근로조건",
      paragraph("1. 고용보험·산재보험·국민연금·건강보험은 근로시간, 기간 등 법정 가입 요건에 따라 적용한다."),
      paragraph("2. 퇴직급여 등 이 계약서에 정하지 않은 사항은 관계 법령에 따른다."),
      paragraph("3. 사업주와 근로자는 계약서를 각각 한 부씩 보관한다.")),
    sign:signedSection()
  };
}
