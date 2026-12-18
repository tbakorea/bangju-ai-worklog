const assert = require("node:assert/strict");
const test = require("node:test");
const T = require("../lib/diary-tools");
test("Korean daily entries preserve facts and separate timed lines", () => {
  const rows = T.parse(
    "문서 확인\n9:30 방문\n성과 상담 2건\n내일 14:00 상담\n인수인계 서류 검토",
  );
  assert.deepEqual(
    rows.map((r) => r.kind),
    T.kinds.slice(0, 3).concat("내일", "인수인계"),
  );
  assert.equal(rows[1].time, "09:30");
  assert.equal(rows[3].text, "14:00 상담");
});
test("all-or-nothing conflict detection", () => {
  const rows = T.parse("문서 확인\n9:30 방문\n성과 상담 2건").map((r) => ({
    ...r,
    priority: "B",
  }));
  for (const args of [
    [["문서확인"], []],
    [[], ["09:30"]],
    [[], [], "[성과] 상담 2건"],
  ]) {
    assert.equal(T.plan(rows, ...args).accepted.length, 0);
  }
  assert.equal(T.plan(rows.concat(rows), [], []).errors.length, 3);
  assert.equal(T.plan(rows, [], []).accepted.length, 3);
});
test("only unresolved candidates are flagged", () => {
  const s = T.summary([
    { text: "승인", done: true },
    { text: "승인", status: "취소" },
    { text: "지원", status: "보류" },
  ]);
  assert.deepEqual([s.rows.length, s.done.length, s.blocked.length], [2, 1, 1]);
});
test("daily revenue calculation rejects invalid inputs and rounds up", () => {
  assert.deepEqual(T.forecast(40000000, 29000000, 9, 10, 200000, 120000), {
    extra: 2000000,
    contribution: 1880000,
    gap: 9000000,
    daily: 1000000,
  });
  assert.equal(T.forecast(10, 0, 3, 0, 0, 0).daily, 4);
  assert.equal(T.forecast(10, 0, 0, 0, 0, 0), null);
});
