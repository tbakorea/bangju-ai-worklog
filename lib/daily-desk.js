// The diary remains the only source of truth. Drafts live only in the open dialog.
window.DailyDesk = (function () {
  const T = window.DiaryTools;
  const dialog = document.getElementById("dailyDesk");
  const el = (selector) => dialog.querySelector(selector);
  const h = (value) => escapeHtml(String(value ?? ""));
  let session = null,
    speech = null,
    recognition = null;
  function personal() {
    return getSmartNextActionContext(
      activeView === "fitness-log" ? "fitness" : "worklog",
    );
  }
  function identity(mode) {
    if (
      !authState.user?.id ||
      !isSameAuthProfile() ||
      !isProfileApproved() ||
      activeView === "auth"
    )
      return "";
    const base = [authState.user.id, activeView, getActiveDateKey()];
    if (mode === "guide") return JSON.stringify(base);
    if (mode === "manager")
      return ["executive", "control"].includes(activeView) &&
        canAccessControlTower()
        ? JSON.stringify([
            ...base,
            canAccessAllWorklogs(),
            getWorklogOverviewGroups().map((g) => g.id),
          ])
        : "";
    return personal()?.key || "";
  }
  function discard() {
    return !session?.dirty || confirm("저장하지 않은 초안을 닫을까요?");
  }
  dialog.oncancel = (e) => {
    if (session?.mode === "guide" && el("[data-go]")) {
      e.preventDefault();
      el("[data-go]").click();
    } else if (!discard()) e.preventDefault();
  };
  dialog.addEventListener("input", () => {
    if (session?.mode === "employee") session.dirty = true;
  });
  function clear() {
    session = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.abort();
      recognition = null;
    }
    if (speech) {
      speechSynthesis.cancel();
      speech = null;
    }
    dialog.replaceChildren();
  }
  function close() {
    dialog.close();
    clear();
  }
  dialog.onclose = () => {
    if (!dialog.open) clear();
  };
  function valid(token = session) {
    if (!token || token !== session || !dialog.open) return false;
    if (identity(token.mode) !== token.key) {
      close();
      return false;
    }
    return true;
  }
  function mount(mode, title, html) {
    const key = identity(mode);
    if (!key) return;
    clear();
    session = { key, mode };
    dialog.innerHTML =
      "<header><div><small>BEYOND　/　" +
      (mode === "guide" ? "NEW EDITION" : h(getActiveDateKey())) +
      '</small><h2 id="deskTitle">' +
      h(title) +
      '</h2></div><button type="button" data-close aria-label="닫기">×</button></header><div class="desk-body">' +
      html +
      "</div>";
    el("[data-close]").onclick = () => {
      if (discard()) close();
    };
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    return session;
  }
  function welcome() {
    if (
      !identity("guide") ||
      !dialog?.showModal ||
      !T ||
      document.querySelector("dialog[open]")
    )
      return false;
    const flag = "daily-desk.20261219." + authState.user.id;
    try {
      if (localStorage.getItem(flag)) return false;
    } catch {}
    guide(flag);
    return dialog.open;
  }
  function guide(flag, back) {
    const manager = canAccessControlTower();
    const lead = isRepresentativeProfile();
    const employeeSteps = [
      [
        "한 번에 여러 줄을 적으세요",
        "오늘 본인 일지에서 ‘빠른 기록’을 누르세요. 키보드 마이크로 말하거나 ‘사진 글자 읽기’로 인쇄된 글을 가져올 수 있습니다. 사진은 이 기기에서 처리하며 수기와 표는 잘못 읽힐 수 있습니다.",
      ],
      [
        "저장 전에 한 번만 확인하세요",
        "‘10:30 입주 상담’은 일정, ‘성과 계약 2건’은 보고 메모로 나뉩니다. 시간과 숫자를 확인하고 필요한 줄만 선택하세요. 기존 일정은 덮어쓰지 않습니다.",
      ],
      [
        "퇴근 전에는 ‘마감’을 열어보세요",
        "완료·보류·중복 후보를 점검하고 인수인계 초안을 고쳐 쓰세요. ‘내일’은 오늘 보고에 남는 계획입니다. 실제 일정 변경은 일지에서 해주세요. 보고서의 ‘저장·공유’를 누르면 사진·PDF·보내기가 열립니다.",
      ],
    ];
    const leaderSteps = [
      [
        "판단이 필요한 일부터",
        "통합관제에서 ‘경영 브리핑’을 누르면 지원·보류와 승인 관련 기록을 볼 수 있습니다. 해당 항목을 눌러 원문을 확인하세요.",
      ],
      [
        "숫자와 근거를 함께",
        "‘주간’에서 반복 업무와 회의 안건을 보고 ‘기록 찾기’에서 업무를 검색하거나 ‘목표 계산’으로 남은 하루 목표를 확인하세요. 브리핑은 현재 불러온 자료만 사용합니다.",
      ],
    ];
    const steps = [
      ...(!lead ? employeeSteps : []),
      ...(manager ? leaderSteps : []),
    ];
    mount(
      "guide",
      lead ? "오늘의 결정, 한곳에서" : "기록은 짧게, 마감은 꼼꼼하게",
      steps
        .map(
          ([a, b], i) =>
            "<article><small>0" +
            (i + 1) +
            "</small><h3>" +
            a +
            "</h3><p>" +
            b +
            "</p></article>",
        )
        .join("") +
        "<p>이 안내는 " +
        (lead ? "경영 브리핑" : "빠른 기록") +
        ' 안의 ‘사용법’에서 다시 볼 수 있습니다.</p><button class="primary" data-go>확인하고 시작하기</button>',
    );
    if (back) el("[data-go]").textContent = "돌아가기";
    el("[data-go]").onclick = () => {
      if (!valid()) return;
      if (flag)
        try {
          localStorage.setItem(flag, "1");
          localStorage.setItem(
            "beyond.welcome." + authState.user.id,
            formatDateKey(new Date()),
          );
        } catch {}
      if (back) back();
      else close();
    };
    if (flag) el("[data-close]").onclick = el("[data-go]").onclick;
  }
  function tabBar(items, active) {
    return (
      "<nav>" +
      items
        .map(
          ([id, label]) =>
            '<button data-tab="' +
            id +
            '" aria-pressed="' +
            (active === id) +
            '">' +
            label +
            "</button>",
        )
        .join("") +
      "</nav>"
    );
  }
  function bindTabs(fn) {
    dialog.querySelectorAll("[data-tab]").forEach(
      (b) =>
        (b.onclick = () => {
          if (!valid()) return;
          if (!discard()) return;
          if (b.dataset.tab === "guide") guide(null, fn);
          else fn(b.dataset.tab);
        }),
    );
  }
  function voice(input) {
    const button = el("[data-voice]");
    const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
    button.onclick = async () => {
      if (!valid()) return;
      if (recognition) {
        recognition.stop();
        return;
      }
      const token = session;
      const hint = el("[data-hint]");
      const fallback = () => {
        input.focus();
        hint.textContent =
          "키보드의 마이크를 눌러 받아쓰세요. 기기에 따라 받아쓰기 설정이 필요합니다.";
      };
      if (!Engine || !("processLocally" in Engine.prototype)) return fallback();
      try {
        const engine = (recognition = new Engine());
        engine.lang = "ko-KR";
        engine.processLocally = true;
        engine.onresult = (e) => {
          if (valid(token)) {
            input.value = (input.value + "\n" + e.results[0][0].transcript)
              .trim()
              .slice(0, input.maxLength);
            input.dispatchEvent(new Event("input"));
          }
        };
        engine.onerror = () => {
          if (valid(token)) fallback();
        };
        engine.onend = () => {
          if (recognition === engine) {
            recognition = null;
            button.textContent = "음성 입력";
          }
        };
        engine.start();
        button.textContent = "말하기 종료";
      } catch {
        recognition = null;
        fallback();
      }
    };
  }
  function employee(tab = "quick") {
    const c = personal();
    if (!c || !identity("employee")) return;
    const s = T.summary(
      c.refs.map((r) =>
        r.isPostponedFromOtherDate
          ? { ...r.task, status: "미완료", done: false }
          : r.task,
      ),
    );
    const tabs = tabBar(
      [
        ["quick", "빠른 기록"],
        ["wrap", "마감"],
        ["find", "기록 찾기"],
        ["guide", "사용법"],
      ],
      tab,
    );
    const token = mount(
      "employee",
      "오늘의 업무",
      tabs + "<section data-content></section>",
    );
    if (!token) return;
    bindTabs(employee);
    if (tab === "find")
      return historySearch([
        { id: getCurrentWorklogEmployeeId(), name: "본인" },
      ]);
    const wrap = tab === "wrap";
    const slots = (c.log.schedule || []).filter((r) => getScheduleEntryText(r));
    const issue = c.candidates.find(
      (i) => i.id === "pt-review" || i.id === "pt-register",
    );
    const lines = (list) =>
      list
        .slice(0, 4)
        .map((t) => String(t.text).replace(/[;\n]/g, " "))
        .join(" · ");
    const next = s.open.filter(task => !s.blocked.includes(task));
    const recap = [
      s.done.length ? "성과 " + lines(s.done) : "",
      s.blocked.length ? "인수인계 지원 확인 · " + lines(s.blocked) : "",
      next.length ? "내일 " + lines(next) : "",
    ]
      .filter(Boolean)
      .filter(
        (line) =>
          !(c.log.report || "").includes(
            "[" + line.split(" ")[0] + "] " + line.slice(line.indexOf(" ") + 1),
          ),
      )
      .join("\n");
    el("[data-content]").innerHTML =
      (wrap
        ? "<article><h3>완료 " +
          s.done.length +
          " / " +
          s.rows.length +
          "건 · 일정 " +
          slots.length +
          "칸</h3><p>" +
          h(
            [
              s.open.length
                ? "미완료 " + s.open.length + "건의 다음 행동을 정했나요?"
                : "완료한 업무의 결과를 기록했나요?",
              s.repeated.length ? "중복 후보 · " + lines(s.repeated) : "",
              issue?.reason,
              c.sourceWaiting ? "수업 자료 확인 대기 중" : "",
            ]
              .filter(Boolean)
              .join("\n"),
          ) +
          "</p></article>"
        : "") +
      "<label>" +
      (wrap ? "마감 초안 · 이월 포함, 항목별 최대 4건" : "한 줄에 한 가지씩") +
      '<textarea data-source maxlength="1800" rows="5" placeholder="정산 내역 검토&#10;10:30 입주 상담&#10;성과 계약 2건&#10;내일 갱신 확인"></textarea></label>' +
      '<div class="desk-row"><button data-voice>음성 입력</button><button data-photo>사진 글자 읽기</button><input hidden data-file type="file" accept="image/*"></div>' +
      '<p data-hint role="status">기기 안에서 분류합니다. 사진은 글자와 숫자를 꼭 대조하세요.</p>' +
      '<button class="primary" data-preview>분류하고 확인하기</button><div data-review></div>';
    const input = el("[data-source]");
    if (wrap) input.value = recap;
    input.oninput = () => {
      token.dirty = true;
      el("[data-review]").replaceChildren();
    };
    voice(input);
    el("[data-photo]").onclick = () => el("[data-file]").click();
    el("[data-file]").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      e.target.value = "";
      let bitmap, worker;
      const hint = el("[data-hint]"),
        button = el("[data-photo]");
      if (file.size > 12000000) {
        hint.textContent = "12MB 미만의 사진을 선택하세요.";
        return;
      }
      button.disabled = true;
      hint.textContent =
        "기기에서 한글을 읽는 중입니다. 첫 사용 시 인식 파일을 내려받습니다.";
      try {
        bitmap = await createImageBitmap(file);
        if (!valid(token)) return;
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas
          .getContext("2d")
          .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const base = new URL("./assets/ocr/", location.href).href;
        if (!window.Tesseract)
          await new Promise((ok, fail) => {
            const script = document.createElement("script");
            script.src = base + "tesseract.min.js";
            script.onload = ok;
            script.onerror = fail;
            document.head.append(script);
          });
        if (!valid(token)) return;
        worker = await Tesseract.createWorker("kor", 1, {
          workerPath: base + "worker.min.js",
          corePath: base + "tesseract-core-lstm.wasm.js",
          workerBlobURL: false,
          langPath: base,
          cacheMethod: "none",
        });
        if (!valid(token)) return;
        const text = (await worker.recognize(canvas)).data.text.trim();
        if (!valid(token)) return;
        if (!text) throw Error();
        if (text.length + input.value.length >= 1800) {
          hint.textContent =
            "입력 한도 1,800자를 넘습니다. 필요한 부분만 잘라 다시 시도하세요.";
          return;
        }
        input.value = (input.value + "\n" + text).trim();
        input.oninput();
        hint.textContent =
          "사진에서 읽었습니다. 숫자와 이름을 원본과 대조하고 불필요한 개인정보를 삭제하세요.";
      } catch {
        if (valid(token))
          hint.textContent =
            "사진을 읽지 못했습니다. 인쇄된 글자만 잘라 다시 시도하거나 글자를 복사해주세요.";
      } finally {
        bitmap?.close();
        worker?.terminate();
        button.disabled = false;
      }
    };
    el("[data-preview]").onclick = () => {
      if (!valid()) return;
      const rows = T.parse(input.value);
      if (!rows.length || rows.length > 24) {
        el("[data-hint]").textContent = "1~24줄을 입력하세요.";
        return;
      }
      preview(rows, token);
    };
  }
  function preview(rows, token) {
    const box = el("[data-review]");
    box.innerHTML =
      "<p>업무는 우선순위 B로 시작합니다. 성과·인수인계·내일은 보고 메모에 추가됩니다. 별도 전송이나 근태 변경은 없습니다.</p>" +
      rows
        .map(
          (row, i) =>
            '<article data-line><div class="desk-row"><input aria-label="' +
            (i + 1) +
            '번 선택" type="checkbox" checked><select aria-label="분류">' +
            T.kinds
              .map(
                (k) =>
                  "<option " +
                  (k === row.kind ? "selected" : "") +
                  ">" +
                  k +
                  "</option>",
              )
              .join("") +
            '</select><input type="time" aria-label="시각"><select aria-label="중요도"><option>A</option><option selected>B</option><option>C</option></select></div><textarea aria-label="내용" rows="2">' +
            h(row.text) +
            "</textarea></article>",
        )
        .join("") +
      '<p role="alert"></p><button class="primary" data-save>선택한 기록 추가</button>';
    const items = [...box.querySelectorAll("[data-line]")];
    items.forEach((node, i) => {
      const kind = node.querySelector("select");
      const time = node.querySelector("input[type=time]");
      time.value = rows[i].time;
      kind.onchange = () => {
        time.hidden = kind.value !== "일정";
        node.querySelectorAll("select")[1].hidden = kind.value !== "업무";
      };
      kind.onchange();
    });
    box.scrollIntoView({ block: "start" });
    el("[data-save]").onclick = () => {
      if (!valid(token) || !guardWorklogEdit()) return;
      const warn = (msg) => (el('[role="alert"]').textContent = msg);
      if (authState.applyingRemote || authState.visibleWorklogsLoading)
        return warn("기록을 불러오는 중입니다. 잠시 후 다시 시도하세요.");
      const c = personal(),
        log = c.log;
      const selected = items.flatMap((node) => {
        if (!node.querySelector("input").checked) return [];
        const [kind, priority] = node.querySelectorAll("select");
        return [
          {
            kind: kind.value,
            priority: priority.value,
            text: node.querySelector("textarea").value,
            time: node.querySelector("input[type=time]").value,
          },
        ];
      });
      if (!selected.length) return warn("추가할 줄을 선택하세요.");
      const busy = (log.schedule || [])
        .filter(
          (r, i, a) =>
            getScheduleEntryText(r) || r.mergeDown || a[i - 1]?.mergeDown,
        )
        .map((r) => r.time);
      const entries = log.schedule || [];
      for (const row of selected.filter((r) => r.kind === "일정")) {
        if (
          entries.some(
            (r, i) =>
              r.mergeDown &&
              r.time < row.time &&
              (!entries[i + 1] || entries[i + 1].time >= row.time),
          )
        )
          busy.push(row.time);
      }
      const { accepted, errors } = T.plan(
        selected,
        [
          ...c.refs.map((r) => r.task.text),
          ...(log.tasks || []).map((t) => t.text),
        ],
        busy,
        log.report,
      );
      if (errors.length) return warn("선택한 줄 기준\n" + errors.join("\n"));
      for (const r of accepted) {
        if (r.kind === "업무")
          (log.tasks ||= []).push({
            ...createWorklogTask(r.priority),
            text: r.text,
          });
        else if (r.kind === "일정") {
          (log.manualScheduleSlots ||= []).push(r.time);
          const entry = ensureWorklogAppointmentSlot(log, r.time);
          entry.items = [createScheduleItem(r.text)];
          syncScheduleEntryText(entry);
        } else log.report = [log.report, r.text].filter(Boolean).join("\n");
      }
      if (activeView === "fitness-log") syncFitnessOpsFromSchedule(log);
      persistCurrentInputDraft();
      saveState({ fastSave: true });
      close();
      renderEntries();
      renderReport();
      showAppToast(
        accepted.length + "건을 일지에 추가했습니다. 저장 상태를 확인하세요.",
      );
    };
  }
  function staff() {
    const seen = new Set();
    return getWorklogOverviewGroups().flatMap((g) =>
      getOverviewGroupEmployeeEntries(g).flatMap(
        ({ employeeId: id, employee }) => {
          if (!canReadEmployeeWorklog(id) || seen.has(id)) return [];
          seen.add(id);
          return [{ id, name: employee.name, site: g.label, view: g.view }];
        },
      ),
    );
  }
  function source(row, date) {
    if (
      !valid() ||
      !canReadEmployeeWorklog(row.id) ||
      !staff().some((s) => s.id === row.id && s.view === row.view)
    )
      return;
    close();
    openOverviewEntry(row.id, row.view, date);
  }
  function historySearch(people) {
    const area = el("[data-content]");
    area.innerHTML =
      '<label>업무·담당자 검색<input type="search" placeholder="예) 정산, 계약, 보류"></label><p>선택일까지 기기에 불러온 최근 30일의 업무만 검색합니다. 최신순 최대 30건입니다.</p><div data-results></div>';
    const field = area.querySelector("input");
    field.oninput = () => {
      if (!valid()) return;
      const q = T.key(field.value),
        box = el("[data-results]");
      box.replaceChildren();
      if (!q) return;
      const start = parseDateKey(getActiveDateKey());
      start.setDate(start.getDate() - 29);
      const dates = Object.keys(state.employeeLogs || {})
        .filter((d) => d >= formatDateKey(start) && d <= getActiveDateKey())
        .sort()
        .reverse();
      for (const d of dates)
        for (const person of people) {
          if (!canReadEmployeeWorklog(person.id)) continue;
          const log = state.employeeLogs[d]?.[person.id];
          for (const task of T.summary(log?.tasks || []).rows) {
            const text = [
              d,
              person.name,
              task.done ? "완료" : task.status,
              task.text,
            ].join(" · ");
            if (!T.key(text).includes(q)) continue;
            const item = document.createElement(
              person.view ? "button" : "article",
            );
            item.textContent = text;
            if (person.view) item.onclick = () => source(person, d);
            box.append(item);
            if (box.childElementCount === 30) return;
          }
        }
      if (!box.childElementCount)
        box.textContent = "불러온 업무에서 찾지 못했습니다.";
    };
  }
  function weekly(people) {
    const area = el("[data-content]");
    const date = parseDateKey(getActiveDateKey());
    const days = [];
    for (let i = 0; i < 7; i++) {
      const day = formatDateKey(date);
      const tasks = people.flatMap((p) =>
        (state.employeeLogs?.[day]?.[p.id]?.tasks || []).map((t) => ({
          ...t,
          person: p,
          day,
        })),
      );
      days.unshift({ day, ...T.summary(tasks) });
      date.setDate(date.getDate() - 1);
    }
    const present = days.filter((d) => d.rows.length);
    const all = present.flatMap((d) => d.rows);
    const last = new Map(),
      groups = new Map();
    for (const t of all) {
      const title = T.key(t.text),
        k = t.person.id + "|" + title;
      last.set(k, t);
      if (!groups.has(title)) groups.set(title, new Set());
      groups.get(title).add(t.person.id);
    }
    const open = T.summary([...last.values()]).open;
    const agenda = open
      .map((t) => {
        const count = days.filter((d) =>
          d.open.some(
            (r) =>
              r.person.id === t.person.id && T.key(r.text) === T.key(t.text),
          ),
        ).length;
        const related = groups.get(T.key(t.text)).size;
        return {
          ...t,
          count,
          related,
          help: /지원\s*필요|보류|결재|승인/.test(t.status + " " + t.text),
        };
      })
      .filter((t) => t.help || t.count >= 3 || t.related > 1)
      .sort((a, b) => Number(b.help) - Number(a.help) || b.count - a.count);
    area.innerHTML =
      "<p>최근 7일 중 업무가 보이는 " +
      present.length +
      "일 · 기기에 불러온 기록만 집계합니다. 빈 날은 미확인입니다.</p>" +
      "<article><h3>일별 완료 / 기록</h3>" +
      days
        .map(
          (d) =>
            '<div class="desk-trend"><span>' +
            h(d.day.slice(5)) +
            '</span><progress max="' +
            (d.rows.length || 1) +
            '" value="' +
            d.done.length +
            '"></progress><b>' +
            (d.rows.length ? d.done.length + " / " + d.rows.length : "—") +
            "</b></div>",
        )
        .join("") +
      "</article>" +
      "<h3>회의 안건 후보 " +
      agenda.length +
      "건</h3><p>담당자별 같은 제목의 마지막 기록을 기준으로 묶었습니다. 반복 업무와 실제 지연은 원문에서 구분하세요.</p><div data-alerts></div>";
    for (const t of agenda.slice(0, 12)) {
      const b = document.createElement("button");
      const prompt = t.help
        ? "누구의 결정이 필요할까요?"
        : t.related > 1
          ? "담당 범위와 인계 순서를 확인하세요."
          : "다음 완료 조건과 기한은 무엇인가요?";
      b.textContent =
        t.day +
        " · " +
        t.person.name +
        " ↗\n" +
        t.text +
        "\n미완료 기록 " +
        t.count +
        "일 · 같은 제목 " +
        t.related +
        "명\n" +
        prompt;
      b.onclick = () => source(t.person, t.day);
      el("[data-alerts]").append(b);
    }
    if (agenda.length > 12)
      el("[data-alerts]").append("지원 요청과 반복 일수 순으로 12건 표시");
  }
  function manager(tab = "brief") {
    const token = mount(
      "manager",
      "경영 브리핑",
      tabBar(
        [
          ["brief", "현황"],
          ["week", "주간"],
          ["find", "기록 찾기"],
          ["calc", "목표 계산"],
          ["guide", "사용법"],
        ],
        tab,
      ) + "<section data-content></section>",
    );
    if (!token) return;
    bindTabs(manager);
    const area = el("[data-content]");
    if (tab === "calc") {
      area.innerHTML =
        '<p>직접 입력한 가정으로 계산하며 매출 원장에는 반영하지 않습니다.</p><div class="desk-grid">' +
        [
          "월 목표 (원)",
          "누적 순매출 (원)",
          "남은 영업일",
          "추가 계약 수",
          "건당 매출 (원)",
          "총 추가비용 (원)",
        ]
          .map(
            (label, i) =>
              "<label>" +
              label +
              '<input inputmode="numeric" value="' +
              ["40000000", "", "", "0", "0", "0"][i] +
              '"></label>',
          )
          .join("") +
        '</div><article aria-live="polite"></article>';
      area.oninput = () => {
        const f = T.forecast(
          ...[...area.querySelectorAll("input")].map((n) =>
            /^\d+$/.test(n.value) ? Number(n.value) : NaN,
          ),
        );
        const won = (n) => n.toLocaleString("ko-KR") + "원";
        area.querySelector("article").textContent = f
          ? [
              "추가 매출 " + won(f.extra),
              "추가 매출 − 추가비용 " + won(f.contribution),
              "목표까지 " + won(f.gap),
              "하루 필요 매출 " + won(f.daily),
            ].join("\n")
          : "금액을 숫자로, 남은 영업일을 1~31로 입력하세요.";
      };
      area.oninput();
      return;
    }
    const people = staff();
    if (tab === "find") return historySearch(people);
    if (tab === "week") return weekly(people);
    const day = getActiveDateKey(),
      logs = state.employeeLogs?.[day] || {};
    const rows = people
      .filter((p) => logs[p.id])
      .flatMap((p) =>
        T.summary(logs[p.id].tasks || []).rows.map((task) => ({
          ...task,
          person: p,
        })),
      );
    const s = T.summary(rows);
    const signals = [
      ...new Set([
        ...s.blocked,
        ...s.open.filter(
          (t) => t.status === "연기" || (t.dueDate && t.dueDate < day),
        ),
      ]),
    ];
    const brief =
      (rows.length
        ? "기록된 업무 " +
          s.rows.length +
          "건 중 " +
          s.done.length +
          "건 완료. 지원·승인 키워드와 연기·기한 경과 후보 " +
          signals.length +
          "건."
        : "불러온 업무가 없습니다.") +
      (hasVisibleWorklogRemoteReadSince(day, Date.now() - 120000)
        ? ""
        : " 최신 서버 기록 확인 전입니다.");
    area.innerHTML =
      "<article><small>선택일 · 열람 가능한 일지 기준</small><h3>" +
      h(brief) +
      "</h3><button data-speak>요약 듣기</button></article><div data-alerts></div>";
    signals.slice(0, 10).forEach((t) => {
      const b = document.createElement("button");
      b.textContent =
        [t.person.site, t.person.name, t.status, t.text].join(" · ") + " ↗";
      b.onclick = () => source(t.person, day);
      el("[data-alerts]").append(b);
    });
    if (signals.length > 10)
      el("[data-alerts]").append("먼저 10건 표시 · 전체 일지에서 확인하세요.");
    el("[data-speak]").onclick = (e) => {
      if (!valid()) return;
      if (!window.speechSynthesis) {
        e.target.textContent = "이 기기는 음성을 지원하지 않습니다";
        return;
      }
      if (speech) {
        speechSynthesis.cancel();
        speech = null;
        e.target.textContent = "요약 듣기";
        return;
      }
      const utter = (speech = new SpeechSynthesisUtterance(brief));
      utter.lang = "ko-KR";
      e.target.textContent = "멈추기";
      utter.onend = utter.onerror = () => {
        if (speech === utter) {
          speech = null;
          e.target.textContent = "요약 듣기";
        }
      };
      speechSynthesis.speak(utter);
    };
    if (!canAccessAllWorklogs()) return;
    area.insertAdjacentHTML(
      "beforeend",
      '<label>AI에게 운영 집계 질문<textarea maxlength="400" placeholder="업무 완료율과 지원이 필요한 부분은?"></textarea></label><p>기존 운영 분석실의 선택일 집계와 질문이 AI로 전송됩니다. 개인정보는 입력하지 마세요.</p><button class="primary" data-ask>운영 집계 분석하기</button><article data-answer hidden aria-live="polite"></article>',
    );
    el("[data-ask]").onclick = async (e) => {
      if (!valid(token) || !canAccessAllWorklogs()) return;
      const q = area.querySelector("textarea").value.trim(),
        out = el("[data-answer]");
      out.hidden = false;
      if (q.length < 4) {
        out.textContent = "질문을 네 글자 이상 적어주세요.";
        return;
      }
      if (!rows.length) {
        out.textContent = "선택일의 업무를 불러온 뒤 다시 시도하세요.";
        return;
      }
      const button = e.currentTarget;
      button.disabled = true;
      out.textContent = "선택일 업무 집계를 확인하고 있습니다…";
      try {
        const snapshot = {
          dateKey: day,
          scope: "operations",
          total: rows.length,
          completed: s.done.length,
          review: signals.length,
          coverage:
            "기기에 불러온 선택일 업무만 포함. 지원·승인 키워드, 연기, 기한 경과는 확인 후보. 매출·원인·근태는 추정 금지.",
          sites: [...new Set(rows.map((r) => r.person.site))].map((site) => ({
            site,
            total: rows.filter((r) => r.person.site === site).length,
            completed: s.done.filter((r) => r.person.site === site).length,
            review: signals.filter((r) => r.person.site === site).length,
          })),
        };
        const response = await fetch("/api/operations-insight", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + authState.session.access_token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ question: q, scope: "operations", snapshot }),
          signal: AbortSignal.timeout(30000),
        });
        const result = (await response.json()).result;
        if (!response.ok || !result) throw Error();
        if (valid(token))
          out.textContent = [
            "AI 제안 · " + day,
            result.answer,
            result.caveat,
            "근거 · " + brief,
          ].join("\n");
      } catch {
        if (valid(token))
          out.textContent =
            "AI에 연결하지 못했습니다. 위의 집계와 원문을 확인하세요.";
      } finally {
        button.disabled = false;
      }
    };
  }
  return {
    employee,
    manager,
    welcome,
    close,
    discard,
    check() {
      if (session) valid();
    },
  };
})();
