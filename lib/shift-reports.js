// Morning plans live in the same date/employee row as the worklog.
// The existing daily submission remains the closing report.
const ShiftReports = (() => {
  const esc = value => escapeHtml(String(value ?? ""));
  const current = () => activeView === "fitness-log" ? getCurrentFitnessLogPage()?.employee : getSelectedEmployee();
  const idOf = employee => getEmployeeWorklogId(employee || {});
  const context = employee => ({ employee, id:idOf(employee), day:getActiveDateKey(), viewer:authState.user?.id });
  const valid = c => c.viewer && c.viewer === authState.user?.id && c.day === getActiveDateKey()
    && c.id && c.id === idOf(current()) && !isExplicitlySignedOut()
    && (isRepresentativeProfile() || canEditEmployeeSlot(c.id));
  const writable = c => valid(c) && canEditCurrentWorklog() && canSubmitWorklogReport(c.id);
  const logFor = c => getEmployeeLogForDate(c.id,c.day);
  const pending = c => writable(c) && getActiveWorklogSaveStatus()!=="saved";
  function clear() {
    document.getElementById("shiftBrief")?.close();
    document.querySelectorAll(".shift-tools").forEach(bar=>bar.remove());
    document.getElementById("reportFileDelivery")?.close();
  }
  const savedPlan = (log,day) => log.shiftPlan?.day === day && Array.isArray(log.shiftPlan.tasks)
    && Array.isArray(log.shiftPlan.slots) && log.shiftPlan.submittedAt ? log.shiftPlan : null;
  function draft(c) {
    const log = logFor(c);
    const tasks = getReportArchiveTasks(log,{employee:c.employee,dateKey:c.day,includeCarryover:false})
      .filter(t=> !t.done && !["완료","취소","위임","연기"].includes(t.status))
      .sort((a,b)=>getPrioritySortValue(a.priority)-getPrioritySortValue(b.priority));
    const slots = getReportArchiveScheduleEntries(log).filter(e=>e.time)
      .map(e=>[String(e.time), getScheduleEntryText(e)]).sort(([a],[b])=>a.localeCompare(b));
    return {day:c.day,clock:log.clockIn || "", tasks:tasks.slice(0,3).map(t=>[String(t.id||""),t.text.trim()]),
      slots:slots.slice(0,4),more:Math.max(0,slots.length-4),support:tasks.filter(t=>t.status==="지원필요").map(t=>t.text.trim()).join(" · ")};
  }
  function comparison(log,plan) {
    if (!plan?.tasks.length) return "";
    const done = plan.tasks.filter(([id,text]) => (log.tasks||[]).some(t =>
      (id ? String(t.id)===id : t.text?.trim()===text) && (t.done || t.status==="완료"))).length;
    return '출근 계획 중 완료 '+done+' / '+plan.tasks.length;
  }
  function site(entries,day) {
    if (!isRepresentativeProfile()) return "";
    let total=0,am=0,pm=0;
    for (const {employeeId,employee} of entries) {
      const log=state.employeeLogs?.[day]?.[employeeId] || {};
      if (["leave","off"].includes(getOverviewWorkStatus(employee,log,day).key)) continue;
      total++;
      if (savedPlan(log,day)) am++;
      if (log.shiftClosedAt || getWorklogReportSubmission(employeeId,day)?.submittedAt) pm++;
    }
    return total ? ' · 출근보고 '+am+'/'+total+' · 퇴근보고 '+pm+'/'+total : "";
  }
  function status(log,day) {
    const plan=savedPlan(log,day);
    return plan ? '출근보고 · '+plan.clock+' · '+plan.tasks.map(t=>t[1]).join(" / ") : "출근보고 미제출";
  }
  function buttons(node,log) {
    // Keep the existing attendance details, including outside breaks.
    if (!node) return;
    const pieces = (formatAttendanceSummary(log)||"").split(", ");
    node.replaceChildren();
    for (const piece of pieces) {
      if (!piece) continue;
      if (node.childNodes.length) node.append(" · ");
      if (!/^\((출근|퇴근|조퇴)\)/.test(piece)) { node.append(piece); continue; }
      const am=piece.startsWith("(출근)");
      const b=document.createElement("button");
      b.type="button"; b.textContent=piece.replace(/[()]/g,"");
      b.setAttribute("aria-label",piece+" "+(am?"출근보고":"퇴근보고")+" 열기");
      b.onclick=()=>afterTime(am?"출근":"퇴근");
      node.append(b);
    }
    if (!node.childNodes.length) node.textContent="출결 미기록";
  }
  function detail() {
    if (activeView==="fitness-log") openFitnessReportSheet(); else openWorklogReportSheet();
  }
  function afterTime(action) {
    if (!["출근","퇴근","조퇴"].includes(action) || !canEditCurrentWorklog()) return;
    const c=context(current());
    if (!writable(c)) return;
    closeAttendancePopover();
    if (action==="출근") morning(c); else detail();
    return true;
  }
  function file(c,p) {
    const canvas=document.createElement("canvas");
    canvas.width=900;
    const ctx=canvas.getContext("2d");
    const rows=[
      ["출근보고",getEmployeeAdminLabel(c.employee)],
      [c.day,"출근 "+(p.clock || "미기록")],
      ["우선업무",p.tasks.map(([,text],i)=>(i+1)+". "+text).join("\n") || "계획 미입력"],
      ["주요 일정",p.slots.map(([time,text])=>time+"   "+text).join("\n") || "일정 미입력"],
      ["지원 요청",p.support || "등록된 요청 없음"]
    ];
    if(p.more) rows[3][1]+="\n외 "+p.more+"개 일정";
    const lines=[];
    ctx.font="500 32px sans-serif";
    for(const [label,body] of rows) {
      lines.push([label,true]);
      for(const part of body.split("\n")) {
        let line="";
        for(const char of part) {
          if(ctx.measureText(line+char).width>780) {lines.push([line]);line="";}
          line+=char;
        }
        lines.push([line]);
        if(lines.length>140) throw Error("공유 이미지 분량 초과");
      }
    }
    canvas.height=120+lines.length*54;
    ctx.fillStyle="#f8faf7";ctx.fillRect(0,0,900,canvas.height);
    ctx.fillStyle="#116553";ctx.fillRect(0,0,900,16);
    lines.forEach(([text,label],i)=>{
      ctx.fillStyle=label?"#126556":"#192d27";
      ctx.font=label?"700 27px sans-serif":"500 32px sans-serif";
      ctx.fillText(text,60,90+i*54);
    });
    return canvas;
  }
  async function send(c,button,plan) {
    if (!writable(c) || button.disabled || authState.applyingRemote) return;
    const log=logFor(c);
    if (!supabaseClient || navigator.onLine===false) {button.textContent="연결 후 제출";return;}
    if (plan) {
      if (savedPlan(log,c.day) || JSON.stringify(draft(c))!==JSON.stringify(plan)) {
        button.textContent="계획 변경 · 다시 열기";button.disabled=true;return;
      }
      log.shiftPlan={...plan,submittedAt:new Date().toISOString()};
      saveState({fastSave:true});
    } else {
      if (!log.clockOut || log.shiftClosedAt || getWorklogReportSubmission(c.id,c.day)?.submittedAt) return;
      submitWorklogReport(c.id,c.day);
      if(!log.shiftClosedAt) return;
    }
    button.disabled=true;button.textContent="저장 중…";
    // Use the same save queue as the time record, without a second delayed write.
    clearTimeout(authState.saveTimers?.get(c.day));
    authState.saveTimers?.delete(c.day);
    let ok=false;
    try { ok=await saveRemoteSnapshot(c.day); } catch { /* existing outbox retries */ }
    if (!valid(c)) return;
    const conflict=readRemoteSaveOutbox()[getRemoteOutboxEntryKey(c.day)]?.conflict;
    button.textContent=ok?"제출 완료":conflict?"원본 변경 · 다시 열기":"서버 확인 대기";
    if(ok && plan && button.closest("dialog")?.open) morning(c,button.dataset.returnDetail==="true");
  }
  function morning(c,overDetail=false) {
    if(!valid(c)) return;
    document.getElementById("shiftBrief")?.close();
    const log=logFor(c),saved=savedPlan(log,c.day),own=writable(c);
    const p=saved || draft(c);
    const box=document.createElement("dialog");
    box.id="shiftBrief";box.setAttribute("aria-labelledby","shiftTitle");
    const ready=p.clock && (p.tasks.length || p.slots.length);
    box.innerHTML=`
      <header><div><small>${esc(c.day)} · ${esc(getEmployeeAdminLabel(c.employee))}</small>
      <h2 id="shiftTitle">출근보고</h2></div><button type="button" aria-label="닫기">×</button></header>
      <article>
      <div class="shift-time"><span>출근 시각</span><strong>${esc(p.clock||"미기록")}</strong></div>
      <p>${saved?(pending(c)?"출근보고 · 서버 확인 대기":"출근 시 제출한 계획 · "+esc(formatFitnessCenterConfirmationTime(saved.submittedAt))):"제출 전 미리보기 · 현재 일지 기준"}</p>
      <h3>오늘의 우선업무</h3>
      ${p.tasks.map(([,text],i)=>`<div><b>0${i+1}</b>${esc(text)}</div>`).join("")||"<p>등록된 우선업무가 없습니다.</p>"}
      <h3>주요 일정</h3>
      ${p.slots.map(([time,text])=>`<div><b>${esc(time)}</b>${esc(text)}</div>`).join("")||"<p>등록된 일정이 없습니다.</p>"}
      ${p.more?`<p>외 ${esc(p.more)}개 일정은 일지에서 확인하세요.</p>`:""}
      <h3>지원 요청</h3><p>${esc(p.support||"등록된 요청 없음")}</p>
      ${own&&!saved&&!ready?"<p>출근 시각과 우선업무 또는 일정을 기록한 뒤 제출하세요.</p>":""}
      <p role="status"></p></article>
      <footer><button type="button" data-detail>퇴근보고</button>
      <button type="button" data-share>저장·공유</button>
      ${own&&!saved?`<button type="button" data-send data-return-detail="${overDetail}" ${ready?"":"disabled"}>출근보고 제출</button>`:""}</footer>`;
    document.body.append(box);
    box.onclose=()=>box.remove();
    box.querySelector("header button").onclick=()=>box.close();
    box.querySelector("[data-detail]").onclick=()=>{box.close();if(!overDetail && valid(c)) detail();};
    box.querySelector("[data-send]")?.addEventListener("click",e=>send(c,e.currentTarget,p));
    box.querySelector("[data-share]").onclick=async()=>{
      try {
        if(!valid(c)) return;
        const blob=await canvasToBlob(file(c,p),"image/jpeg",0.94);
        if(valid(c)&&box.open) openReportFileDelivery([{blob,filename:c.day+"-출근보고.jpg"}],"출근보고 저장·공유");
      } catch {box.querySelector('[role="status"]').textContent="이미지를 만들지 못했습니다. 내용을 확인해 주세요.";}
    };
    box.showModal();
  }
  function decorate(sheet,employee,center=false) {
    sheet.querySelector(".shift-tools")?.remove();
    const c=context(employee);
    const heading=sheet.querySelector("header strong");
    if (heading) {
      heading.dataset.original ||= heading.textContent;
      heading.textContent=(!center && valid(c)) ? "퇴근보고" : heading.dataset.original;
    }
    if(center || !valid(c)) return;
    const log=logFor(c),plan=savedPlan(log,c.day);
    const closed=log.shiftClosedAt || getWorklogReportSubmission(c.id,c.day)?.submittedAt;
    const bar=document.createElement("div");bar.className="shift-tools";
    bar.innerHTML=`<button type="button">출근보고${plan?" ✓":""}</button>
      ${writable(c)&&!closed?`<button type="button" data-close-shift ${log.clockOut?"":"disabled"}>${log.clockOut?"퇴근보고 제출":"퇴근 기록 전"}</button>`:`<b>퇴근보고${closed?(pending(c)?" 확인 대기":" 제출됨"):""}</b>`}
      ${plan?.tasks.length?`<small>${esc(comparison(log,plan))}</small>`:""}`;
    bar.querySelector("button").onclick=()=>morning(c,true);
    bar.querySelector("[data-close-shift]")?.addEventListener("click",e=>send(c,e.currentTarget));
    sheet.querySelector("header > div").append(bar);
  }
  return {clear,buttons,afterTime,decorate,site,status};
})();
