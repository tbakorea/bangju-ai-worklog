(() => {
  const fields = {
    counts: "기록·완료 현황",
    holds: "지원·보류",
    tasks: "우선업무",
    schedule: "시간별 일정",
    fitness: "피트니스 실적",
    report: "업무보고",
  };
  const levels = { self: "본인", site: "소속 사업장", all: "전체" };
  const titles = {
    daily: "일일 경영 브리핑",
    week: "주간 회의자료",
    custom: "맞춤 업무보고",
    personal: "개인 업무일지",
    handover: "인수인계 메모",
    field: "현장 준공 점검표",
    center: "센터 운영일보",
    members: "회원 관리 요약",
  };
  const esc = (v) => escapeAttr(String(v));
  const option = (k, v) =>
    '<option value="' + esc(k) + '">' + esc(v) + "</option>";
  const day = (d) => d.toISOString().slice(0, 10);
  const shift = (d, n) => day(new Date(Date.parse(d) + 86400000 * n));
  function assemble(data, config) {
    const { rows, people } = data;
    const { fields, mode } = config;
    const names = new Map(people.map((p) => [p.id, p]));
    const lines = [];
    const section = (s) => lines.push(["section", s]);
    const line = (...cells) => lines.push(["body", ...cells]);
    const sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0);
    const tally = (rs) => {
      const n = sum(rs, "total"),
        done = sum(rs, "done");
      return [
        new Set(rs.map((r) => r.id)).size + "명 기록",
        "완료 " + done + "/" + n + "건",
        "일정 " + sum(rs, "slots") + "건",
        "지원·보류 " + sum(rs, "holds") + "건",
      ];
    };
    if (fields.includes("counts")) {
      lines.push(["kpi", ...tally(rows)]);
      section("사업장별 현황   /   대상 " + people.length + "명");
      for (const site of new Set(people.map((p) => p.site))) {
        const group = rows.filter((r) => names.get(r.id).site === site);
        line(
          site + " (" + people.filter((p) => p.site === site).length + "명)",
          ...(group.length ? tally(group) : ["기록 없음"]),
        );
      }
      if (mode === "week") {
        section("최근 7일   /   기록일 기준");
        for (let d = config.from; d <= config.to; d = shift(d, 1)) {
          const rs = rows.filter((r) => r.day === d);
          line(d, ...(rs.length ? tally(rs) : ["기록 없음"]));
        }
      }
    }
    if (!rows.length) line("선택 기간에 동기화된 기록이 없습니다.");
    const who = (r) => [r.day.slice(5), names.get(r.id).name];
    if (["members", "center"].includes(mode)) {
      section("직원 입력 실적   /   다짐 예약·회원 원장과 별도");
      const metrics = [
        "유료 PT",
        "무료 PT",
        "상담",
        "신규",
        "재등록",
        "인바운드",
        "아웃바운드",
      ];
      metrics.forEach((label, i) => {
        if (mode === "members" && i < 2) return;
        const filled = rows.filter((r) => r.fitness?.[i] != null);
        line(
          label,
          filled.length
            ? filled.reduce((n, r) => n + r.fitness[i], 0) + "건"
            : "미입력",
          "입력 일지 " + filled.length + "건",
        );
      });
      if (mode === "members") {
        section("후속 관리   /   회원 이름·연락처 제외");
        line(
          "신규 상담 후속   __________",
          "만료 예정   __________",
          "재연락   __________",
        );
        line("담당   ___________________", "다음 확인일   ___________________");
      }
    }
    if (mode === "field") {
      const ok = config.site.includes("옥동");
      section(
        ok
          ? "옥동 헤이븐빌   /   준공 목표 2027년 2월"
          : "동천체육관 보조경기장   /   준공 목표 2027년 1월",
      );
      line(
        "목표와 계약기한은 별도입니다. 승인 자료가 없으면 확인 필요로 표시하세요.",
      );
      line(
        "서명 계약기한 __________",
        "승인 공정표 기준일 __________",
        "근거 __________",
      );
      for (const phase of ok
        ? ["마감", "검사", "사용승인"]
        : ["남은 공종", "시운전", "준공검사", "인계"])
        line(
          phase,
          "확인일 __________",
          "막힌 일 ____________________",
          "담당 __________",
        );
    }
    if (["daily", "week", "field", "center"].includes(mode)) {
      const issues = rows.flatMap((r) =>
        r.tasks.map((t) => [...who(r), t.status, t.text]),
      );
      section("판단·지원 요청   /   기록 당시 상태");
      if (!issues.length) line("기록된 지원·보류 항목 없음");
      issues.reverse().forEach((item) => line(...item));
      if (mode === "week") {
        section("다음 회의에서 확인할 일");
        const last = new Map(rows.map((r) => [r.id, r]));
        const pending = [...last.values()].filter((r) => r.total > r.done);
        pending.forEach((r) =>
          line(
            ...who(r),
            "최근 기록 중 완료 표시 없는 업무 " +
              (r.total - r.done) +
              "건 · 이월 여부 확인",
          ),
        );
        if (!pending.length) line("최근 기록에서 추가 확인할 업무 없음");
      }
    } else if (mode !== "members") {
      section(mode === "handover" ? "인계할 업무 · 완료 제외" : "개인별 기록");
      for (const r of rows) {
        const details = [];
        if (fields.includes("counts")) details.push(tally([r]).slice(1));
        r.tasks
          ?.filter((t) => mode !== "handover" || t.status !== "완료")
          .forEach((t) => details.push([t.status, t.text]));
        r.schedule?.forEach((s) => details.push([s.time, s.text]));
        if (r.fitness?.some((v) => v !== null))
          details.push([
            "유료PT / 무료PT / 상담 / 신규 / 재등록 / 인바운드 / 아웃바운드",
            r.fitness.map((v) => v ?? "–").join(" / "),
          ]);
        if (r.report) details.push(["보고", r.report]);
        details.forEach((c) =>
          line(r.day, names.get(r.id).site, names.get(r.id).name, ...c),
        );
      }
      if (rows.length && lines.at(-1)[0] === "section")
        line("선택한 항목에 입력된 내용이 없습니다.");
    }
    if (config.extra.length) {
      section("추가 기록   /   작성자 입력");
      config.extra.forEach((pair) => line(...pair));
    }
    if (config.note || mode !== "custom") {
      section("결정 및 다음 행동");
      line(
        config.note ||
          "결정                                      담당                       기한                       ",
      );
    }
    return lines;
  }

  // The preview, images, PDF and print job all use these exact A4 pages.
  function layout(config, lines) {
    const pages = [];
    const green = "#00634f",
      ink = "#152f2a";
    let ctx, y;
    function font(size, weight = 500) {
      ctx.font =
        weight +
        " " +
        size +
        "px 'Apple SD Gothic Neo','Malgun Gothic',sans-serif";
    }
    function put(text, x, top, color = ink, max = 690) {
      ctx.fillStyle = color;
      ctx.fillText(text, x, top, max);
    }
    function rect(x, top, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, top, w, h);
    }
    function page() {
      if (pages.length >= 24)
        throw Error("24쪽을 초과합니다. 기간이나 세부 항목을 줄여 주세요.");
      const c = document.createElement("canvas");
      c.width = 992;
      c.height = 1403;
      pages.push(c);
      ctx = c.getContext("2d");
      ctx.scale(1.25, 1.25);
      rect(0, 0, 794, 1123, "white");
      font(14, 700);
      put(
        "BEYOND   /   WORK                                     업무일지     +     내부용",
        48,
        52,
        green,
      );
      put(String(pages.length).padStart(2, "0"), 716, 52, green);
      rect(48, 69, 698, 2, green);
      font(30, 750);
      put(config.title, 48, 117);
      font(16);
      put(config.subtitle, 48, 151, green);
      rect(48, 1038, 698, 1, "#a7bfb5");
      font(13);
      put(
        "승인 재직자 · 서버 동기화 기준   /   업무는 기록일별 합산, 이월 포함   /   – 미입력",
        48,
        1064,
      );
      put(
        "생성 " +
          config.time +
          " KST    ·    수신 권한을 확인한 후 전달하세요.",
        48,
        1088,
        green,
      );
      y = 177;
    }
    page();
    for (const [kind, ...cells] of lines) {
      if (kind === "kpi") {
        rect(48, y, 698, 64, green);
        font(19, 700);
        cells.forEach((v, i) => put(v, 64 + i * 172, y + 39, "white", 151));
        y += 82;
      } else if (kind === "section") {
        if (y + 110 > 1020) page();
        rect(48, y, 698, 40, "#e8f4ef");
        font(18, 700);
        put(cells[0], 60, y + 27, green);
        y += 46;
      } else {
        font(16);
        const parts = [];
        for (const para of cells.join("    ·    ").split("\n")) {
          let s = "";
          for (const ch of para) {
            if (ctx.measureText(s + ch).width > 668) {
              parts.push(s);
              s = "";
            }
            s += ch;
          }
          parts.push(s);
        }
        if (y + Math.min(parts.length, 5) * 25 + 14 > 1020) page();
        for (const part of parts) {
          if (y + 32 > 1020) page();
          font(16);
          put(part, 60, y + 21);
          y += 25;
        }
        rect(50, y + 6, 694, 1, "#dfebe6");
        y += 14;
      }
    }
    return pages;
  }
  async function open(mode, base, person = "", site = "") {
    const uid = authState.user?.id;
    if (!uid || !authState.session?.access_token) {
      showAppToast("로그인 후 이용해 주세요.");
      return;
    }
    document.querySelector("#workReports")?.close();
    const dlg = document.createElement("dialog");
    dlg.id = "workReports";
    dlg.setAttribute("aria-label", "업무 보고서");
    dlg.innerHTML = `<header><strong>업무 보고서</strong><button type="button" aria-label="닫기">×</button></header>
    <div class="wr-body"><form hidden>
    <label>보고서 종류<select name="mode">${Object.entries(titles)
      .map(([k, v]) => option(k, v))
      .join("")}</select></label>
    <small></small>
    <div class="wr-pair"><label>부서·사업장<select name="site"></select></label>
    <label>대상<select name="id"></select></label></div>
    <label data-custom>기간<select name="range">${["하루", "최근 7일", "월간", "연간", "직접 지정"].map((v, i) => option(i, v)).join("")}</select></label>
    <div class="wr-pair"><label>시작일<input type="date" name="from" required></label><label>종료일<input type="date" name="to" required></label></div>
    <div data-custom><label>제목<input name="title" maxlength="32" placeholder="맞춤 업무보고"></label>
    <fieldset><legend>포함할 항목</legend>${Object.entries(fields)
      .map(
        ([k, v]) =>
          '<label><input type="checkbox" value="' +
          k +
          '" ' +
          (["counts", "tasks"].includes(k) ? "checked" : "") +
          ">" +
          v +
          "</label>",
      )
      .join("")}</fieldset>
    <div class="wr-extra"></div><button type="button" data-add>＋ 항목·입력칸 추가</button></div>
    <label>결정 및 다음 행동<textarea name="note" rows="2" maxlength="1000" placeholder="결정 내용 · 담당 · 기한 (선택)"></textarea></label>
    <small>추가 입력은 이번 출력에만 사용됩니다. 개인정보를 제외해 주세요.</small>
    <button class="wr-main">미리보기</button><div class="wr-admin"></div></form>
    <section><p role="status">접근 범위 확인 중…</p><div class="wr-pages"></div></section></div>
    <footer hidden><select aria-label="파일 형식"><option>PDF</option><option>JPEG</option><option>PNG</option><option>Excel</option></select>
    <button data-out="save">저장</button><button class="wr-main" data-out="share">보내기</button><button data-out="print">인쇄</button></footer>`;
    document.body.append(dlg);
    const $ = (s) => dlg.querySelector(s),
      form = $("form"),
      f = form.elements,
      status = $("p"),
      pages = $(".wr-pages"),
      footer = $("footer");
    let revision = 0,
      ready,
      opts;
    const valid = () => dlg.open && uid && uid === authState.user?.id;
    let delivery;
    const watch = setInterval(() => {
      if (!valid() || !authState.session?.access_token) dlg.close();
    }, 750);
    dlg.onclose = () => {
      clearInterval(watch);
      delivery?.close();
      dlg.remove();
    };
    $("header button").onclick = () => dlg.close();
    dlg.showModal();
    function clear(message = "조건을 선택한 후 미리보기를 눌러 주세요.") {
      revision++;
      ready = null;
      footer.hidden = true;
      pages.replaceChildren();
      status.textContent = message;
    }
    async function request(body) {
      if (!valid() || !authState.session?.access_token)
        throw Error("로그인 후 이용해 주세요.");
      const res = await fetch("/api/operations-insight?report=worklog", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + authState.session.access_token,
        },
        body: JSON.stringify(body),
      });
      const value = await res.json();
      if (!res.ok || !valid())
        throw Error(value.error || "계정을 다시 확인해 주세요.");
      return value;
    }
    function members() {
      const list = opts.people.filter(
        (p) => !f.site.value || p.site === f.site.value,
      );
      f.id.innerHTML =
        (opts.level === "self" ? "" : option("", "전체 인원")) +
        list
          .map((p) => option(p.id, p.name + (p.id === uid ? " · 나" : "")))
          .join("");
      f.id.disabled = opts.level === "self";
    }
    function range() {
      const mode = f.mode.value,
        custom = mode === "custom";
      const targets =
        mode === "field"
          ? ["비제이 · 옥동", "비제이 · 동천"]
          : ["center", "members"].includes(mode)
            ? ["비욘드 · 피트니스"]
            : null;
      for (const o of f.site.options)
        o.disabled = !!targets && !targets.includes(o.value);
      if (f.site.selectedOptions[0]?.disabled) {
        f.site.value =
          [...f.site.options].find((o) => !o.disabled)?.value || "";
        members();
      }
      for (const input of form.querySelectorAll(".wr-extra input"))
        input.disabled = !custom;
      const onlyOne = ["personal", "handover"].includes(mode);
      if (opts.level !== "self") {
        f.id.disabled = !!targets;
        if (targets) f.id.selectedIndex = 0;
        f.id.options[0].disabled = onlyOne;
        if (onlyOne && !f.id.value) f.id.selectedIndex = 1;
      }
      form
        .querySelectorAll("[data-custom]")
        .forEach((e) => (e.hidden = !custom));
      const r = custom ? f.range.value : f.mode.value === "week" ? "1" : "0";
      f.from.disabled = r !== "4";
      const end = f.to.value;
      if (!end || r === "4") return;
      f.from.value =
        r === "1"
          ? shift(end, -6)
          : r === "2"
            ? end.slice(0, 7) + "-01"
            : r === "3"
              ? end.slice(0, 4) + "-01-01"
              : end;
      if (r === "2")
        f.to.value = day(
          new Date(Date.UTC(+end.slice(0, 4), +end.slice(5, 7), 0)),
        );
      if (r === "3") f.to.value = end.slice(0, 4) + "-12-31";
    }
    function admin() {
      const people = opts.people.filter(
        (p) => p.suggested && p.suggested !== "self",
      );
      $(".wr-admin").replaceChildren();
      if (!opts.owner || !people.length) return;
      $(".wr-admin").innerHTML =
        "<details><summary>직무별 출력 권한</summary><small>소속과 직무를 확인한 뒤 승인하세요. 미승인 시 본인 자료만 제공됩니다.</small>" +
        people
          .map(
            (p, i) =>
              "<div><span>" +
              esc([p.name, p.site, p.role].join(" · ")) +
              '</span><button type="button" data-index="' +
              i +
              '">' +
              levels[p.suggested] +
              (p.current === "self" ? " 승인" : " 회수") +
              "</button></div>",
          )
          .join("") +
        "</details>";
      $(".wr-admin").onclick = async (e) => {
        const p = people[e.target.dataset.index];
        if (!p) return;
        const enable = p.current === "self";
        if (
          !confirm(
            p.name +
              " · " +
              p.site +
              " · " +
              p.role +
              "\n" +
              levels[p.suggested] +
              " 출력 권한을 " +
              (enable ? "승인" : "회수") +
              "하시겠습니까?",
          )
        )
          return;
        clear("권한 저장 중…");
        e.target.disabled = true;
        try {
          await request({
            action: "grant",
            id: p.id,
            version: p.version,
            enable,
          });
          opts = await request({ action: "options" });
          admin();
          if ($(".wr-admin details")) $(".wr-admin details").open = true;
          clear("저장 후 권한을 다시 조회했습니다.");
        } catch (err) {
          clear(err.message);
          e.target.disabled = false;
        }
      };
    }
    try {
      opts = await request({ action: "options" });
      const sites = [...new Set(opts.people.map((p) => p.site))];
      for (const [key, available] of Object.entries({
        field: sites.some((s) =>
          ["비제이 · 옥동", "비제이 · 동천"].includes(s),
        ),
        center: sites.includes("비욘드 · 피트니스"),
        members: sites.includes("비욘드 · 피트니스"),
      })) {
        if (!available || opts.level === "self")
          f.mode.querySelector('[value="' + key + '"]').remove();
      }
      f.site.innerHTML =
        (opts.level === "all" ? option("", "전체 사업장") : "") +
        sites.map((s) => option(s, s)).join("");
      f.site.disabled = opts.level !== "all";
      if (site && !sites.includes(site))
        throw Error("해당 사업장 출력 권한이 없습니다.");
      if (site) f.site.value = site;
      members();
      if (site && opts.level === "self")
        throw Error("센터 전체 출력은 사업장 권한이 필요합니다.");
      if (site) form.querySelector('[value="fitness"]').checked = true;
      if (person) {
        f.id.value = person;
        if (!f.id.value)
          throw Error("해당 개인의 출력 권한 또는 소속을 확인해 주세요.");
      }
      $("form small").textContent =
        "조회 범위 · " +
        levels[opts.level] +
        (opts.pending ? " — 확대는 대표 승인 후 적용" : "");
      f.mode.value = mode;
      f.to.value = base;
      range();
      admin();
      form.hidden = false;
      clear();
    } catch (err) {
      clear(err.message);
      return;
    }
    form.oninput = () => clear();
    form.onchange = (e) => {
      clear();
      if (e.target === f.site) {
        members();
        range();
      }
      if ([f.mode, f.range, f.to].includes(e.target)) range();
    };
    $("[data-add]").onclick = () => {
      clear();
      const row = document.createElement("div");
      row.innerHTML =
        '<input aria-label="항목명" placeholder="항목명" maxlength="24" required><input aria-label="내용" placeholder="내용 또는 공란" maxlength="240"><button type="button" aria-label="삭제">−</button>';
      row.querySelector("button").onclick = () => {
        row.remove();
        clear();
      };
      $(".wr-extra").append(row);
      row.firstChild.focus();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      clear("서버 기록을 확인하고 있습니다…");
      const ticket = revision,
        mode = f.mode.value,
        custom = mode === "custom";
      const body = {
        action: "preview",
        site: f.site.value,
        id: f.id.value,
        from: f.from.value,
        to: f.to.value,
        fields: custom
          ? [...form.querySelectorAll(":checked[type=checkbox]")].map(
              (c) => c.value,
            )
          : {
              personal: ["counts", "tasks", "schedule", "report"],
              handover: ["tasks", "report"],
              center: ["counts", "holds", "fitness"],
              members: ["fitness"],
            }[mode] || ["counts", "holds"],
      };
      const extra = custom
        ? [...form.querySelectorAll(".wr-extra div")].map((r) => [
            r.children[0].value.trim(),
            r.children[1].value.trim() || "________________________",
          ])
        : [];
      if (!body.fields.length && !extra.length && !f.note.value.trim())
        return clear("출력할 항목을 선택하세요.");
      try {
        const data = await request(body);
        if (ticket !== revision) return;
        const config = {
          ...body,
          mode,
          extra,
          note: f.note.value.trim(),
          title: (custom && f.title.value.trim()) || titles[mode],
          subtitle: [
            body.from === body.to ? body.to : body.from + " — " + body.to,
            body.site || (body.id ? data.people[0].site : "전체 사업장"),
            body.id ? data.people[0].name : "전체 인원",
          ].join("   /   "),
          time: new Date(Date.now() + 32400000)
            .toISOString()
            .slice(0, 16)
            .replace("T", " "),
        };
        const lines = assemble(data, config),
          sheets = layout(config, lines);
        ready = { body, config, lines, sheets, snapshot: JSON.stringify(data) };
        pages.replaceChildren(...sheets);
        status.textContent =
          "A4 · " +
          sheets.length +
          "쪽   /   " +
          data.people.length +
          "명 대상 · 동기화된 일지 " +
          data.rows.length +
          "건";
        footer.hidden = false;
        if (matchMedia("(max-width:700px)").matches)
          status.scrollIntoView({ block: "start" });
        else $("section").scrollTop = 0;
      } catch (err) {
        if (ticket === revision) clear(err.message);
      }
    };
    footer.onclick = async (e) => {
      const op = e.target.dataset.out;
      if (!op || !ready || footer.inert) return;
      const current = ready,
        { body, config, lines, sheets, snapshot } = current;
      const fmt = $("footer select").value;
      const name =
        config.title.replace(/[^가-힣a-z0-9 _-]/gi, "_") + "_" + body.to;
      footer.inert = true;
      try {
        const data = await request(body);
        if (ready !== current) return;
        if (snapshot !== JSON.stringify(data))
          return clear("기록이 변경되었습니다. 다시 미리보기 해 주세요.");
        if (op === "print")
          return await printReportCanvas(sheets, "업무 보고서");
        const files = [];
        if (fmt === "Excel") {
          files.push({
            filename: name + ".xlsx",
            blob: buildXlsxWorkbookBlob([
              {
                name: "보고서",
                widths: [36, 35, 28, 36, 70, 26],
                rows: [
                  [config.title],
                  [config.subtitle],
                  [config.time + " KST · 기록일별 합산 / 이월 포함"],
                  ...lines.map((row) => row.slice(1)),
                ],
              },
            ]),
          });
        } else if (fmt === "PDF")
          files.push({
            filename: name + ".pdf",
            blob: createPdfBlobFromCanvas(sheets),
          });
        else
          for (const [i, c] of sheets.entries())
            files.push({
              filename: name + "_" + (i + 1) + "." + fmt.toLowerCase(),
              blob: await canvasToBlob(c, "image/" + fmt.toLowerCase(), 0.96),
            });
        if (!valid() || ready !== current) return;
        if (op === "share" || files.length > 1) {
          openReportFileDelivery(files, "보고서 저장·보내기");
          delivery = document.getElementById("reportFileDelivery");
        } else downloadBlob(files[0].blob, files[0].filename);
      } catch (err) {
        if (ready === current) clear(err.message);
      } finally {
        footer.inert = false;
      }
    };
  }
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest("[data-work-report]");
      if (!button) return;
      const date = button.closest(".report-archive-card")
        ? document.querySelector("#reportArchiveDate")?.value
        : "";
      closeMainMenuPopover();
      const fitness = button.closest("#fitnessFormats")
        ? getCurrentFitnessLogPage()
        : null;
      const employee =
        fitness?.employee ||
        (button.closest("#worklogFormats") ? getSelectedEmployee() : null);
      const id = employee
        ? canEditEmployeeSlot(getEmployeeWorklogId(employee))
          ? authState.user.id
          : employee.sourceProfileId ||
            getEmployeeSourceProfileRow(employee)?.id ||
            "unknown"
        : "";
      open(
        button.dataset.workReport,
        date || getActiveDateKey(),
        id,
        fitness?.type === "center" ? "비욘드 · 피트니스" : "",
      );
    },
    true,
  );
  window.WorkReports = { open };
})();
