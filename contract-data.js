"use strict";

const stores = [
  {id:"okjeong", name:"카츠헤세드 옥정점", address:"", registration:"", owner:""},
  {id:"millak", name:"카츠헤세드 민락점", address:"", registration:"", owner:""},
  {id:"songri", name:"카츠헤세드 송리단길점", address:"", registration:"", owner:""},
  {id:"children", name:"카츠헤세드 어린이대공원점", address:"", registration:"", owner:""},
  {id:"hyehwa", name:"카츠헤세드 혜화대학로점", address:"", registration:"", owner:""},
  {id:"dongdaemun", name:"카츠헤세드 동대문점", address:"", registration:"", owner:""},
  {id:"karis", name:"카리스 성수점", address:"", registration:"", owner:""}
];

const brands = [
  {id:"hesed",name:"카츠헤세드",logo:"img/hesed.svg"},
  {id:"karis",name:"카리스",logo:"img/karis.svg"}
];

const builtInStores = stores.slice();
const deletedStoreBrands = new Map();
const freelanceTitle = "사업소득자 업무 위탁 계약서";
const documentTypes = {
  employment:{
    title:"근로계약서",preview:"근로계약서",noun:"계약서",list:"근로계약서 목록",create:"새 계약서",
    purpose:"직원과 근로계약을 체결하거나 기존 계약을 수정할 때 사용합니다.",
    changes:"매장을 고르면 사업주 정보가 채워집니다. 근무시간·휴게시간·급여를 바꾸면 실제 근로시간과 임금표가 다시 계산됩니다."
  },
  parttime:{
    title:"아르바이트 근로계약서",preview:"아르바이트 근로계약서",noun:"계약서",list:"아르바이트 계약서 목록",create:"새 아르바이트 계약서",
    purpose:"홀 서빙 아르바이트 직원과 시급제 근로계약을 체결할 때 사용합니다.",
    changes:"평일·주말을 고르면 근무일과 휴무일이 바뀝니다. 매장에 등록된 근로시간과 계약 시작 연도의 최저시급이 기본 적용됩니다."
  },
  freelance:{
    title:freelanceTitle,preview:"프리랜서 계약서",noun:"계약서",list:"프리랜서(3.3%) 계약서 목록",create:"새 프리랜서 계약서",
    purpose:"근로계약을 체결할 때 프리랜서(3.3%)를 희망하는 사람에게 함께 받는 서류입니다.",
    changes:"매장을 고르면 위탁인 회사명과 갑의 정보가 채워집니다. 성명은 첫 문장과 을 서명란에, 업무·기간·금액·계좌·지급일은 해당 조항에 반영됩니다."
  },
  resignation:{
    title:"사직서",preview:"사직서",noun:"사직서",list:"사직서 목록",create:"새 사직서",
    purpose:"직원이 사직 의사를 밝힐 때 제출일, 퇴사 예정일, 사유와 서명을 기록합니다.",
    changes:"매장을 고르면 소속과 수신처가 채워집니다. 성명은 본문과 신청인란에 함께 표시되고, 체크한 사직사유는 인쇄에도 표시됩니다."
  },
  evaluation:{
    title:"수습직원 근무평가표",preview:"수습직원 근무평가표",noun:"평가표",list:"수습직원 근무평가표 목록",create:"새 근무평가표",
    purpose:"수습직원의 항목별 점수, 근태와 시정 요구, 종합 의견 및 최종 결정을 기록합니다.",
    changes:"매장과 평가일이 기본으로 채워지고, 점수 10개를 입력하면 50점 만점의 합계와 1점 항목 번호가 표시됩니다. 최종 결정은 평가자가 직접 선택합니다."
  }
};

function savedDocumentKind(state) {
  return Object.hasOwn(documentTypes,state?.kind) ? state.kind : "employment";
}

const resignationReasons = [
  ["recommended","회사의 권고에 따른 합의 퇴직 (권고사직)"],
  ["mutual","직무 부적합 및 상호 협의에 따른 합의 사직"],
  ["personal","개인 사정(건강, 이사, 기타)으로 인한 사직"]
];

const resignationPledges = [
  "1. 본인은 자유로운 의사에 따라 상기 사유로 사직서를 제출하며, 퇴사 후 회사와의 근로관계 종료에 대해 어떠한 이의(부당해고 구제신청 등)도 제기하지 않을 것을 확인합니다.",
  "2. 근무 기간 동안 발생한 급여 정산 및 지원받은 기숙사(숙소) 퇴거·명도 의무를 성실히 이행할 것을 확약합니다.",
  "3. 재직 중 취득한 매장의 영업비밀 및 운영 노하우를 제3자에게 누설하지 않을 것을 서약합니다."
];

function contractBrand(storeId,name = "") {
  const brandId = stores.find(store => store.id === storeId)?.brand || deletedStoreBrands.get(storeId);
  if (brandId) return brands.find(brand => brand.id === brandId) || brands[0];
  return brands[storeId === "karis" || (!storeId && /카리스|karis/i.test(name)) ? 1 : 0];
}

function brandImage(brand,className) {
  return element("img",{className,src:brand.logo,alt:brand.name});
}

const roles = {
  "홀 서빙": {
    title:"홀 운영 및 고객 응대",
    duties:[
      "홀 서비스 전반의 운영 및 고객 응대, 불만사항(컴플레인) 관리",
      "고객 안내, 주문 접수, 음식 제공 및 테이블 관리",
      "포스(POS) 기기 운용, 결제 처리, 일일 매출 마감 및 시재금 관리",
      "홀 위생·청결 관리, 정리정돈 및 영업 준비·마감업무",
      "홀 직원 및 아르바이트 근무 일정·근태 확인, 업무교육 및 서비스 품질 관리",
      "매장 비품, 소모품 및 식자재 재고 파악과 발주 지원",
      "고객 대기, 예약 및 매장 운영 상황 관리",
      "주방과의 원활한 업무 협조 및 기타 홀 운영에 필요한 관련 업무"
    ]
  },
  "홀 매니저": {
    title:"홀 운영 및 서비스 관리",
    duties:[
      "홀 서비스 총괄, 고객 응대 및 고객 불만사항 처리",
      "예약·대기·좌석 운영 관리 및 주문, 품절, 제공 지연 등 주요 사항의 주방 공유",
      "홀 직원 및 아르바이트의 업무 배치, 근무표 운영, 근태 확인 및 서비스 교육",
      "포스(POS) 기기 운용, 일일 매출 마감 정산 및 시재 관리",
      "홀 위생·청결 상태 점검, 비품·소모품 재고 확인 및 발주 지원",
      "영업 준비 및 마감 점검, 운영 특이사항 보고, 기타 위 업무와 합리적으로 관련된 매장 운영 지원업무"
    ]
  },
  "주방 관리": {title:"주방 관리",duties:original.slice(14,21)},
  "주방 실장": {
    title:"주방 운영 총괄 및 조리 품질 관리",
    duties:[
      "주방 운영 총괄 및 조리업무 수행, 메뉴별 레시피·정량·조리 기준 관리",
      "카츠의 원육 손질·튀김 상태 및 파스타의 조리·제공 상태 점검, 주문 순서와 제공 시간 관리",
      "식재료 검수, 보관 상태 및 소비기한 확인, 재고·발주·폐기 관리",
      "주방 직원의 업무 배치, 조리·위생 교육 및 작업 상태 점검",
      "주방 청결·위생 관리, 튀김기 등 주방 설비와 조리기구의 안전점검 및 이상 보고",
      "품절·제공 지연·음식 관련 고객 불만사항 확인 및 홀 매니저와 개선 조치 협의",
      "주방 영업 준비 및 마감 점검, 기타 위 업무와 합리적으로 관련된 매장 운영 지원업무"
    ]
  },
  "사장": {
    title:"매장 운영 및 현장 실무 총괄",
    intro:"사업주 또는 대표자의 담당업무는 다음과 같다.",
    duties:[
      "매장 내 홀 서빙·조리 보조·계산 등 현장 실무 전반, 직원 채용·교육 및 스케줄 관리, 식자재 발주 및 재고·시재 정산, 고객 클레임 처리 및 위생·시설 관리, 기타 매장 운영에 필요한 부수 업무",
      ...original.slice(14,21)
    ]
  }
};

// 최저임금위원회, 연도별 최저임금 결정현황.
const minimumWages = {
  2011:4320, 2012:4580, 2013:4860, 2014:5210, 2015:5580, 2016:6030, 2017:6470,
  2018:7530, 2019:8350, 2020:8590, 2021:8720, 2022:9160, 2023:9620,
  2024:9860, 2025:10030, 2026:10320, 2027:10700
};
const wageHours = 209;
const mealAllowance = 200000;
const won = new Intl.NumberFormat("ko-KR");
const hourlyWon = new Intl.NumberFormat("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2});

function minimumBasePay(hourlyMinimum,meal,includeCashMeal) {
  return Math.max(0,wageHours * hourlyMinimum - (includeCashMeal ? meal : 0));
}

function calculateWages(gross,year,weeklyOvertime,large,meal = mealAllowance,includeCashMeal = false) {
  const minimum = minimumWages[year];
  if (gross == null || !minimum) return null;
  const base = minimumBasePay(minimum,meal,includeCashMeal && year >= 2024);
  const monthly = Number((weeklyOvertime * 4.345).toFixed(3));
  const multiplier = large ? 1.5 : 1;
  const leaveHours = large ? 8 * 15 / 12 : 0;
  const ordinary = Math.max((base + meal) / wageHours,
    gross / (wageHours + monthly * multiplier + leaveHours));
  const overtime = Math.round(ordinary * monthly * multiplier);
  const leave = Math.round(ordinary * leaveHours);
  const minimumTotal = base + meal + overtime + leave;
  if (minimumTotal > gross) return {required:minimumTotal};
  const duty = gross - minimumTotal;
  return {minimum,base,monthly,multiplier,ordinary,overtime,leave,duty,total:base + overtime + duty + meal + leave};
}

// Clauses transcribed from the supplied business-income outsourcing agreement.
const freelanceArticles = [
  ["f1","목적",[
    "본 계약은 “회사”가 필요로 하는 업무를 “프리랜서”에게 위탁하고 “프리랜서”가 이를 수급 받아 그 용역을 자신의 책임 하에 자율적이고 성실히 수행하는데 필요한 기본적 사항과 절차 등을 정하는데 그 목적이 있다."
  ]],
  ["f2","신분 관계",[
    "1. “회사”와 “프리랜서” 사이에는 고용 및 근로관계가 성립하지 않고 근로기준법상 “회사”의 정규 직원에 대한 취업규칙 및 기타 규정은 “프리랜서”에게 적용되지 않는다.",
    "2. “프리랜서”는 개인 또는 개인사업자로서 본 위촉계약에 의하여 “회사”로부터 위탁 받은 업무를 수행한다."
  ]],
  ["service","위탁 내용",[
    "본 계약에 따라 “프리랜서”가 자율적으로 수행하여야 할 위탁업무 내용과 조건은 다음과 같다."
  ]],
  ["f4","업무 이행방법",[
    "1. “프리랜서”는 상기의 계약금액으로 계약 기간 내에 “회사”의 위탁에 의한 제3조 제1호에 따른 위탁업무를 자신의 책임 하에 자율적이고 성실히 이행하여야 한다.",
    "2. “프리랜서”는 수탁 업무의 적절한 이행을 위하여 최소한의 연락체계를 수립하여야 한다."
  ]],
  ["f5","자율 책임이행",[
    "1. “프리랜서”는 위탁업무 수행의 목적과 취지에 따라 신의로서 성실하게 자기의 책임으로 업무를 완전히 이행하여야 한다.",
    "2. “프리랜서”는 자신의 책임 하에 위탁업무의 전부 또는 일부를 다른 프리랜서나 “프리랜서”가 채용한 직원에게 수행하게 할 수 있으나, 그러할 경우 사전에 “회사”에게 통보하여야 한다."
  ]],
  ["f6","권리양도의 금지",[
    "“프리랜서”는 이 계약에 의하여 생긴 권리의무를 제3자에 양도하거나 담보의 제공에 이용하여서는 아니된다. 다만, “회사”와 “프리랜서”가 합의한 경우에는 예외로 한다."
  ]],
  ["f7","시설 등의 사용관리",[
    "1. “회사”는 위탁한 업무 수행 상 필요한 설비·기계·기구 등을 무상으로 사용 대여할 수 있다.",
    "2. “프리랜서”는 전항의 시설 등을 선량한 관리자의 주의로서 취급하여야 한다.",
    "3. 이외의 시행은 “프리랜서”가 자기의 책임으로 조달하여야 하고, “회사”는 최소한의 조건 및 성능을 갖춰줄 것을 요청할 수 있다."
  ]],
  ["f8","손해배상책임",[
    "1. “프리랜서”의 고의 또는 과실에 의하여 전조에 정하는 시설 등을 훼손시켰을 때에는 배상책임을 져야 한다.",
    "2. 본 위탁 업무 처리에 관하여 발생한 손해는 모두 “프리랜서”가 부담하고, “회사”는 그 책임을 지지 않는다. 다만, “회사”의 귀책사유로 발생한 경우에는 그러하지 아니한다."
  ]],
  ["fee","위탁 수수료",[
    "“프리랜서”는 “회사”에게 매월 말일을 기준하여 당월간 수행한 위탁업무 수수료를 매월 청구하고, “회사”는 동 청구금액의 적정성을 확인한 후 익월 ",
    "일까지 “프리랜서”의 사업소득세를 공제한 후 지급한다."
  ]],
  ["terms","계약의 해지",[
    "“회사”와 “프리랜서”가 다음 각 호에 해당하는 경우에는 계약을 해지할 수 있다.",
    "1. “프리랜서”의 귀책사유로 위탁업무에 지장이 초래될 경우",
    "2. 정당한 이유 없이 계약체결 후 5일 이내에 위탁업무에 착수하지 않은 경우",
    "3. 본 계약의 규정에 위반한 경우",
    "4. 계약해지의 신청이 있는 경우",
    "5. “회사”의 명백한 허위 또는 고의로 “을”이 수탁한 업무를 수행하지 못할 경우",
    "6. 기타 수탁한 업무를 계속하기 어려운 부득이한 사유가 있는 경우",
    "7. 본 계약을 해지하려는 경우에는 최소 15일 전에 사전통지하고, 해지의 서면통보가 없는 한 동일한 조건으로 자동갱신 되는 것으로 간주한다."
  ]],
  ["f11","비밀의 유지",[
    "1. “프리랜서”는 본 위탁업무 수행으로 알게 된 거래처, 거래조건, 제작기술 등의 일체의 정보나 기술, 기타 비밀을 누설하여서는 아니 된다.",
    "2. “프리랜서”는 “회사”의 승낙 없이 위탁업무 수행과 관련된 어떠한 문서 및 제반서류 등을 외부에 반출하거나 제3자에게 열람시키거나, 양도해서는 아니 된다."
  ]],
  ["f12","노동관계법 미적용 및 청구 포기",[
    "1. “프리랜서”는 독립적이고 자율적으로 수탁업무를 수행하는 프리랜서(사업소득자)이기에 근로기준법, 산업재해보상보험법 등 어떠한 노동관계법의 적용을 주장하거나 어떠한 노동관계법의 청구도 하지 않음을 확약한다.",
    "2. “프리랜서”는 자신이 채용한 직원에 대해선 사업주 책임을 지며, “회사”는 그러한 “프리랜서”의 사업주 책임을 연대하거나 보증하지 않는다."
  ]],
  ["f13","관할법원",[
    "본 위탁계약과 관련한 당사자간 권리의무분쟁에 대한 관할법원은 “회사”의 주소지를 관할하는 법원으로 한다."
  ]],
  ["f14","기타",[
    "“프리랜서”는 위탁업무의 수행에 영향을 주지 않는 범위 내에서 다른 사업장에서 근로자로 근무를 하거나, “회사”가 아닌 제3자를 위하여 영업활동 등을 할 수 있다."
  ]]
];
