const { hkdfSync, createHmac, timingSafeEqual, randomBytes, createHash } = require("node:crypto");
const accounts = new Set(["2727f16004f30907ad971412e307d81bf6db6ed513904e295142201193a06759", "e975d552e895bf2554244913fa118a5feca3b1450e7c73981e53f69bc2dcad01"]);
const endpoint = "https://work-base.kr/api/worklog-summary";
// The verifier stays on the Worklog server. Workbase never gets a signing key.
const recent = new Map();
const lifetime = 12000;
function signingKey() {
  if (process.env.WORKBASE_BRIDGE_SECRET) return process.env.WORKBASE_BRIDGE_SECRET;
  const source = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return source ? Buffer.from(hkdfSync("sha256",source,"bangju-worklog",endpoint+"/proof/v1",32)) : null;
}
function acceptOnce(proof,secret,now) {
  if (!verify(proof,secret,now) || recent.has(proof)) return false;
  for (const [key,until] of recent) if (until<=now) recent.delete(key);
  recent.set(proof,now+lifetime);
  return true;
}
function sign(id, secret) {
  return createHmac("sha256", secret).update(endpoint+"\n"+id).digest("hex");
}
function verify(proof, secret, now) {
  if (!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(proof)) return false;
  const [stamp, nonce, mac] = proof.split(".");
  return now >= Number(stamp) && now - Number(stamp) < lifetime &&
    timingSafeEqual(Buffer.from(mac), Buffer.from(sign(stamp+"."+nonce, secret)));
}
function project(data) {
  if (!/^\d\d:\d\d$/.test(data.time) || data.date !== new Date(Date.now()+32400000).toISOString().slice(0,10)) throw Error("date");
  const result = {date:data.date, time:data.time};
  for (const field of ["total","occupied","conflicts","expired","unmatched","renew"]) {
    if (!Number.isSafeInteger(data[field]) || data[field]<0) throw Error("count");
    result[field] = data[field];
  }
  if (!result.total || result.occupied>result.total) throw Error("inventory");
  return result;
}
async function bridge(req,res,user,url,apikey) {
  const secret = signingKey();
  if (!secret) return res.status(503).end();
  if (req.query.bridge==="verify")
    return res.status(acceptOnce(String(req.headers["x-worklog-proof"]||""),secret,Date.now()) ? 204 : 403).end();
  const email = String(user?.email||"").trim().toLowerCase();
  if (!user?.email_confirmed_at || !accounts.has(createHash("sha256").update(email).digest("hex")))
    return res.status(403).end();
  try {
    const profile = await fetch(url+"/rest/v1/profiles?select=approval_status&id=eq."+encodeURIComponent(user.id),{
      headers:{apikey, Authorization:req.headers.authorization},signal:AbortSignal.timeout(3500),redirect:"error"
    });
    if (!profile.ok || (await profile.json())[0]?.approval_status!=="approved") return res.status(403).end();
    const id = Date.now()+"."+randomBytes(16).toString("hex");
    const upstream = await fetch(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{"x-worklog-proof":id+"."+sign(id,secret)}});
    if (!upstream.ok) throw Error("upstream");
    return res.status(200).json(project(await upstream.json()));
  } catch { return res.status(503).end(); }
}
module.exports = {bridge,verify,sign,project};
