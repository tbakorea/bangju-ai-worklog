// Reports are a narrower projection than the collaboration and payroll APIs.
// Never trust a role, manager flag, employee list or log supplied by a browser.
const { createHmac } = require("node:crypto");
const base =
  process.env.SUPABASE_URL || "https://zllpfaijahyfppivkxzu.supabase.co";
const ownerEmail = "j3010@ymail.com";
const clean = (v) => (typeof v === "string" ? v.trim() : "");
const array = (a) => (Array.isArray(a) ? a : []);
const dateOK = (d) =>
  typeof d === "string" &&
  /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const today = () => new Date(Date.now() + 32400000).toISOString().slice(0, 10);
const active = (p) =>
  p?.approval_status === "approved" &&
  !(
    p.worklog_status === "resigned" &&
    (!dateOK(p.worklog_excluded_from) || p.worklog_excluded_from <= today())
  );
function unit(p) {
  const org = clean(p.org).replace(/\s+/g, "");
  const at = clean(p.workplace).replace(/\s+/g, "");
  if (
    (at.match(/동천|옥동|피트니스|워크베이스|워크박스|tba/gi) || []).length > 1
  )
    return "";
  if (/^(?:\(주\)|㈜)?방주$/.test(org))
    return at && at !== "기타" ? "방주 · " + at : "방주 · 기타";
  if (/^(?:\(주\)|㈜)?비제이종합건설$/.test(org)) {
    if (at.includes("동천")) return "비제이 · 동천";
    if (at.includes("옥동")) return "비제이 · 옥동";
  }
  if (/^(?:\(주\)|㈜)?(?:비욘드컴퍼니|비욘드피트니스)$/.test(org)) {
    if (/피트니스|fitness/i.test(org + at)) return "비욘드 · 피트니스";
    if (at.includes("워크베이스")) return "비욘드 · 워크베이스";
    if (at.includes("워크박스")) return "비욘드 · 워크박스";
    if (/tba/i.test(at)) return "비욘드 · TBA";
  }
  return "";
}
function suggested(p) {
  const role = clean(p.role).replace(/\s+/g, "");
  if (
    /^(?:대표이사|상무이사|전무이사|이사|관리직|관리자|경영관리|재무(?:팀장|부장|과장|대리|담당|직원)?)$/.test(
      role,
    ) ||
    /^(재무|재무팀|재무부|회계팀|경영관리|경영관리팀|관리부)$/.test(
      clean(p.workplace),
    ) ||
    ["executive_delegate", "operations_admin"].includes(p.access_preset)
  )
    return "all";
  if (
    /^(?:팀장|부장|센터장|현장소장|소장)$/.test(role) ||
    p.access_preset === "site_manager"
  )
    return unit(p) && !unit(p).endsWith("기타") ? "site" : "self";
  return "self";
}
// The profile editor permits proposed placement changes. Bind an owner's
// confirmation to the exact profile, placement and permission preset.
function stamp(p, key) {
  return createHmac("sha256", key)
    .update(
      JSON.stringify([
        "work-report-v1",
        p.id,
        p.name,
        p.org,
        p.workplace,
        p.role,
        p.access_preset,
        p.approved_at,
        suggested(p),
      ]),
    )
    .digest("hex");
}
function scope(p, key) {
  return p.permissions?.reportGrant === stamp(p, key) ? suggested(p) : "self";
}
const text = (value) =>
  clean(value)
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]+/gi, "[이메일]")
    .replace(/(?:\+82[-. ]?|0)\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}\b/g, "[연락처]")
    .replace(/\d{6}[- ]?\d{7}\b/g, "[식별번호]")
    .replace(/[\x00-\x08\x0b-\x1f]/g, " ");
const outcomes = new Set([
  "완료",
  "진행",
  "진행중",
  "지원필요",
  "보류",
  "예정",
  "취소",
  "연기",
  "위임",
  "미완료",
]);
function project(row, fields, isOwner) {
  const day = row.log_date;
  const fallback = row.owner && row.legacy?.[day]?.[row.owner];
  const log = isOwner
    ? row.desk?.[day]
    : row.log || (Number(row.version) >= 2 ? null : fallback);
  if (!log) return null;
  const tasks = array(log.tasks)
    .filter((t) => clean(t?.text) && t.status !== "취소")
    .map((t) => ({
      status:
        t.done || t.status === "완료"
          ? "완료"
          : outcomes.has(t.status)
            ? t.status
            : "예정",
      text: text(t.text),
    }));
  const schedule = array(log.schedule)
    .filter(Boolean)
    .map((e) => ({
      time: /^\d\d?:\d\d$/.test(e.time) ? e.time : "",
      text: Array.isArray(e.items)
        ? e.items
            .map((i) => text(i?.text))
            .filter(Boolean)
            .join(" / ")
        : text(e.text),
    }))
    .filter((e) => e.text);
  const memo = text(log.report);
  const ops = log.fitnessOps || {};
  const values = [
    "ptRegular",
    "ptFree",
    "consultation",
    "customerNew",
    "customerRenewal",
    "inbound",
    "outbound",
  ].map((k) => (/^\d+$/.test(String(ops[k] ?? "")) ? Number(ops[k]) : null));
  if (
    !tasks.length &&
    !schedule.length &&
    !memo &&
    !clean(log.memo) &&
    !clean(log.record) &&
    !clean(ops.shiftNote) &&
    !clean(ops.specialReport) &&
    !Object.values(ops).some((v) => Number(v) > 0)
  )
    return null;
  const out = { id: row.user_id, day, updated: row.updated_at };
  if (fields.includes("counts")) {
    out.total = tasks.length;
    out.done = tasks.filter((t) => t.status === "완료").length;
    out.slots = schedule.length;
    out.holds = tasks.filter((t) =>
      ["지원필요", "보류"].includes(t.status),
    ).length;
  }
  if (fields.includes("tasks")) out.tasks = tasks;
  else if (fields.includes("holds"))
    out.tasks = tasks.filter((t) => ["지원필요", "보류"].includes(t.status));
  if (fields.includes("schedule")) out.schedule = schedule;
  if (fields.includes("report")) out.report = memo;
  if (fields.includes("fitness")) out.fitness = values;
  return out;
}
async function reports(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const error = (code, message) => res.status(code).json({ error: message });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const auth = req.headers.authorization || "";
  if (!/^Bearer \S+$/.test(auth)) return error(401, "다시 로그인해 주세요.");
  if (!key) return error(503, "보고서 연결 설정을 확인해 주세요.");
  const request = async (path, options = {}) => {
    const response = await fetch(base + path, {
      signal: AbortSignal.timeout(12000),
      ...options,
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        ...options.headers,
      },
    });
    if (!response.ok) throw Error("read");
    return response.json();
  };
  try {
    const user = await request("/auth/v1/user", {
      headers: { Authorization: auth },
    }).catch(() => null);
    if (!user?.id) return error(401, "로그인 상태를 확인해 주세요.");
    const owner =
      !!user.email_confirmed_at && user.email?.toLowerCase() === ownerEmail;
    const columns =
      "id,name,role,org,workplace,approval_status,approved_at,access_preset,permissions,worklog_status,worklog_excluded_from";
    const profiles = "/rest/v1/profiles?select=" + columns;
    const [me] = await request(
      profiles + "&id=eq." + encodeURIComponent(user.id),
    );
    if (!active(me))
      return error(403, "승인된 재직 계정만 출력할 수 있습니다.");
    const level = owner ? "all" : scope(me, key);
    const { action, from, to, site, id, fields } = req.body || {};
    const denied = () =>
      error(403, "보고서 범위가 변경되었습니다. 다시 열어 주세요.");
    if (action === "grant") {
      if (!owner || !id || id === user.id) return denied();
      const [p] = await request(profiles + "&id=eq." + encodeURIComponent(id));
      if (
        !active(p) ||
        p.id !== id ||
        req.body.version !== stamp(p, key).slice(0, 16)
      )
        return denied();
      const permissions = { ...p.permissions };
      if (req.body.enable === true && suggested(p) !== "self")
        permissions.reportGrant = stamp(p, key);
      else delete permissions.reportGrant;
      const updated = await request(
        "/rest/v1/profiles?id=eq." +
          encodeURIComponent(p.id) +
          "&select=id&permissions=eq." +
          encodeURIComponent(JSON.stringify(p.permissions || {})),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({ permissions }),
        },
      );
      if (updated[0]?.id !== id) return denied();
      const [saved] = await request(
        profiles + "&id=eq." + encodeURIComponent(id),
      );
      if (
        !active(saved) ||
        scope(saved, key) !== (req.body.enable === true ? suggested(p) : "self")
      )
        return denied();
      return res.json({ ok: true });
    }
    let roster = [me];
    if (level !== "self") {
      roster = await request(
        profiles + "&approval_status=eq.approved&order=id&limit=1000",
      );
      if (roster.length >= 1000)
        return error(413, "명부 범위를 확인해 주세요.");
      roster = roster.filter(
        (p) =>
          active(p) && (level === "all" || (unit(me) && unit(p) === unit(me))),
      );
    }
    const people = roster.map((p) => ({
      id: p.id,
      name: clean(p.name) || "이름 미등록",
      // This display alias must never change the unit() access decision.
      site: unit(p) || (level === "all" && /^(?:\(주\)|㈜)?비욘드컴퍼니\/비욘드피트니스$/.test(clean(p.org).replace(/\s+/g,""))
        && !/동천|옥동|워크베이스|워크박스|tba/i.test(p.workplace || "") ? "비욘드 · 피트니스" : "소속 미확인"),
      ...(owner && p.id !== me.id
        ? {
            role: p.role,
            suggested: suggested(p),
            current: scope(p, key),
            version: stamp(p, key).slice(0, 16),
          }
        : {}),
    }));
    if (action === "options")
      return res.json({
        people,
        level,
        me: me.id,
        owner: Boolean(owner),
        pending: !owner && suggested(me) !== level,
      });
    if (
      action !== "preview" ||
      !dateOK(from) ||
      !dateOK(to) ||
      from > to ||
      Date.parse(to) - Date.parse(from) > 365 * 86400000 ||
      !Array.isArray(fields) ||
      fields.some(
        (k) =>
          ![
            "counts",
            "tasks",
            "holds",
            "schedule",
            "fitness",
            "report",
          ].includes(k),
      )
    )
      return error(400, "기간 또는 항목을 확인해 주세요.");
    if (
      (level === "self" && id !== me.id) ||
      (level === "site" && site !== unit(me)) ||
      (level !== "all" && !id && !site)
    )
      return denied();
    const selected = people.filter(
      (p) => (!id || p.id === id) && (!site || p.site === site),
    );
    if (!selected.length) return denied();
    const rows = [];
    for (let i = 0; i < selected.length; i += 40) {
      const ids = selected
        .slice(i, i + 40)
        .map((p) => p.id)
        .join(",");
      const columns =
        "user_id,log_date,updated_at,profile:state->profile,version:state->>ownerWorklogVersion,log:state->ownerWorklog,owner:state->>ownerEmployeeId,legacy:state->employeeLogs" +
        (owner ? ",desk:state->executiveWorklogs" : "");
      for (let offset = 0; ; offset += 250) {
        const batch = await request(
          "/rest/v1/worklog_states?" +
            new URLSearchParams({
              select: columns,
              user_id: "in.(" + ids + ")",
              log_date: "gte." + from,
              order: "log_date,user_id",
              limit: "250",
              offset: String(offset),
            }) +
            "&log_date=lte." +
            to,
        );
        for (const r of batch) {
          if (
            !selected.some((p) => p.id === r.user_id) ||
            r.log_date < from ||
            r.log_date > to
          )
            continue;
          if (
            level === "site" &&
            r.user_id !== me.id &&
            unit(r.profile || {}) !== unit(me)
          )
            continue;
          const entry = project(r, fields, owner && r.user_id === me.id);
          if (entry) rows.push(entry);
        }
        if (batch.length < 250) break;
      }
    }
    const result = JSON.stringify({
      people: selected.map(({ id, name, site }) => ({ id, name, site })),
      rows,
    });
    if (Buffer.byteLength(result) > 3500000)
      return error(413, "자료가 많습니다. 기간을 줄이거나 항목을 나눠 주세요.");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).send(result);
  } catch {
    return error(
      503,
      "보고서 원본을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
  }
}
const verifiedOwner = user => Boolean(user?.email_confirmed_at && user.email?.toLowerCase() === ownerEmail);
module.exports = { verifiedOwner, reports, unit, suggested, scope, stamp, project };
