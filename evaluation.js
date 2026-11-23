"use strict";

const evaluationSections = ["cover","eval-profile","eval-scores","eval-page-two","eval-records","eval-opinion","eval-decision"];
const evaluationWritingGroups = [
  {types:["eval-profile"],title:"기본 정보",description:"사업장, 담당 직무, 수습 기간과 평가자"},
  {types:["eval-scores"],title:"항목별 평가",description:"관찰한 항목의 점수를 입력"},
  {types:["eval-records","eval-opinion"],title:"근태 · 시정 요구 · 종합 의견",description:"확인된 사실과 개선 결과를 기록"},
  {types:["eval-decision"],title:"최종 결정 · 서명",description:"판정 사유, 후속 조치와 평가자 서명"}
];
const evaluationCriteria = [
  ["근태 및 성실성","출퇴근 시간 엄수 및 무단결근·지각 여부","근무 시간 중 자리 이탈 및 개인 용무(휴대폰 등) 자제"],
  ["위생 및 안전","개인 위생(복장·두발·손 세척 등) 및 식품위생법 준수","매장 청결 유지 및 조리·홀 기구 안전 수칙 준수"],
  ["업무 숙지도","레시피·메뉴 설명·POS 사용 등 기본 매뉴얼 숙지 속도","피크타임(바쁜 시간대) 대처 능력 및 업무 처리 정확도"],
  ["협업 및 태도","상사의 업무 지시 수용 태도 및 피드백 반영 여부","동료 직원과의 원활한 의사소통 및 배려"],
  ["고객 응대","고객에 대한 기본 인사·친절도 및 표정 관리","고객 불만 및 돌발 상황 발생 시 대처 태도"]
];
const evaluationRating = [
  ["5점 · 매우 우수","담당 업무를 안정적으로 수행하며, 오류 예방과 동료 지원도 적극적으로 합니다."],
  ["4점 · 우수","대부분의 업무를 스스로 수행하며, 경미한 확인이나 보완만 필요합니다."],
  ["3점 · 보통","현재 교육 단계의 기본 업무를 수행하며, 필요할 때 도움을 받아 처리합니다."],
  ["2점 · 미흡","반복적인 지도·확인이 필요하고, 교육 후에도 같은 오류나 기준 미달이 나타납니다."],
  ["1점 · 매우 미흡","충분한 교육·지원 후에도 핵심 업무 수행이 어렵거나 중요 수칙 위반이 지속됩니다."]
];
const evaluationDuties = [...Object.keys(roles),"기타"].map(name => [name,name]);
const legacyEvaluationDuties = ["홀 서비스","주방 조리","매장 관리","기타"];
const evaluationStages = [["first","1차"],["final","최종"],["other","기타"]];
const evaluationDecisions = [["confirmed","본채용 확정"],["review","추가 검토·면담"],["declined","본채용 거부"]];
const evaluationRecordHeaders = ["일자","확인된 사실·내용","시정 요구·안내","개선 결과·증빙"];

function evaluationISODate(value) {
  const match = value.trim().match(/^(\d{4})\s*(?:년|[-./])\s*(\d{1,2})\s*(?:월|[-./])\s*(\d{1,2})\s*일?$/);
  if (!match) return "";
  const [year,month,day] = match.slice(1).map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year,month - 1,day);
  return year > 0 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0,10) : "";
}

function probationEndDate(value,months) {
  const start = evaluationISODate(value);
  if (!start || !Number.isSafeInteger(months) || months < 1) return "";
  const [year,month,day] = start.split("-").map(Number);
  const end = new Date(0);
  end.setUTCFullYear(year,month - 1 + months,1);
  const lastDay = new Date(end);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1,0);
  if (!Number.isFinite(lastDay.getTime())) return "";
  if (day > lastDay.getUTCDate()) return lastDay.toISOString().slice(0,10);
  end.setUTCDate(day - 1);
  return end.toISOString().slice(0,10);
}

function evaluationNumber(parent,label,{presets,min,max,step,unit}) {
  const value = element("input",{type:"number",hidden:true,min,step,...(max == null ? {} : {max})});
  value.setAttribute("aria-label",label);
  const manual = element("input",{type:"number",min,step,...(max == null ? {} : {max}),inputMode:step === 1 ? "numeric" : "decimal"});
  manual.dataset.draft = "";
  const error = element("p",{className:"error",hidden:true,role:"status"});
  const set = next => {
    editNow(() => {value.value = next;});
    refresh();
  };
  const quick = element("div",{className:"evaluation-number-grid",role:"group",ariaLabel:label + " 선택 항목"});
  const buttons = Array.from({length:presets},(_,index) => {
    const amount = String(index + 1);
    const button = addControl(amount + unit,() => set(amount),"tool evaluation-number-option");
    button.dataset.amount = amount;
    quick.append(button);
    return button;
  });
  const apply = addControl("적용",() => {
    if (!manual.value || !manual.validity.valid) {
      error.textContent = max == null ? "0 이상의 정수로 입력하세요." : "1~5점 사이에서 소수 첫째 자리까지 입력하세요.";
      error.hidden = false;
      manual.focus();
      return;
    }
    set(String(manual.valueAsNumber));
    direct.focus({preventScroll:true});
  });
  const panel = element("div",{className:"evaluation-number-manual",hidden:true},labeled("직접 입력 (" + unit + ")",manual),apply,error);
  const direct = addControl("직접 입력",() => {
    panel.hidden = !panel.hidden;
    direct.setAttribute("aria-expanded",String(!panel.hidden));
    if (!panel.hidden) {
      manual.value = value.value;
      error.hidden = true;
      manual.focus();
    }
  });
  const clear = addControl("비우기",() => {
    set("");
    buttons[0].focus({preventScroll:true});
  });
  const box = element("div",{className:"control evaluation-number"},quick,
    element("div",{className:"evaluation-number-actions"},direct,clear),panel,value);
  parent.append(box);
  registerControl(label,buttons[0],box);
  controls.get(label).refresh = refresh;
  manual.addEventListener("input",() => {error.hidden = true;});
  manual.addEventListener("keydown",event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    apply.click();
  });
  function refresh() {
    panel.hidden = true;
    direct.setAttribute("aria-expanded","false");
    clear.disabled = !value.value;
    for (const button of buttons) {
      button.setAttribute("aria-pressed",String(value.value !== "" && Number(value.value) === Number(button.dataset.amount)));
    }
  }
  refresh();
  return value;
}

function createEvaluationControls() {
  const profile = group("평가 기본 정보");
  const store = directInput(profile,"평가 사업장");
  const name = directInput(profile,"평가 대상 성명");
  // Retain these storage slots for records saved before the single-choice menu.
  const legacyDuties = legacyEvaluationDuties.map(() => {
    const field = element("input",{type:"checkbox",hidden:true});
    profile.append(field);
    return field;
  });
  const otherDuty = directInput(profile,"기타 담당 직무");
  const hire = dateChoice(profile,"평가 대상 입사일");
  const date = dateChoice(profile,"평가 일자",true);
  const start = dateChoice(profile,"수습 시작일",false,value => {
    const date = probationEndDate(value,3);
    if (!date && value) return;
    end.setCalendar(date);
    months.value = date ? "3" : "";
  });
  const end = dateChoice(profile,"수습 종료일");
  const months = directInput(profile,"수습 기간 개월 수","number","",{min:0,step:1});
  months.addEventListener("input",() => {
    const date = probationEndDate(start.value,months.valueAsNumber);
    if (date) end.setCalendar(date);
  });
  const evaluatorRole = directInput(profile,"평가자 직책");
  const evaluatorName = directInput(profile,"평가자 성명");
  const stage = providedControl(profile,"평가 구분",dropdown([["","선택 안 함"],...evaluationStages],""));
  const scoring = group("항목별 평가 점수");
  const scoreLabels = evaluationCriteria.flatMap(([,first,second]) => [first,second]);
  const scores = scoreLabels.map((_,index) =>
    evaluationNumber(scoring,(index + 1) + "번 평가 점수",{presets:5,min:1,max:5,step:.1,unit:"점"}));
  const attendance = group("근태 횟수 · 시정 요구 기록");
  const counts = ["지각","조퇴","결근"].map(label =>
    evaluationNumber(attendance,label + " 횟수",{presets:10,min:0,step:1,unit:"회"}));
  const records = Array.from({length:3},(_,index) => {
    const legacyDate = element("input",{type:"hidden"});
    attendance.append(legacyDate);
    return [legacyDate,...evaluationRecordHeaders.slice(1).map(label =>
      providedControl(attendance,(index + 1) + "행 " + label,element("textarea",{rows:3})))];
  });
  const decisionGroup = group("종합 의견 · 최종 결정");
  const opinion = providedControl(decisionGroup,"종합 평가 의견",element("textarea",{rows:5}));
  const decision = providedControl(decisionGroup,"최종 결정",dropdown([["","미선택"],...evaluationDecisions],""));
  const followUp = providedControl(decisionGroup,"판정 사유 및 후속 조치",element("textarea",{rows:5}));
  const added = group("평가 서식 · 기록 일자");
  const duty = providedControl(added,"담당 직무",dropdown([["","직무 선택"],...evaluationDuties],""));
  const areas = evaluationCriteria.map(([area],index) =>
    directInput(added,(index + 1) + "번 평가 영역","text",area,{value:area}));
  const items = scoreLabels.map((label,index) =>
    providedControl(added,(index + 1) + "번 세부 평가 항목",element("textarea",{rows:2,value:label,placeholder:label})));
  const recordDates = records.map(([legacyDate],index) => dateChoice(added,(index + 1) + "행 일자",false,() => {
    legacyDate.value = "";
  }));
  return {store,name,legacyDuties,duty,otherDuty,hire,date,start,end,months,evaluatorRole,evaluatorName,stage,scores,
    areas,items,counts,records,recordDates,opinion,decision,followUp};
}

function upgradeEvaluationFields() {
  const selected = legacyEvaluationDuties.filter((_,index) => evaluation.legacyDuties[index].checked);
  if (selected.length === 1 && ["홀 서비스","주방 조리"].includes(selected[0])) {
    evaluation.duty.value = selected[0] === "홀 서비스" ? "홀 서빙" : "주방 관리";
  } else if (selected.length) {
    evaluation.duty.value = "기타";
    const names = selected.filter(name => name !== "기타");
    if (evaluation.otherDuty.value) names.push(evaluation.otherDuty.value);
    evaluation.otherDuty.value = names.join(", ");
  }
  evaluation.legacyDuties.forEach(field => {field.checked = false;});
  const date = probationEndDate(evaluation.start.value,Number(evaluation.months.value || 3));
  if (date) {
    if (!evaluation.end.value) evaluation.end.setCalendar(date);
    if (!evaluation.months.value) evaluation.months.value = "3";
  }
  for (const [index,[legacyDate]] of evaluation.records.entries()) {
    const iso = evaluationISODate(legacyDate.value);
    if (!iso) continue;
    evaluation.recordDates[index].setCalendar(iso);
    legacyDate.value = "";
  }
}

function evaluationField(control,placeholder = "입력") {
  const value = control.validity.valid ? control.value.trim() : "";
  const hit = edit(value,placeholder,control.getAttribute("aria-label"));
  if (!value && placeholder === "입력") hit.dataset.evalEmpty = "";
  return hit;
}

function evaluationCheck(control,label,checked,value) {
  const field = control.getAttribute("aria-label");
  const hit = edit(checked ? "[✓]" : "[　]",blank,field);
  hit.dataset.evalChoice = value;
  hit.dataset.styleKey = "eval-" + field + "-" + value;
  hit.setAttribute("aria-pressed",String(checked));
  hit.setAttribute("aria-label",label);
  return element("span",{className:"evaluation-option"},hit," ",label);
}

function evaluationTable(className,widths,...contents) {
  const cols = widths.map(width => element("col",{style:"width:" + width + "%"}));
  return element("table",{className:"evaluation-table " + className},element("colgroup",{},...cols),...contents);
}

function evaluationLabelRow(...pairs) {
  return element("tr",{},...pairs.flatMap(([label,content]) => [
    element("th",{scope:"row"},label),element("td",{colSpan:pairs.length === 1 ? 3 : 1},
      ...(Array.isArray(content) ? content : [content]))
  ]));
}

function evaluationSummary() {
  const values = evaluation.scores.map(score => score.value && score.validity.valid ? Number(score.value) : null);
  const count = values.filter(score => score !== null).length;
  const low = values.flatMap((score,index) => score === 1 ? [index + 1] : []);
  return {count,low,total:count === values.length ? Math.round(values.reduce((sum,score) => sum + score,0)*10)/10 : null};
}

function evaluationContractSections() {
  const dateHit = (text,label) => {
    const hit = edit(text,"____년 __월 __일",label);
    hit.classList.add("evaluation-date");
    return hit;
  };
  const date = (value,label) => dateHit(value.value,label);
  const title = documentTypes.evaluation.title;
  const score = evaluationSummary();
  const total = score.total == null ? "미확정" : won.format(score.total);
  const onePoint = score.low.length ? "있음 (번호: " + score.low.join(", ") + ")" : score.total === null ? "미확정" : "없음";
  const options = (control,values) => element("span",{className:"evaluation-options"},
    ...values.map(([value,label]) => evaluationCheck(control,label,control.value === value,value)));
  const duty = evaluation.duty.value;
  const dutyDisplay = [evaluationField(evaluation.duty,"직무 선택")];
  if (duty === "기타") dutyDisplay.push(" (",evaluationField(evaluation.otherDuty,"기타 직무 입력"),")");
  const assessor = () => ["직책 ",evaluationField(evaluation.evaluatorRole)," · 성명 ",evaluationField(evaluation.evaluatorName)];
  const identity = () => evaluationLabelRow(["성명",evaluationField(evaluation.name)],["평가 일자",date(evaluation.date,"평가 일자")]);
  const info = evaluationTable("evaluation-info",[19,31,17,33],element("tbody",{},
    evaluationLabelRow(["사업장 (매장명)",evaluationField(evaluation.store)],["성명",evaluationField(evaluation.name)]),
    evaluationLabelRow(["담당 직무",dutyDisplay]),
    evaluationLabelRow(["입사일",date(evaluation.hire,"평가 대상 입사일")],["평가 일자",date(evaluation.date,"평가 일자")]),
    evaluationLabelRow(["수습 기간",[date(evaluation.start,"수습 시작일")," ~ ",date(evaluation.end,"수습 종료일")," (",evaluationField(evaluation.months,"__"),"개월)"]]),
    evaluationLabelRow(["평가자",assessor()],["평가 구분",options(evaluation.stage,evaluationStages)])));
  const scoreHead = element("thead",{},element("tr",{},...["평가 영역","세부 평가 항목","배점","점수"].map(label => element("th",{scope:"col"},label))));
  const scoreBody = evaluationCriteria.map(([area,first,second],index) => element("tbody",{},
    ...[first,second].map((text,row) => {
      const item = index * 2 + row;
      return element("tr",{},...(row === 0 ? [element("th",{scope:"rowgroup",rowSpan:2},evaluationField(evaluation.areas[index],area))] : []),
        element("td",{},String(item + 1).padStart(2,"0") + "  ",evaluationField(evaluation.items[item],text)),
        element("td",{className:"evaluation-points"},"5"),
        element("td",{className:"evaluation-points"},evaluationField(evaluation.scores[item],"—")));
    })));
  const scoreEnd = element("tfoot",{},element("tr",{},element("th",{scope:"row",colSpan:2},"합계"),
    element("th",{className:"evaluation-points"},"50"),element("th",{className:"evaluation-points"},total)));
  const recordsHead = element("thead",{},element("tr",{},...evaluationRecordHeaders.map(label => element("th",{scope:"col"},label))));
  const records = evaluationTable("evaluation-records",[24,28,24,24],recordsHead,
    element("tbody",{},...evaluation.records.map(([legacyDate,...cells],index) => {
      const value = evaluation.recordDates[index].value || legacyDate.value;
      const iso = evaluationISODate(value);
      return element("tr",{},element("td",{className:"evaluation-record-date"},dateHit(iso ? dateString(iso) : value,(index + 1) + "행 일자")),
        ...cells.map(cell => element("td",{},evaluationField(cell))));
    })));
  const textBox = (caption,field) => element("div",{className:"evaluation-textbox"},paragraph(caption),evaluationField(field));
  const section = (heading,...children) => element("section",{},element("h3",{},heading),...children);
  return {
    cover:element("section",{},contractCover(title),element("p",{className:"cover-intro"},"기본 정보 · 항목별 평가 | 각 항목 5점 만점 / 총 50점")),
    "eval-profile":section("01  기본 정보",info),
    "eval-scores":section("02  항목별 평가",paragraph(evaluationRating.map(([label]) => label).join(" / ")),
      paragraph("각 항목에 1~5점을 기재하고, 구체적 근거는 다음 쪽에 기록합니다."),
      evaluationTable("evaluation-scores",[18,60,10,12],scoreHead,...scoreBody,scoreEnd),
      paragraph("작성 확인: " + score.count + "/10개 평가 · 10개 항목을 모두 작성하면 합계가 표시됩니다.")),
    "eval-page-two":element("section",{className:"evaluation-continuation"},
      element("header",{},element("h2",{},title),paragraph("근태 및 시정 요구 기록 · 종합 의견 · 최종 결정")),
      evaluationTable("evaluation-info",[19,31,17,33],element("tbody",{},identity()))),
    "eval-records":section("03  근태 및 시정 요구 기록",
      evaluationTable("evaluation-info evaluation-attendance",[19,31,17,33],element("tbody",{},
        evaluationLabelRow(["근태 횟수",evaluation.counts.flatMap((field,index) =>
          [index ? "　 " : "",["지각","조퇴","결근"][index]," (",evaluationField(field,"__"),")회"])]))),
      paragraph("일시·구체적 행동·시정 요구 내용·개선 여부를 사실 중심으로 기록합니다."),records),
    "eval-opinion":section("04  종합 평가 의견",
      textBox("강점 및 보완이 필요한 부분 (구체적 사례와 개선 정도를 함께 기재)",evaluation.opinion)),
    "eval-decision":section("05  평가 결과 및 최종 결정",
      evaluationTable("evaluation-info",[19,31,17,33],element("tbody",{},
        evaluationLabelRow(["총점",total + " / 50점"],["1점 항목",onePoint]))),
      paragraph("본채용 검토 기준 예시: 총점 35점 이상이며 1점 항목이 없음. 실제 기준은 사업장 기준에 따라 검토합니다."),
      element("div",{className:"evaluation-decision-options"},options(evaluation.decision,evaluationDecisions)),
      textBox("판정 사유 및 후속 조치 — 1점 항목·중대한 결격 사유가 있으면 구체적 사실과 근거를 기재합니다.",evaluation.followUp),
      element("div",{className:"evaluation-signatures"},"평가자 ",...assessor(),"　 서명: ",signatureHit(1,"평가자","(인)")),
      paragraph("최종 결정은 평가 내용·객관적 근거와 사업장 규정을 함께 검토하여 기재합니다."))
  };
}

function evaluationGuideContent() {
  const guidance = (heading,...items) => element("section",{},element("h3",{},heading),...items);
  const points = items => element("ul",{},...items.map(text => element("li",{},text)));
  const officialLink = (label,path) => element("a",{href:"https://www.law.go.kr/" + path,target:"_blank",rel:"noopener"},label);
  return [
    paragraph("실제 작성·인쇄는 평가표 1~2쪽을 사용합니다. 이 안내는 평가자가 화면에서 참고합니다."),
    guidance("1. 점수 기준과 평가 원칙",
      element("dl",{className:"evaluation-rating"},...evaluationRating.flatMap(([term,detail]) =>
        [element("dt",{},term),element("dd",{},detail)])),
      paragraph("직무·교육기간·업무 기회를 고려하여 같은 기준으로 평가합니다. 관찰하지 못한 항목은 사유를 기록하고 추가 관찰 후 평가합니다. 미평가 항목을 임의로 0점 처리하거나 총점을 확정하지 않습니다."),
      paragraph("35점은 법정 합격선이 아닙니다. ‘35점 이상·1점 항목 없음’은 참고 예시입니다. 실제 기준은 직무에 맞게 미리 정해 안내하고 점수만으로 본채용 거부를 자동 결정하지 않습니다.")),
    guidance("2. 기록과 면담 방법",points([
      "사전 안내 — 수습 약정·기간, 담당 업무, 평가 항목·기준과 평가 시점을 계약·규정과 맞춰 안내합니다.",
      "사실 기록 — ‘태도가 나쁨’ 대신 날짜·행동·업무 영향·자료를 기록하고, 장점과 개선 사례도 적습니다.",
      "교육·개선 — 교육 내용, 지원, 개선 기한과 확인 결과를 연결해 남깁니다.",
      "결과 설명 — 직원 설명·반론도 함께 검토합니다. 서명 거부 시 설명 일시·방법·경과를 기록합니다."
    ])),
    guidance("3. 근로관계 종료 전 확인사항",
      paragraph("평가표는 근무평가 자료입니다. 해고통지서나 사직서의 역할을 대신하지 않습니다. 수습 종료로 근로계약이 자동 종료되거나, 재평가 선택만으로 수습기간이 연장되지 않습니다."),
      points([
        "상시 5명 이상 사업장은 정당한 해고 사유와 사유·시기를 적은 서면 통지 요건을 확인해야 합니다. 시용근로자의 본채용 거부도 객관적·합리적 이유와 구체적 사유 검토가 필요합니다. [1, 3, 4]",
        "상시 4명 이하 사업장은 근로기준법 제23조 제1항·제27조가 일반적으로 적용되지 않지만, 제23조 제2항의 해고금지기간과 제26조의 해고예고 등 적용되는 의무와 계약·규정을 확인해야 합니다. [1, 2]",
        "해고예고는 원칙적으로 30일 전 예고 또는 30일분 이상 통상임금 지급이 필요합니다. 계속근로 3개월 미만 등 법정 예외를 확인합니다. 정확히 3개월은 ‘3개월 미만’에 포함되지 않으며, 해고예고 예외가 해고 사유·서면 통지 의무까지 없애지는 않습니다. [1]"
      ]),
      element("p",{},"첨부 안내의 확인 근거 (2026. 11. 13. 기준)",element("br"),
        officialLink("[1] 근로기준법 제11조·제23조·제26조·제27조","법령/근로기준법"),element("br"),
        officialLink("[2] 근로기준법 시행령 제7조·별표 1","법령/근로기준법시행령"),element("br"),
        "[3] 대법원 2006. 2. 24. 선고 2002다62432 · [4] 대법원 2015. 11. 27. 선고 2015두48136"),
      paragraph("개별 종료 결정은 실제 계약 형태, 상시근로자 수, 사실관계 및 당시 법령을 기준으로 검토합니다.")),
    paragraph("평가자료는 업무상 필요한 담당자만 열람합니다.")
  ];
}
