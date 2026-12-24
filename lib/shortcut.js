(() => {
  const byId = (id) => document.getElementById("shortcut" + id);
  const card = byId("Card"),
    dialog = byId("Dialog"),
    slot = byId("Slot");
  const help = byId("Help"),
    status = byId("Status"),
    field = byId("Url");
  const add = byId("Add"),
    share = byId("Share");
  const ua = navigator.userAgent;
  const apple =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const embedded =
    /KAKAOTALK|ChatGPT|Instagram|FBAN|FBAV|; wv\)/i.test(ua) ||
    (apple && !/Safari/i.test(ua));
  const standalone = matchMedia(
    "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)",
  );
  const key = "beyond.shortcut.dismissed.v1";
  let dismissed = false,
    installed = false,
    offer = null;
  const installedKey = "beyond.shortcut.installed.v1";
  try {
    dismissed = localStorage.getItem(key) === "1";
    installed = localStorage.getItem(installedKey) === "1";
  } catch {}
  const running = () => installed || navigator.standalone || standalone.matches;
  const external = apple ? "Safari" : "Chrome";
  const outside =
    "앱의 메뉴(…) 또는 공유에서 ‘" +
    external +
    "에서 열기’나 ‘외부 브라우저로 열기’를 선택하세요. 없으면 아래 링크를 복사해 " +
    external +
    " 주소창에 붙여넣으세요.";
  const instructions = apple
    ? "Safari에서 공유(□↑) → 홈 화면에 추가 → 추가를 누르세요. 항목이 없으면 동작 편집을 확인하세요."
    : /Android/i.test(ua)
      ? "Chrome 메뉴(⋮)에서 ‘홈 화면에 추가’를 선택한 뒤 ‘설치’ 또는 ‘바로가기 만들기’를 누르세요."
      : "브라우저 주소창의 설치 아이콘이나 메뉴의 ‘앱 설치’를 확인하세요. 항목이 없으면 북마크를 이용하세요.";

  function refresh() {
    const active = running();
    add.hidden = Boolean(active);
    byId("Web").hidden = Boolean(
      active || (dialog.open && !embedded && !slot.getClientRects().length),
    );
    share.hidden = typeof navigator.share !== "function";
    if (active) help.textContent = "";
    document.querySelectorAll("[data-shortcut] small").forEach((el) => {
      el.textContent = active ? "업무일지 주소" : "홈 화면에 추가";
    });
    if (dialog.open) return;
    card.hidden = Boolean(
      active || dismissed || location.hash || location.search,
    );
    slot.querySelector("button[data-shortcut]").hidden = !card.hidden;
  }
  function dismiss() {
    dismissed = true;
    try {
      localStorage.setItem(key, "1");
    } catch {}
    help.textContent = status.textContent = "";
    field.hidden = true;
    if (dialog.open) dialog.close();
    slot.append(card);
    refresh();
  }
  byId("Close").onclick = dismiss;
  dialog.oncancel = (event) => {
    event.preventDefault();
    dismiss();
  };
  document.querySelectorAll("[data-shortcut]").forEach((button) => {
    button.onclick = () => {
      if (button.closest("#mainMenuPopover")) closeMainMenuPopover();
      dialog.append(card);
      card.hidden = false;
      dialog.showModal();
      refresh();
    };
  });
  byId("Web").onclick = () => {
    if (embedded) {
      help.textContent = outside;
      return;
    }
    dismiss();
    if (document.getElementById("authEmail").getClientRects().length) {
      document.getElementById("authEmail").focus();
    } else {
      window.open(productionAppUrl, "_blank", "noopener,noreferrer");
    }
  };
  window.addEventListener("beforeinstallprompt", (event) => {
    if (embedded || apple || navigator.standalone || standalone.matches) return;
    try {
      localStorage.removeItem(installedKey);
    } catch {}
    event.preventDefault();
    offer = event;
    installed = false;
    refresh();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    try {
      localStorage.setItem(installedKey, "1");
    } catch {}
    offer = null;
    dismiss();
  });
  standalone.addEventListener?.("change", refresh);
  add.onclick = async () => {
    if (running()) return;
    if (!offer) {
      help.textContent = (embedded ? outside + " " : "") + instructions;
      return;
    }
    const promptEvent = offer;
    offer = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") dismiss();
      else
        help.textContent =
          "설치를 취소했습니다. 웹에서 계속 이용할 수 있습니다.";
    } catch {
      help.textContent = instructions;
    }
  };
  // Never derive a shared address from the current session, report or route.
  async function copy() {
    try {
      await navigator.clipboard.writeText(productionAppUrl);
      field.hidden = true;
      status.textContent = "앱 링크를 복사했습니다.";
    } catch {
      field.value = productionAppUrl;
      field.hidden = false;
      field.select();
      status.textContent = "선택된 주소를 직접 복사하세요.";
    }
  }
  byId("Copy").onclick = copy;
  share.onclick = async () => {
    status.textContent = "";
    try {
      await navigator.share({
        title: "Beyond OS · 방주 AI 업무일지",
        url: productionAppUrl,
      });
    } catch (error) {
      if (error.name !== "AbortError")
        status.textContent = "공유창을 열 수 없습니다. 링크 복사를 이용하세요.";
    }
  };
  refresh();
})();
