(function (root) {
  const key = (text) =>
    String(text || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\s+/g, "");
  const kinds = ["업무", "일정", "성과", "인수인계", "내일"];
  function parse(text) {
    return text
      .split(/[\n;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((line) => {
        const marker = line.match(
          /^\[?(업무|일정|성과|인수인계|내일|완료)\]?\s*[:：]?\s+/,
        );
        const body = marker ? line.slice(marker[0].length).trim() : line;
        const t = body.match(/^([01]?\d|2[0-3]):([0-5]\d)\s+(.+)$/);
        let kind =
          marker?.[1] ||
          (/완료$|했습니다$|했어요$/.test(body) ? "성과" : t ? "일정" : "업무");
        if (kind === "완료") kind = "성과";
        return {
          kind,
          time: kind === "일정" && t ? t[1].padStart(2, "0") + ":" + t[2] : "",
          text: kind === "일정" && t ? t[3] : body || line,
        };
      });
  }
  function plan(rows, tasks, slots, report) {
    const seen = new Set(tasks.map(key));
    const times = new Set(slots);
    const notes = new Set(
      String(report || "")
        .split("\n")
        .map(key),
    );
    const accepted = [],
      errors = [];
    rows.forEach(({ text, kind, time, priority }, index) => {
      const reject = (msg) => errors.push(index + 1 + "번 · " + msg);
      text = String(text || "").trim();
      if (!text || text.length > 240 || !kinds.includes(kind))
        return reject("내용을 1~240자로 확인하세요.");
      if (kind === "업무") {
        if (!["A", "B", "C"].includes(priority))
          return reject("중요도를 선택하세요.");
        if (seen.has(key(text)))
          return reject("같은 업무가 있습니다. 선택을 해제하거나 수정하세요.");
        seen.add(key(text));
      } else if (kind === "일정") {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
          return reject("시간을 확인하세요.");
        if (times.has(time))
          return reject(time + "에 일정이 있습니다. 기존 일정에서 편집하세요.");
        times.add(time);
      } else {
        text = "[" + kind + "] " + text;
        if (notes.has(key(text))) return reject("이미 기록된 내용입니다.");
        notes.add(key(text));
      }
      accepted.push({ text, kind, time, priority });
    });
    return { accepted: errors.length ? [] : accepted, errors };
  }
  function summary(tasks) {
    const rows = tasks.filter((t) => key(t?.text) && t.status !== "취소");
    const done = rows.filter((t) => t.done || t.status === "완료");
    const open = rows.filter((t) => !done.includes(t) && t.status !== "위임");
    const blocked = open.filter((t) =>
      /지원\s*필요|보류|승인|결재/.test(t.status + " " + t.text),
    );
    const repeated = rows.filter(
      (t, i) => rows.findIndex((x) => key(x.text) === key(t.text)) !== i,
    );
    return { rows, done, open, blocked, repeated };
  }
  function forecast(target, sales, days, count, price, cost) {
    if (
      ![target, sales, days, count, price, cost].every(
        (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e10,
      ) ||
      days < 1 ||
      days > 31 ||
      !target ||
      !Number.isSafeInteger(count * price + sales)
    )
      return null;
    const extra = count * price;
    return {
      extra,
      contribution: extra - cost,
      gap: Math.max(0, target - sales - extra),
      daily: Math.ceil(Math.max(0, target - sales - extra) / days),
    };
  }
  const tools = { parse, plan, summary, forecast, key, kinds };
  if (typeof module !== "undefined") module.exports = tools;
  else root.DiaryTools = tools;
})(globalThis);
