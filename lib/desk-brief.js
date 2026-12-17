// All variable copy below comes from reviewed templates, dates or integer counts.
// No raw diary text, member identities, amounts or user-supplied HTML in output.
(function(root){
  const desks = new Map([
    ["beyond-company-leader","tba"],["beyond-shared-manager","workbase"],
    ["bangju-finance-manager","cash"],["bangju-finance-kimkyunghee","closing"],["bangju-finance-assistant","handover"]
  ]);
  const names = new Map([["김성민","tba"],["추소영","workbase"],["강정훈","cash"],["김경희","closing"],["이소미","handover"]]);
  function desk(employee={}) {
    const org = String(employee.org||"");
    if(/피트니스|fitness/i.test(org+" "+(employee.workplace||""))) return "";
    const id = employee.mappedEmployeeId || employee.id;
    const known = desks.get(id);
    const person = names.get(String(employee.name||"").trim());
    if (known && person && known!==person) return "";
    const key=known || person;
    if(!key) return "";
    const correct = ["tba","workbase"].includes(key) ? /비욘드\s*컴퍼니/.test(org) : /방주/.test(org);
    return correct ? key : "";
  }
  // Match the dashboard's reviewed next-step fields, never infer completion from an idea.
  const tba = {
    "TBA-01":[/유니트|브라켓|간섭/,"3종 유니트","도기와 수전의 조합 하나를 골라 간섭표와 공통 체결 도면의 판 번호를 연결하세요."],
    "TBA-02":[/가변|프레임|배수관/,"가변형 프레임","기존 배수관 중심 거리별 호환표에서 실측하지 않은 구간을 표시하세요."],
    "TBA-03":[/OEM|통관|입고/i,"조달 원가","입고 한 건의 모델별 수량과 운송·통관비를 맞춰 개당 도착 원가를 비교하세요."],
    "TBA-04":[/각인|절수|인증/,"제품 증빙","전시품의 각인과 증빙의 모델명을 대조하고 불일치 항목을 따로 기록하세요."],
    "TBA-05":[/특허|상표|출원/,"개발 기록","선행기술 대비표에서 확인할 차이점 하나와 출원 서류의 확인 담당자를 적으세요."],
    "TBA-06":[/트레이|누수|LG-02/i,"누수배출 트레이","프레임 실측 여부를 확인하고 450×150㎜ 종이 모형 검토 결과와 미확인 부분을 나누세요."],
    "TBA-07":[/점검구|내시경/,"점검구","세 구간 중 내시경 통과를 확인한 구간과 추가 검토할 구간을 도면에 구분하세요."],
    "TBA-08":[/스마트|세척|오작동/,"스마트 양변기","세척 전후 사용량을 같은 조건에서 비교했는지, 오작동 기록이 빠지지 않았는지 살펴보세요."],
    "TBA-09":[/선반|매립장/,"매립 선반","표준 폭별 견적에 전기와 방수 검증 담당자, 미확인 사항을 덧붙이세요."],
    "TBA-10":[/인터뷰|사용성|지불/,"생활 기능","고객의 불편 한 가지와 추가 비용을 지불할 의향을 별도 질문으로 기록하세요."],
    "TBA-11":[/부스|쇼룸|전시|방문/,"쇼룸 세 부스","같은 기간 부스별 상담과 실제 계약을 나눠 적고 다음 시연에서 바꿀 질문을 정하세요."],
    "TBA-12":[/견적|공법|인시/,"표준 견적","동일 현장을 기준으로 일반 공법과 제안 공법의 자재비와 투입 시간을 나란히 비교하세요."],
    "TBA-13":[/반품|파손|온라인|이커머스/,"온라인 주문","주문 한 건에서 채널 수수료와 파손·반품 비용을 뺀 뒤 남는 금액을 확인하세요."],
    "TBA-14":[/재주문|대리점/,"반복 주문","시공사 첫 주문과 다른 현장의 재주문을 구분하고 수금 여부를 확인하세요."],
    "TBA-15":[/부품|익명|시스템/,"현장별 부품 이력","익명 현장 번호 하나로 사용한 부품과 교체 이력을 찾을 수 있는지 확인하세요."],
    "TBA-16":[/사업성|손익|계약액/,"사업성 검증","현장 한 곳의 계약액에서 실제 변동비를 차감하고 미정 원가는 별도 표시하세요."]
  };
  const wb = {
    seat:[/중복|배정|좌석/,"한 좌석에 계약이 둘이라면","좌석표와 유효 계약을 대조하세요. 이전 계약 종료와 새 입주일이 겹치는지 확인하기 전에는 빈자리로 안내하지 마세요."],
    status:[/종료|퇴실|해지/,"종료일과 계약 상태","종료일이 지난 계약은 연장 합의와 퇴실 확인을 먼저 대조하고 상태 정리가 필요한 건을 남기세요."],
    chat:[/문의|회신|채팅|상담/,"답변을 기다리는 문의","현재 상담함에서 미응답 건을 확인하세요. 바로 답하기 어렵다면 다음 회신 시각을 먼저 안내하세요."],
    renew:[/만료|갱신|연장|재계약/,"앞으로 14일의 재계약","오늘 기준 만료 예정 목록을 다시 열고 연장 확정·검토 중·퇴실 예정으로 나눠 다음 연락일을 정하세요."],
    vacancy:[/공실|투어|방문|입주/,"공실과 투어 예약","현재 비어 있는 공간 중 바로 안내할 수 있는 한 곳을 확인하고 미예약 고객이 원한 조건과 비교하세요."],
    catalog:[/호실|창고|호수|평면/,"호실과 좌석표","워크박스 호실명과 계약서의 공간 번호가 일치하는지 확인하고 미확인 건을 인계하세요."]
  };
  const finance = /영수증|계산서|입금|출금|수납|지급|미수|지출|정산|세금|세무|자금|급여|청구|결산|마감자료|은행|증빙|원장|전표|회계|송금|법인카드|매입|매출|대금|부가세|대출/;
  function summarize(logs) {
    const s={people:0,financePeople:0,total:0,done:0,money:0,open:0,proof:0,deadline:0,help:0,blocked:0,delegated:0};
    for(const log of logs){
      const tasks=(log.tasks||[]).filter(t=>t && String(t.text||"").trim() && t.status!=="취소" && t.key!=="cancel" && !t.reportCarryoverSourceDate);
      const daily=[log.reportText,...(log.schedule||[]).map(entry=>entry.text)].filter(Boolean).join(" ").trim();
      if(!tasks.length && !daily) continue;
      if(finance.test(daily) || tasks.some(t=>finance.test(t.text))) s.financePeople++;
      s.people++;
      for(const t of tasks){
        s.total++;
        const done=t.done || t.status==="완료" || t.key==="complete";
        const money=finance.test(t.text);
        if(money) s.money++;
        if(done){s.done++; continue;}
        if(money) s.open++;
        if(/증빙|전표|영수증|계산서|법인카드|지출결의/.test(t.text)) s.proof++;
        if(/마감|기한|신고|결산|정산/.test(t.text)) s.deadline++;
        if(/지원\s*필요|지원\s*요청/.test(t.status+" "+t.text)) s.help++;
        if(/보류|연기/.test(t.status)) s.blocked++;
        if(t.status==="위임") s.delegated++;
      }
    }
    return s;
  }
  function brief(model,sources,scope) {
    const key=desk(model.employee);
    if(!key || !model.aiEnabled || !/^\d{4}-\d\d-\d\d$/.test(model.dateKey)) return null;
    const day=Date.parse(model.dateKey)/86400000;
    if(!Number.isInteger(day)) return null;
    if(key==="tba" || key==="workbase"){
      const source=sources?.[key], catalog=key==="tba"?tba:wb;
      if(!/^\d{4}-\d\d-\d\d$/.test(source?.date) || source.date>model.dateKey || !Array.isArray(source.keys)) return null;
      const keys=source.keys.filter(k=>Object.hasOwn(catalog,k));
      if(!keys.length) return null;
      const active=(model.tasks||[]).filter(t=>!t.done && !["완료","취소","위임"].includes(t.status));
      const flagged=active.filter(t=>["지원필요","보류","연기"].includes(t.status));
      const texts=[flagged.map(t=>t.text).join(" "),active.map(t=>t.text).join(" "), (model.schedule||[]).map(t=>t.text).join(" "),model.reportText||""];
      const candidates=texts.map(text=>keys.filter(k=>catalog[k][0].test(text))).find(items=>items.length);
      const choices=candidates || keys;
      const id=candidates ? choices[0] : choices[day%choices.length];
      const [,title,action]=catalog[id];
      const age=day-Date.parse(source.date)/86400000;
      const label=key==="tba"?"TBA 개발 대시보드 · "+id:"워크베이스 운영 점검";
      const basis=source.date+(age>7?" 과거 자료 · 현재 상태 재확인":" 자료 기준")+" · "+(candidates?"당일 기록 연계":"정기 점검");
      const signal = {
        seat:"좌석 중복 배정",status:"종료일 경과 후 활성 계약",chat:"관리자 답변 대기",
        renew:"14일 내 만료 예정",vacancy:"공실",catalog:"계약 좌석 정보 누락"
      };
      return {key,id,label,linked:Boolean(candidates),basis:key==="workbase"?basis+" · 당시 "+signal[id]+" 확인":basis,title,action};
    }
    const s=summarize([model,...(scope?.logs||[])]);
    const basis=model.dateKey+" · "+(scope?.label||"본인 기록");
    const common=s.people?"기록 "+s.people+"명 중 재무 키워드 "+s.financePeople+"명(일정·기록 포함) · "
      +(s.total?"우선업무 완료 "+s.done+"/"+s.total+"건 · 재무 "+s.money+"건":"당일 우선업무 없음"):"집계할 당일 기록 없음";
    const items={
      cash:["자금과 의사결정","미완료 재무 "+s.open+"건 · 지원 요청 "+s.help+"건",s.help?"지원 요청 중 지급에 영향을 주는 일을 먼저 확인하고 결정할 사람과 답변 시각을 정하세요.":s.open?"입금 확인 전인 금액을 제외하고 오늘 지급할 수 있는 범위를 확인하세요.":"다음 지급 예정일과 입금 확인 시점을 대조해 필요한 결정을 미리 정하세요."],
      closing:["마감과 정산","마감·정산 미완료 "+s.deadline+"건 · 보류·연기 "+s.blocked+"건",s.deadline?"먼저 닫아야 할 마감 한 건을 골라 원장과 증빙의 차이, 회신 기한을 적으세요.":s.blocked?"연기 사유가 자료 미도착인지 결재 대기인지 확인하고 다음 확인 시각을 남기세요.":"이번 주 마감 목록에서 담당자와 대조 자료가 빠진 항목을 확인하세요."],
      handover:["증빙과 인수인계","증빙 미완료 "+s.proof+"건 · 위임 "+s.delegated+"건",s.proof?"증빙 한 건의 현장명과 전표를 연결하고 빠진 자료는 요청처와 회신일을 적으세요.":s.delegated?"넘긴 업무의 수신 여부와 다음 확인일을 체크하세요.":"다른 직원이 거래처와 현장명만으로 정산 자료를 찾을 수 있게 보관 위치를 정리하세요."]
    };
    const [label,title,action]=items[key];
    const scene=key==="cash" && s.open ? 1 : key==="closing" && (s.deadline||s.blocked) ? 0
      : key==="handover" && (s.proof||s.delegated) ? 2 : undefined;
    return {key,label,basis:basis+" · "+common,title:s.total?title:"기록 확인부터",action,scene,delegated:s.delegated>0 && !s.proof,linked:scene!==undefined};
  }
  const api={desk,summarize,brief};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.DeskBrief=api;
})(globalThis);
