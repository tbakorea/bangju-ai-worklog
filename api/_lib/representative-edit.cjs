// Correction endpoint accepts only individual worklog fields. No caller-supplied
// profile, account mapping, attendance, approvals, assignment status or snapshot.
const { createHmac } = require("node:crypto");
const { verifiedOwner } = require("./work-reports.cjs");
const counts = { 유료PT:"ptRegular", 무료PT:"ptFree", 기타계약:"contractOther", 신규:"customerNew",
  재등록:"customerRenewal", 일일권:"dayPass", 상담:"consultation", 인바운드:"inbound", 아웃바운드:"outbound", SNS:"snsPromotion" };
const types = ["업무","시설/청결","SNS 홍보","오픈/마감","유료PT","무료PT","회원관리","고객/상담","행정/정산","휴게"];
const dateOK = d => typeof d === "string" && /^20\d\d-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d))
  && new Date(d).toISOString().slice(0,10) === d && d <= new Date(Date.now()+32400000).toISOString().slice(0,10);
const clean = s => typeof s === "string" && s.trim() && s.length <= 400 && !/[<>\x00-\x1f]/.test(s);
function check(ok, code=400) { if (!ok) throw Object.assign(new Error("invalid"),{code}); }
function edit(log, changes, fitness) {
  check(Array.isArray(changes) && changes.length && changes.length <= 48);
  const fields = new Set(), changed = [];
  for (const {field, value, type} of changes) {
    check(clean(field) && clean(value) && !fields.has(field));
    fields.add(field);
    const text = value.trim();
    if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(field)) {
      check(types.includes(type) && (fitness || type === "업무"));
      log.schedule ||= [];
      const matches = log.schedule.filter(row=>row?.time===field);
      const row = matches[0] || { time:field, status:"예정" };
      check(matches.length <= 1 && !row.source && (!row.items || (row.items.length <= 1 && !row.items[0]?.source && !row.items[0]?.sourceId)),422);
      const old = row.items?.[0];
      if ((old?.text || row.text) === text && old?.type === type) continue;
      row.items = [{...old, type, text}];
      row.text = text;
      if (!matches.length) log.schedule.push(row);
      log.schedule.sort((a,b)=>a.time.localeCompare(b.time));
    } else if (/^업무(?:[1-9]|1[0-4])$/.test(field)) {
      const index = Number(field.slice(2))-1;
      log.tasks ||= [];
      while(log.tasks.length <= index) log.tasks.push({text:"",priority:"?",done:false,status:"예정"});
      const task = log.tasks[index];
      check(task && !task.source && !task.sourceId && !task.assignmentId,422);
      if (task.text === text) continue;
      task.text = text;
    } else if (field === "보고") {
      if (log.report === text) continue;
      log.report = text;
    } else {
      check(fitness && Object.hasOwn(counts,field) && /^(0|[1-9]\d{0,2})$/.test(text));
      const key = counts[field];
      log.fitnessOps ||= {};
      log.fitnessOpsManual ||= {};
      if (log.fitnessOpsManual[key] && String(log.fitnessOps[key]) === text) continue;
      log.fitnessOps[key] = text;
      log.fitnessOpsManual[key] = true;
    }
    changed.push(field);
  }
  check(changed.length,422);
  return changed;
}
module.exports = async function representativeEdit(req,res,base) {
  res.setHeader("Cache-Control","private, no-store");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const send = (code,body={}) => res.status(code).json(body);
  try {
    const auth = req.headers.authorization || "";
    check(/^Bearer \S+$/.test(auth),401);
    check(key,503);
    const {action,viewer,target,date,version,changes,reason} = req.body || {};
    check(["read","save"].includes(action) && dateOK(date) && typeof target==="string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(target));
    const request = async (path,method="GET",body) => {
      const response = await fetch(base+path,{method,cache:"no-store",signal:AbortSignal.timeout(12000),
        headers:{apikey:key,Authorization:path.startsWith("/auth/")?auth:"Bearer "+key,
          "Content-Type":"application/json",Prefer:"return=representation"},
        body:body?JSON.stringify(body):undefined});
      check(response.ok,response.status===409?409:response.status===401?401:503);
      return response.json();
    };
    const user = await request("/auth/v1/user");
    check(user?.id && user.id===viewer && verifiedOwner(user) && target!==viewer,403);
    const profiles = await request("/rest/v1/profiles?select=id,name,org,workplace,role,approval_status,worklog_status&id=in.("+viewer+","+target+")");
    const employee = profiles.find(p=>p.id===target);
    check(profiles.length===2 && profiles.some(p=>p.id===viewer) && employee && employee.org &&
      profiles.every(p=>p.approval_status==="approved" && p.worklog_status==="active") && !/^(대표|owner|ceo)$/i.test(employee.role),403);
    const fitness = /피트니스|fitness/i.test(employee.org+" "+employee.workplace);
    const path = "/rest/v1/worklog_states";
    const filter = "?user_id=eq."+target+"&log_date=eq."+date;
    const rows = await request(path+filter+"&select=id,state,organization,updated_at&limit=2");
    check(rows.length<=1,409);
    const row=rows[0], state=row?.state || {};
    check(!row || (row.organization===employee.org && (!state.profile?.authUserId || state.profile.authUserId===target)),409);
    const logs=state.employeeLogs?.[date] || {};
    const owner=state.ownerEmployeeId || Object.keys(logs)[0] || "profile-user";
    check(typeof owner==="string" && /^[\w-]{1,100}$/.test(owner) && !Object.hasOwn(Object.prototype,owner)
      && Object.keys(logs).every(k=>k===owner),409);
    const log=state.ownerWorklog || logs[owner] || {employeeId:owner,schedule:[],tasks:[],scheduleUnit:"60"};
    check(!state.ownerWorklog || !logs[owner] || JSON.stringify(state.ownerWorklog)===JSON.stringify(logs[owner]),409);
    const sign = obj=>createHmac("sha256",key).update(JSON.stringify([target,date,obj])).digest("hex");
    const stamp=sign([employee.name,employee.org,row?.id,row?.updated_at,row?.state]);
    const history=Array.isArray(log.representativeEdits)?log.representativeEdits:[];
    const validHistory=history.filter(e=>e && e.signature===sign([e.at,e.reason,e.fields]));
    if(action==="read") return send(200,{name:employee.name,version:stamp,fitness,history:validHistory.slice(-20),
      tasks:(log.tasks||[]).slice(0,14).map(t=>t?.text || ""), report:log.report || "",
      schedule:(log.schedule||[]).filter(t=>t?.text || t?.items?.some(i=>i?.text)).map(t=>[t.time,t.items?.map(i=>i?.text).join(" / ")||t.text]),
      counts:fitness?Object.fromEntries(Object.entries(counts).map(([label,k])=>[label,log.fitnessOps?.[k]??""])):{}});
    check(version===stamp,409);
    check(["수기 원본 대조","직원 확인","기록 오류 정정"].includes(reason));
    const fields=edit(log,changes,fitness);
    const at=new Date().toISOString();
    log.updatedAt=at;
    log.representativeEdits=[...validHistory,{at,reason,fields,signature:sign([at,reason,fields])}];
    log.representativeRevision=log.representativeEdits.at(-1).signature;
    state.ownerEmployeeId=owner;
    state.ownerWorklogVersion=2;
    state.ownerWorklog=log;
    state.employeeLogs={...state.employeeLogs,[date]:{[owner]:log}};
    if(!row) state.profile={authUserId:target,name:employee.name,org:employee.org,role:employee.role,workplace:employee.workplace};
    const result=row
      ? await request(path+filter+"&id=eq."+row.id+"&updated_at=eq."+encodeURIComponent(row.updated_at)+"&select=id","PATCH",{state,updated_at:at})
      : await request(path+"?select=id","POST",{user_id:target,organization:employee.org,log_date:date,state,updated_at:at});
    check(result?.length===1 && result[0].id,409);
    return send(200,{at,fields});
  } catch(e) { return send([400,401,403,409,422].includes(e.code)?e.code:503); }
};
