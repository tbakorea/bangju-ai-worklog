// Fictional comics and reviewed briefing copy. Never interpolate raw diary entries.
(function (root) {
  const sections = {
    finance: ["방주", "자금·회계", "#204b55", "#d5e9e7", [
      ["두 번 울린 입금 알림", "같은 금액이 두 줄이에요.", "은행 내역과 전달받은 캡처잖아요?", "돈은 한 번, 알림은 두 번이네요.", "입금 캡처와 통장에 같은 금액이 보입니다. 수납은 몇 건일까요?", "금액만으로는 모릅니다. 거래 일시와 참조번호를 원장에 대조한 뒤 건수를 확정합니다.", "오늘 미확인 입금 한 건에 대조한 자료와 확인 시각을 적어두세요.", "입금 자료 감사합니다. 거래내역과 대조한 뒤 수납 확인을 드리겠습니다."],
      ["금요일의 잔액", "장부는 넉넉한데요?", "월요일 입금액이 벌써 들어가 있어요.", "금요일이 월요일보다 먼저였죠.", "다음 주 입금 예정액을 오늘 쓸 수 있을까요?", "잔액과 예정액을 구분하고 지급 시점까지 실제로 이용할 수 있는 금액을 봅니다.", "다가오는 지급 한 건의 예정일과 입금 확인 여부를 나란히 적으세요.", "금요일 지급 예정분과 월요일 입금 예정분을 구분했습니다. 부족 예상분은 오늘 공유하겠습니다."],
      ["영수증의 마지막 빈칸", "영수증은 모두 있어요.", "그런데 어느 현장 거죠?", "영수증마다 주소를 붙여야겠네요.", "영수증만 모으면 다른 사람이 현장별 정산을 이어갈 수 있을까요?", "같은 업체가 여러 현장에 납품하면 업체명만으로는 귀속 현장을 알기 어렵습니다.", "증빙 한 건을 골라 현장명과 발주 근거를 30초 안에 찾을 수 있는지 확인하세요.", "이번 납품 건의 현장명과 발주번호를 함께 확인 부탁드립니다."]
    ]],
    lease: ["방주", "분양·임대", "#674231", "#f5dfc6", [
      ["채광보다 중요한 것", "남향에 창도 커요.", "저는 아침마다 짐이 들어와서요.", "그럼 하역 동선부터 걸어볼까요?", "방문 시간이 10분뿐이라면 어디부터 보여줄까요?", "고객이 매일 겪는 일을 먼저 묻고 그 동선에서 시작하면 공간의 장단점이 분명해집니다.", "다음 방문 예약에 고객의 첫 번째 확인 조건을 한 줄 남기세요.", "방문하실 때 물품 반입 동선과 출입구를 먼저 확인하실 수 있도록 준비하겠습니다."],
      ["두 분이 보는 평면도", "저는 마음에 들어요.", "결정은 동업자와 같이 해요.", "한 장 더 드릴게요. 질문 칸도요.", "동행하지 못한 결정권자에게 무엇이 필요할까요?", "현장에서 본 내용과 확인이 남은 조건을 나눈 요약 한 장이 판단에 도움이 됩니다.", "방문 상담 한 건에 확정 조건 두 가지와 확인 중인 조건 한 가지를 구분하세요.", "함께 검토하실 수 있게 도면과 확인된 조건을 보내드려도 될까요?"],
      ["빈 호실의 달력", "어제도 문의가 왔어요.", "그런데 방문 칸은 비었네요.", "문의 다음 칸부터 채워볼게요.", "문의가 늘었는데 방문이 그대로라면 무엇을 살펴볼까요?", "같은 기간에 접수된 문의들을 묶어 방문 제안·예약·실방문 단계에서 멈춘 이유를 봅니다.", "미예약 상담 한 건에서 일정 문제와 조건 불일치를 구분해 남기세요.", "평일 낮과 퇴근 무렵 중 직접 공간을 확인하기 편한 시간이 있으실까요?"]
    ]],
    office: ["비욘드컴퍼니", "워크베이스", "#244989", "#dce6fc", [
      ["책상보다 통화 한 통", "창가 자리가 인기예요.", "하루에 화상회의가 다섯 번인데요.", "통화 공간부터 확인해 볼까요?", "가격을 물은 고객에게 어떤 질문을 하나 더 해볼까요?", "주로 하는 일을 들으면 좌석, 회의실, 통화 공간 중 어느 것을 먼저 안내할지 알 수 있습니다.", "다음 투어에서 고객의 근무 방식에 맞춰 첫 안내 장소를 바꿔 보세요.", "집중 업무와 화상회의 중 어느 쪽이 더 많으세요? 그에 맞춰 공간을 안내해 드릴게요."],
      ["첫 출근의 7분", "새 입주자분이 안 보이네요.", "건물 앞에서 입구를 찾고 계세요.", "지도에 마지막 20미터도 넣죠.", "주소를 보냈는데도 길을 묻는 전화가 오는 이유는 뭘까요?", "처음 오는 사람에게는 건물에 도착한 뒤 어느 출입구로 들어갈지가 더 어려울 수 있습니다.", "건물 입구부터 데스크까지 걸어보고 헷갈리는 지점 한 곳을 안내문에 보완하세요.", "첫 방문 전 건물 입구 사진과 안내 데스크 위치를 보내드릴까요?"],
      ["이사 대신 한 자리", "곧 나가야 할 것 같아요.", "불편한 점이 있으셨어요?", "아뇨, 한 명 더 뽑았어요!", "퇴실 의사를 들었을 때 곧바로 할인부터 제안할까요?", "팀 규모, 위치, 이용 시간 중 바뀐 조건을 먼저 파악한 뒤 가능한 대안을 확인합니다.", "만료 상담 한 건에서 처음 입주할 때와 달라진 조건을 기록하세요.", "늘어난 인원과 희망 시점을 알려주시면 이용 가능한 공간을 확인해 보겠습니다."]
    ]],
    storage: ["비욘드컴퍼니", "워크박스", "#9a4328", "#f7e3cd", [
      ["상자 열 개의 함정", "상자 열 개쯤 돼요.", "이 상자도 같은 크기인가요?", "아, 이건 냉장고 상자예요.", "상자 개수만 듣고 보관 규모를 정할 수 있을까요?", "가장 큰 짐의 세 변과 쌓을 수 있는지 여부가 필요합니다. 출입구 크기도 따로 봅니다.", "다음 문의에서 가장 큰 짐의 가로·세로·높이부터 물어보세요.", "제일 큰 짐의 대략적인 치수를 알려주시면 반입 경로와 보관 공간을 함께 확인하겠습니다."],
      ["맨 안쪽의 공구함", "빈틈없이 넣었어요!", "매주 꺼내는 건 어느 쪽이죠?", "…저기, 맨 안쪽이요.", "같은 부피라도 필요한 공간이 달라지는 경우는요?", "장기 보관과 자주 꺼내는 보관은 필요한 접근 공간이 다릅니다.", "보관 상담에 출입 빈도와 자주 꺼내는 물건을 별도 항목으로 적어보세요.", "자주 찾으실 짐이 있다면 먼저 알려주세요. 꺼내기 쉬운 배치를 같이 살펴볼게요."],
      ["날짜가 두 개인 이사", "이삿날은 토요일이에요.", "새집에 들어가는 날도요?", "그건 다음 달 토요일이죠.", "보관 시작일 외에 어떤 날짜가 견적에 필요할까요?", "반출 예정일이 미정이면 확정 기간과 연장 가능성을 나누어 안내합니다.", "이번 주 반입 예정 건에서 반출일 미정인 상담을 표시하세요.", "짐을 찾으실 날짜가 정해지셨나요? 미정이라면 연장 조건도 함께 확인해 드릴게요."]
    ]],
    studio: ["비욘드컴퍼니", "TBA 스튜디오", "#523d74", "#e9dff6", [
      ["같은 흰색, 다른 욕실", "두 타일이 똑같이 흰데요?", "조명을 바꿔 볼까요?", "어라, 한쪽이 크림색이네요.", "쇼룸에서 고른 색을 현장에서도 똑같다고 약속할 수 있을까요?", "조명과 주변 마감에 따라 인상이 달라집니다. 품번과 실물 샘플을 기준으로 확인합니다.", "선택된 샘플에 품번과 고객이 확인한 조명 조건을 적어두세요.", "선택하신 두 샘플을 실제 공간과 비슷한 조명 아래에서 다시 비교해 보시겠어요?"],
      ["견적의 작은 글씨", "다른 곳은 더 저렴하던데요.", "철거와 운반도 포함됐나요?", "두 견적을 같은 줄에 놓아보죠.", "가격 차이를 설명하기 전에 무엇부터 맞춰야 할까요?", "제품 규격, 수량, 운반, 철거, 설치 등 포함 범위를 같은 순서로 비교합니다.", "보낸 견적 한 건에서 별도 비용 항목을 본문 첫 화면으로 옮겨 보세요.", "제품과 설치 범위를 구분한 비교표를 드릴까요? 별도 항목도 함께 표시하겠습니다."],
      ["사진 밖의 5센티", "사진에 딱 맞아 보여요.", "문을 열면 어디까지 닿죠?", "사진엔 열린 문이 없네요.", "정면 사진만으로 제품을 확정하기 어려운 이유는요?", "문 열림과 돌출부처럼 사진에서 보이지 않는 조건은 실측 확인 항목으로 남겨야 합니다.", "실측이 필요한 조건에 확인 담당자와 회신 예정일을 붙이세요.", "문이 열리는 방향과 돌출부 치수를 확인한 뒤 설치 가능 여부를 안내하겠습니다."]
    ]],
    project: ["비욘드컴퍼니", "인월·인테리어", "#255549", "#d4eadc", [
      ["최종의 최종", "최종 도면 보냈어요.", "최종, 최종2, 진짜최종 중에요?", "승인일하고 판 번호로 부를게요.", "같은 이름의 도면이 두 개라면 어떤 파일을 넘길까요?", "수정 시각만으로 승인 여부를 판단하지 않습니다. 승인된 판 번호와 배포 대상을 확인합니다.", "오늘 바뀐 도면 한 장에서 최신 승인본과 폐기본을 구분해 표시하세요.", "변경 위치와 승인본 번호를 확인한 뒤 기존 도면을 교체하겠습니다."],
      ["작은 변경의 긴 꼬리", "선반 하나만 옮기면 되죠?", "발주한 자재도 달라지나요?", "옮기기 전에 확인할 게 생겼네요.", "고객이 요청한 변경을 바로 작업 지시로 넘겨도 될까요?", "요청과 승인을 구분하고 비용·일정·연관 공정의 영향을 확인한 뒤 합의 내용을 남깁니다.", "변경 한 건의 요청일, 영향, 승인 여부를 한 줄로 정리하세요.", "변경 요청을 접수했습니다. 일정과 비용에 미치는 영향을 확인해 먼저 공유하겠습니다."],
      ["도착의 세 가지 뜻", "자재가 도착했대요.", "항구요, 창고요, 현장이요?", "일정표에는 현장 도착일을 쓰죠.", "출고 예정일만으로 시공 일정을 약속할 수 있을까요?", "출고와 현장 반입, 수량·상태 확인을 구분하고 불확실한 일정에는 다시 확인할 시점을 둡니다.", "이번 주 핵심 품목 하나의 출고일과 현장 수령 예정일을 따로 적으세요.", "출고 일정은 확인했습니다. 현장 도착 가능일은 운송사 확인 후 다시 말씀드리겠습니다."]
    ]]
  };
  function track(employee = {}) {
    const org = String(employee.org || "");
    const job = [employee.workplace,employee.role,employee.primaryWork,org.split("/").slice(1).join(" ")].join(" ");
    const bangju = /방주/.test(org);
    if ((!bangju && !/비욘드\s*컴퍼니/.test(org)) || /피트니스|fitness/i.test(job + org)) return "";
    if (/공유창고|워크박스|workbox/i.test(job) && !/오피스|워크베이스|workbase/i.test(job)) return "storage";
    if (/공유사업|공유오피스|워크베이스|workbase/i.test(job)) return "office";
    if (bangju) return /분양|홍보관|임대/.test(job) && !/재무|회계/.test(job) ? "lease" : "finance";
    if (/쇼룸|스튜디오|tba/i.test(job)) return "studio";
    if (/인월|인테리어|시공|수입|디자인/.test(job)) return "project";
    return "";
  }
  function select(employee, date) {
    let key = track(employee);
    const n = Date.parse(date + "T00:00:00Z") / 86400000;
    if (!key || !Number.isInteger(n)) return null;
    const day = (n + 4) % 7;
    const week = Math.floor((n + 3) / 7);
    if (key === "office" && /창고|워크박스|공유사업부/.test([employee.org,employee.workplace,employee.primaryWork].join(" ")) && (day+week)%2) key = "storage";
    const mode = ["question","action","strip","line","question","strip","action"][day];
    const index = (week + [1,0,0,2,0,1,2][day]) % 3;
    return {key,index,mode};
  }
  function drawing(key, i, scene) {
    const [, , ink, tint] = sections[key];
    const calendar = '<rect x="1" y="6" width="50" height="43" fill="white"/><path d="M1 18H51M12 1V11M38 1V11M9 27H16M23 27H30M36 27H43M9 37H16M23 37H30"/><circle cx="40" cy="37" r="5" fill="#ec945b"/>';
    const roll = '<path d="M6 10L42 2Q53 3 51 14L46 45L10 51Z" fill="white"/><path d="M33 6L30 33L45 41M14 14L12 39L28 35M3 11L10 51"/>';
    const phone = '<rect x="9" y="0" width="33" height="53" rx="6" fill="white"/><path d="M18 6H32M15 16H35V29H24L19 34V29H15Z"/><circle cx="26" cy="45" r="2"/>';
    const ruler = '<path d="M0 34L39 0L51 15L12 49Z" fill="#fac567"/><path d="M7 28L13 35M15 21L19 26M23 14L29 21M31 7L35 12"/>';
    const keys = '<circle cx="15" cy="15" r="13" fill="#f8c057"/><circle cx="15" cy="15" r="4"/><path d="M25 23L48 46H36V40H30V35H25L19 28" fill="#f8c057"/>';
    const chair = '<rect x="3" y="2" width="27" height="30" rx="8" fill="white"/><rect x="8" y="31" width="38" height="9" rx="4" fill="#eaa158"/><path d="M25 40V50M13 50H37"/>';
    const truck = '<path d="M2 34V9H33V34ZM33 18H44L52 30V34H33" fill="white"/><circle cx="12" cy="37" r="6" fill="#f8c057"/><circle cx="41" cy="37" r="6" fill="#f8c057"/>';
    const base = {
      finance:'<path fill="white" d="M2 2H44V52L39 48L34 52L30 48L25 52L20 48L15 52L10 48L2 52Z"/><path d="M11 14H34M11 24H28M11 34H34"/>',
      lease:'<path fill="white" d="M0 22L26 2L51 22V46H0Z"/><path d="M9 46V27H23V46M31 24H43V34H31Z"/>',
      office:'<rect fill="white" width="52" height="34" rx="3"/><path d="M26 34V45M14 45H38M9 9H29M9 17H22"/>',
      storage:'<path fill="#efae53" d="M0 11L26 0L52 11V42L26 53L0 42Z"/><path d="M0 11L26 22L52 11M26 22V53M14 5L40 16V28"/>',
      studio:'<rect width="36" height="44" fill="white"/><rect x="14" y="9" width="36" height="44" fill="#f3b853"/><path d="M20 32L34 18M25 41L44 22"/>',
      project:'<path fill="white" d="M0 0H49V50H0Z"/><path d="M8 8H41V41H8ZM23 8V22H41M8 31H17M24 31V41"/>'
    }[key];
    const prop = {finance:[phone,calendar,base],lease:[truck,roll,calendar],office:[base,keys,chair],storage:[base,keys,calendar],studio:[base,roll,ruler],project:[base,ruler,truck]}[key][scene];
    if (i===1 && scene!==0) return `<svg viewBox="0 0 240 108" width="100%" aria-hidden="true" style="display:block;background:${tint}" xmlns="http://www.w3.org/2000/svg">
      <g stroke="${ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="M0 88H240M18 17H63M18 26H47M177 72H221" opacity=".4"/>
      <g transform="translate(56 28) rotate(-12 25 25)">${base}</g>
      <g transform="translate(120 10) scale(1.45) rotate(10 25 25)">${prop}</g>
      <path d="M110 20L106 8M100 26L89 17M197 21L207 12"/></g></svg>`;
    const face = i === 1 ? '<path d="M37 24H51V35H37ZM54 24H68V35H54ZM51 28H54M42 44H52"/>' :
      (i===0 ? '<ellipse cx="49" cy="43" rx="4" ry="5" fill="white"/>' : '<path d="M40 41Q50 53 59 41"/>');
    return `<svg viewBox="0 0 240 108" width="100%" aria-hidden="true" style="display:block;background:${tint}" xmlns="http://www.w3.org/2000/svg">
      <g stroke="${ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="M0 96H240M18 10H64V59H18ZM41 10V59M18 34H64" opacity=".23"/>
      <g transform="translate(${i===1?194:43} 10) scale(${i===1?-1:1} 1)">
      <path fill="${i===1?ink:'#eb965f'}" d="M-2 99Q0 58 32 58Q64 56 76 99"/>
      <path fill="#ffdbb5" d="M24 63V46Q5 11 34 6Q65 2 64 33L70 37L63 40Q60 58 44 55V63Q33 78 24 63Z"/>
      <path fill="${ink}" d="${(scene+i)%2?'M23 54Q-2 33 16 11Q30 -8 64 6L59 17L34 15L32 32Q16 25 23 43Z':'M24 52Q6 43 10 23Q7 2 37 3Q61 -5 68 12Q60 20 36 17L32 31Q14 24 24 43Z'}"/>
      <circle cx="45" cy="29" r="1.5" fill="${ink}"/><circle cx="59" cy="29" r="1.5" fill="${ink}"/>${face}
      <path d="M14 80L27 95H68" stroke="white" stroke-width="4"/></g>
      <g transform="translate(${i===1?46:148} 39) rotate(${i===0?-9:0} 25 25)">${prop}</g>
      ${i===2?'<path d="M156 19l8 8 16-17" stroke-width="5"/>':'<path d="M131 25l9-8M142 32l9-3"/>'}
      </g></svg>`;
  }
  function strip(key,index,dialogue) {
    const [, , ink,,stories]=sections[key], row=stories[index];
    return `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.55em;margin:.75em 0">${(dialogue || row.slice(1,4)).map((line,i)=>`<div style="border:1px solid ${ink};background:white">${drawing(key,i,index)}<div style="padding:.6em;line-height:1.42;word-break:keep-all"><b style="color:${ink}">0${i+1}</b>　${line}</div></div>`).join("")}</div>`;
  }
  function render(model) {
    const brief = model.aiEnabled && model.deskBrief;
    if (brief) {
      const project = brief.key === "tba";
      const office = brief.key === "workbase";
      const key = project ? "studio" : office ? "office" : "finance";
      const ink = sections[key][2];
      const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
      const day = new Date(model.dateKey).getUTCDay();
      const comic = day === 2 || day === 5;
      const scene = project || office ? (day === 2 ? 0 : 2) : ({cash:1,closing:0,handover:2})[brief.key];
      const secondEdition = {
        cash:["잔액은 충분하네요.", "같은 날 자동이체도 있죠?", "시간순으로 다시 볼게요."],
        closing:["마감표에 하나 남았어요.", "전표가 안 왔나요?", "왔는데 지난달 날짜예요."],
        handover:["자료는 제 폴더에 있어요.", "내일 휴가시죠?", "공용 경로도 적어둘게요."]
      };
      const dialogue = project ? (day === 2
        ? ["검토 끝났죠?", "도면이 두 버전인데요.", "검토한 판부터 적죠."]
        : ["된다고 들었어요.", "어느 현장에서 확인했죠?", "확인한 조건도 남길게요."])
        : office ? (["chat","renew","vacancy"].includes(brief.id)
          ? ["다시 연락드릴게요.", "언제쯤일까요?", "오늘 네 시로 적어 둘게요."]
          : ["빈자리 맞죠?", "계약서에는 두 분인데요.", "입퇴실 날짜부터 맞춰요."]) : day === 2 ? secondEdition[brief.key] : null;
      return `<section data-field-note="${key}" style="color:#1c2928;font-size:1em;line-height:1.5;text-align:left;word-break:keep-all;border-top:3px solid ${ink};margin-top:1em;padding-top:.65em;break-inside:avoid">
        <div style="color:${ink};font-weight:800">${escape(brief.label)}　/　오늘의 점검</div>
        <div style="font-size:.92em;color:#465855">${escape(brief.basis)}</div>
        <strong style="display:block;font-size:1.32em;margin:.25em 0">${escape(brief.title)}</strong>
        <div>${escape(brief.action)}</div>
        ${office ? '<a href="https://work-base.kr/mainpage" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:.6em 0;color:#244989;font-weight:700;text-decoration:underline">워크베이스 열기 ↗　work-base.kr/mainpage</a>' : ""}
        ${comic && Number.isInteger(scene) ? '<div style="margin-top:.65em;font-weight:bold">세 컷 일지 · 가상 사례</div>'+strip(key,scene,dialogue) : ""}
      </section>`;
    }
    const choice = model.aiEnabled && select(model.employee, model.dateKey);
    if (!choice) return "";
    const {key,index,mode}=choice;
    const [,desk,ink,,stories]=sections[key];
    const [title,,,,question,answer,action,line]=stories[index];
    const label={strip:"세 컷 일지",question:"오늘의 질문",action:"작은 실험",line:"현장의 한마디"}[mode];
    return `<section data-field-note="${key}" style="color:#1c2928;font-size:1em;line-height:1.5;text-align:left;word-break:keep-all;border-top:3px solid ${ink};margin-top:1em;padding-top:.65em;break-inside:avoid">
      <div style="color:${ink};font-weight:800">${desk}　/　${label}　 ·　가상 사례</div>
      <strong style="display:block;font-size:1.32em;margin:.25em 0">${mode==="question"?question:title}</strong>
      ${mode==="strip"?strip(key,index):""}
      <div>${mode==="line"?"“"+line+"”":mode==="question"?answer:action}</div></section>`;
  }
  const notes={sections,select,strip,render};
  if(typeof module!=="undefined" && module.exports) module.exports=notes;
  else root.FieldNotes=notes;
})(globalThis);
