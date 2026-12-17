// Fictional comics and reviewed briefing copy. Never interpolate raw diary entries.
(function (root) {
  const sections = {
    finance: ["방주", "자금·회계", "#204b55", "#d5e9e7", [
      ["한 번 들어온 두 번의 소식", "어, 같은 금액이 두 번 왔어요.", "한쪽은 고객이 보낸 캡처네요.", "거래번호는 하나. 도장도 한 번만.", "같은 금액의 입금 알림 두 개가 왔습니다. 수납도 두 건일까요?", "금액만으로는 모릅니다. 거래 일시와 참조번호를 원장에 대조한 뒤 건수를 확정합니다.", "입금 확인 한 건을 골라 은행 거래 내역과 수납 원장의 거래번호를 맞춰 보세요.", "입금 자료 감사합니다. 거래내역과 대조한 뒤 수납 확인을 드리겠습니다."],
      ["금요일에 쓸 수 없는 돈", "월요일에 큰돈이 들어와요.", "잠깐, 지급일은 이번 금요일인데요.", "파랑은 입금 예정, 빨강은 오늘 쓸 돈.", "다음 주 입금 예정액을 오늘 쓸 수 있을까요?", "잔액과 예정액을 구분하고 지급 시점까지 실제로 이용할 수 있는 금액을 봅니다.", "다음 지급 시각까지 쓸 수 있는 잔액을 계산하고, 입금이 늦을 때 먼저 연락할 사람을 정하세요.", "금요일 지급 예정분과 월요일 입금 예정분을 구분했습니다. 부족 예상분은 오늘 공유하겠습니다."],
      ["영수증에 없는 한 줄", "이렇게 긴데 딱 한 줄이 없네요.", "같은 업체가 두 현장에 납품했죠?", "납품서의 현장 번호가 여기 있네요.", "영수증만 모으면 다른 사람이 현장별 정산을 이어갈 수 있을까요?", "같은 업체가 여러 현장에 납품하면 업체명만으로는 귀속 현장을 알기 어렵습니다.", "증빙 한 건을 동료에게 건네고 현장명과 발주 근거를 어디에서 찾았는지 물어보세요.", "이번 납품 건의 현장명과 발주번호를 함께 확인 부탁드립니다."]
    ]],
    lease: ["방주", "분양·임대", "#674231", "#f5dfc6", [
      ["햇빛은 합격, 계단은요?", "오전 내내 햇빛이 들어와요.", "그 시간에 저희는 매일 서른 상자가 와요.", "그럼 오늘은 뒷문부터 보시죠.", "방문 시간이 10분뿐이라면 어디부터 보여줄까요?", "고객이 매일 겪는 일을 먼저 묻고 그 동선에서 시작하면 공간의 장단점이 분명해집니다.", "다음 현장 안내 전에 고객이 가장 자주 옮기는 물건과 반입 시간을 물어보세요.", "방문하실 때 물품 반입 동선과 출입구를 먼저 확인하실 수 있도록 준비하겠습니다."],
      ["오늘 오지 못한 한 사람", "전 이 배치가 마음에 들어요.", "동업자는 기둥 사이 폭이 궁금하대요.", "한 부는 실측값, 한 부는 질문용으로요.", "동행하지 못한 결정권자에게 무엇이 필요할까요?", "현장에서 본 내용과 확인이 남은 조건을 나눈 요약 한 장이 판단에 도움이 됩니다.", "동행하지 못한 분이 확인할 조건 한 가지를 물어보고, 미확인 치수는 도면에 따로 표시하세요.", "함께 검토하실 수 있게 도면과 확인된 조건을 보내드려도 될까요?"],
      ["전화기는 바쁜데", "오늘도 문의 전화가 줄을 섰어요.", "그런데 달력엔 파리 한 마리.", "목요일 낮과 금요일 저녁 중 언제가 편하세요?", "문의가 늘었는데 방문이 그대로라면 무엇을 살펴볼까요?", "같은 기간에 접수된 문의들을 묶어 방문 제안·예약·실방문 단계에서 멈춘 이유를 봅니다.", "이번 주 미예약 상담 한 건을 골라 일정이 맞지 않았는지, 공간 조건이 달랐는지 구분해 보세요.", "평일 낮과 퇴근 무렵 중 직접 공간을 확인하기 편한 시간이 있으실까요?"]
    ]],
    office: ["비욘드컴퍼니", "워크베이스", "#244989", "#dce6fc", [
      ["회의에 여섯 명이 더 왔다", "창가 쪽이 제일 인기예요.", "제 회의에 옆 팀 목소리도 들어오네요.", "이제 제 목소리만 들리시죠?", "창가 자리와 통화 부스 중 어디부터 보여드릴까요?", "주로 하는 일을 들으면 좌석, 회의실, 통화 공간 중 어느 것을 먼저 안내할지 알 수 있습니다.", "투어 전에 화상회의가 가장 많은 시간대를 묻고 그 시간에 통화 공간을 이용할 수 있는지 확인하세요.", "집중 업무와 화상회의 중 어느 쪽이 더 많으세요? 그에 맞춰 공간을 안내해 드릴게요."],
      ["지도 밖의 스무 걸음", "도착했다는데 입구가 둘이네요.", "저도 보여요. 지금 내려갈게요.", "아, 사진에 이 문만 나왔어도!", "주소를 보냈는데도 길을 묻는 전화가 오는 이유는 뭘까요?", "처음 오는 사람에게는 건물에 도착한 뒤 어느 출입구로 들어갈지가 더 어려울 수 있습니다.", "방문 안내를 처음 보는 동료에게 보내고 입구부터 데스크까지 길을 잃는 지점이 있는지 확인하세요.", "첫 방문 전 건물 입구 사진과 안내 데스크 위치를 보내드릴까요?"],
      ["퇴실 사유는 채용", "이제 이 자리로는 안 되겠어요.", "오늘부터 저희가 둘이거든요.", "이사는 화분만 했네요.", "퇴실 의사를 들었을 때 곧바로 할인부터 제안할까요?", "팀 규모, 위치, 이용 시간 중 바뀐 조건을 먼저 파악한 뒤 가능한 대안을 확인합니다.", "퇴실 상담에서 달라진 근무 인원과 필요한 좌석 수를 먼저 묻고, 실제로 붙어 있는 빈자리를 확인하세요.", "팀 인원이 달라지셨나요? 함께 앉을 자리가 필요한 날짜를 알려주시면 가능한 배치를 확인해 드릴게요."]
    ]],
    storage: ["비욘드컴퍼니", "워크박스", "#9a4328", "#f7e3cd", [
      ["딱 열 상자입니다", "이만한 게 아홉 개예요.", "마지막 하나는 냉장고고요.", "견적은 열 번째부터 재 볼게요.", "상자 개수만 듣고 보관 규모를 정할 수 있을까요?", "가장 큰 짐의 세 변과 쌓을 수 있는지 여부가 필요합니다. 출입구 크기도 따로 봅니다.", "가장 큰 짐의 세 변을 확인한 뒤 보관실 입구와 이동 경로의 좁은 구간을 대조하세요.", "제일 큰 짐의 대략적인 치수를 알려주시면 반입 경로와 보관 공간을 함께 확인하겠습니다."],
      ["금요일마다 하는 이사", "빈틈없이 다 넣었네요.", "저 빨간 공구함은 매주 꺼내는데…", "공구함에만 현관 앞자리를 줬죠.", "빈틈없이 채운 창고가 오히려 불편할 때는 언제일까요?", "장기 보관과 자주 꺼내는 보관은 필요한 접근 공간이 다릅니다.", "반입 전 첫 주에 꺼낼 물건 하나를 묻고 맨 마지막에 넣을 수 있도록 표시하세요.", "자주 찾으실 짐이 있다면 먼저 알려주세요. 꺼내기 쉬운 배치를 같이 살펴볼게요."],
      ["이삿날이 두 번", "토요일에 집을 비워요.", "새집 열쇠는 다음 달 토요일에 받아요.", "그 사이엔 짐만 여기 살겠네요.", "보관 시작일 외에 어떤 날짜가 견적에 필요할까요?", "반출 예정일이 미정이면 확정 기간과 연장 가능성을 나누어 안내합니다.", "반입일과 반출 예정일을 각각 적고, 열쇠 인도가 늦어질 때 적용할 연장 조건도 안내하세요.", "짐을 찾으실 날짜가 정해지셨나요? 미정이라면 연장 조건도 함께 확인해 드릴게요."]
    ]],
    studio: ["비욘드컴퍼니", "TBA 스튜디오", "#523d74", "#e9dff6", [
      ["흰색이 둘이 된 저녁", "창가에선 둘 다 흰색이네요.", "욕실 조명에 가까운 빛으로 볼까요?", "아, 한쪽은 우유에 커피 한 방울.", "쇼룸에서 고른 색을 현장에서도 똑같다고 약속할 수 있을까요?", "조명과 주변 마감에 따라 인상이 달라집니다. 품번과 실물 샘플을 기준으로 확인합니다.", "선택한 샘플의 품번과 조명 조건을 함께 적고 실제 설치 공간에서 다시 확인할지 물어보세요.", "선택하신 두 샘플을 실제 공간과 비슷한 조명 아래에서 다시 비교해 보시겠어요?"],
      ["견적서에서 사라진 트럭", "여긴 같은 제품인데 더 싸네요.", "트럭은 누가 부르죠?", "아, 이쪽은 운반비가 별도군요.", "가격 차이를 설명하기 전에 무엇부터 맞춰야 할까요?", "제품 규격, 수량, 운반, 철거, 설치 등 포함 범위를 같은 순서로 비교합니다.", "견적 두 장의 수량과 운반·철거·설치 범위를 같은 순서로 맞춘 뒤 총액을 비교하세요.", "제품과 설치 범위를 구분한 비교표를 드릴까요? 별도 항목도 함께 표시하겠습니다."],
      ["사진에 안 찍힌 반원", "사진에선 딱 맞았는데요.", "문을 여니까… 톡.", "문이 그리는 반원도 도면에 넣죠.", "정면 사진만으로 제품을 확정하기 어려운 이유는요?", "문 열림과 돌출부처럼 사진에서 보이지 않는 조건은 실측 확인 항목으로 남겨야 합니다.", "제품 폭과 함께 문이 열릴 때 가장 가까워지는 지점의 여유 폭을 실측해 도면에 남기세요.", "문이 열리는 방향과 돌출부 치수를 확인한 뒤 설치 가능 여부를 안내하겠습니다."]
    ]],
    project: ["비욘드컴퍼니", "인월·인테리어", "#255549", "#d4eadc", [
      ["최종이 세 장입니다", "최종 도면 가져왔습니다.", "최종, 진짜 최종, 이번엔 진짜…", "파일 이름 말고 승인 번호로 찾았어요.", "같은 이름의 도면이 두 개라면 어떤 파일을 넘길까요?", "수정 시각만으로 승인 여부를 판단하지 않습니다. 승인된 판 번호와 배포 대상을 확인합니다.", "현장에 전달된 도면의 판 번호를 승인 기록과 비교하고 이전 판을 가진 사람에게 교체 여부를 확인하세요.", "변경 위치와 승인본 번호를 확인한 뒤 기존 도면을 교체하겠습니다."],
      ["한 뼘의 청구서", "선반을 한 뼘만 내려주세요.", "그 한 뼘에 콘센트가 있네요.", "높이를 바꿀지, 길이를 줄일지 볼까요?", "고객이 요청한 변경을 바로 작업 지시로 넘겨도 될까요?", "요청과 승인을 구분하고 비용·일정·연관 공정의 영향을 확인한 뒤 합의 내용을 남깁니다.", "변경안 두 개의 추가 비용과 일정 영향을 나란히 적고 승인된 안만 작업자에게 전달하세요.", "변경 요청을 접수했습니다. 일정과 비용에 미치는 영향을 확인해 먼저 공유하겠습니다."],
      ["도착했다는 말의 거리", "도착했습니다. 항구예요.", "도착했습니다. 창고예요.", "세 번째 도착에야 현장에서 서명했죠.", "자재가 도착했다는 연락을 받으면 다음 공정을 바로 확정할까요?", "출고와 현장 반입, 수량·상태 확인을 구분하고 불확실한 일정에는 다시 확인할 시점을 둡니다.", "다음 공정 담당자에게 출고일과 현장 반입 예정일을 구분해 알리고 수령 확인자를 정하세요.", "출고 일정은 확인했습니다. 현장 도착 가능일은 운송사 확인 후 다시 말씀드리겠습니다."]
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
    const index = (week * 2 + [1,0,0,2,0,1,2][day]) % 3;
    return {key,index,mode};
  }
  // Each 1536 × 1024 sheet has three complete stories. Trim the printed gutters.
  function strip(key,index,dialogue) {
    const [,,ink,,stories]=sections[key];
    const row=stories[index];
    const src='./assets/field-notes/'+key+'.webp';
    return `<div data-panels style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.6em;margin:.7em 0">
      ${(dialogue||row.slice(1,4)).map((line,i)=>`<div style="min-width:0">
        <svg data-comic-sheet="${key}" viewBox="${i*512+9} ${Math.round(index*1024/3)+9} 494 323" width="100%" style="display:block;overflow:hidden;background:#f6f2e9" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
          <image href="${src}" width="1536" height="1024"/>
        </svg>
        <div style="padding:.5em 0 .2em;line-height:1.45;word-break:keep-all;overflow-wrap:anywhere"><b style="color:${ink};font:700 .85em Georgia">0${i+1}</b> ${line}</div>
      </div>`).join("")}</div>`;
  }
  const escape = value => String(value||"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  // Illustrations are fictional. Do not put dialogue or an invented diagnosis in the data line.
  const issues = {
    close:["finance",0,"마감표에 남은 한 줄","이 건만 확인하면 마감인데요.","거래일과 전표 날짜가 다르네요.","차이를 적고 확인할 분께 넘기죠."],
    delegate:["finance",2,"영수증이 도착할 곳","자료는 다 보냈어요.","어느 현장 건지 알 수 있을까요?","현장 번호와 원본 위치도 남길게요."],
    seat:["office",2,"빈 의자에도 계약이 있다","빈자리 하나만 더 있으면 돼요.","마침 옆자리가 비었는데요?","계약 종료일도 지났는지 볼게요."],
    renew:["office",2],
    status:["storage",2,"짐이 나간 날, 계약이 끝난 날","짐은 오늘 다 뺐어요.","열쇠는 금요일에 드려도 되죠?","두 날짜를 따로 적어 둘게요."],
    chat:["office",1],
    vacancy:["office",0],
    catalog:["storage",1,"빨간 공구함의 주소","물건은 분명 여기 있는데요.","계약서에 호실이 빠졌네요.","번호부터 맞추고 안내하죠."],
    "TBA-01":["studio",2],
    "TBA-02":["studio",2,"사진에 없는 치수","사진으로는 맞아 보여요.","문도 열어 보고요.","배수관 중심까지 직접 재죠."],
    "TBA-03":["project",2,"항구에서 끝나지 않는 원가","항구까지는 얼마였죠?","창고까지 운임도 있어요.","현장까지 합쳐야 한 개 값이 나오죠."],
    "TBA-04":["studio",0,"닮은 제품의 다른 이름","같은 제품 같은데요?","품번 끝자리가 다르네요.","증빙도 이 모델로 확인하죠."],
    "TBA-09":["project",1],
    "TBA-10":["studio",0,"취향과 지갑 사이","두 가지 다 예쁘네요.","어느 쪽을 쓰고 싶으세요?","추가 비용이 있다면요?"],
    "TBA-11":["studio",0,"흰색이 둘이 된 저녁","두 샘플이 똑같은데요?","욕실 조명으로 바꿔 볼까요?","아, 이쪽으로 견적을 받아 볼게요."],
    "TBA-12":["studio",1],
    "TBA-13":["project",2,"돌아오는 트럭도 비용이다","배송비는 넣었죠?","파손으로 한 번 더 오갔어요.","왕복 비용까지 다시 볼게요."],
    "TBA-16":["studio",1,"견적서 아래 남는 돈","계약 금액은 같네요.","한쪽은 배송비가 두 배예요.","남는 금액이 달라지겠군요."]
  };
  function feature(key,index,brief,custom) {
    const [,desk,ink,,stories]=sections[key];
    const [title,,,,,,action]=stories[index];
    const issue=String(Object.keys(sections).indexOf(key)*3+index+1).padStart(2,"0");
    const link=brief?.key==="workbase" ? '<a href="https://work-base.kr/mainpage" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-underline-offset:.2em">work-base.kr/mainpage ↗</a>' : "";
    return `<section data-field-note="${key}" data-edition="${issue}" style="color:#182b29;line-height:1.5;text-align:left;word-break:keep-all;break-inside:avoid;border-top:.18em solid ${ink};margin-top:1.5em;padding-top:.65em">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:1em;font-size:.86em;color:${ink};font-weight:700">
        <span>${escape(brief?.label||desk)}</span><span style="font-family:Georgia,serif;letter-spacing:.1em">FIELD NOTES　№ ${issue}</span>
      </div>
      <strong style="display:block;line-height:1.16;letter-spacing:-.055em;font-size:1.96em;margin:1.05em 0 .4em">${custom?.[2]||title}</strong>
      ${brief ? `<div style="font-weight:650;font-size:1.1em">${escape(brief.title)}</div>
        <div style="font-size:.84em;color:#51605c;margin-top:.28em">${escape(brief.basis)}</div>` : ""}
      <div style="margin:1.85em 0 .55em;display:flex;justify-content:space-between;font-size:.84em;color:#51605c"><span>세 컷 일지 · 가상 사례</span>${link}</div>
      ${strip(key,index,custom?.[3]?custom.slice(3):null)}
      <div style="display:grid;grid-template-columns:max-content 1fr;gap:1em;border-top:1px solid ${ink};padding-top:1em;margin-top:1.3em;line-height:1.6">
        <b style="color:${ink}">오늘 한 가지</b><span>${escape(brief?.action||action)}</span>
      </div>
    </section>`;
  }
  function deskEpisode(brief,date) {
    if(brief.id) return Object.hasOwn(issues,brief.id) ? issues[brief.id] : null;
    if(brief.linked===false && !brief.id) return null;
    if(brief.scene===0) return issues.close;
    if(brief.scene===2 && brief.delegated) return issues.delegate;
    if(Number.isInteger(brief.scene)) return ["finance",brief.scene];
    const n=Date.parse(date)/86400000;
    const week=Math.floor((n+3)/7);
    const friday=(n+4)%7===5;
    // The launch Friday pairs each desk with its opening episode.
    const offset=week-Math.floor((Date.parse("2026-12-18")/86400000+3)/7);
    const index=((offset*2+(friday?0:-1))%3+3)%3;
    if(brief.key==="workbase") return [friday?"office":"storage",(index+2)%3];
    if(brief.key==="tba") return [friday?"studio":"project",(index+2)%3];
    return ["finance",(index+({cash:1,closing:0,handover:2})[brief.key])%3];
  }
  // SVG foreignObject exports cannot fetch an external image. Embed the three
  // visible panels only. The captioned story remains readable even offline.
  async function embedArtwork(container) {
    const panels=[...container.querySelectorAll("svg[data-comic-sheet]")];
    const key=panels[0]?.dataset.comicSheet;
    if (!Object.hasOwn(sections,key)) return;
    const sheet=new Image();
    let timer;
    try {
      sheet.src="./assets/field-notes/"+key+".webp";
      await Promise.race([sheet.decode(),new Promise((_,reject)=>{timer=setTimeout(reject,4500);})]);
      const canvas=document.createElement("canvas");
      canvas.width=494;
      canvas.height=323;
      for(const panel of panels) {
        const {x,y,width,height}=panel.viewBox.baseVal;
        canvas.getContext("2d").drawImage(sheet,x,y,width,height,0,0,494,323);
        const image=panel.querySelector("image");
        image.setAttribute("href",canvas.toDataURL("image/jpeg",.93));
        for(const [attr,value] of Object.entries({x,y,width,height})) image.setAttribute(attr,value);
      }
    } catch {
      panels.forEach(panel=>panel.remove());
    } finally { clearTimeout(timer); }
  }
  function render(model) {
    const brief = model.aiEnabled && model.deskBrief;
    if (brief) {
      const project = brief.key === "tba";
      const office = brief.key === "workbase";
      const key = project ? "studio" : office ? "office" : "finance";
      const ink = sections[key][2];
      const day = new Date(model.dateKey).getUTCDay();
      const episode = (brief.linked || day === 2 || day === 5) && deskEpisode(brief,model.dateKey);
      if (episode) return feature(episode[0],episode[1],brief,episode);
      return `<section data-field-note="${key}" style="color:#1c2928;font-size:1em;line-height:1.5;text-align:left;word-break:keep-all;border-top:3px solid ${ink};margin-top:1em;padding-top:.65em;break-inside:avoid">
        <div style="color:${ink};font-weight:800">${escape(brief.label)}</div>
        <div style="font-size:.92em;color:#465855">${escape(brief.basis)}</div>
        <strong style="display:block;font-size:1.32em;margin:.25em 0">${escape(brief.title)}</strong>
        <div><b>오늘 한 가지　</b>${escape(brief.action)}</div>
        ${office ? '<a href="https://work-base.kr/mainpage" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:.6em 0;color:#244989;font-weight:700;text-decoration:underline">워크베이스 열기 ↗　work-base.kr/mainpage</a>' : ""}
      </section>`;
    }
    const choice = model.aiEnabled && select(model.employee, model.dateKey);
    if (!choice) return "";
    const {key,index,mode}=choice;
    const [,desk,ink,,stories]=sections[key];
    if (mode === "strip") return feature(key,index);
    const [title,,,,question,answer,action,line]=stories[index];
    const label={strip:"세 컷 일지",question:"오늘의 질문",action:"작은 실험",line:"현장의 한마디"}[mode];
    return `<section data-field-note="${key}" style="color:#1c2928;font-size:1em;line-height:1.5;text-align:left;word-break:keep-all;border-top:3px solid ${ink};margin-top:1em;padding-top:.65em;break-inside:avoid">
      <div style="color:${ink};font-weight:800">${desk}　/　${label}　 ·　가상 사례</div>
      <strong style="display:block;font-size:1.32em;margin:.25em 0">${mode==="question"?question:title}</strong>
      <div>${mode==="line"?"“"+line+"”":mode==="question"?answer:action}</div></section>`;
  }
  const notes={sections,select,strip,render,embedArtwork};
  if(typeof module!=="undefined" && module.exports) module.exports=notes;
  else root.FieldNotes=notes;
})(globalThis);
