const { unit, verifiedOwner } = require("./work-reports.cjs");
const types = new Set([
  "annual",
  "monthly",
  "morning-half",
  "afternoon-half",
  "early",
  "hourly",
  "substitute",
]);
const validTime = (t) =>
  typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const validDate = (d) =>
  typeof d === "string" &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;

// Only the server creates proxy requests. Never return another person's leave rows.
module.exports = async function quickLeave(req, res, user, url) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (status) => res.status(status).json({ ok: false });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return fail(503);
  const { viewer, action, target, date, type, start, end } = req.body || {};
  if (!user?.id || user.id !== viewer) return fail(403);
  const headers = {
    apikey: key,
    Authorization: "Bearer " + key,
    "Content-Type": "application/json",
  };
  async function read(path) {
    const r = await fetch(url + "/rest/v1/" + path, {
      headers,
      cache: "no-store",
    });
    if (!r.ok) throw Error("lookup failed");
    const rows = await r.json();
    if (!Array.isArray(rows)) throw Error("invalid response");
    return rows;
  }
  try {
    const fields = "id,name,org,workplace";
    const active =
      "profiles?approval_status=eq.approved&worklog_status=eq.active&select=" +
      fields;
    const [actor] = await read(
      active + ",permissions&id=eq." + encodeURIComponent(user.id),
    );
    if (!actor || actor.id !== viewer) return fail(403);
    const all = verifiedOwner(user) || actor.permissions?.laborAll === true;
    const site = unit(actor);
    const peers =
      all || (site && !site.endsWith("기타") && actor.workplace?.trim())
        ? (await read(active + "&order=name.asc")).filter(
            (p) =>
              p.id !== viewer &&
              (all ||
                (unit(p) === site &&
                  p.workplace?.trim() === actor.workplace.trim())),
          )
        : [];
    const people = [actor, ...peers];
    if (action === "options")
      return res
        .status(200)
        .json({
          ok: true,
          people: people.map((p) => ({
            id: p.id,
            name: p.name,
            site: unit(p),
          })),
        });
    const member = people.find((p) => p.id === target);
    if (!member) return fail(403);
    if (action !== "submit" || !validDate(date) || !types.has(type))
      return fail(400);
    const timed = type === "early" || type === "hourly";
    if (
      (timed && !validTime(start)) ||
      (type === "hourly" && (!validTime(end) || end <= start))
    )
      return fail(400);
    const previous = await read(
      "labor_leave_requests?select=id,status&or=(user_id.eq." +
        encodeURIComponent(target) +
        ",employee_id.eq." +
        encodeURIComponent(target) +
        ")" +
        "&start_date=lte." +
        date +
        "&end_date=gte." +
        date,
    );
    if (previous.some((p) => p.status !== "rejected")) return fail(409);
    // Stable PK serializes same-day quick submissions. Rejection permits a fresh request.
    const id = "quick-" + target + "-" + date + "-" + previous.length;
    const row = {
      id,
      user_id: target,
      employee_id: target,
      employee_name: member.name,
      leave_type: type,
      start_date: date,
      end_date: date,
      start_time: timed ? start : null,
      end_time: type === "hourly" ? end : null,
      reason: target === viewer ? "본인 신청" : "대리 접수 · " + actor.name,
      status: "pending",
    };
    const result = await fetch(url + "/rest/v1/labor_leave_requests", {
      headers,
      method: "POST",
      body: JSON.stringify(row),
    });
    if (!result.ok) return fail(result.status === 409 ? 409 : 503);
    return res.status(201).json({ ok: true, status: "pending" });
  } catch {
    return fail(503);
  }
};
