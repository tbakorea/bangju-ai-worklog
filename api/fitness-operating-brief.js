const BASE=process.env.SUPABASE_URL||'https://zllpfaijahyfppivkxzu.supabase.co';
const number=value=>value===null||value===undefined||String(value).trim()===''?null:Number.isInteger(Number(value))&&Number(value)>=0?Number(value):null;
function project(row,date,sourceDate){
 const valid=row?.snapshot_date===sourceDate&&['complete','partial'].includes(row.quality);
 const attendance=row?.domains?.attendance||{},schedule=row?.domains?.schedule||{};
 const visits=valid&&attendance.ok===true&&attendance.authenticated===true&&attendance.rangeVerified===true&&attendance.period==='daily'?number(row.metrics?.visits):null;
 let bookings=valid?number(row.metrics?.ptBookings):null;
 if(bookings===0&&schedule.source==='dagym_pt_schedule_events'&&schedule.rows===0&&schedule.bookingMetricVerified!==true&&schedule.emptyVerified!==true)bookings=null;
 return {date,sourceDate,status:valid?row.quality:'missing',counts:{visits,ptBookings:bookings}};
}
function centerSlots(rows, date) {
  const slots = new Map();
  for (const row of rows) {
    if (!['scheduled','completed','no-show'].includes(row.status)) continue;
    const ms = Date.parse(row.worklog_scheduled_at || row.scheduled_at);
    if (!Number.isFinite(ms)) continue;
    const local = new Date(ms + 32400000).toISOString();
    if (local.slice(0,10) !== date) continue;
    const time = local.slice(11,16);
    const slot = slots.get(time) || {time, total:0, free:0, completed:0, missed:0};
    slot.total++;
    if ((row.worklog_session_type || row.session_type) === 'free') slot.free++;
    if (row.status === 'completed') slot.completed++;
    if (row.status === 'no-show') slot.missed++;
    slots.set(time,slot);
  }
  return [...slots.values()].sort((a,b)=>a.time.localeCompare(b.time));
}

async function readSchedule(read,date) {
  const start = Date.parse(date+'T00:00:00+09:00');
  const from = encodeURIComponent(new Date(start).toISOString());
  const to = encodeURIComponent(new Date(start+86400000).toISOString());
  const range = field => 'and('+field+'.gte.'+from+','+field+'.lt.'+to+')';
  const path = '/rest/v1/dagym_pt_schedule_events?center_key=eq.beyond-fitness&active=eq.true&select=scheduled_at,worklog_scheduled_at,session_type,worklog_session_type,status,source_updated_at&or=('+range('scheduled_at')+','+range('worklog_scheduled_at')+')&limit=1000';
  const rows = await read(path);
  if (!rows.length || rows.length >= 1000) return null;
  const stamp = Math.max(...rows.map(row=>Date.parse(row.source_updated_at)||0));
  return {slots:centerSlots(rows,date), asOf:stamp ? new Date(stamp+32400000).toISOString().slice(0,16).replace('T',' ') : null};
}

function visitTrend(rows, date) {
  const days = Array.from({length:14}, (_,i)=>new Date(Date.parse(date)-(i+1)*86400000).toISOString().slice(0,10));
  const values = days.map(day=>project(rows.find(r=>r.snapshot_date===day),date,day).counts.visits);
  const sum = week=>week.includes(null) ? null : week.reduce((a,b)=>a+b,0);
  return {recent:sum(values.slice(0,7)), prior:sum(values.slice(7)), days:values.filter(v=>v!==null).length};
}
async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');if(req.method!=='GET')return res.status(405).json({error:'method'});
 const authorization=String(req.headers.authorization||'');if(!/^Bearer \S+$/.test(authorization))return res.status(401).json({error:'로그인이 필요합니다.'});
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)return res.status(503).json({error:'운영 요약을 확인할 수 없습니다.'});
 const read=async(path,auth=`Bearer ${key}`)=>{const r=await fetch(BASE+path,{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('source');return r.json();};
 try{
  let user;try{user=await read('/auth/v1/user',authorization);}catch{return res.status(401).json({error:'로그인을 확인해주세요.'});}
  const[p]=await read(`/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=approval_status,org,workplace,role,access_preset`);
  if(p?.approval_status!=='approved'||(!/피트니스|fitness/i.test(`${p.org||''} ${p.workplace||''}`)&&!/대표|ceo|owner/i.test(p.role||'')&&p.access_preset!=='owner'))return res.status(403).json({error:'운영 요약 조회 권한이 없습니다.'});
  const date=String(req.query?.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return res.status(400).json({error:'날짜를 확인해주세요.'});
  const prior=new Date(date+'T00:00:00Z');prior.setUTCDate(prior.getUTCDate()-1);const sourceDate=prior.toISOString().slice(0,10);
  const start=new Date(Date.parse(date)-14*86400000).toISOString().slice(0,10);
  const [snapshot,schedule,history]=await Promise.all([
    read(`/rest/v1/dagym_daily_snapshots?center_key=eq.beyond-fitness&snapshot_date=eq.${sourceDate}&select=snapshot_date,metrics,domains,quality&limit=1`).catch(()=>[]),
    readSchedule(read,date).catch(()=>null),
    read(`/rest/v1/dagym_daily_snapshots?center_key=eq.beyond-fitness&snapshot_date=gte.${start}&snapshot_date=lt.${date}&select=snapshot_date,quality,visits:metrics->visits,attendance:domains->attendance&limit=14`).catch(()=>[]),
  ]);
  const trend=visitTrend(history.map(r=>({...r,metrics:{visits:r.visits},domains:{attendance:r.attendance}})),date);
  return res.status(200).json({...project(snapshot[0],date,sourceDate),schedule,trend});
 }catch{return res.status(503).json({error:'전일 운영 요약을 확인하지 못했습니다. 본인 기록 피드백은 계속 사용할 수 있습니다.'});}
}
module.exports=handler;module.exports.project=project;

module.exports.centerSlots=centerSlots;module.exports.visitTrend=visitTrend;
