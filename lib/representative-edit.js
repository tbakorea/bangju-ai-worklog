(() => {
  function parse(input) {
    return input.trim().split(/\r?\n/).map(line => {
      const match = line.trim().match(/^(\S+)\s+(?:\[([^\]]+)\]\s*)?(.+)$/);
      if (!match) throw Error("한 줄에 항목과 내용을 함께 입력해주세요.");
      return {field:match[1],type:match[2] || "업무",value:match[3]};
    });
  }
  window.openRepresentativeEdit = async (employee, view, id, date) => {
    const target = employee.sourceProfileId, viewer = authState.user?.id;
    const valid = () => viewer && target && viewer === authState.user?.id && isRepresentativeProfile()
      && activeView === view && getActiveDateKey() === date && getCurrentWorklogEmployeeId(view) === id
      && findEmployeeRecordById(id)?.sourceProfileId === target;
    if (!valid() || document.getElementById("repEdit")) return;
    const box = document.createElement("dialog");
    box.id = "repEdit";
    box.setAttribute("aria-labelledby","repTitle");
    box.innerHTML = `<header><h2 id="repTitle">대표 정정</h2><button aria-label="닫기">×</button></header>
      <p data-title></p><p role="status">원본 확인 중…</p>
      <form hidden><details open><summary>현재 원본과 대표 정정 이력</summary><pre></pre></details>
      <label>정정 근거<select name="reason" required><option value="">선택하세요</option><option>수기 원본 대조</option><option>직원 확인</option><option>기록 오류 정정</option></select></label>
      <label>바꿀 항목만 한 줄씩 입력<textarea name="patch" rows="6" maxlength="6000" required placeholder="09:00 현장 점검&#10;업무1 견적 검토&#10;보고 점검 자료 전달"></textarea></label>
      <small></small><p>같은 시각·번호·항목은 교체됩니다. 출퇴근 인증과 승인 내역은 변경되지 않습니다.</p>
      <button type="submit">변경 내용 확인</button></form>`;
    const form=box.querySelector("form"), status=box.querySelector('[role="status"]');
    const patch=form.elements.patch, submit=form.querySelector("button");
    box.querySelector("header button").onclick=()=>box.close();
    document.body.append(box);
    box.showModal();
    const guard=setInterval(()=>{ if (!valid()) box.close(); },300);
    box.onclose=()=>{ clearInterval(guard); box.remove(); };
    const title=box.querySelector("[data-title]");
    title.textContent=employee.name+" · "+date;
    async function call(action, extra={}) {
      const {data,error}=await supabaseClient.auth.getSession();
      if (error || !valid() || !box.open || data.session?.user?.id!==viewer) throw Error("로그인을 다시 확인해주세요.");
      const response=await fetch("/api/operations-insight?worklog=correct",{
        method:"POST", cache:"no-store", headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},
        body:JSON.stringify({action,viewer,target,date,...extra}),signal:AbortSignal.timeout(20000)
      });
      if (!response.ok) throw Error(({401:"로그인을 다시 확인해주세요.",403:"대표 계정과 대상 직원의 재직 상태를 확인해주세요.",
        409:"원본이 변경됐거나 여러 건입니다. 닫고 다시 확인해주세요.",422:"변경이 없거나 연동·복수 일정입니다. 원본을 확인해주세요.",
        400:"항목명, 시각, 중복과 내용을 확인해주세요."})[response.status] || "서버 연결을 확인해주세요. 재시도 전 원본을 확인하세요.");
      return response.json();
    }
    try {
      const data=await call("read");
      if (!valid() || !box.open || data.name!==employee.name) throw Error("직원을 다시 선택해주세요.");
      const rows=[...data.tasks.map((t,i)=>t && "업무"+(i+1)+" "+t).filter(Boolean),
        ...data.schedule.map(s=>s.join(" ")), data.report && "보고 "+data.report,
        ...Object.entries(data.counts).filter(([,v])=>v!=="").map(([k,v])=>k+" "+v),
        ...data.history.map(h=>"대표 · "+new Date(h.at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" · "+h.reason+" · "+h.fields.join(", "))];
      box.querySelector("pre").textContent=rows.filter(Boolean).join("\n") || "입력된 업무가 없습니다.";
      box.querySelector("small").textContent="업무1~14 · 보고 · 시각과 내용"+(data.fitness?" · 예시 18:00 [유료PT] 회원 수업\n집계 가능 항목  "+Object.keys(data.counts).join(" · "):"");
      form.hidden=false;
      status.textContent="";
      let preview="";
      form.oninput=()=>{preview="";submit.textContent="변경 내용 확인";status.textContent="";};
      form.onsubmit=async event=>{
        event.preventDefault();
        if (!valid() || submit.disabled) return;
        try {
          const changes=parse(patch.value), reason=form.elements.reason.value;
          const key=JSON.stringify([changes,reason]);
          if (preview!==key) {
            preview=key;
            status.textContent=title.textContent+" · "+reason+" · "+changes.length+"개 항목\n"+patch.value;
            submit.textContent="원본에 정정 저장";
            box.scrollTop=0;
            return;
          }
          submit.disabled=patch.disabled=form.elements.reason.disabled=true;
          status.textContent="저장 중…";
          const result=await call("save",{version:data.version,changes,reason});
          if (!valid()) return;
          form.hidden=true;
          status.textContent=result.fields.length+"개 항목 저장 완료 · 대표 정정 이력 기록";
          authState.visibleWorklogFingerprints?.delete(date);
          await loadVisibleStaffWorklogsForDate(date);
          if (valid()) { normalizeState(); renderEntries(); }
        } catch(e) {
          submit.disabled=patch.disabled=form.elements.reason.disabled=false;
          status.textContent=form.hidden ? "저장 완료 · 다시 열어 확인해주세요." : e.message;
          box.scrollTop=0;
        }
      };
    } catch(e) { status.textContent=e.message; }
  };
})();
