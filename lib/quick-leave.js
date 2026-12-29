(() => {
  const labels = [
    "annual",
    "monthly",
    "morning-half",
    "afternoon-half",
    "early",
    "hourly",
    "substitute",
  ];
  function openLeave() {
    const viewer = authState.user?.id;
    const valid = () =>
      viewer &&
      authState.user?.id === viewer &&
      authState.session?.user?.id === viewer &&
      authState.session?.access_token &&
      isProfileApproved() &&
      !isExplicitlySignedOut();
    if (!valid()) return showAppToast("로그인 상태를 확인해주세요.");
    if (document.querySelector("#quickLeave")) return;
    closeMainMenuPopover();
    const box = document.createElement("dialog");
    box.id = "quickLeave";
    box.setAttribute("aria-labelledby", "leaveTitle");
    box.innerHTML = `<form>
      <header><h2 id="leaveTitle">휴가·결원</h2><button type="button" aria-label="닫기">×</button></header>
      <fieldset disabled>
        <label>대상 직원<select name="target" required></select></label>
        <label>결원일<input name="date" type="date" required></label>
        <div class="days"><button type="button">어제</button><button type="button">오늘</button><button type="button">내일</button></div>
        <label>결원 사유<select name="type" required></select></label>
        <label hidden>시작 시각<input type="time" name="start"></label>
        <label hidden>종료 시각<input type="time" name="end"></label>
        <p>하루씩 접수하며 승인 후 일지에 반영됩니다. 출퇴근 기록은 바뀌지 않습니다.</p>
        <button type="submit">승인 요청</button>
      </fieldset>
      <p role="status">직원을 확인하고 있습니다.</p>
      <details><summary>내 최근 신청 · 최대 5건</summary><div></div></details>
    </form>`;
    const form = box.querySelector("form");
    const { target, date, type, start, end } = form.elements;
    const fields = box.querySelector("fieldset");
    const status = box.querySelector('[role="status"]');
    const submit = box.querySelector('[type="submit"]');
    date.value = getActiveDateKey();
    labels.forEach((key) =>
      type.add(new Option(getLaborLeaveType(key).label, key)),
    );
    box.querySelectorAll(".days button").forEach((button, index) => {
      button.onclick = () => {
        const day = new Date();
        day.setDate(day.getDate() + index - 1);
        date.value = formatDateKey(day);
        refresh();
      };
    });
    function refresh() {
      const hourly = type.value === "hourly";
      start.required = hourly || type.value === "early";
      start.parentElement.hidden = !start.required;
      start.parentElement.firstChild.nodeValue = hourly
        ? "시작 시각"
        : "조퇴 시각";
      end.required = hourly;
      end.parentElement.hidden = !hourly;
      const proxy = target.value !== viewer;
      submit.textContent = proxy ? "대리 접수 요청" : "승인 요청";
      status.textContent = proxy
        ? "대리 접수 시 입력자 이름이 함께 기록됩니다."
        : "";
    }
    form.onchange = refresh;
    box.querySelector("header button").onclick = () => box.close();
    document.body.append(box);
    box.showModal();
    const guard = setInterval(() => {
      if (!valid()) box.close();
    }, 250);
    box.onclose = () => {
      clearInterval(guard);
      box.remove();
    };
    async function send(payload) {
      if (!valid()) return box.close();
      fields.disabled = true;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const r = await fetch("/api/operations-insight?leave=quick", {
          method: "POST",
          cache: "no-store",
          signal: ctrl.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + authState.session.access_token,
          },
          body: JSON.stringify({ viewer, ...payload }),
        });
        const data = await r.json();
        if (!box.open || !valid()) return box.close();
        if (!r.ok || !data.ok) {
          status.textContent =
            r.status === 409
              ? "같은 날의 신청이 있어 접수하지 않았습니다."
              : r.status === 400
                ? "날짜와 시각을 확인해주세요."
                : [401, 403].includes(r.status)
                  ? "계정과 대상 직원의 권한을 확인해주세요."
                  : "처리 상태를 확인할 수 없습니다. 연결 후 다시 시도해주세요.";
          return;
        }
        if (payload.action === "options") {
          for (const p of data.people)
            target.add(
              new Option(
                p.name + (p.id === viewer ? " (본인)" : " · " + p.site),
                p.id,
              ),
            );
          refresh();
        } else if (data.status === "pending") {
          box.close();
          showAppToast(
            date.value +
              " " +
              getLaborLeaveType(type.value).label +
              " · 승인 대기",
          );
          loadRemoteLeaveRequests()
            .then(() => {
              if (valid() && activeView === "attendance") renderAttendance();
            })
            .catch(() => {});
        }
      } catch {
        status.textContent =
          "연결을 확인해주세요. 신청 내역 확인 후 다시 시도할 수 있습니다.";
      } finally {
        clearTimeout(timer);
        fields.disabled = !target.value;
      }
    }
    form.onsubmit = (event) => {
      event.preventDefault();
      if (fields.disabled) return;
      if (end.required && end.value <= start.value) {
        status.textContent = "종료 시각은 시작보다 늦어야 합니다.";
        return;
      }
      if (
        viewer !== target.value &&
        !confirm(
          target.selectedOptions[0].text +
            "\n" +
            date.value +
            " " +
            type.selectedOptions[0].text +
            (start.required ? " " + start.value : "") +
            (end.required ? " – " + end.value : "") +
            "\n대리 접수할까요?",
        )
      )
        return;
      status.textContent = "접수 중…";
      send({
        action: "submit",
        target: target.value,
        date: date.value,
        type: type.value,
        start: start.value,
        end: end.value,
      });
    };
    const history = box.querySelector("details");
    history.ontoggle = async () => {
      if (!history.open || !valid()) return;
      const list = history.querySelector("div");
      list.textContent = "확인 중…";
      try {
        const { data, error } = await supabaseClient
          .from("labor_leave_requests")
          .select(
            "user_id,start_date,end_date,leave_type,status,start_time,end_time",
          )
          .eq("user_id", viewer)
          .order("requested_at", { ascending: false })
          .limit(5);
        if (!valid() || !box.open) return box.close();
        if (error || !Array.isArray(data)) throw Error();
        list.replaceChildren();
        for (const row of data.filter((item) => item.user_id === viewer)) {
          const line = document.createElement("p");
          const dates =
            row.start_date +
            (row.end_date !== row.start_date ? " ~ " + row.end_date : "");
          const times = [row.start_time, row.end_time]
            .filter(Boolean)
            .map((t) => t.slice(0, 5))
            .join("–");
          const label =
            laborLeaveTypes.find((item) => item[0] === row.leave_type)?.[1] ||
            "휴가";
          line.textContent = [
            dates,
            label,
            times,
            getLaborLeaveStatusLabel(row.status),
          ]
            .filter(Boolean)
            .join(" · ");
          list.append(line);
        }
        if (!list.childElementCount) list.textContent = "신청 내역이 없습니다.";
      } catch {
        list.textContent = "내역을 불러오지 못했습니다.";
      }
    };
    send({ action: "options" });
  }
  document.addEventListener(
    "click",
    (event) => {
      if (event.target.closest("[data-leave-quick]")) openLeave();
    },
    true,
  );
})();
