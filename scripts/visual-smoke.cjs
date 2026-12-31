const { chromium } = require("playwright");
const { existsSync } = require("node:fs");

const target = process.env.WORKLOG_URL || "http://127.0.0.1:8782/index.html";
const localChrome = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
].find((path) => existsSync(path));

function fail(message, details = "") {
  throw new Error(`${message}${details ? `: ${details}` : ""}`);
}

async function openPage(browser, viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(target, { waitUntil: "domcontentloaded" });
  // Enter the application before testing hit targets underneath its launch screen.
  const opening = page.locator("#worklogOpening");
  if (await opening.isVisible()) await page.keyboard.press("Escape");
  await opening.waitFor({state:"detached",timeout:3000});
  await page.waitForTimeout(500);
  return { page, errors };
}

async function seedApprovedBangjuEmployee(page) {
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "qa-finance-manager", email: "finance.manager@example.com" };
      state.profile = {
        ...state.profile,
        email: "finance.manager@example.com",
        org: "(주)방주",
        workplace: "본사",
        role: "재무과장",
        name: "재무과장",
        nickname: "재무",
        primaryWork: "자금 회계 보고",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {}
      };
      state.selectedEmployeeId = "bangju-finance-manager";
      normalizeState();
    `);
  });
}

async function checkSameSiteCoworkerReadonlyAndHistoricalAi(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await seedApprovedBangjuEmployee(page);
  const raw = await page.evaluate(() => window.eval(`(() => {
    const dateKey = todayKey;
    const remoteProfileId = "9d66d01c-83a1-46d8-9da5-6dc1a4942201";
    const remote = {
      name: "방주 원격동료",
      nickname: "원격동료",
      org: "(주)방주",
      workplace: "울산 본사 별도표기",
      role: "직원",
      primaryWork: "본사 운영지원",
      approvalStatus: "approved"
    };
    const remoteEmployee = { id: "profile-" + remoteProfileId, ...remote };
    const remoteLog = createEmployeeLog(remoteEmployee, remote, dateKey);
    remoteLog.tasks[0].text = "같은 사업장 공유 업무";
    mergeVisibleStaffWorklogStates([{
      user_id: remoteProfileId,
      updated_at: new Date().toISOString(),
      state: { profile: remote, ownerEmployeeId: remoteEmployee.id, ownerWorklog: remoteLog }
    }], dateKey);
    state.selectedEmployeeId = "bangju-finance-manager";
    switchView("bangju-log");
    setTodayPageMode("coworker");
    const button = document.querySelector('[data-coworker-worklog-open="profile-' + remoteProfileId + '"]');
    const visibleInGroup = Boolean(button) && document.getElementById("coworkerWorklogBoard")?.textContent.includes("방주 원격동료");
    button?.click();
    applyCurrentWorklogPermissionState();
    const coworkerReadonly = document.getElementById("view-today")?.dataset.worklogPermission === "readonly"
      && !canEditCurrentWorklog("bangju-log")
      && Boolean(document.querySelector("#view-today .task-text-input")?.disabled)
      && Boolean(document.querySelector("#view-today .schedule-text-input")?.disabled);

    state.selectedEmployeeId = "bangju-finance-manager";
    setTodayPageMode("daily");
    renderEntries();
    applyCurrentWorklogPermissionState();
    const ownEditable = canEditCurrentWorklog("bangju-log")
      && !document.querySelector("#view-today .task-text-input")?.disabled;

    const pastDate = getPreviousDateKey(todayKey);
    state.selectedDateKey = pastDate;
    renderEntries();
    applyCurrentWorklogPermissionState();
    const generalModel = buildWorklogDailyReportModel({
      dateKey: pastDate,
      employee: findEmployeeRecordById("bangju-finance-manager"),
      log: getEmployeeLogForDate("bangju-finance-manager", pastDate)
    });
    const fitnessEmployee = findEmployeeRecordById("fitness-trainer-1");
    const fitnessModel = buildFitnessReportModel({
      dateKey: pastDate,
      isCenter: false,
      employee: fitnessEmployee,
      log: getEmployeeLogForDate("fitness-trainer-1", pastDate)
    });
    const historicalAiHidden = [...document.querySelectorAll("#view-today [data-section-ai]")].every((item) => item.hidden)
      && generalModel.aiEnabled === false
      && !renderWorklogDailyReportTemplate(generalModel).includes("AI 코칭")
      && fitnessModel.aiEnabled === false
      && !renderFitnessReportTemplate(fitnessModel).includes("AI 코칭");
    return JSON.stringify({ visibleInGroup, coworkerReadonly, ownEditable, historicalAiHidden });
  })()`));
  const metrics = JSON.parse(raw);
  if (!metrics.visibleInGroup || !metrics.coworkerReadonly || !metrics.ownEditable || !metrics.historicalAiHidden) {
    fail("same-site dynamic coworker logs should be visible read-only while own logs stay editable and past AI is removed", raw);
  }
  if (errors.length) fail("same-site coworker and historical AI page errors", errors.join(" | "));
  await page.close();
}

async function checkResponsiveCoworkerWorkspace(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await seedApprovedBangjuEmployee(page);
  await page.evaluate(() => window.eval(`
    localStorage.setItem(worklogLayoutStorageKey, "expanded");
    state.selectedEmployeeId = "bangju-finance-manager";
    switchView("bangju-log");
    setTodayPageMode("daily");
    renderResponsiveMode();
    renderEntries();
  `));
  await page.waitForTimeout(120);
  const phone = await page.evaluate(() => ({
    layout: document.body.dataset.worklogLayout,
    selectorHidden: document.querySelector(".worklog-layout-selector")?.hidden,
    identity: document.getElementById("worklogIdentityBadge")?.dataset.ownership || "",
    tabs: [...document.querySelectorAll("[data-worklog-page-choice]")].map(tab=>tab.dataset.worklogPageChoice),
    fits: document.documentElement.scrollWidth <= window.innerWidth + 2,
  }));
  if (phone.layout !== "portrait" || !phone.selectorHidden || phone.identity !== "mine" || phone.tabs.join(",") !== "common,daily,week,month,memo,coworker" || !phone.fits) {
    fail("phone worklog should force a compact portrait workspace with clear own-work identity", JSON.stringify(phone));
  }

  await page.setViewportSize({ width: 1180, height: 820 });
  await page.evaluate(() => window.eval(`renderResponsiveMode(); renderEntries();`));
  await page.click('[data-worklog-layout-choice="portrait"]');
  await page.waitForTimeout(80);
  const portrait = await page.evaluate(() => ({
    layout: document.body.dataset.worklogLayout,
    selectorHidden: document.querySelector(".worklog-layout-selector")?.hidden,
    columns: getComputedStyle(document.querySelector("#view-today .worklog-daily-page")).gridTemplateColumns,
  }));
  if (portrait.layout !== "portrait" || portrait.selectorHidden || portrait.columns.split(" ").length !== 1) {
    fail("tablet/desktop portrait choice should remain one-column and visible", JSON.stringify(portrait));
  }

  await page.click('[data-worklog-layout-choice="expanded"]');
  await page.waitForTimeout(80);
  const expanded = await page.evaluate(() => {
    const coworker = document.querySelector("#view-today .worklog-coworker-page");
    return {
      layout: document.body.dataset.worklogLayout,
      stored: localStorage.getItem("beyond-worklog-workspace-layout"),
      coworkerVisible: Boolean(coworker && getComputedStyle(coworker).display !== "none"),
      mainColumns: getComputedStyle(document.getElementById("worklogMain")).gridTemplateColumns,
      activeDailyTab: document.querySelector('[data-worklog-page-choice="daily"]')?.classList.contains("is-active"),
      fits: document.documentElement.scrollWidth <= window.innerWidth + 2,
    };
  });
  if (expanded.layout !== "expanded" || expanded.stored !== "expanded" || !expanded.coworkerVisible
    || expanded.mainColumns.split(" ").length < 2 || !expanded.activeDailyTab || !expanded.fits) {
    fail("expanded worklog should persist and show coworker context beside the selected worklog", JSON.stringify(expanded));
  }

  await page.click('[data-worklog-page-choice="coworker"]');
  await page.waitForTimeout(60);
  const coworkerPage = await page.evaluate(() => ({
    mode: document.getElementById("worklogMain")?.dataset.todayPage,
    active: document.querySelector('[data-worklog-page-choice="coworker"]')?.classList.contains("is-active"),
    count: Number(document.getElementById("coworkerWorklogCount")?.textContent || 0),
  }));
  if (coworkerPage.mode !== "coworker" || !coworkerPage.active || coworkerPage.count < 1) {
    fail("coworker worklog tab should be direct, visible, and count same-site coworkers", JSON.stringify(coworkerPage));
  }

  await page.click('[data-worklog-page-choice="week"]');
  await page.waitForTimeout(60);
  const weeklyPhone = await page.evaluate(() => {
    const board = document.getElementById("worklogWeekBoard");
    const dayButtons = board?.querySelectorAll("[data-worklog-week-date]") || [];
    return {
      mode: document.getElementById("worklogMain")?.dataset.todayPage,
      active: document.querySelector('[data-worklog-page-choice="week"]')?.classList.contains("is-active"),
      days: dayButtons.length,
      scrollable: board ? board.scrollWidth >= board.clientWidth : false,
      fits: document.documentElement.scrollWidth <= window.innerWidth + 2,
    };
  });
  if (weeklyPhone.mode !== "week" || !weeklyPhone.active || weeklyPhone.days !== 7 || !weeklyPhone.scrollable || !weeklyPhone.fits) {
    fail("phone weekly schedule should show seven horizontally scrollable days without page overflow", JSON.stringify(weeklyPhone));
  }

  await page.setViewportSize({ width: 1180, height: 820 });
  await page.evaluate(() => window.eval(`renderResponsiveMode(); renderEntries(); setTodayPageMode("week");`));
  await page.waitForTimeout(60);
  const weeklyDesktop = await page.evaluate(() => {
    const board = document.getElementById("worklogWeekBoard");
    return {
      days: board?.querySelectorAll("[data-worklog-week-date]").length || 0,
      columns: board ? getComputedStyle(board).gridTemplateColumns.split(" ").length : 0,
      overflow: board ? board.scrollWidth - board.clientWidth : 0,
      fits: document.documentElement.scrollWidth <= window.innerWidth + 2,
    };
  });
  if (weeklyDesktop.days !== 7 || weeklyDesktop.columns !== 7 || weeklyDesktop.overflow > 2 || !weeklyDesktop.fits) {
    fail("tablet/desktop weekly schedule should show all seven days in one compact grid", JSON.stringify(weeklyDesktop));
  }
  if (errors.length) fail("responsive coworker workspace page errors", errors.join(" | "));
  await page.close();
}

async function checkTabletRepresentativeWorklogChrome(browser) {
  const { page, errors } = await openPage(browser, { width: 1024, height: 768 });
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "qa-representative", email: "j3010@ymail.com" };
      state.profile = {
        ...state.profile,
        email: "j3010@ymail.com",
        org: "(주)방주",
        role: "대표",
        name: "정찬훈",
        approvalStatus: "approved",
        accessPreset: "representative",
        permissions: {}
      };
      state.selectedEmployeeId = "bangju-finance-manager";
      const financeManager = employees.find((employee) => employee.id === "bangju-finance-manager");
      if (financeManager) {
        financeManager.name = "최희진";
        financeManager.role = "재무과장";
      }
      normalizeState();
      switchView("bangju-log");
      const remoteProfile = {
        email: "finance-manager-qa@example.com",
        name: "최희진",
        org: "(주)방주",
        workplace: "본사",
        role: "재무과장",
        approvalStatus: "approved"
      };
      const staleLog = createEmployeeLog(financeManager, remoteProfile, todayKey);
      staleLog.tasks[0] = { ...createWorklogTask("A"), text: "대표 화면 잔존 금지 QA", status: "미완료", done: false };
      mergeVisibleStaffWorklogStates([{
        user_id: "finance-manager-qa",
        updated_at: "2026-08-24T00:00:00.000Z",
        state: { profile: remoteProfile, ownerEmployeeId: "bangju-finance-manager", ownerWorklog: staleLog }
      }], todayKey);
      const clearedLog = createEmployeeLog(financeManager, remoteProfile, todayKey);
      mergeVisibleStaffWorklogStates([{
        user_id: "finance-manager-qa",
        updated_at: "2026-08-24T00:01:00.000Z",
        state: {
          profile: remoteProfile,
          ownerEmployeeId: "bangju-finance-manager",
          ownerWorklogVersion: 2,
          ownerWorklog: clearedLog
        }
      }], todayKey);
      window.__qaRepresentativeStaleTaskCleared = !getEmployeeLogForDate("bangju-finance-manager", todayKey).tasks
        .some((task) => task.text === "대표 화면 잔존 금지 QA");
      const financeLog = getEmployeeLogForDate("bangju-finance-manager", todayKey);
      financeLog.tasks = Array.from({ length: 20 }, (_, index) => ({
        ...createWorklogTask(index < 8 ? "A" : "B"),
        text: "최희진 대표 열람 QA 업무 " + (index + 1),
        status: "미완료",
        done: false
      }));
      renderEntries();
      document.body.classList.remove("physical-phone-device");
      const exitButton = document.getElementById("returnToWorklogOverviewButton");
      if (exitButton) exitButton.hidden = false;
      const modeButton = document.getElementById("globalViewModeButton");
      if (modeButton) modeButton.hidden = false;
      dockGlobalHeaderActions("today");
      const weatherButton = document.getElementById("todayJumpButton");
      if (weatherButton) {
        weatherButton.hidden = false;
        weatherButton.disabled = true;
        weatherButton.classList.add("is-weather-today");
        weatherButton.dataset.weatherStatus = "ready";
        weatherButton.innerHTML = '<i aria-hidden="true">☀️</i><small>24°/31°</small>';
      }
    `);
  });
  await page.waitForTimeout(180);

  const metrics = await page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
    };
    const overlaps = (a, b) => Boolean(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
    const exit = rect("#returnToWorklogOverviewButton");
    const identity = rect("#worklogIdentityBadge");
    const dock = rect("#view-today > .section-menu-dock");
    const weather = rect("#todayJumpButton");
    const title = rect("#view-today .worklog-today-title");
    const icon = document.querySelector("#todayJumpButton i");
    const range = document.querySelector("#todayJumpButton small");
    return {
      exit,
      identity,
      dock,
      weather,
      title,
      exitDockOverlap: overlaps(exit, dock),
      exitIdentityOverlap: overlaps(exit, identity),
      exitHitTarget: exit
        ? document.elementFromPoint(exit.left + (exit.width / 2), exit.top + (exit.height / 2))?.id || ""
        : "",
      weatherWidth: weather?.width || 0,
      weatherIconSize: icon ? Number.parseFloat(getComputedStyle(icon).fontSize) : 0,
      weatherRangeSize: range ? Number.parseFloat(getComputedStyle(range).fontSize) : 0,
      identityText: document.getElementById("worklogIdentityBadge")?.textContent?.replace(/\s+/g, " ").trim() || "",
      dailyTabText: document.getElementById("selectedWorklogTab")?.textContent?.replace(/\s+/g, " ").trim() || "",
      directivePanelVisible: Boolean(document.querySelector("#worklogTaskBoard .inline-worklog-directive-panel")),
      directiveInputEnabled: Boolean(document.querySelector("#worklogTaskBoard [data-inline-directive-input]")
        && !document.querySelector("#worklogTaskBoard [data-inline-directive-input]")?.disabled),
      directiveButtonEnabled: Boolean(document.querySelector("#worklogTaskBoard [data-inline-directive-submit]")
        && !document.querySelector("#worklogTaskBoard [data-inline-directive-submit]")?.disabled),
      directiveTargetText: document.querySelector("#worklogTaskBoard .inline-worklog-directive-panel header strong")?.textContent?.replace(/\s+/g, " ").trim() || "",
      staleTaskCleared: Boolean(window.__qaRepresentativeStaleTaskCleared),
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (!metrics.exit || !metrics.dock || metrics.exitDockOverlap) {
    fail("tablet representative return action should not overlap the section menu dock", JSON.stringify(metrics));
  }
  if (metrics.exitIdentityOverlap || metrics.exitHitTarget !== "returnToWorklogOverviewButton") {
    fail("tablet representative return action should remain unobstructed by the employee identity badge", JSON.stringify(metrics));
  }
  if (metrics.weatherWidth < 120 || metrics.weatherIconSize < 27 || metrics.weatherRangeSize < 14) {
    fail("tablet current-day weather should use the available date-row space", JSON.stringify(metrics));
  }
  if (!metrics.identityText.includes("최희진") || !metrics.identityText.includes("업무일지")
    || metrics.dailyTabText !== "최희진 업무일지") {
    fail("representative detail should identify the selected employee in both the context badge and daily tab", JSON.stringify(metrics));
  }
  if (!metrics.directivePanelVisible || !metrics.directiveInputEnabled || !metrics.directiveButtonEnabled
    || !metrics.directiveTargetText.includes("최희진")) {
    fail("representative employee worklogs should provide an enabled, clearly targeted directive composer", JSON.stringify(metrics));
  }
  if (!metrics.staleTaskCleared) {
    fail("representative detail should accept an authoritative empty employee snapshot and clear stale tasks", JSON.stringify(metrics));
  }
  if (metrics.horizontalOverflow > 2) fail("tablet employee worklog has horizontal overflow", JSON.stringify(metrics));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(120);
  const stickyContext = await page.evaluate(() => {
    const context = document.getElementById("worklogStickyContext");
    const box = context?.getBoundingClientRect();
    const common = document.querySelector('[data-worklog-page-choice="common"]')?.getBoundingClientRect();
    const coworker = document.querySelector('[data-worklog-page-choice="coworker"]')?.getBoundingClientRect();
    return {
      top: box?.top ?? -999,
      bottom: box?.bottom ?? -999,
      position: context ? getComputedStyle(context).position : "",
      identity: document.getElementById("worklogIdentityBadge")?.textContent?.replace(/\s+/g, " ").trim() || "",
      commonVisible: Boolean(common && common.top >= 0 && common.bottom <= window.innerHeight),
      coworkerVisible: Boolean(coworker && coworker.top >= 0 && coworker.bottom <= window.innerHeight),
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (stickyContext.position !== "sticky" || stickyContext.top < -2 || stickyContext.top > 30
    || !stickyContext.identity.includes("최희진") || !stickyContext.commonVisible || !stickyContext.coworkerVisible
    || stickyContext.horizontalOverflow > 2) {
    fail("selected employee identity and common/coworker navigation should remain visible after scrolling", JSON.stringify(stickyContext));
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => switchView("worklog-overview"));
  await page.waitForTimeout(160);
  const ceoOverview = await page.evaluate(() => {
    const shell = document.querySelector(".worklog-shell")?.getBoundingClientRect();
    const eyebrow = document.querySelector(".worklog-overview-hero p");
    const title = document.querySelector(".worklog-overview-hero h2");
    return {
      mode: document.body.dataset.viewMode || "",
      layout: document.body.dataset.layoutMode || "",
      responsiveFlow: document.body.dataset.responsiveFlow || "",
      shellWidth: shell?.width || 0,
      eyebrowHeight: eyebrow?.getBoundingClientRect().height || 0,
      eyebrowFits: !eyebrow || eyebrow.scrollWidth <= eyebrow.clientWidth + 2,
      titleHeight: title?.getBoundingClientRect().height || 0,
      titleFits: !title || title.scrollWidth <= title.clientWidth + 2,
      modeLabel: document.getElementById("globalViewModeLabel")?.textContent?.trim() || "",
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (ceoOverview.mode !== "ceo" || ceoOverview.layout !== "wide" || ceoOverview.responsiveFlow !== "landscape"
    || ceoOverview.shellWidth < 980 || ceoOverview.shellWidth > 1024
    || ceoOverview.eyebrowHeight > 24 || !ceoOverview.eyebrowFits
    || ceoOverview.titleHeight > 48 || !ceoOverview.titleFits
    || ceoOverview.modeLabel !== "클래식" || ceoOverview.horizontalOverflow > 2) {
    fail("landscape CEO overview should automatically use the continuous wide canvas", JSON.stringify(ceoOverview));
  }
  await page.evaluate(() => toggleGlobalViewMode());
  await page.waitForTimeout(160);
  const classicOverview = await page.evaluate(() => ({
    mode: document.body.dataset.viewMode || "",
    layout: document.body.dataset.layoutMode || "",
    shellWidth: document.querySelector(".worklog-shell")?.getBoundingClientRect().width || 0,
    modeLabel: document.getElementById("globalViewModeLabel")?.textContent?.trim() || "",
    horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  if (classicOverview.mode !== "classic" || classicOverview.layout !== "wide"
    || classicOverview.shellWidth < 900 || classicOverview.modeLabel !== "CEO"
    || classicOverview.horizontalOverflow > 2) {
    fail("Classic worklog overview should use the available desktop canvas", JSON.stringify(classicOverview));
  }
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.evaluate(() => {
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
    renderResponsiveMode();
    switchView("worklog-overview");
  });
  await page.waitForTimeout(180);
  const shortLandscapeOverview = await page.evaluate(() => {
    const shell = document.querySelector(".worklog-shell")?.getBoundingClientRect();
    const hero = document.querySelector(".worklog-overview-hero")?.getBoundingClientRect();
    const title = document.querySelector(".worklog-overview-hero h2");
    return {
      flow: document.body.dataset.responsiveFlow || "",
      density: document.body.dataset.viewportDensity || "",
      layout: document.body.dataset.layoutMode || "",
      shellWidth: shell?.width || 0,
      heroHeight: hero?.height || 0,
      titleFits: !title || title.scrollWidth <= title.clientWidth + 2,
      titleWritingMode: title ? getComputedStyle(title).writingMode : "",
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (shortLandscapeOverview.flow !== "landscape" || shortLandscapeOverview.density !== "high"
    || shortLandscapeOverview.layout !== "wide" || shortLandscapeOverview.shellWidth < 970
    || shortLandscapeOverview.heroHeight > 100 || !shortLandscapeOverview.titleFits
    || shortLandscapeOverview.titleWritingMode !== "horizontal-tb" || shortLandscapeOverview.horizontalOverflow > 2) {
    fail("short landscape window should fill width with a high-density horizontal command board", JSON.stringify(shortLandscapeOverview));
  }
  await page.evaluate(() => switchView("bangju-log"));
  await page.waitForTimeout(180);
  const shortLandscapeWorklog = await page.evaluate(() => {
    const task = document.querySelector("#view-today .worklog-task-panel")?.getBoundingClientRect();
    const schedule = document.querySelector("#view-today .worklog-schedule-panel")?.getBoundingClientRect();
    const coworker = document.querySelector("#view-today .worklog-coworker-page")?.getBoundingClientRect();
    return {
      taskBesideSchedule: Boolean(task && schedule && schedule.left > task.left && Math.abs(task.top - schedule.top) < 6),
      coworkerBesideDaily: Boolean(schedule && coworker && coworker.left > schedule.right && Math.abs(task?.top - coworker.top) < 8),
      coworkerDisplay: document.querySelector("#view-today .worklog-coworker-page")
        ? getComputedStyle(document.querySelector("#view-today .worklog-coworker-page")).display : "none",
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (!shortLandscapeWorklog.taskBesideSchedule || !shortLandscapeWorklog.coworkerBesideDaily
    || shortLandscapeWorklog.coworkerDisplay === "none" || shortLandscapeWorklog.horizontalOverflow > 2) {
    fail("short landscape employee worklog should show personal and coworker pages continuously", JSON.stringify(shortLandscapeWorklog));
  }
  const liveFitnessMetrics = await page.evaluate(() => {
    setSelectedDateKey(todayKey);
    const pages = getFitnessLogPages();
    const employeePage = pages.find((page) => page.type === "employee" && page.id === "fitness-trainer-1")
      || pages.find((page) => page.type === "employee");
    state.fitnessLogPage = pages.indexOf(employeePage);
    state.fitnessLogPageId = employeePage?.id || "";
    state.selectedEmployeeId = employeePage?.id || state.selectedEmployeeId;
    switchView("fitness-log");
    state.fitnessLogPage = 1;
    renderAll();
    refreshCurrentTimeIndicators();
    const currentPage = getCurrentFitnessLogPage();
    const clock = document.querySelector("#fitnessCurrentTime");
    const time = document.querySelector("#fitnessAppointmentList .appointment-time");
    const centerSheet = (() => {
      state.worklogOverviewScope = "fitness";
      switchView("worklog-overview");
      return document.querySelector(".overview-fitness-center-sheet")?.getBoundingClientRect();
    })();
    const employeeSheet = document.querySelector(".is-fitness-native-projection");
    const employeeHead = employeeSheet?.querySelector(".overview-fitness-native-head")?.getBoundingClientRect();
    const summaryCell = employeeSheet?.querySelector(".overview-fitness-summary > div span")?.getBoundingClientRect();
    const saturdayEmployee = {
      ...findEmployeeRecordById("fitness-weekday-info-idabin"),
      id: "fitness-saturday-only-qa",
      name: "토요일 근무자",
      weeklyWorkHours: { sat: "10:00-18:00" }
    };
    const offDutyDateKey = "2026-08-10";
    state.employeeLogs[offDutyDateKey] ||= {};
    state.employeeLogs[offDutyDateKey][saturdayEmployee.id] = createEmployeeLog(saturdayEmployee, state.profile, offDutyDateKey);
    const saturdayModel = getOverviewEmployeeSummaryModel(
      getWorklogOverviewGroups().find((group) => group.id === "fitness"),
      saturdayEmployee.id,
      saturdayEmployee,
      offDutyDateKey
    );
    const saturdayAlerts = buildEmployeeInsightAlerts(saturdayEmployee, saturdayModel.dayLog, saturdayModel);
    const recentPatternEmployee = {
      ...saturdayEmployee,
      id: "fitness-recent-pattern-qa",
      name: "최근 토요일 근무자",
      weeklyWorkHours: {}
    };
    ["2026-07-11", "2026-07-18", "2026-07-25", "2026-08-01", "2026-08-08"].forEach((dateKey) => {
      state.employeeLogs[dateKey] ||= {};
      state.employeeLogs[dateKey][recentPatternEmployee.id] = {
        ...createEmployeeLog(recentPatternEmployee, state.profile, dateKey),
        clockIn: "10:00",
        clockOut: "18:00",
        attendanceStatus: "퇴근"
      };
    });
    const recentPatternLog = createEmployeeLog(recentPatternEmployee, state.profile, offDutyDateKey);
    const recentPattern = getRecentEmployeeWorkPattern(recentPatternEmployee, offDutyDateKey);
    const recentPatternStatus = getOverviewWorkStatus(recentPatternEmployee, recentPatternLog, offDutyDateKey);
    const configuredMondayEmployee = {
      ...recentPatternEmployee,
      id: "fitness-configured-monday-qa",
      weeklyWorkHours: { mon: "10:00-18:00" }
    };
    const configuredMondayStatus = getOverviewWorkStatus(
      configuredMondayEmployee,
      createEmployeeLog(configuredMondayEmployee, state.profile, offDutyDateKey),
      offDutyDateKey
    );
    return {
      selectedPageId: currentPage?.id || "",
      intendedPageId: employeePage?.id || "",
      selectedPageType: currentPage?.type || "",
      clockText: clock?.textContent?.trim() || "",
      clockHidden: Boolean(clock?.hidden),
      timeText: time?.textContent?.trim() || "",
      timeSingleLine: !time || time.scrollHeight <= time.clientHeight + 2,
      centerSheetHeight: centerSheet?.height || 0,
      employeeSheetWidth: employeeSheet?.getBoundingClientRect().width || 0,
      employeeHeadHeight: employeeHead?.height || 0,
      summaryCellHeight: summaryCell?.height || 0,
      saturdayWorkStatus: saturdayModel.workStatus?.key || "",
      saturdayAttendance: saturdayModel.attendance || "",
      saturdaySignalCount: saturdayModel.signalCount,
      saturdayAlertTitles: saturdayAlerts.map((item) => item.title),
      recentPatternLikelyOff: recentPattern.likelyOff,
      recentPatternSource: recentPattern.source,
      recentPatternStatus: recentPatternStatus.key,
      configuredMondayStatus: configuredMondayStatus.key,
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (!liveFitnessMetrics.intendedPageId || liveFitnessMetrics.selectedPageId !== liveFitnessMetrics.intendedPageId
    || liveFitnessMetrics.selectedPageType !== "employee") {
    fail("representative fitness employee page should survive rerenders without returning to center operations", JSON.stringify(liveFitnessMetrics));
  }
  if (liveFitnessMetrics.clockHidden || !/^현재 \d{2}:\d{2}$/.test(liveFitnessMetrics.clockText)
    || !/^\d{2}:\d{2}$/.test(liveFitnessMetrics.timeText) || !liveFitnessMetrics.timeSingleLine) {
    fail("fitness schedule should show live time and keep schedule times on one line", JSON.stringify(liveFitnessMetrics));
  }
  if (liveFitnessMetrics.centerSheetHeight > 560 || liveFitnessMetrics.horizontalOverflow > 2) {
    fail("fitness center overview should not reserve a tall empty sheet", JSON.stringify(liveFitnessMetrics));
  }
  if (liveFitnessMetrics.saturdayWorkStatus !== "off"
    || liveFitnessMetrics.saturdayAttendance !== "근태 확인 제외"
    || liveFitnessMetrics.saturdaySignalCount !== 0
    || liveFitnessMetrics.saturdayAlertTitles.includes("근태 확인")
    || liveFitnessMetrics.saturdayAlertTitles.includes("업무일지 공백")) {
    fail("off-duty employees should not receive attendance or blank-worklog warnings", JSON.stringify(liveFitnessMetrics));
  }
  if (!liveFitnessMetrics.recentPatternLikelyOff
    || liveFitnessMetrics.recentPatternSource !== "recent-pattern"
    || liveFitnessMetrics.recentPatternStatus !== "off"
    || liveFitnessMetrics.configuredMondayStatus === "off") {
    fail("attendance evaluation should prefer configured weekdays and use recent work patterns only as a cautious fallback", JSON.stringify(liveFitnessMetrics));
  }
  if (liveFitnessMetrics.employeeSheetWidth > 360
    || liveFitnessMetrics.employeeHeadHeight > 74
    || liveFitnessMetrics.summaryCellHeight > 45) {
    fail("representative fitness cards should use a compact horizontal and vertical density", JSON.stringify(liveFitnessMetrics));
  }
  const rolloverDate = await page.evaluate(() => {
    const liveDateKey = formatDateKey(new Date());
    todayKey = getPreviousDateKey(liveDateKey);
    state.selectedDateKey = todayKey;
    refreshCurrentTimeIndicators();
    return { liveDateKey, todayKey, selectedDateKey: state.selectedDateKey };
  });
  if (rolloverDate.todayKey !== rolloverDate.liveDateKey || rolloverDate.selectedDateKey !== rolloverDate.liveDateKey) {
    fail("a long-open app should automatically roll from a stale date to the live date", JSON.stringify(rolloverDate));
  }
  const resumedDate = await page.evaluate(() => {
    authState.user = null;
    state.selectedDateKey = getPreviousDateKey(todayKey);
    localStorage.setItem(storageKey, JSON.stringify(state));
    const resumeEvent = new Event("pageshow");
    Object.defineProperty(resumeEvent, "persisted", { value: true });
    window.dispatchEvent(resumeEvent);
    return {
      selectedDateKey: state.selectedDateKey,
      todayKey,
      storedDateKey: JSON.parse(localStorage.getItem(storageKey) || "{}").selectedDateKey || "",
    };
  });
  if (resumedDate.selectedDateKey !== resumedDate.todayKey || resumedDate.storedDateKey !== resumedDate.todayKey) {
    fail("reopened tablet app should restore the live today date", JSON.stringify(resumedDate));
  }
  if (errors.length) fail("tablet representative worklog page errors", errors.join(" | "));
  await page.close();
}

async function checkDesktopEmployeeWorklog(browser) {
  const { page, errors } = await openPage(browser, { width: 1440, height: 900 });
  await seedApprovedBangjuEmployee(page);
  await page.evaluate(() => {
    localStorage.setItem("beyond-worklog-global-view-mode", "classic");
    window.switchView?.("bangju-log");
    document.body.classList.remove("physical-phone-device");
  });
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".worklog-shell");
    const reportView = document.querySelector("#view-report");
    const today = document.querySelector("#view-today");
    const dateTitle = document.querySelector("#worklogDayTitle");
    const reportBox = document.querySelector("#employeeReport");
    const memoBox = document.querySelector("#employeeMemo");
    const taskPanel = document.querySelector(".worklog-task-panel");
    const schedulePanel = document.querySelector(".worklog-schedule-panel");
    const coworkerPanel = document.querySelector(".worklog-coworker-page");
    const taskRect = taskPanel?.getBoundingClientRect();
    const coworkerRect = coworkerPanel?.getBoundingClientRect();
    const pulse = document.querySelector("#worklogPulse");
    const pulseText = document.querySelector("#worklogPulseText")?.textContent?.replace(/\s+/g, " ").trim() || "";
    return {
      activeView: document.body.dataset.activeView,
      layoutMode: document.body.dataset.layoutMode,
      viewportDensity: document.body.dataset.viewportDensity,
      resolutionClass: document.body.dataset.resolutionClass,
      shellWidth: shell?.getBoundingClientRect().width || 0,
      reportDisplay: getComputedStyle(reportView).display,
      todayDisplay: getComputedStyle(today).display,
      dateFont: parseFloat(getComputedStyle(dateTitle).fontSize),
      reportHeight: reportBox?.getBoundingClientRect().height || 0,
      memoHeight: memoBox?.getBoundingClientRect().height || 0,
      taskWidth: taskPanel?.getBoundingClientRect().width || 0,
      scheduleWidth: schedulePanel?.getBoundingClientRect().width || 0,
      coworkerDisplay: coworkerPanel ? getComputedStyle(coworkerPanel).display : "none",
      coworkerWidth: coworkerRect?.width || 0,
      coworkerBesideDaily: Boolean(taskRect && coworkerRect && coworkerRect.left > taskRect.right && Math.abs(coworkerRect.top - taskRect.top) < 5),
      scrollHeight: document.documentElement.scrollHeight,
      viewportHeight: window.innerHeight,
      pulseText,
      pulseLabel: pulse ? getComputedStyle(pulse, "::before").content : "",
      pulseHeight: pulse?.getBoundingClientRect().height || 0,
    };
  });

  if (metrics.activeView !== "bangju-log") fail("desktop active view mismatch", metrics.activeView);
  if (metrics.layoutMode !== "wide") fail("desktop worklog should automatically use wide classic layout", metrics.layoutMode);
  if (metrics.viewportDensity !== "high" || metrics.resolutionClass !== "desktop") {
    fail("desktop monitor should automatically use the compact resolution profile", JSON.stringify(metrics));
  }
  if (metrics.reportDisplay !== "none") fail("inactive report view leaked under worklog", metrics.reportDisplay);
  if (metrics.todayDisplay !== "grid") fail("desktop worklog should use compact grid", metrics.todayDisplay);
  if (metrics.dateFont > 36) fail("desktop date font is too large", `${metrics.dateFont}px`);
  if (metrics.shellWidth < 1200 || metrics.shellWidth > 1400) fail("desktop employee shell should use the available classic width", `${metrics.shellWidth}px`);
  if (metrics.reportHeight > 100 || metrics.memoHeight > 100) fail("report/memo tail is too tall", `${metrics.reportHeight}/${metrics.memoHeight}`);
  const widthRatio = metrics.taskWidth / Math.max(1, metrics.scheduleWidth);
  if (widthRatio < 0.88 || widthRatio > 1.12) fail("task/schedule columns are not balanced", String(widthRatio));
  if (metrics.coworkerDisplay === "none" || metrics.coworkerWidth < 260 || !metrics.coworkerBesideDaily) {
    fail("desktop worklog should show coworker worklogs beside the personal worklog", JSON.stringify(metrics));
  }
  if (metrics.scrollHeight > metrics.viewportHeight * 1.9) fail("desktop worklog still has excessive vertical tail", `${metrics.scrollHeight}/${metrics.viewportHeight}`);
  if (!metrics.pulseLabel.includes("오늘 집중") || metrics.pulseHeight < 42
    || /오늘 실행|운영 신호|님,/.test(metrics.pulseText) || metrics.pulseText.length > 42) {
    fail("worklog focus banner should be short, prominent, and action-oriented", JSON.stringify(metrics));
  }

  await page.evaluate(() => {
    window.setSelectedDateKey?.("2026-07-22");
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(120);
  await page.dispatchEvent("#view-today", "pointerdown", { pointerId: 1, clientX: 520, clientY: 260, bubbles: true });
  await page.dispatchEvent("#view-today", "pointerup", { pointerId: 1, clientX: 520, clientY: 390, bubbles: true });
  await page.waitForTimeout(450);
  const prevSwipeDate = await page.evaluate(() => JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").selectedDateKey);
  if (prevSwipeDate !== "2026-07-21") fail("vertical pull-down should move to previous date", prevSwipeDate);

  await page.evaluate(() => {
    window.setSelectedDateKey?.("2026-07-22");
    window.scrollTo(0, document.scrollingElement?.scrollHeight || 0);
  });
  await page.waitForTimeout(120);
  await page.dispatchEvent("#view-today", "pointerdown", { pointerId: 2, clientX: 520, clientY: 620, bubbles: true });
  await page.dispatchEvent("#view-today", "pointerup", { pointerId: 2, clientX: 520, clientY: 470, bubbles: true });
  await page.waitForTimeout(450);
  const nextSwipeDate = await page.evaluate(() => JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").selectedDateKey);
  if (nextSwipeDate !== "2026-07-23") fail("vertical push-up should move to next date", nextSwipeDate);

  await page.evaluate(() => {
    window.setTodayPageMode?.("common");
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(150);
  const commonSchedule = await page.evaluate(() => {
    const board = document.querySelector("#commonScheduleBoard");
    return {
      title: board?.querySelector(".common-week-header strong")?.textContent?.trim() || "",
      sectionCount: board?.querySelectorAll(".company-common-section").length || 0,
      hasPriorityControl: Boolean(board?.querySelector(".priority-select, .task-status-cell, .overview-priority-box")),
      hasSectionTitles: /부서 월간 핵심일정|개인 주간 실행이벤트/.test(board?.textContent || ""),
      hasAddButton: Boolean(board?.querySelector("[data-common-add-section]")),
      hasLegacyWeeklyCopy: /Beyond Work Weekly|일간 페이지에 업무를 입력하세요/.test(board?.textContent || ""),
    };
  });
  if (!commonSchedule.title.includes("실행일정")) fail("common page should be company common schedule", JSON.stringify(commonSchedule));
  if (commonSchedule.sectionCount !== 4) fail("common page should render four execution sections", JSON.stringify(commonSchedule));
  if (!commonSchedule.hasSectionTitles) fail("common page should show monthly and weekly section titles", JSON.stringify(commonSchedule));
  if (!commonSchedule.hasAddButton) fail("common page should expose add controls for editable common sections", JSON.stringify(commonSchedule));
  if (commonSchedule.hasPriorityControl) fail("common schedule should not expose priority controls", JSON.stringify(commonSchedule));
  if (commonSchedule.hasLegacyWeeklyCopy) fail("legacy weekly summary copy leaked into common schedule", JSON.stringify(commonSchedule));

  await page.evaluate(() => {
    state.fitnessLogPage = 1;
    window.switchView?.("fitness-log");
  });
  await page.waitForTimeout(220);
  const fitnessDesktop = await page.evaluate(() => {
    const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect() || null;
    const task = rect("#view-fitness-log .fitness-log-task-panel");
    const schedule = rect("#view-fitness-log .fitness-log-schedule-panel");
    const coworkers = rect("#fitnessDesktopCoworkerBoard");
    return {
      activeView: document.body.dataset.activeView,
      layoutMode: document.body.dataset.layoutMode,
      shellWidth: document.querySelector(".worklog-shell")?.getBoundingClientRect().width || 0,
      desktopGridDisplay: getComputedStyle(document.querySelector(".fitness-desktop-worklog-grid")).display,
      coworkerDisplay: getComputedStyle(document.querySelector("#fitnessDesktopCoworkerBoard")).display,
      coworkerCount: document.querySelectorAll("#fitnessDesktopCoworkerBoard .fitness-desktop-coworker-card").length,
      columnsAligned: Boolean(task && schedule && coworkers && Math.abs(task.top - schedule.top) < 5 && Math.abs(task.top - coworkers.top) < 5 && task.right <= schedule.left && schedule.right <= coworkers.left),
      taskRect: task ? { left: task.left, top: task.top, right: task.right, width: task.width } : null,
      scheduleRect: schedule ? { left: schedule.left, top: schedule.top, right: schedule.right, width: schedule.width } : null,
      coworkerRect: coworkers ? { left: coworkers.left, top: coworkers.top, right: coworkers.right, width: coworkers.width } : null,
      openButtonCount: document.querySelectorAll("#fitnessDesktopCoworkerBoard [data-fitness-desktop-open]").length,
    };
  });
  if (fitnessDesktop.activeView !== "fitness-log" || fitnessDesktop.layoutMode !== "wide" || fitnessDesktop.shellWidth < 1200) {
    fail("desktop fitness worklog should open in the wide classic surface", JSON.stringify(fitnessDesktop));
  }
  if (fitnessDesktop.desktopGridDisplay !== "grid" || fitnessDesktop.coworkerDisplay !== "grid" || fitnessDesktop.coworkerCount < 2 || !fitnessDesktop.columnsAligned || fitnessDesktop.openButtonCount !== fitnessDesktop.coworkerCount) {
    fail("desktop fitness worklog should align personal tasks, schedule, and coworker worklogs", JSON.stringify(fitnessDesktop));
  }

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.evaluate(() => {
    renderResponsiveMode();
    window.switchView?.("fitness-log");
  });
  await page.waitForTimeout(180);
  const portraitTablet = await page.evaluate(() => ({
    flow: document.body.dataset.responsiveFlow || "",
    layout: document.body.dataset.layoutMode || "",
    isPhysicalPhone: document.body.classList.contains("physical-phone-device"),
    shellWidth: document.querySelector(".worklog-shell")?.getBoundingClientRect().width || 0,
    desktopGridDisplay: getComputedStyle(document.querySelector(".fitness-desktop-worklog-grid")).display,
    coworkerDisplay: getComputedStyle(document.querySelector("#fitnessDesktopCoworkerBoard")).display,
    horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  if (portraitTablet.flow !== "portrait" || portraitTablet.layout !== "phone" || portraitTablet.isPhysicalPhone
    || portraitTablet.shellWidth < 580 || portraitTablet.shellWidth > 630
    || portraitTablet.desktopGridDisplay !== "block" || portraitTablet.coworkerDisplay !== "none"
    || portraitTablet.horizontalOverflow > 2) {
    fail("portrait tablet should automatically use a full-height single-column smartphone flow", JSON.stringify(portraitTablet));
  }

  if (errors.length) fail("desktop page errors", errors.join(" | "));
  await page.close();
}

async function checkPhoneWorklog(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await seedApprovedBangjuEmployee(page);
  await page.evaluate(() => {
    window.switchView?.("bangju-log");
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
  });
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const taskPanel = document.querySelector(".worklog-task-panel");
    const schedulePanel = document.querySelector(".worklog-schedule-panel");
    const reportView = document.querySelector("#view-report");
    return {
      taskWidth: taskPanel?.getBoundingClientRect().width || 0,
      scheduleWidth: schedulePanel?.getBoundingClientRect().width || 0,
      reportDisplay: getComputedStyle(reportView).display,
      taskAiBefore: getComputedStyle(document.querySelector(".day-task-panel .ai-section-button")).display,
      scheduleAiBefore: getComputedStyle(document.querySelector(".day-schedule-panel .ai-section-button")).display,
    };
  });
  if (metrics.reportDisplay !== "none") fail("phone inactive report view leaked", metrics.reportDisplay);
  if (metrics.taskAiBefore !== "none" || metrics.scheduleAiBefore !== "none") fail("worklog coaching buttons should stay hidden outside expanded panels", JSON.stringify(metrics));
  const widthRatio = metrics.taskWidth / Math.max(1, metrics.scheduleWidth);
  if (widthRatio < 0.82 || widthRatio > 1.18) fail("phone task/schedule split is not balanced", String(widthRatio));

  const expandIcon = await page.evaluate(() => {
    const button = document.querySelector(".day-task-panel [data-mobile-focus-open='tasks']");
    return {
      lens: getComputedStyle(button, "::before").content,
      handle: getComputedStyle(button, "::after").content,
    };
  });
  if (!expandIcon.lens.includes("+") || expandIcon.handle !== '""') {
    fail("phone worklog expand icon should be a plus magnifier", JSON.stringify(expandIcon));
  }

  await page.click(".day-task-panel [data-mobile-focus-open='tasks']");
  await page.waitForTimeout(100);
  const panelTapFocus = await page.evaluate(() => ({
    focused: document.querySelector("#worklogMain")?.classList.contains("is-focus-tasks"),
    aiVisible: getComputedStyle(document.querySelector(".day-task-panel .ai-section-button")).display !== "none",
  }));
  if (!panelTapFocus.focused || !panelTapFocus.aiVisible) fail("phone worklog task expand button should open focus mode with coaching", JSON.stringify(panelTapFocus));

  const taskFocusScroll = await page.evaluate(() => {
    const panel = document.querySelector(".day-task-panel");
    const addButton = document.querySelector("#worklogTaskBoard .worklog-add-row");
    const style = panel ? getComputedStyle(panel) : null;
    return {
      maxHeight: style?.maxHeight || "",
      overflowY: style?.overflowY || "",
      panelClientHeight: panel?.clientHeight || 0,
      panelScrollHeight: panel?.scrollHeight || 0,
      addButtonVisible: Boolean(addButton && getComputedStyle(addButton).display !== "none"),
    };
  });
  if (taskFocusScroll.maxHeight !== "none"
    || taskFocusScroll.overflowY !== "visible"
    || taskFocusScroll.panelScrollHeight > taskFocusScroll.panelClientHeight + 2
    || !taskFocusScroll.addButtonVisible) {
    fail("phone worklog task focus should expose the full panel and add button", JSON.stringify(taskFocusScroll));
  }

  const collapseIcon = await page.evaluate(() => {
    const button = document.querySelector(".day-task-panel [data-mobile-focus-close]");
    return {
      lens: getComputedStyle(button, "::before").content,
      handle: getComputedStyle(button, "::after").content,
    };
  });
  if (!collapseIcon.lens.includes("-") || collapseIcon.handle !== '""') {
    fail("phone worklog collapse icon should be a minus magnifier", JSON.stringify(collapseIcon));
  }

  await page.click(".day-task-panel [data-mobile-focus-close]");
  await page.waitForTimeout(150);
  const taskRestored = await page.evaluate(() => ({
    restored: !document.querySelector("#worklogMain")?.classList.contains("is-mobile-focus-active"),
    aiHidden: getComputedStyle(document.querySelector(".day-task-panel .ai-section-button")).display === "none",
  }));
  if (!taskRestored.restored || !taskRestored.aiHidden) fail("phone worklog task focus close button did not restore split mode", JSON.stringify(taskRestored));

  await page.click(".day-schedule-panel [data-mobile-focus-open='schedule']");
  await page.waitForTimeout(100);
  const scheduleTapFocus = await page.evaluate(() => document.querySelector("#worklogMain")?.classList.contains("is-focus-schedule"));
  if (!scheduleTapFocus) fail("phone worklog schedule expand button should open focus mode");

  await page.click(".day-schedule-panel [data-mobile-focus-close]");
  await page.waitForTimeout(150);
  const restored = await page.evaluate(() => !document.querySelector("#worklogMain")?.classList.contains("is-mobile-focus-active"));
  if (!restored) fail("phone worklog schedule focus close button did not restore split mode");

  const rowsBeforeDelete = await page.locator("#worklogTaskBoard .worklog-task-row").count();
  let deleteConfirmationText = "";
  // Playwright는 confirm 창이 열린 상태에서는 click 완료를 기다리므로,
  // 확인창이 열리기 전에 처리기를 등록해야 모바일 QA가 멈추지 않는다.
  page.once("dialog", async (dialog) => {
    deleteConfirmationText = dialog.message();
    await dialog.accept();
  });
  await page.click("#worklogTaskBoard .task-delete");
  const undoToast = page.locator("#undoToast");
  await undoToast.getByRole("button", { name: "되돌리기" }).click();
  const undoDelete = {
    rowsBefore: rowsBeforeDelete,
    rowsAfter: await page.locator("#worklogTaskBoard .worklog-task-row").count(),
    hasUndo: await undoToast.textContent().then((text) => Boolean(text?.includes("되돌리기"))),
  };
  if (!deleteConfirmationText || !undoDelete.hasUndo || undoDelete.rowsAfter !== undoDelete.rowsBefore) {
    fail("worklog delete undo should restore task rows", JSON.stringify(undoDelete));
  }

  if (errors.length) fail("phone page errors", errors.join(" | "));
  await page.close();
}

async function checkWorklogInputResponsiveness(browser) {
  const { page, errors } = await openPage(browser, { width: 360, height: 800 });
  await seedApprovedBangjuEmployee(page);
  await page.evaluate(() => {
    window.switchView?.("bangju-log");
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
  });
  await page.waitForTimeout(180);
  const immediate = await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    window.__inputQaLocalWrites = 0;
    Storage.prototype.setItem = function patchedSetItem(key, value) {
      if (key === storageKey) window.__inputQaLocalWrites += 1;
      return originalSetItem.call(this, key, value);
    };
    const task = document.querySelector(".task-text-input");
    const report = document.getElementById("employeeReport");
    if (!task || !report) return { missing: true };
    task.focus();
    const startedAt = performance.now();
    for (let index = 1; index <= 24; index += 1) {
      task.value = `지연 없는 우선업무 ${index}`;
      task.dispatchEvent(new Event("input", { bubbles: true }));
      report.value = `지연 없는 업무보고 ${index}`;
      report.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return {
      missing: false,
      elapsed: performance.now() - startedAt,
      localWrites: window.__inputQaLocalWrites,
      taskValue: task.value,
      reportValue: report.value,
      taskFocused: document.activeElement === task,
    };
  });
  if (immediate.missing
    || immediate.localWrites !== 0
    || immediate.elapsed > 250
    || !immediate.taskFocused
    || immediate.taskValue !== "지연 없는 우선업무 24"
    || immediate.reportValue !== "지연 없는 업무보고 24") {
    fail("rapid worklog typing should remain responsive and defer heavy persistence", JSON.stringify(immediate));
  }
  // Input writes wait for a short debounce and then run in idle time so typing
  // remains smooth even when the worklog has a large local history.
  await page.waitForTimeout(1400);
  const persisted = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "{}");
    const employeeId = getProfileMappedEmployeeId() || "profile-user";
    const dateKey = getActiveDateKey();
    const log = stored.employeeLogs?.[dateKey]?.[employeeId] || stored.employeeLogs?.[dateKey]?.["profile-user"];
    return {
      localWrites: window.__inputQaLocalWrites,
      task: log?.tasks?.[0]?.text || "",
      report: log?.report || "",
    };
  });
  if (persisted.localWrites !== 1
    || persisted.task !== "지연 없는 우선업무 24"
    || persisted.report !== "지연 없는 업무보고 24") {
    fail("batched input persistence should save the final worklog values exactly once", JSON.stringify(persisted));
  }
  if (errors.length) fail("worklog input responsiveness page errors", errors.join(" | "));
  await page.close();
}

async function checkExplicitWorklogExpandOutsidePhoneMode(browser) {
  const { page, errors } = await openPage(browser, { width: 430, height: 900 });
  await seedApprovedBangjuEmployee(page);
  await page.evaluate(() => {
    window.switchView?.("bangju-log");
    document.body.classList.remove("physical-phone-device", "smartphone-device");
    document.body.dataset.layoutMode = "classic";
    document.body.dataset.viewMode = "classic";
    window.setTodayPageMode?.("daily");
  });
  await page.waitForTimeout(250);

  await page.click(".day-task-panel [data-mobile-focus-open='tasks']");
  await page.waitForTimeout(120);
  const taskFocus = await page.evaluate(() => {
    const main = document.querySelector("#worklogMain");
    const taskPanel = document.querySelector(".day-task-panel");
    const schedulePanel = document.querySelector(".day-schedule-panel");
    return {
      focused: main?.classList.contains("is-focus-tasks"),
      taskVisible: taskPanel ? getComputedStyle(taskPanel).display !== "none" : false,
      scheduleHidden: schedulePanel ? getComputedStyle(schedulePanel).display === "none" : false,
    };
  });
  if (!taskFocus.focused || !taskFocus.taskVisible || !taskFocus.scheduleHidden) {
    fail("explicit worklog task expand should work outside phone mode", JSON.stringify(taskFocus));
  }

  await page.click(".day-task-panel [data-mobile-focus-close]");
  await page.waitForTimeout(150);
  await page.click(".day-schedule-panel [data-mobile-focus-open='schedule']");
  await page.waitForTimeout(120);
  const scheduleFocus = await page.evaluate(() => {
    const main = document.querySelector("#worklogMain");
    const taskPanel = document.querySelector(".day-task-panel");
    const schedulePanel = document.querySelector(".day-schedule-panel");
    return {
      focused: main?.classList.contains("is-focus-schedule"),
      taskHidden: taskPanel ? getComputedStyle(taskPanel).display === "none" : false,
      scheduleVisible: schedulePanel ? getComputedStyle(schedulePanel).display !== "none" : false,
    };
  });
  if (!scheduleFocus.focused || !scheduleFocus.taskHidden || !scheduleFocus.scheduleVisible) {
    fail("explicit worklog schedule expand should work outside phone mode", JSON.stringify(scheduleFocus));
  }

  await page.click(".day-schedule-panel [data-mobile-focus-close]");
  await page.waitForTimeout(150);
  const restored = await page.evaluate(() => !document.querySelector("#worklogMain")?.classList.contains("is-mobile-focus-active"));
  if (!restored) fail("explicit worklog expand close should restore split mode");

  if (errors.length) fail("explicit worklog expand errors", errors.join(" | "));
  await page.close();
}

async function checkOverviewCommandBoard(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-23",
      selectedEmployeeId: "bangju-finance-manager",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "Benny",
        nickname: "베니",
        approvalStatus: "approved",
      },
      employeeLogs: {},
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.setSelectedDateKey?.("2026-08-02");
    window.eval(`
      siteWeatherAddressTargets.forEach((target, index) => {
        state.siteWeatherAddresses[target.key] = "울산광역시 대표 설정 " + (index + 1);
        state.weatherCache[getWeatherCacheKey(target.key, "2026-08-02")] = {
          siteKey: target.key,
          dateKey: "2026-08-02",
          location: "울산 " + target.label,
          condition: "맑음",
          weatherCode: 0,
          temperature: 25 + index,
          humidity: 58
        };
      });
      switchView("worklog-overview");
    `);
  });
  await page.waitForTimeout(350);

  const metrics = await page.evaluate(() => {
    const title = document.querySelector(".worklog-overview-hero h2");
    const dateTitle = document.querySelector("#overviewDateTitle");
    const header = document.querySelector(".worklog-header");
    const hero = document.querySelector(".worklog-overview-hero");
    const dateYear = document.querySelector("#overviewDateYear")?.getBoundingClientRect();
    const dateDay = document.querySelector("#overviewDateDay")?.getBoundingClientRect();
    const headerRect = header?.getBoundingClientRect();
    const heroRect = hero?.getBoundingClientRect();
    const hiddenTaskChrome = [...document.querySelectorAll(".overview-task-marker, .overview-priority-box")]
      .every((node) => getComputedStyle(node).display === "none");
    return {
      activeView: document.body.dataset.activeView,
      denied: Boolean(document.querySelector(".worklog-overview-denied")),
      titleText: title?.textContent?.trim() || "",
      titleColor: title ? getComputedStyle(title).color : "",
      titleHeight: title?.getBoundingClientRect().height || 0,
      subtitleCount: document.querySelectorAll(".worklog-overview-hero > div:first-child > span").length,
      dateText: dateTitle?.textContent?.trim() || "",
      dateFits: dateTitle ? dateTitle.scrollWidth <= dateTitle.clientWidth + 2 : false,
      dateSingleLine: Boolean(dateYear && dateDay && Math.abs(dateYear.top - dateDay.top) <= 2),
      headerHeroGap: headerRect && heroRect ? heroRect.top - headerRect.bottom : 0,
      heroHeight: heroRect?.height || 0,
      scopeCount: document.querySelectorAll("[data-overview-scope]").length,
      weatherCount: document.querySelectorAll("#overviewSiteWeatherBoard .site-weather-board-grid article").length,
      weatherRecordedCount: document.querySelectorAll("#overviewSiteWeatherBoard .site-weather-board-grid article.has-weather").length,
      weatherText: document.querySelector("#overviewSiteWeatherBoard")?.textContent?.replace(/\s+/g, " ").trim() || "",
      weatherHeight: document.querySelector("#overviewSiteWeatherBoard")?.getBoundingClientRect().height || 0,
      recoveredWeatherAddressCount: (() => {
        state.siteWeatherAddresses = {};
        return mergeSiteWeatherAddressesFromSnapshots([{ state: { siteWeatherAddresses: {
          "비욘드 피트니스": "울산광역시 남구 피트니스 주소",
          "(주)방주 · 재무": "울산광역시 남구 본사 주소"
        } } }]);
      })(),
      activeScope: document.querySelector("[data-overview-scope].is-active")?.dataset.overviewScope || "",
      allCommandCount: document.querySelectorAll(".overview-all-command").length,
      businessBoardCount: document.querySelectorAll(".overview-all-business-board").length,
      businessSnapshotCount: document.querySelectorAll(".overview-business-snapshot").length,
      signalReportCount: document.querySelectorAll(".representative-signal-report").length,
      signalSummaryCount: document.querySelectorAll(".representative-signal-summary article").length,
      signalRowCount: document.querySelectorAll(".representative-signal-list > article").length,
      signalActionCount: document.querySelectorAll(".representative-signal-list [data-overview-employee]").length,
      signalText: document.querySelector(".representative-signal-report")?.textContent?.replace(/\s+/g, " ").trim() || "",
      improvementCount: document.querySelectorAll(".overview-improvement-strip span").length,
      hiddenTaskChrome,
      hiddenReserveSheets: !/예비|미배정|spare/i.test(document.querySelector("#worklogOverviewGrid")?.textContent || ""),
    };
  });

  if (metrics.activeView !== "worklog-overview") fail("overview active view mismatch", metrics.activeView);
  if (metrics.denied) fail("representative overview should not be denied");
  if (metrics.titleText !== "전 사업장 업무일지") fail("overview title mismatch", metrics.titleText);
  if (metrics.titleColor !== "rgb(255, 254, 250)") fail("overview title color is not high contrast", metrics.titleColor);
  if (metrics.titleHeight > 45) fail("overview title wrapped or became too tall", `${metrics.titleHeight}px`);
  if (metrics.subtitleCount) fail("overview subtitle should be removed", String(metrics.subtitleCount));
  if (!metrics.dateFits) fail("overview date title is clipped", metrics.dateText);
  if (!metrics.dateSingleLine) fail("overview date should stay on one line", metrics.dateText);
  if (metrics.dateText !== "2026.08.02(日)") fail("overview date should keep year, month, day, and weekday", metrics.dateText);
  if (metrics.headerHeroGap < 10) fail("overview header overlaps command board", `${metrics.headerHeroGap}px`);
  if (metrics.heroHeight > 190) fail("overview hero is too tall on phone mode", `${metrics.heroHeight}px`);
  if (metrics.scopeCount < 4 || metrics.activeScope !== "all") fail("overview scope selector is not initialized", JSON.stringify({ count: metrics.scopeCount, active: metrics.activeScope }));
  if (metrics.weatherCount !== 7 || metrics.weatherRecordedCount !== 7 || !metrics.weatherText.includes("사업장별 날씨") || !metrics.weatherText.includes("비욘드 피트니스")) {
    fail("representative overview should show all configured site weather records", JSON.stringify(metrics));
  }
  if (metrics.weatherHeight > 300 || metrics.recoveredWeatherAddressCount !== 2) {
    fail("representative weather should stay compact and recover saved site addresses", JSON.stringify(metrics));
  }
  if (!metrics.allCommandCount) fail("overview all-scope command board is missing");
  if (!metrics.businessBoardCount || metrics.businessSnapshotCount < 3) fail("overview all-scope business snapshots are missing", JSON.stringify(metrics));
  if (metrics.signalReportCount !== 1
    || metrics.signalSummaryCount !== 4
    || metrics.signalRowCount < 1
    || metrics.signalRowCount > 8
    || metrics.signalActionCount !== metrics.signalRowCount
    || !metrics.signalText.includes("직원 이상신호 자동 보고")
    || !metrics.signalText.includes("인사평가나 징계 판정이 아닙니다")) {
    fail("representative overview should render an evidence-based employee signal report", JSON.stringify(metrics));
  }
  if (metrics.improvementCount < 10) fail("overview should show today's 10 improvements", String(metrics.improvementCount));
  if (!metrics.hiddenTaskChrome) fail("overview task markers/priorities should be hidden");
  if (!metrics.hiddenReserveSheets) fail("overview should hide reserve/unassigned sheets");
  await page.click('[data-overview-scope="fitness"]');
  await page.waitForTimeout(150);
  const fitnessFilter = await page.evaluate(() => ({
    activeScope: document.querySelector("[data-overview-scope].is-active")?.dataset.overviewScope || "",
    siteText: document.querySelector("#worklogOverviewGrid")?.textContent || "",
    centerSheets: document.querySelectorAll(".overview-fitness-center-sheet").length,
    rosterCards: document.querySelectorAll(".overview-fitness-roster-compact article").length,
    insightCount: document.querySelectorAll(".overview-insight-panel").length,
    fitnessSummaryCount: document.querySelectorAll(".overview-fitness-summary").length,
    directivePanelCount: document.querySelectorAll(".overview-directive-panel").length,
    fitnessSheets: document.querySelectorAll(".worklog-overview-employee-sheet.is-fitness-sheet").length,
    nonFitnessSheets: document.querySelectorAll('.worklog-overview-employee-sheet:not(.is-fitness-sheet)').length,
    firstCardIsCenter: document.querySelector('.worklog-overview-site[data-overview-site="fitness"] .overview-site-carousel')?.firstElementChild?.classList.contains("overview-fitness-center-sheet") || false,
    employeeOrder: [...document.querySelectorAll('.worklog-overview-site[data-overview-site="fitness"] .overview-sheet-head > [data-overview-employee]')]
      .map((button) => button.closest(".worklog-overview-employee-sheet")?.querySelector(".overview-sheet-head h3")?.textContent?.trim() || ""),
  }));
  if (fitnessFilter.activeScope !== "fitness") fail("overview fitness scope did not activate", fitnessFilter.activeScope);
  if (!/비욘드 피트니스/.test(fitnessFilter.siteText)) fail("overview fitness scope missing fitness label");
  if (!fitnessFilter.centerSheets) fail("overview fitness scope should start with center operations sheet", JSON.stringify(fitnessFilter));
  if (!fitnessFilter.firstCardIsCenter) fail("overview fitness center status should be the first card", JSON.stringify(fitnessFilter));
  if (fitnessFilter.employeeOrder.join("|") !== "센터장 박주홍|인포데스크 문성애|인포데스크 이다빈") {
    fail("overview fitness employees should follow the fixed operating order", JSON.stringify(fitnessFilter.employeeOrder));
  }
  if (!fitnessFilter.rosterCards) fail("overview fitness center sheet should show fitness roster cards", JSON.stringify(fitnessFilter));
  if (!fitnessFilter.insightCount) fail("overview employee insight alerts are missing");
  if (!fitnessFilter.fitnessSummaryCount) fail("fitness overview should render fitness-specific summary");
  if (!fitnessFilter.directivePanelCount) fail("overview directive panels are missing");
  if (!fitnessFilter.fitnessSheets || fitnessFilter.nonFitnessSheets) fail("overview fitness scope should show only fitness sheets", JSON.stringify(fitnessFilter));
  if (/재무대리|재무과장|공유사업부|김성민/.test(fitnessFilter.siteText)) fail("overview fitness scope leaked non-fitness employees", fitnessFilter.siteText.slice(0, 500));
  const isomiHistorical = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-07-31";
    authState.user = { id: "owner-user", email: "j3010@ymail.com" };
    authState.approvalRows = [];
    authState.approvalRowsLoaded = false;
    state.selectedDateKey = dateKey;
    state.employeeLogs[dateKey] = {};
    const oldIsomiLog = createEmployeeLog({
      id: "profile-isomi-auth",
      name: "이소미",
      org: "(주)방주",
      role: "재무 대리"
    }, {}, dateKey);
    oldIsomiLog.tasks[0].text = "7월 31일 지출 정산 마감";
    oldIsomiLog.schedule[0].text = "법인카드 증빙 정리";
    mergeVisibleStaffWorklogStates([{
      user_id: "isomi-auth",
      updated_at: "2026-07-31T18:10:00.000Z",
      state: {
        profile: {
          name: "이소미",
          email: "isomi@example.com",
          org: "(주)방주",
          role: "재무 대리",
          approvalStatus: "approved"
        },
        selectedEmployeeId: "profile-isomi-auth",
        employeeLogs: { [dateKey]: { "profile-isomi-auth": oldIsomiLog } }
      }
    }], dateKey);
    authState.approvalRows = [{
      id: "isomi-auth",
      email: "isomi@example.com",
      name: "이소미",
      org: "(주)방주",
      role: "재무 대리",
      workplace: "본사",
      approval_status: "approved"
    }];
    authState.approvalRowsLoaded = true;
    state.worklogOverviewScope = "bangju";
    normalizeState();
    renderDateNav();
    renderWorklogOverview();
    const entry = getOverviewGroupEmployeeEntries(getWorklogOverviewGroups().find((group) => group.id === "bangju"))
      .find(({ employee }) => employee.name === "이소미");
    const card = [...document.querySelectorAll(".worklog-overview-employee-sheet")]
      .find((item) => item.querySelector("h3")?.textContent.includes("이소미"));
    return JSON.stringify({
      employeeId: entry?.employeeId || "",
      storedTask: state.employeeLogs[dateKey]?.[entry?.employeeId]?.tasks?.[0]?.text || "",
      cardText: card?.textContent?.replace(/\\s+/g, " ").trim() || ""
    });
  })()`));
  const isomiHistoricalMetrics = JSON.parse(isomiHistorical);
  if (isomiHistoricalMetrics.employeeId !== "bangju-finance-assistant"
    || isomiHistoricalMetrics.storedTask !== "7월 31일 지출 정산 마감"
    || !isomiHistoricalMetrics.cardText.includes("7월 31일 지출 정산 마감")
    || !isomiHistoricalMetrics.cardText.includes("법인카드 증빙 정리")) {
    fail("representative overview should preserve Isomi's July 31 worklog after approval directory loads", isomiHistorical);
  }
  const allStaffSync = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-08-02";
    const staff = [
      ["bangju-finance-manager", "최희진", "(주)방주", "재무과장", "finance-manager@example.com"],
      ["bangju-finance-assistant", "이소미", "(주)방주", "재무 대리", "isomi@example.com"],
      ["beyond-fitness-manager", "박주홍", "(주)방주 / 비욘드 피트니스 지사", "센터장", "pjhong0@naver.com"],
      ["fitness-trainer-1", "홍현규", "(주)방주 / 비욘드 피트니스 지사", "트레이너", "trainer@example.com"],
      ["fitness-weekday-info-idabin", "이다빈", "(주)방주 / 비욘드 피트니스 지사", "인포데스크", "idabin@example.com"],
      ["fitness-info-kimyoungchae", "김영채", "(주)방주 / 비욘드 피트니스 지사", "인포데스크", "yckim1558@naver.com"],
      ["fitness-info-moonseongae", "문성애", "(주)방주 / 비욘드 피트니스 지사", "인포데스크", "moonseongae@example.com"],
      ["bangju-finance-kimkyunghee", "김경희", "(주)방주", "차장", "onse2@naver.com"],
      ["beyond-company-leader", "김성민", "(주)비욘드컴퍼니", "실장", "ksm@example.com"],
      ["beyond-shared-manager", "추소영", "(주)비욘드컴퍼니 / 공유사업부", "공유사업부 매니저", "choo@example.com"]
    ];
    state.selectedDateKey = dateKey;
    state.employeeLogs[dateKey] = {};
    authState.approvalRows = [];
    authState.approvalRowsLoaded = false;
    const rows = staff.map(([expectedId, name, org, role, email], index) => {
      const userId = "staff-auth-" + index;
      const legacyId = [expectedId, "profile-user", userId, "profile-" + userId][index % 4];
      const log = createEmployeeLog({ id: legacyId, name, org, role, email }, {}, dateKey);
      log.tasks[0].text = "전직원동기화-" + expectedId;
      // 주말 전담자처럼 해당 날짜가 기본 휴무여도, 기존 원격 원장에
      // 남아 있는 실제 일정은 병합·동기화되어야 합니다.
      const scheduleEntry = log.schedule[0] || { time: "09:00", text: "", status: "예정" };
      if (!log.schedule.length) log.schedule.push(scheduleEntry);
      scheduleEntry.text = "시간표동기화-" + expectedId;
      return {
        user_id: userId,
        updated_at: "2026-08-02T" + String(10 + index).padStart(2, "0") + ":00:00.000Z",
        state: {
          profile: { name, org, role, email, workplace: /피트니스/.test(org) ? "비욘드 피트니스" : "", approvalStatus: "approved" },
          selectedEmployeeId: legacyId,
          employeeLogs: { [dateKey]: { [legacyId]: log } }
        }
      };
    });
    mergeVisibleStaffWorklogStates(rows, dateKey);
    authState.approvalRows = rows.map((row) => ({
      id: row.user_id,
      email: row.state.profile.email,
      name: row.state.profile.name,
      org: row.state.profile.org,
      role: row.state.profile.role,
      workplace: row.state.profile.workplace,
      weekly_work_hours: row.state.profile.name === "추소영" ? { mon: "09:00-18:00" } : {},
      approval_status: "approved"
    }));
    authState.approvalRowsLoaded = true;
    normalizeState();
    const overviewIds = getWorklogOverviewGroups().flatMap(getOverviewGroupEmployeeEntries).map(({ employeeId }) => employeeId);
    const failures = staff.flatMap(([expectedId]) => {
      const log = getEmployeeLogForDate(expectedId, dateKey);
      const expectedTask = "전직원동기화-" + expectedId;
      const expectedSchedule = "시간표동기화-" + expectedId;
      const errors = [];
      if (log.tasks?.[0]?.text !== expectedTask) errors.push(expectedId + ":task");
      if (!(log.schedule || []).some((entry) => String(entry.text || "").includes(expectedSchedule))) errors.push(expectedId + ":schedule");
      if (!["fitness-trainer-1", "fitness-info-kimyoungchae"].includes(expectedId) && !overviewIds.includes(expectedId)) errors.push(expectedId + ":overview-id");
      return errors;
    });
    return JSON.stringify({ failures, overviewIds });
  })()`));
  const allStaffSyncMetrics = JSON.parse(allStaffSync);
  if (allStaffSyncMetrics.failures.length) {
    fail("representative overview should synchronize every assigned employee through canonical worklog IDs", allStaffSync);
  }
  const scheduleTypeCatalogMetrics = await page.evaluate(() => window.eval(`(() => {
    const finance = findEmployeeRecordById("bangju-finance-manager");
    const project = findEmployeeRecordById("beyond-company-leader");
    const shared = findEmployeeRecordById("beyond-shared-manager");
    const fitness = findEmployeeRecordById("beyond-fitness-manager");
    const construction = { id: "construction-qa", org: "(주)비제이종합건설", role: "공사부장", workplace: "동천체육관 현장" };
    const options = (employee) => getScheduleTypeOptionsForLog({ employeeId: employee.id });
    return JSON.stringify({
      financeKey: getScheduleTypeCatalogKey(finance),
      finance: options(finance),
      project: options(project),
      shared: options(shared),
      fitness: options(fitness),
      construction: scheduleTypeCatalog[getScheduleTypeCatalogKey(construction)],
      mealInference: inferScheduleType("중식", options(finance)),
      payrollInference: inferScheduleType("급여 지급과 4대보험 신고", options(finance)),
      cashPlanInference: inferScheduleType("자금계획 정리", options(finance)),
      receivableInference: inferScheduleType("미수금 회수와 채권 확인", options(finance)),
      cardEvidenceInference: inferScheduleType("법인카드 영수증 증빙", options(finance)),
      fitnessInstagramInference: inferScheduleType("인스타 릴스 콘텐츠 제작", options(fitness)),
      fitnessMarketingInference: inferScheduleType("여름 이벤트 광고 캠페인", options(fitness)),
      fitnessMarketingCount: (() => {
        const totals = { ...createFitnessOps(), snsPromotion: 0, outbound: 0, outsideSales: 0 };
        applyFitnessOpsItemCount(totals, "시설/청결", "블로그 작성 및 업데이트");
        applyFitnessOpsItemCount(totals, "마케팅활동", "여름 이벤트 광고");
        applyFitnessOpsItemCount(totals, "업무", "기업회원 계약");
        applyFitnessOpsItemCount(totals, "회원관리", "락커 배정");
        return {
          snsPromotion: totals.snsPromotion,
          outbound: totals.outbound,
          contractOther: totals.contractOther,
          customerOther: totals.customerOther
        };
      })(),
      attendanceReminders: {
        clockIn: buildAttendanceRecordReminder({ dateKey: "2026-08-10", workHours: "08:00-18:00", log: {}, now: new Date("2026-08-10T08:01:00+09:00") })?.action,
        clockOut: buildAttendanceRecordReminder({ dateKey: "2026-08-10", workHours: "08:00-18:00", log: { clockIn: "08:00" }, now: new Date("2026-08-10T17:51:00+09:00") })?.action,
        scheduledOff: buildAttendanceRecordReminder({ dateKey: "2026-08-10", workHours: "휴무", log: {}, now: new Date("2026-08-10T12:00:00+09:00") }),
        substitute: buildAttendanceRecordReminder({ dateKey: "2026-08-10", workHours: "휴무", log: { clockIn: "08:00" }, now: new Date("2026-08-10T16:01:00+09:00") })?.stage
      },
      financeInference: inferScheduleType("세금계산서 신고", options(finance)),
      projectInference: inferScheduleType("욕실 시공 현장 확인", options(project)),
      projectFieldInference: inferScheduleType("임시 난간대 철거, 다락 욕실 바닥 철거", options(project)),
      projectStockInference: inferScheduleType("물품 창고 재고 정리", options(project)),
      projectMoveInference: inferScheduleType("자재 픽업, 안양 이동", options(project)),
      projectMealInference: inferScheduleType("중식", options(project)),
      sharedInference: inferScheduleType("신규 입주 상담", options(shared)),
      constructionInference: inferScheduleType("현장 안전 점검", scheduleTypeCatalog.construction),
      generalEditorConnected: /openWorklogScheduleEditor/.test(document.documentElement.innerHTML) || typeof openWorklogScheduleEditor === "function"
    });
  })()`));
  const scheduleTypeCatalog = JSON.parse(scheduleTypeCatalogMetrics);
  if (scheduleTypeCatalog.financeKey !== "finance"
    || scheduleTypeCatalog.finance.includes("유료PT")
    || scheduleTypeCatalog.finance.includes("무료PT")
    || !["입금/수납", "지급/출납", "자금계획", "은행/대출", "매입/매출", "채권/채무", "회계/전표", "결산/마감", "예산/손익", "세무/신고", "급여/4대보험", "증빙/법인카드"].every((item) => scheduleTypeCatalog.finance.includes(item))
    || !["현장작업", "자재/재고", "제작/가공", "운반/이동", "견적/고객", "설계/디자인", "발주/구매"].every((item) => scheduleTypeCatalog.project.includes(item))
    || !["입주/상담", "계약/수납", "공간/시설"].every((item) => scheduleTypeCatalog.shared.includes(item))
    || !["유료PT", "무료PT", "회원관리", "SNS 홍보", "마케팅활동"].every((item) => scheduleTypeCatalog.fitness.includes(item))
    || !["공정/시공", "안전/점검", "자재/발주"].every((item) => scheduleTypeCatalog.construction.includes(item))
    || scheduleTypeCatalog.financeInference !== "세무/신고"
    || scheduleTypeCatalog.mealInference !== "휴게"
    || scheduleTypeCatalog.payrollInference !== "급여/4대보험"
    || scheduleTypeCatalog.cashPlanInference !== "자금계획"
    || scheduleTypeCatalog.receivableInference !== "채권/채무"
    || scheduleTypeCatalog.cardEvidenceInference !== "증빙/법인카드"
    || scheduleTypeCatalog.projectInference !== "현장작업"
    || scheduleTypeCatalog.projectFieldInference !== "현장작업"
    || scheduleTypeCatalog.projectStockInference !== "자재/재고"
    || scheduleTypeCatalog.projectMoveInference !== "운반/이동"
    || scheduleTypeCatalog.projectMealInference !== "휴게"
    || scheduleTypeCatalog.sharedInference !== "입주/상담"
    || scheduleTypeCatalog.constructionInference !== "안전/점검"
    || scheduleTypeCatalog.fitnessInstagramInference !== "SNS 홍보"
    || scheduleTypeCatalog.fitnessMarketingInference !== "마케팅활동"
    || scheduleTypeCatalog.fitnessMarketingCount?.snsPromotion !== 1
    || scheduleTypeCatalog.fitnessMarketingCount?.outbound !== 1
    || Number(scheduleTypeCatalog.fitnessMarketingCount?.contractOther) !== 1
    || Number(scheduleTypeCatalog.fitnessMarketingCount?.customerOther) !== 1
    || scheduleTypeCatalog.attendanceReminders?.clockIn !== "출근"
    || scheduleTypeCatalog.attendanceReminders?.clockOut !== "퇴근"
    || scheduleTypeCatalog.attendanceReminders?.scheduledOff !== null
    || scheduleTypeCatalog.attendanceReminders?.substitute !== "substitute"
    || !scheduleTypeCatalog.generalEditorConnected) {
    fail("schedule type catalog should follow each employee's business site and role", scheduleTypeCatalogMetrics);
  }
  const signalDetection = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-08-02";
    const employeeId = "bangju-finance-manager";
    const employee = findEmployeeRecordById(employeeId);
    const group = getWorklogOverviewGroups().find((item) => item.id === "bangju");
    const log = getEmployeeLogForDate(employeeId, dateKey);
    const previousStatus = log.attendanceStatus;
    const previousReport = log.report;
    log.attendanceStatus = "결석";
    log.report = "현장 안전사고 및 환불 민원 확인 필요";
    const model = getOverviewEmployeeSummaryModel(group, employeeId, employee, dateKey);
    const signals = detectRepresentativeEmployeeSignals(model, dateKey);
    log.attendanceStatus = previousStatus;
    log.report = previousReport;
    return JSON.stringify(signals.map(({ level, category, title, evidence, action }) => ({ level, category, title, evidence, action })));
  })()`));
  const signalDetectionMetrics = JSON.parse(signalDetection);
  if (!signalDetectionMetrics.some((item) => item.level === "critical" && item.category === "근태")
    || !signalDetectionMetrics.some((item) => item.level === "critical" && item.category === "안전·운영")
    || !signalDetectionMetrics.some((item) => item.category === "고객·금전")
    || signalDetectionMetrics.some((item) => !item.evidence || !item.action)) {
    fail("employee signal engine should classify attendance, safety, and customer risks with evidence and actions", signalDetection);
  }
  const overviewProjection = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-08-02";
    const writtenId = "bangju-finance-manager";
    const blankId = "bangju-finance-assistant";
    const written = getEmployeeLogForDate(writtenId, dateKey);
    written.report = "";
    written.tasks[0].text = "보고서 문장 없이 작성한 업무일지";
    const blank = getEmployeeLogForDate(blankId, dateKey);
    blank.report = "";
    blank.tasks = Array.from({ length: 8 }, (_, index) => ({ id: "blank-task-" + index, text: "", status: "예정", done: false }));
    blank.schedule = Array.from({ length: 11 }, (_, index) => ({ id: "blank-schedule-" + index, time: String(8 + index).padStart(2, "0") + ":00", text: "" }));
    state.worklogOverviewScope = "all";
    renderWorklogOverview();
    const worklogKpi = [...document.querySelectorAll(".overview-all-kpis article")]
      .find((node) => node.querySelector("span")?.textContent.trim() === "업무일지");
    state.worklogOverviewScope = "bangju";
    renderWorklogOverview();
    const blankCard = [...document.querySelectorAll(".worklog-overview-employee-sheet")]
      .find((item) => item.querySelector("h3")?.textContent.includes("이소미"));
    return JSON.stringify({
      participants: getWorklogOverviewGroups().flatMap(getOverviewGroupEmployeeEntries).length,
      kpiText: worklogKpi?.textContent?.replace(/\\s+/g, " ").trim() || "",
      taskRows: blankCard?.querySelectorAll(".overview-task-mini").length ?? -1,
      scheduleRows: blankCard?.querySelectorAll(".overview-schedule-mini").length ?? -1,
    });
  })()`));
  const overviewProjectionMetrics = JSON.parse(overviewProjection);
  if (!overviewProjectionMetrics.kpiText.includes("업무일지")
    || !overviewProjectionMetrics.kpiText.match(new RegExp("업무일지 *[1-9][0-9]*/" + overviewProjectionMetrics.participants + "(?![0-9])"))
    || overviewProjectionMetrics.taskRows !== 3
    || overviewProjectionMetrics.scheduleRows !== 3) {
    fail("representative overview should count any written worklog and keep empty previews compact", overviewProjection);
  }
  const bangjuCoworkerNavigation = await page.evaluate(() => window.eval(`(() => {
    state.selectedEmployeeId = "bangju-finance-manager";
    switchView("bangju-log");
    setTodayPageMode("coworker");
    const board = document.querySelector("#coworkerWorklogBoard");
    const names = [...(board?.querySelectorAll(".coworker-worklog-item header b") || [])].map((node) => node.textContent.trim());
    const boardText = board?.textContent?.replace(/\\s+/g, " ").trim() || "";
    const isomiButton = board?.querySelector('[data-coworker-worklog-open="bangju-finance-assistant"]');
    isomiButton?.click();
    const exitButton = document.getElementById("returnToWorklogOverviewButton");
    const result = {
      names,
      boardText,
      selectedAfterOpen: state.selectedEmployeeId,
      pageModeAfterOpen: document.querySelector("#worklogMain")?.dataset.todayPage || "",
      exitVisible: Boolean(exitButton && !exitButton.hidden),
      exitText: exitButton?.textContent?.replace(/\\s+/g, " ").trim() || "",
      fitnessLeak: /박주홍|홍현규|문성애|이다빈|김영채|피트니스/.test(board?.querySelector('[data-coworker-site="bangju"]')?.textContent || ""),
      separateFitness: Boolean(board?.querySelector('[data-coworker-site="fitness"] [data-coworker-worklog-open]')),
    };
    exitButton?.click();
    result.returnedView = document.body.dataset.activeView || "";
    return JSON.stringify(result);
  })()`));
  const bangjuCoworkerMetrics = JSON.parse(bangjuCoworkerNavigation);
  if (!bangjuCoworkerMetrics.names[0]?.includes("이소미")
    || bangjuCoworkerMetrics.fitnessLeak || !bangjuCoworkerMetrics.separateFitness
    || bangjuCoworkerMetrics.selectedAfterOpen !== "bangju-finance-assistant"
    || bangjuCoworkerMetrics.pageModeAfterOpen !== "daily"
    || !bangjuCoworkerMetrics.exitVisible
    || !bangjuCoworkerMetrics.exitText.includes("전체 업무일지")
    || bangjuCoworkerMetrics.returnedView !== "worklog-overview") {
    fail("Bangju coworker navigation should open Isomi with separate fitness staff and return to all worklogs", bangjuCoworkerNavigation);
  }
  const overviewDetailOpen = await page.evaluate(() => window.eval(`(() => {
    state.companyCommonWeeks ||= {};
    state.companyCommonWeeks["beyond-company"] ||= {};
    state.companyCommonWeeks["beyond-company"][getActiveWeekKey(state.selectedDateKey)] = {
      weekKey: getActiveWeekKey(state.selectedDateKey),
      sections: {
        departmentMonthly: [],
        departmentWeekly: [{ id: "common-overview-test", text: "전 사업장 공통 보고", owner: "김성민", eventStatus: "확정", done: false }],
        personalMonthly: [],
        personalWeekly: []
      },
      days: {}
    };
    state.worklogOverviewScope = "beyond";
    renderWorklogOverview();
    const carousel = document.querySelector('.worklog-overview-site[data-overview-site="beyond"] .overview-site-carousel');
    const employeeOrder = [...(carousel?.querySelectorAll("[data-overview-employee]") || [])]
      .map((button) => button.dataset.overviewEmployee);
    const statusLabels = [...(carousel?.querySelectorAll(".overview-work-status") || [])]
      .map((item) => ({ key: item.dataset.shiftStatus, text: item.textContent.replace(/\\s+/g, " ").trim() }));
    const commonFirst = Boolean(carousel?.firstElementChild?.classList.contains("overview-common-sheet"));
    const commonText = carousel?.firstElementChild?.textContent?.replace(/\\s+/g, " ").trim() || "";
    const liveStatus = getOverviewWorkStatus(
      { role: "실장", workHours: "09:00-18:00" },
      { clockIn: "09:00", attendanceStatus: "출근" },
      todayKey,
      new Date(todayKey + "T10:00:00")
    );
    const scheduledOffStatus = getOverviewWorkStatus(
      { role: "토요일 인포", workHours: "10:00-18:00" },
      { attendanceStatus: "비번", tasks: [], schedule: [] },
      getPreviousDateKey(todayKey),
      new Date(todayKey + "T10:00:00")
    );
    const todayWrittenStatus = getOverviewWorkStatus(
      { role: "실장", workHours: "09:00-18:00" },
      { tasks: [{ text: "오늘 작성 업무", status: "예정" }], schedule: [] },
      todayKey,
      new Date(todayKey + "T10:00:00")
    );
    const pastWorkedStatus = getOverviewWorkStatus(
      { role: "실장", workHours: "09:00-18:00" },
      { tasks: [{ text: "과거 작성 업무", status: "완료" }], schedule: [], report: "업무 완료" },
      getPreviousDateKey(todayKey),
      new Date(todayKey + "T10:00:00")
    );
    const pastMissingStatus = getOverviewWorkStatus(
      { role: "실장", workHours: "09:00-18:00" },
      { tasks: [], schedule: [] },
      getPreviousDateKey(todayKey),
      new Date(todayKey + "T10:00:00")
    );
    const openButton = document.querySelector('[data-overview-employee="beyond-company-leader"]');
    openButton?.click();
    const taskText = [...document.querySelectorAll("#worklogTaskBoard .task-text-input")]
      .map((input) => input.value)
      .find((value) => value.includes("전직원동기화-beyond-company-leader")) || "";
    const scheduleText = [...document.querySelectorAll("#worklogAppointmentList .schedule-text-input")]
      .map((input) => input.value)
      .find((value) => value.includes("시간표동기화-beyond-company-leader")) || "";
    const exitButton = document.getElementById("returnToWorklogOverviewButton");
    const result = {
      activeView: document.body.dataset.activeView || "",
      selectedEmployeeId: state.selectedEmployeeId,
      taskText,
      taskRows: document.querySelectorAll("#worklogTaskBoard .worklog-task-row").length,
      scheduleText,
      exitVisible: Boolean(exitButton && !exitButton.hidden),
      analysisVisible: !document.querySelector("#representativeEmployeeAnalysis")?.hidden,
      analysisKpis: document.querySelectorAll("#representativeEmployeeAnalysis .representative-analysis-kpis article").length,
      analysisCompetencies: document.querySelectorAll("#representativeEmployeeAnalysis .representative-competency-panel label").length,
      analysisText: document.querySelector("#representativeEmployeeAnalysis")?.textContent?.replace(/\s+/g, " ").trim() || "",
      portfolioVisible: Boolean(document.querySelector("#representativeEmployeeAnalysis .representative-portfolio-report")),
      portfolioCards: document.querySelectorAll("#representativeEmployeeAnalysis .representative-portfolio-card").length,
      portfolioText: document.querySelector("#representativeEmployeeAnalysis .representative-portfolio-report")?.textContent?.replace(/\s+/g, " ").trim() || "",
      commonFirst,
      commonText,
      employeeOrder,
      statusLabels,
      scheduledOffStatus,
      liveStatus,
      todayWrittenStatus,
      pastWorkedStatus,
      pastMissingStatus,
    };
    exitButton?.click();
    result.returnedView = document.body.dataset.activeView || "";
    state.staffMasterTab = "employee-report";
    switchView("staff");
    renderStaffMaster();
    result.staffReportVisible = Boolean(document.querySelector("#staffMasterGrid .staff-employee-report-panel .representative-portfolio-report"));
    result.staffReportCards = document.querySelectorAll("#staffMasterGrid .representative-portfolio-card").length;
    result.staffReportText = document.querySelector("#staffMasterGrid .representative-portfolio-report")?.textContent?.replace(/\s+/g, " ").trim() || "";
    result.staffReportTabVisible = [...document.querySelectorAll("#staffMasterGrid [data-staff-tab]")]
      .some((button) => button.textContent.replace(/\s+/g, " ").includes("직원 리포트"));
    return JSON.stringify(result);
  })()`));
  const overviewDetailMetrics = JSON.parse(overviewDetailOpen);
  if (overviewDetailMetrics.activeView !== "beyond-log"
    || overviewDetailMetrics.selectedEmployeeId !== "beyond-company-leader"
    || !overviewDetailMetrics.taskText
    || overviewDetailMetrics.taskRows !== 3
    || !overviewDetailMetrics.scheduleText
    || !overviewDetailMetrics.exitVisible
    || overviewDetailMetrics.analysisVisible
    || overviewDetailMetrics.analysisKpis !== 0
    || overviewDetailMetrics.analysisCompetencies !== 0
    || overviewDetailMetrics.portfolioVisible
    || overviewDetailMetrics.portfolioCards !== 0
    || !overviewDetailMetrics.staffReportVisible
    || overviewDetailMetrics.staffReportCards < 2
    || !overviewDetailMetrics.staffReportTabVisible
    || !overviewDetailMetrics.staffReportText.includes("성격·인성·잠재력 또는 인사결정은 자동으로 판정하지 않습니다")
    || !overviewDetailMetrics.staffReportText.includes("월별 업무실적·성과")
    // Evidence periods are calculated from the records that actually exist;
    // they must not be pinned to a historical start date in the smoke test.
    || !/(?:\d{4}\.\d{2}\.\d{2}\s*이후\s*저장된 업무일지·출결 기록 기준|저장일\s*\d+일\s*·\s*개인 근거\s*\d+일\)\s*기록 기준)/.test(overviewDetailMetrics.staffReportText)
    || !overviewDetailMetrics.staffReportText.includes("직원 운영·성장 리포트")
    || !overviewDetailMetrics.staffReportText.includes("대표 면담 확인")
    || !overviewDetailMetrics.staffReportText.includes("자동 판정 제외")
    || !overviewDetailMetrics.commonFirst
    || !overviewDetailMetrics.commonText.includes("전 사업장 공통 보고")
    || overviewDetailMetrics.employeeOrder[0] !== "beyond-company-leader"
    || overviewDetailMetrics.employeeOrder[1] !== "beyond-shared-manager"
    || overviewDetailMetrics.scheduledOffStatus?.key !== "off"
    || overviewDetailMetrics.scheduledOffStatus?.label !== "비번"
    || overviewDetailMetrics.liveStatus?.key !== "working"
    || overviewDetailMetrics.liveStatus?.label !== "근무중"
    || overviewDetailMetrics.todayWrittenStatus?.key !== "working"
    || overviewDetailMetrics.todayWrittenStatus?.label !== "근무중"
    || overviewDetailMetrics.pastWorkedStatus?.key !== "worked"
    || overviewDetailMetrics.pastWorkedStatus?.label !== "근무함"
    || overviewDetailMetrics.pastMissingStatus?.key !== "unrecorded"
    || overviewDetailMetrics.pastMissingStatus?.label !== "미기록"
    || overviewDetailMetrics.returnedView !== "worklog-overview") {
    fail("employee reports should live only in the representative staff workspace", overviewDetailOpen);
  }
  const staleProfileSync = await page.evaluate(() => window.eval(`(() => {
    authState.approvalRows = [
      { id: "isomi-live-user", email: "isomi@example.com", name: "이소미", org: "(주)방주", role: "재무 대리", workplace: "본사", approval_status: "approved" },
      { id: "youngchae-live-user", email: "yckim1558@naver.com", name: "김영채", org: "(주)방주 / 비욘드 피트니스 지사", role: "인포데스크", workplace: "비욘드 피트니스", approval_status: "approved" },
      { id: "choosoyoung-live-user", email: "choo@example.com", name: "추소영", org: "(주)비욘드컴퍼니 / 공유사업부", role: "공유사업부 매니저", workplace: "공유사업부", approval_status: "approved" }
    ];
    authState.approvalRowsLoaded = true;
    const rows = [
      ["2026-07-31", "isomi-live-user", "bangju-finance-assistant", "이소미 7월31일 실제업무"],
      ["2026-08-02", "youngchae-live-user", "fitness-info-kimyoungchae", "김영채 8월2일 실제업무"],
      ["2026-08-03", "choosoyoung-live-user", "beyond-shared-manager", "추소영 오늘 실제업무"]
    ].map(([dateKey, userId, expectedId, marker], index) => {
      const log = createEmployeeLog({ id: "profile-user", name: "과거 프로필", org: "미분류", role: "직원" }, {}, dateKey);
      log.tasks[0].text = marker;
      return {
        user_id: userId,
        updated_at: "2026-08-02T1" + index + ":00:00.000Z",
        state: {
          profile: { name: "과거 프로필", email: "old-" + index + "@example.com", org: "미분류", role: "직원" },
          selectedEmployeeId: "profile-user",
          employeeLogs: { [dateKey]: { "profile-user": log } }
        },
        dateKey,
        expectedId,
        marker
      };
    });
    rows.forEach((row) => {
      state.employeeLogs[row.dateKey] = {};
      mergeVisibleStaffWorklogStates([row], row.dateKey);
    });
    return JSON.stringify(rows.map(({ dateKey, expectedId, marker }) => ({
      dateKey,
      expectedId,
      marker,
      stored: state.employeeLogs[dateKey]?.[expectedId]?.tasks?.[0]?.text || ""
    })));
  })()`));
  const staleProfileMetrics = JSON.parse(staleProfileSync);
  if (staleProfileMetrics.some((item) => item.stored !== item.marker)) {
    fail("representative overview should map historical worklogs by employee account UUID even when snapshot profiles are stale", staleProfileSync);
  }
  const isomiTodaySync = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-08-05";
    authState.user = { id: "owner-user", email: "j3010@ymail.com" };
    authState.approvalRows = [
      { id: "isomi-current-user", email: "isomi-current@example.com", name: "이소미", org: "(주)방주", role: "재무 대리", approval_status: "approved" },
      { id: "isomi-legacy-user", email: "isomi-legacy@example.com", name: "이소미", org: "(주)방주", role: "재무 대리", approval_status: "approved" }
    ];
    authState.approvalRowsLoaded = true;
    state.employeeLogs[dateKey] = {};
    const currentLog = createEmployeeLog({ id: "bangju-finance-assistant", name: "이소미", org: "(주)방주", role: "재무 대리" }, {}, dateKey);
    currentLog.tasks[0].text = "이소미 오늘 실제업무";
    const legacyLog = createEmployeeLog({ id: "profile-user", name: "이소미", org: "(주)방주", role: "재무 대리" }, {}, dateKey);
    legacyLog.tasks[0].text = "이소미 이전 복제계정 업무";
    mergeVisibleStaffWorklogStates([
      {
        user_id: "isomi-legacy-user",
        updated_at: "2026-08-05T09:10:00.000Z",
        state: { profile: { name: "이소미", org: "(주)방주", role: "재무 대리" }, ownerEmployeeId: "profile-user", ownerWorklog: legacyLog }
      },
      {
        user_id: "isomi-current-user",
        updated_at: "2026-08-05T09:00:00.000Z",
        state: { profile: { name: "이소미", org: "(주)방주", role: "재무 대리" }, ownerEmployeeId: "bangju-finance-assistant", ownerWorklog: currentLog }
      }
    ], dateKey);
    return state.employeeLogs[dateKey]?.["bangju-finance-assistant"]?.tasks?.[0]?.text || "";
  })()`));
  if (isomiTodaySync !== "이소미 오늘 실제업무") {
    fail("representative overview should prefer Isomi's canonical owner worklog over a newer legacy duplicate", isomiTodaySync);
  }
  const choiheejinCanonicalSync = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-09-08";
    authState.user = { id: "owner-user", email: "j3010@ymail.com" };
    authState.approvalRows = [
      { id: "choiheejin-current-user", email: "choiheejin-current@example.com", name: "최희진", org: "(주)방주", role: "재무과장", approval_status: "approved" }
    ];
    authState.approvalRowsLoaded = true;
    state.employeeLogs[dateKey] = {};
    const employee = { id: "bangju-finance-manager", name: "최희진", org: "(주)방주", role: "재무과장" };
    const currentLog = createEmployeeLog(employee, {}, dateKey);
    currentLog.tasks[0].text = "최희진 본인 원장 업무";
    const staleLog = createEmployeeLog(employee, {}, dateKey);
    staleLog.tasks[0].text = "대표 화면에 남은 과거 복제 업무";
    mergeVisibleStaffWorklogStates([
      {
        user_id: "choiheejin-legacy-user",
        updated_at: "2026-09-08T10:10:00.000Z",
        state: {
          profile: { name: "최희진", org: "(주)방주", role: "재무과장" },
          ownerEmployeeId: "bangju-finance-manager",
          ownerWorklog: staleLog,
          employeeLogs: { [dateKey]: { "profile-user": staleLog } }
        }
      },
      {
        user_id: "choiheejin-current-user",
        updated_at: "2026-09-08T10:00:00.000Z",
        state: {
          profile: { name: "최희진", org: "(주)방주", role: "재무과장" },
          ownerEmployeeId: "bangju-finance-manager",
          ownerWorklogVersion: 2,
          ownerWorklog: currentLog,
          employeeLogs: { [dateKey]: { "bangju-finance-manager": currentLog } }
        }
      }
    ], dateKey);
    return state.employeeLogs[dateKey]?.["bangju-finance-manager"]?.tasks?.[0]?.text || "";
  })()`));
  if (choiheejinCanonicalSync !== "최희진 본인 원장 업무") {
    fail("representative view must prefer Choi Hee-jin's versioned employee worklog over a newer legacy duplicate", choiheejinCanonicalSync);
  }
  const localUnsyncedProtection = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-08-05";
    authState.user = { id: "isomi-current-user", email: "isomi-current@example.com" };
    state.profile = { ...defaultProfile, name: "이소미", org: "(주)방주", role: "재무 대리", email: "isomi-current@example.com", approvalStatus: "approved" };
    const localLog = createEmployeeLog({ id: "bangju-finance-assistant", name: "이소미", org: "(주)방주", role: "재무 대리" }, state.profile, dateKey);
    localLog.tasks[0].text = "아직 전송되지 않은 이소미 업무";
    localLog.updatedAt = "2026-08-05T09:30:00.000Z";
    state.employeeLogs[dateKey] = { "bangju-finance-assistant": localLog };
    const remoteLog = createEmployeeLog({ id: "bangju-finance-assistant", name: "이소미", org: "(주)방주", role: "재무 대리" }, state.profile, dateKey);
    remoteLog.tasks[0].text = "이전 원격 업무";
    remoteLog.updatedAt = "2026-08-05T09:00:00.000Z";
    mergeOwnRemoteEmployeeLogs({ [dateKey]: { "bangju-finance-assistant": remoteLog } });
    return state.employeeLogs[dateKey]?.["bangju-finance-assistant"]?.tasks?.[0]?.text || "";
  })()`));
  if (localUnsyncedProtection !== "아직 전송되지 않은 이소미 업무") {
    fail("employee login should not overwrite a newer unsynced local worklog with an older remote snapshot", localUnsyncedProtection);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.evaluate(() => {
    authState.user = { id: "owner-user", email: "j3010@ymail.com" };
    state.profile = {
      ...defaultProfile,
      email: "j3010@ymail.com",
      role: "대표",
      name: "Benny",
      nickname: "베니",
      approvalStatus: "approved",
    };
    state.worklogOverviewScope = "all";
    localStorage.setItem("beyond-worklog-global-view-mode", "classic");
    setSelectedDateKey("2026-08-02");
    switchView("worklog-overview");
    renderResponsiveMode();
  });
  await page.waitForTimeout(250);
  const desktopMetrics = await page.evaluate(() => {
    const shell = document.querySelector(".worklog-shell")?.getBoundingClientRect();
    const hero = document.querySelector(".worklog-overview-hero")?.getBoundingClientRect();
    const dateTitle = document.querySelector("#overviewDateTitle");
    const dateYear = document.querySelector("#overviewDateYear")?.getBoundingClientRect();
    const dateDay = document.querySelector("#overviewDateDay")?.getBoundingClientRect();
    const kpiTops = [...document.querySelectorAll(".overview-all-kpis article")].map((node) => Math.round(node.getBoundingClientRect().top));
    const businessTops = [...document.querySelectorAll(".overview-business-snapshot")].slice(0, 3).map((node) => Math.round(node.getBoundingClientRect().top));
    return {
      layoutMode: document.body.dataset.layoutMode || "",
      shellWidth: shell?.width || 0,
      heroHeight: hero?.height || 0,
      dateText: dateTitle?.textContent?.trim() || "",
      dateFits: dateTitle ? dateTitle.scrollWidth <= dateTitle.clientWidth + 2 : false,
      dateSingleLine: Boolean(dateYear && dateDay && Math.abs(dateYear.top - dateDay.top) <= 2),
      kpiColumns: new Set(kpiTops).size === 1 ? kpiTops.length : 0,
      businessColumns: businessTops.filter((top) => top === businessTops[0]).length,
      horizontalOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  if (desktopMetrics.layoutMode !== "wide" || desktopMetrics.shellWidth < 1100) {
    fail("representative overview should use the desktop canvas", JSON.stringify(desktopMetrics));
  }
  if (!desktopMetrics.dateFits || !desktopMetrics.dateSingleLine || desktopMetrics.dateText !== "2026.08.02(日)") {
    fail("desktop overview date should stay intact on one line", JSON.stringify(desktopMetrics));
  }
  if (desktopMetrics.heroHeight > 115 || desktopMetrics.kpiColumns !== 6 || desktopMetrics.businessColumns < 3 || desktopMetrics.horizontalOverflow > 2) {
    fail("desktop overview should keep a compact information-dense grid", JSON.stringify(desktopMetrics));
  }
  if (errors.length) fail("overview page errors", errors.join(" | "));
  await page.close();
}

async function checkControlTower(browser) {
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-23",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "Benny",
        nickname: "베니",
        approvalStatus: "approved",
      },
      employeeLogs: {},
    }));
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.remove("physical-phone-device");
    document.body.dataset.layoutMode = "classic";
    document.body.dataset.viewMode = "classic";
    window.eval(`
      siteWeatherAddressTargets.forEach((target, index) => {
        state.siteWeatherAddresses[target.key] = "울산광역시 사업장 " + (index + 1);
        state.weatherCache[getWeatherCacheKey(target.key, todayKey)] = {
          siteKey: target.key,
          dateKey: todayKey,
          location: "울산 " + target.label,
          condition: index % 2 ? "흐림" : "맑음",
          weatherCode: index % 2 ? 3 : 0,
          temperature: 24 + index,
          temperatureMin: 20 + index,
          temperatureMax: 28 + index,
          humidity: 55 + index,
          fetchedAt: new Date().toISOString(),
        };
      });
      switchView("control");
    `);
  });
  await page.waitForTimeout(350);

  const metrics = await page.evaluate(() => {
    const hero = document.querySelector(".control-tower-hero");
    const body = document.querySelector("#controlTowerBody");
    return {
      activeView: document.body.dataset.activeView,
      denied: Boolean(document.querySelector("#controlAccessCard:not([hidden])")),
      bodyHidden: body?.hidden,
      heroHeight: hero?.getBoundingClientRect().height || 0,
      kpiCount: document.querySelectorAll("#controlKpiGrid article").length,
      briefingCount: document.querySelectorAll("#controlBriefingList article").length,
      siteCount: document.querySelectorAll("#controlSiteGrid article").length,
      weatherCount: document.querySelectorAll("#controlSiteWeatherBoard .site-weather-board-grid article").length,
      weatherRecordedCount: document.querySelectorAll("#controlSiteWeatherBoard .site-weather-board-grid article.has-weather").length,
      weatherText: document.querySelector("#controlSiteWeatherBoard")?.textContent?.replace(/\s+/g, " ").trim() || "",
      jumpCount: document.querySelectorAll("[data-control-jump]").length,
      titleText: document.querySelector(".control-tower-hero h2")?.textContent?.trim() || "",
    };
  });

  if (metrics.activeView !== "control") fail("control tower active view mismatch", metrics.activeView);
  if (metrics.denied || metrics.bodyHidden) fail("representative control tower should be visible");
  if (metrics.titleText !== "전 사업장 운영") fail("control tower title mismatch", metrics.titleText);
  if (metrics.heroHeight > 180) fail("control tower hero is too tall", `${metrics.heroHeight}px`);
  if (metrics.kpiCount !== 6) fail("control tower should focus on six compact KPIs", String(metrics.kpiCount));
  if (metrics.briefingCount !== 3) fail("control tower briefing should show three signals", String(metrics.briefingCount));
  if (metrics.siteCount < 3) fail("control tower should show business site signals", String(metrics.siteCount));
  if (metrics.weatherCount !== 7 || metrics.weatherRecordedCount !== 7 || !metrics.weatherText.includes("비욘드 피트니스") || !metrics.weatherText.includes("맑음")) {
    fail("representative control tower should show weather for every configured site address", JSON.stringify(metrics));
  }
  if (metrics.jumpCount !== 4) fail("control tower action shortcuts missing", String(metrics.jumpCount));
  if (errors.length) fail("control tower page errors", errors.join(" | "));
  await page.close();
}

async function seedActiveTrainer(page) {
  // Mission and ledger scenarios require a current assignee, not the departed seed.
  await page.evaluate(() => window.eval(`Object.assign(employees.find(e=>e.id==="fitness-trainer-1"),{
    name:"가상트레이너",nickname:"가상트레이너",email:"active-trainer@example.invalid",worklogStatus:"active"
  })`));
}

async function checkRepresentativeProfileSeparation(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-23",
      selectedEmployeeId: "beyond-fitness-manager",
      fitnessWritableEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "정찬훈",
        nickname: "베니",
        org: "(주)방주",
        approvalStatus: "approved",
      },
      employeeLogs: {},
    }));
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.switchView?.("fitness-log");
  });
  await page.waitForTimeout(350);
  await page.evaluate(() => {
    const page = window.eval("getCurrentFitnessLogPage()");
    const employeeId = page?.id || "beyond-fitness-manager";
    const log = window.eval("getFitnessEmployeeLogForDate")(page?.employee || { id: employeeId }, "2026-07-23")
      || window.eval(`getEmployeeLogForDate(${JSON.stringify(employeeId)}, "2026-07-23")`);
    log.tasks = Array.from({ length: 8 }, (_, index) => ({
      id: `representative-blank-${index}`,
      priority: "?",
      text: "",
      status: "미완료",
      done: false,
    }));
    const scheduleEntry = log.schedule.find((entry) => entry.time === "06:00") || log.schedule[0];
    scheduleEntry.text = "(시설청결)웨이트존 청소기/(시설청결)웨이트존 거울닦기";
    delete scheduleEntry.items;
    window.eval("renderFitnessWorklog")?.(log);
  });
  await page.waitForTimeout(120);
  await page.locator("#worklogOpening").waitFor({state:"detached"});
  const metrics = await page.evaluate(() => {
    const header = document.querySelector("#globalHeaderTitle")?.textContent?.trim() || "";
    const pager = document.querySelector("#fitnessLogPagerTitle")?.textContent?.trim() || "";
    const view = document.querySelector("#view-fitness-log");
    const exitButton = document.querySelector("#returnToFitnessWorklogOverviewButton");
    const identityBadge = document.querySelector("#fitnessIdentityBadge");
    const exitRect = exitButton?.getBoundingClientRect();
    const identityRect = identityBadge?.getBoundingClientRect();
    const firstScheduleRow = document.querySelector("#fitnessAppointmentList .fitness-appointment-row");
    const filledScheduleRow = document.querySelector("#fitnessAppointmentList .fitness-appointment-row.is-filled");
    const firstScheduleTime = firstScheduleRow?.querySelector(".appointment-time");
    const smartScheduleRow = window.eval("renderFitnessAppointmentRow")({
      time: "06:00",
      text: "(시설청결)웨이트존 청소기/(시설청결)웨이트존 거울닦기",
      status: "예정",
      mergeDown: false,
    }, window.eval("getSelectedLog")());
    const snapshot = window.eval("buildRemoteSnapshot()");
    return {
      header,
      pager,
      identityBadge: document.querySelector("#fitnessIdentityBadge")?.textContent?.trim() || "",
      permission: view?.dataset.fitnessPermission || "",
      pageType: view?.dataset.fitnessPageType || "",
      selectedEmployeeId: window.state?.selectedEmployeeId || "",
      exitVisible: Boolean(exitButton && !exitButton.hidden),
      exitIdentityOverlap: Boolean(exitRect && identityRect
        && exitRect.left < identityRect.right && exitRect.right > identityRect.left
        && exitRect.top < identityRect.bottom && exitRect.bottom > identityRect.top),
      exitHitTarget: exitRect
        ? document.elementFromPoint(exitRect.left + (exitRect.width / 2), exitRect.top + (exitRect.height / 2))?.id || ""
        : "",
      analysisVisible: !document.querySelector("#fitnessRepresentativeEmployeeAnalysis")?.hidden,
      analysisKpis: document.querySelectorAll("#fitnessRepresentativeEmployeeAnalysis .representative-analysis-kpis article").length,
      analysisCompetencies: document.querySelectorAll("#fitnessRepresentativeEmployeeAnalysis .representative-competency-panel label").length,
      analysisText: document.querySelector("#fitnessRepresentativeEmployeeAnalysis")?.textContent?.replace(/\s+/g, " ").trim() || "",
      taskRows: document.querySelectorAll("#fitnessTaskBoard .worklog-task-row").length,
      firstScheduleText: filledScheduleRow?.querySelector(".fitness-appointment-summary")?.textContent?.replace(/\s+/g, " ").trim() || "",
      smartScheduleText: smartScheduleRow.querySelector(".fitness-appointment-summary")?.textContent?.replace(/\s+/g, " ").trim() || "",
      firstScheduleTimeWhiteSpace: firstScheduleTime ? getComputedStyle(firstScheduleTime).whiteSpace : "",
      firstScheduleTimeHeight: firstScheduleTime?.getBoundingClientRect().height || 0,
      snapshotOwnerEmployeeId: snapshot.ownerEmployeeId || "",
      snapshotHasOwnerWorklog: Boolean(snapshot.ownerWorklog),
      snapshotEmployeeIds: Object.keys(snapshot.employeeLogs?.[snapshot.selectedDateKey] || {}),
    };
  });
  if (/정찬훈|베니|benny/i.test(metrics.header + metrics.pager + metrics.identityBadge)) {
    fail("representative profile leaked into fitness manager sheet", `${metrics.header} / ${metrics.pager}`);
  }
  if (!/센터장|박주홍/.test(metrics.header + metrics.pager + metrics.identityBadge)) {
    fail("fitness manager identity missing after representative separation", `${metrics.header} / ${metrics.pager}`);
  }
  if (metrics.permission !== "readonly" || metrics.pageType !== "coworker") {
    fail("representative should only read the fitness manager sheet", `${metrics.permission}/${metrics.pageType}`);
  }
  if (!metrics.exitVisible
    || metrics.exitIdentityOverlap
    || metrics.exitHitTarget !== "returnToFitnessWorklogOverviewButton"
    || metrics.analysisVisible
    || metrics.analysisKpis !== 0
    || metrics.analysisCompetencies !== 0
    || metrics.analysisText
    || metrics.taskRows !== 3) {
    fail("representative fitness detail should keep reports in the staff workspace and preserve the worklog", JSON.stringify(metrics));
  }
  if (metrics.smartScheduleText !== "(시설청결) 웨이트존 청소기, 웨이트존 거울 닦기") {
    fail("same-time fitness facility tasks should be grouped into one smart label", metrics.smartScheduleText);
  }
  if (metrics.firstScheduleTimeWhiteSpace !== "nowrap" || metrics.firstScheduleTimeHeight > 24) {
    fail("fitness schedule time should stay on one line in the narrow representative view", JSON.stringify(metrics));
  }
  if (metrics.snapshotOwnerEmployeeId || metrics.snapshotHasOwnerWorklog || metrics.snapshotEmployeeIds.includes("profile-user")) {
    fail("representative remote snapshot must not contain a personal worklog", JSON.stringify(metrics));
  }
  await page.click("#returnToFitnessWorklogOverviewButton");
  if (await page.evaluate(() => document.body.dataset.activeView) !== "worklog-overview") {
    fail("representative fitness detail exit should return to the employee worklog overview");
  }
  if (errors.length) fail("representative separation page errors", errors.join(" | "));
  await page.close();
}

async function checkNonControlRoleTextDoesNotBecomeRepresentative(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-23",
      selectedEmployeeId: "profile-user",
      profile: {
        email: "kim.sungmin@example.com",
        role: "대표",
        name: "김성민",
        nickname: "김성민",
        org: "(주)방주",
        workplace: "본사",
        primaryWork: "기획/관리",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: { executiveRoom: true, staffApproval: true, worklogAll: true },
      },
      employeeLogs: {},
    }));
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.eval(`
      authState.user = { id: "kim-sungmin", email: "kim.sungmin@example.com" };
      normalizeState();
      switchView(getInitialLandingView());
    `);
  });
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => window.eval(`JSON.stringify({
    activeView: document.body.dataset.activeView,
    representative: isRepresentativeProfile(),
    approvalAuthority: hasApprovalAuthority(),
    worklogOverview: canAccessWorklogOverview(),
    profileRole: state.profile.role,
    accessPreset: state.profile.accessPreset
  })`));
  const parsed = JSON.parse(metrics);
  if (parsed.representative) fail("non-control role text should not grant representative access", metrics);
  if (parsed.approvalAuthority) fail("non-control role text should not grant approval authority", metrics);
  if (parsed.worklogOverview) fail("non-control role text should not open all-worklog overview", metrics);
  if (parsed.activeView === "executive" || parsed.activeView === "worklog-overview") {
    fail("non-control role text should land on an employee worklog", metrics);
  }
  if (errors.length) fail("non-control representative regression page errors", errors.join(" | "));
  await page.close();
}

async function checkDelegatedPermissionMenus(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  const matrix = await page.evaluate(() => window.eval(`(() => {
    authState.user = { id: "delegated-menu-user", email: "delegated@example.com" };
    const run = (permissions) => {
      state.profile = {
        ...defaultProfile,
        name: "권한위임 직원",
        role: "직원",
        org: "(주)방주",
        workplace: "본사",
        email: "delegated@example.com",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions
      };
      normalizeState();
      renderMainMenuAuthButton();
      return [...document.querySelectorAll("#mainMenuPopover button")]
        .filter((button) => !button.hidden && button.dataset.menuAction !== "toggle-more-menu")
        .map((button) => button.textContent.replace(/\\s+/g, " ").trim());
    };
    const worklogAll = run({ worklogAll: true });
    const staffOnly = run({ staffManage: true });
    const laborApproval = run({ laborSite: true, staffApproval: true });
    authState.user = { id: "fitness-manager-delegated", email: "pjhong0@naver.com" };
    state.profile = applyProfilePlacementOverride({ ...defaultProfile, email: "pjhong0@naver.com", approvalStatus: "approved", permissions: { worklogAll: true } });
    normalizeState();
    renderMainMenuAuthButton();
    const pinnedAccount = [...document.querySelectorAll("#mainMenuPopover button")]
      .filter((button) => !button.hidden && button.dataset.menuAction !== "toggle-more-menu")
      .map((button) => button.textContent.replace(/\\s+/g, " ").trim());
    authState.user = { id: "delegated-menu-user", email: "delegated@example.com" };
    state.profile.permissions = {};
    state.profile.email = "delegated@example.com";
    state.profile.accessPreset = "employee";
    normalizeState();
    switchView("staff");
    const guardedView = document.body.dataset.activeView;
    state.profile.permissions = { staffManage: true };
    state.staffMasterTab = "employee-report";
    normalizeState();
    switchView("staff");
    renderStaffMaster();
    const staffManagerReport = {
      activeTab: state.staffMasterTab,
      reportVisible: Boolean(document.querySelector("#staffMasterGrid .representative-portfolio-report")),
      tabs: [...document.querySelectorAll("#staffMasterGrid [data-staff-tab]")]
        .map((button) => button.textContent.replace(/\s+/g, " ").trim())
    };
    authState.user = { id: "executive-delegate-user", email: "delegate@example.com" };
    state.profile = {
      ...defaultProfile,
      name: "대표대행 직원",
      role: "대표 대행",
      org: "(주)방주",
      workplace: "본사",
      email: "delegate@example.com",
      approvalStatus: "approved",
      accessPreset: "executive_delegate",
      permissions: {}
    };
    normalizeState();
    switchView(getInitialLandingView());
    state.selectedEmployeeId = "bangju-finance-manager";
    switchView("bangju-log");
    renderRepresentativeEmployeeAnalysis("bangju-log");
    const executiveDelegate = {
      activeView: document.body.dataset.activeView,
      representative: isRepresentativeProfile(),
      delegate: isRepresentativeDelegateProfile(),
      overview: canAccessWorklogOverview(),
      canIssue: canIssueWorklogActionToEmployee("bangju-finance-manager"),
      canEditOwn: canEditEmployeeSlot("profile-user"),
      canEditOther: canEditEmployeeSlot("fitness-trainer-1"),
      analysisVisible: !document.querySelector("#representativeEmployeeAnalysis")?.hidden,
      portfolioVisible: Boolean(document.querySelector("#representativeEmployeeAnalysis .representative-portfolio-report"))
    };
    return JSON.stringify({ worklogAll, staffOnly, laborApproval, pinnedAccount, guardedView, staffManagerReport, executiveDelegate });
  })()`));
  const parsed = JSON.parse(matrix);
  if (!parsed.worklogAll.some((label) => label.startsWith("업무") && label.includes("전 직원 업무일지"))
    || parsed.worklogAll.some((label) => label.startsWith("직원") || label.startsWith("노무") || label.startsWith("승인함") || label.startsWith("운영"))) {
    fail("worklogAll delegation should build only the proportional all-worklog menu", matrix);
  }
  if (!parsed.staffOnly.some((label) => label.startsWith("직원"))
    || parsed.staffOnly.some((label) => label.includes("전 직원 업무일지") || label.startsWith("노무") || label.startsWith("승인함"))) {
    fail("staffManage delegation should expose staff without unrelated labor or approval menus", matrix);
  }
  if (!parsed.laborApproval.some((label) => label.startsWith("노무") && label.includes("소속 근태·휴가"))
    || !parsed.laborApproval.some((label) => label.startsWith("승인함"))
    || parsed.laborApproval.some((label) => label.startsWith("직원"))) {
    fail("laborSite and staffApproval should expose labor and approval independently", matrix);
  }
  if (!parsed.pinnedAccount.some((label) => label.startsWith("업무") && label.includes("전 직원 업무일지"))) {
    fail("fixed fitness account placement must preserve remotely delegated menu permissions", matrix);
  }
  if (parsed.executiveDelegate.representative
    || !parsed.executiveDelegate.delegate
    || !parsed.executiveDelegate.overview
    || !parsed.executiveDelegate.canIssue
    || !parsed.executiveDelegate.canEditOwn
    || parsed.executiveDelegate.canEditOther
    || parsed.executiveDelegate.analysisVisible
    || parsed.executiveDelegate.portfolioVisible
    || parsed.executiveDelegate.activeView === "worklog-overview") {
    fail("executive delegates must start in their own editor while retaining scoped overview and action authority", matrix);
  }
  if (parsed.guardedView === "staff") fail("hidden staff route should remain guarded", matrix);
  if (parsed.staffManagerReport.activeTab === "employee-report"
    || parsed.staffManagerReport.reportVisible
    || parsed.staffManagerReport.tabs.some((label) => label.includes("직원 리포트"))) {
    fail("employee evidence reports must remain representative-only", matrix);
  }
  if (errors.length) fail("delegated permission menu page errors", errors.join(" | "));
  await page.close();
}

async function checkKimSungminBeyondFitnessReadScope(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-27",
      selectedEmployeeId: "bangju-finance-manager",
      profile: {
        email: "tbakorea@gmail.com",
        role: "대표",
        name: "김성민",
        nickname: "김성민",
        org: "(주)방주",
        workplace: "본사",
        primaryWork: "기획/관리",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: {
          executiveRoom: true,
          controlTower: true,
          worklogAll: true,
          staffApproval: true,
          staffManage: true,
          laborAll: true,
        },
      },
      employeeLogs: {},
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await seedActiveTrainer(page);
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.eval(`
      authState.user = { id: "tbakorea-user", email: "tbakorea@gmail.com" };
      normalizeState();
      enforceAuthProfileBoundary(authState.user);
      normalizeProfilePlacementForAuth();
      enforceAuthProfileBoundary(authState.user);
      switchView(getInitialLandingView());
    `);
  });
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => window.eval(`JSON.stringify({
    activeView: document.body.dataset.activeView,
    representative: isRepresentativeProfile(),
    approvalAuthority: hasApprovalAuthority(),
    worklogOverview: canAccessWorklogOverview(),
    staffManage: hasProfilePermission("staffManage"),
    worklogAll: hasProfilePermission("worklogAll"),
    laborAll: hasProfilePermission("laborAll"),
    fitnessStaffRead: hasProfilePermission("fitnessStaffRead"),
    accessPreset: state.profile.accessPreset,
    permissionKeys: Object.keys(state.profile.permissions || {}).filter((key) => state.profile.permissions[key]),
    selectedEmployeeId: state.selectedEmployeeId,
    ownEditableEmployeeId: getOwnEditableEmployeeIdForView("beyond-log"),
    overviewGroups: getWorklogOverviewGroups().map((group) => group.id),
    accessibleGroups: getAccessibleWorklogSiteGroupIds(),
    coworkerIds: getCoworkerEmployeesForWorklog(findEmployeeRecordById("beyond-company-leader"), "beyond-log")
      .map(getEmployeeWorklogId),
    canEditFitnessEmployee: canEditEmployeeSlot("beyond-fitness-manager"),
    title: document.querySelector("#globalHeaderTitle")?.textContent?.trim() || "",
    badge: document.querySelector("#worklogIdentityBadge")?.textContent?.trim()
      || document.querySelector("#fitnessIdentityBadge")?.textContent?.trim()
      || "",
    visibleMenuItems: Array.from(document.querySelectorAll("#mainMenuPopover button"))
      .filter((button) => !button.hidden && getComputedStyle(button).display !== "none")
      .map((button) => button.textContent.trim().replace(/\\s+/g, " "))
  })`));
  const parsed = JSON.parse(metrics);
  if (parsed.representative || parsed.approvalAuthority || parsed.staffManage || parsed.worklogAll || parsed.laborAll) {
    fail("Kim Sungmin account must not gain representative or global staff authority", metrics);
  }
  if (parsed.accessPreset !== "employee" || !parsed.worklogOverview || !parsed.fitnessStaffRead
    || !parsed.permissionKeys.includes("worklogSite") || !parsed.permissionKeys.includes("fitnessStaffRead")) {
    fail("Kim Sungmin account should receive only the Beyond Fitness worklog read scope", metrics);
  }
  if (parsed.activeView !== "beyond-log") fail("Kim Sungmin account should land on his own Beyond company worklog", metrics);
  if (parsed.selectedEmployeeId !== "beyond-company-leader" || parsed.ownEditableEmployeeId !== "beyond-company-leader") {
    fail("Kim Sungmin account should be mapped to the Beyond company leader sheet", metrics);
  }
  if (!parsed.accessibleGroups.includes("beyond") || !parsed.accessibleGroups.includes("fitness")
    || parsed.accessibleGroups.includes("bangju")
    || !parsed.overviewGroups.includes("beyond") || !parsed.overviewGroups.includes("fitness") || parsed.overviewGroups.includes("bangju")) {
    fail("Kim Sungmin should only see Beyond Company and Beyond Fitness worklog groups", metrics);
  }
  if (!parsed.coworkerIds.includes("beyond-fitness-manager") || !parsed.coworkerIds.includes("fitness-trainer-1")
    || parsed.coworkerIds.includes("bangju-finance-manager") || parsed.canEditFitnessEmployee) {
    fail("Kim Sungmin should read fitness coworkers without editing their worklogs", metrics);
  }
  if (!/김성민|TBA|비욘드/.test(`${parsed.title} ${parsed.badge}`)) {
    fail("Kim Sungmin employee identity should be visible on the worklog", metrics);
  }
  if (parsed.visibleMenuItems.some((label) => /가입승인|통합관제|대표경영|직원명부/.test(label))) {
    fail("Kim Sungmin employee menu should not show representative-only items", metrics);
  }
  const legacyContentMetrics = await page.evaluate(() => window.eval(`(() => {
    const dateKey = "2026-08-26";
    const employee = findEmployeeRecordById("beyond-fitness-manager");
    const profile = {
      email: "pjhong0@naver.com",
      name: "박주홍",
      org: "(주)비욘드컴퍼니 / 비욘드 피트니스",
      workplace: "비욘드 피트니스",
      role: "센터장",
      approvalStatus: "approved"
    };
    const legacyLog = createEmployeeLog({ ...employee, id: "profile-user" }, profile, dateKey);
    legacyLog.tasks[0].text = "김성민 열람용 기존 직원 업무";
    state.selectedDateKey = dateKey;
    state.employeeLogs[dateKey] = {};
    mergeVisibleStaffWorklogStates([{
      user_id: "park-legacy-profile",
      updated_at: "2026-08-26T09:00:00.000Z",
      state: {
        profile,
        ownerEmployeeId: "beyond-fitness-manager",
        ownerWorklog: {},
        employeeLogs: { [dateKey]: { "profile-user": legacyLog } }
      }
    }], dateKey);
    const legacyText = getEmployeeLogForDate("beyond-fitness-manager", dateKey).tasks?.[0]?.text || "";

    const intentionallyClearedLog = createEmployeeLog(employee, profile, dateKey);
    mergeVisibleStaffWorklogStates([{
      user_id: "park-legacy-profile",
      updated_at: "2026-08-26T09:01:00.000Z",
      state: {
        profile,
        ownerEmployeeId: "beyond-fitness-manager",
        ownerWorklogVersion: 2,
        ownerWorklog: intentionallyClearedLog,
        employeeLogs: { [dateKey]: { "profile-user": legacyLog } }
      }
    }], dateKey);
    const currentText = getEmployeeLogForDate("beyond-fitness-manager", dateKey).tasks?.[0]?.text || "";
    return JSON.stringify({ legacyText, currentText });
  })()`));
  const legacyContent = JSON.parse(legacyContentMetrics);
  if (legacyContent.legacyText !== "김성민 열람용 기존 직원 업무" || legacyContent.currentText) {
    fail("Kim Sungmin should read legacy employee worklogs while a versioned current clear removes stale entries", legacyContentMetrics);
  }
  if (errors.length) fail("Kim Sungmin Beyond Fitness read-scope regression page errors", errors.join(" | "));
  await page.close();
}

async function checkBeyondCompanyPeerWorklogSharing(browser) {
  const cases = [
    {
      key: "kim",
      userId: "qa-kim-sungmin-peer",
      email: "tbakorea@gmail.com",
      ownId: "beyond-company-leader",
      peerId: "beyond-shared-manager",
      peerEmail: "l9900820@naver.com",
      peerName: "추소영",
      peerWorkplace: "공유사업부",
      peerRole: "매니저",
      peerWork: "공유오피스, 공유창고, 고객관리",
      marker: "추소영 공유사업부 동료 업무",
      expectFitness: true,
    },
    {
      key: "choo",
      userId: "qa-choo-soyoung-peer",
      email: "l9900820@naver.com",
      ownId: "beyond-shared-manager",
      peerId: "beyond-company-leader",
      peerEmail: "tbakorea@gmail.com",
      peerName: "김성민",
      peerWorkplace: "TBA studio",
      peerRole: "실장",
      peerWork: "TBA studio 운영, 인월바스 시스템 시공, 인테리어 시행",
      marker: "김성민 TBA 동료 업무",
      // 9879f9b: both approved Beyond profiles have read-only Fitness access.
      expectFitness: true,
    },
  ];

  for (const item of cases) {
    const { page, errors } = await openPage(browser, { width: 1024, height: 768 });
    const raw = await page.evaluate((entry) => window.eval(`(() => {
      const dateKey = "2026-08-26";
      const entry = ${JSON.stringify(entry)};
      authState.user = { id: entry.userId, email: entry.email };
      // Start from deliberately stale data so both fixed account placements
      // must be reapplied before coworker sharing is evaluated.
      state.profile = {
        ...state.profile,
        email: entry.email,
        name: "오래된 프로필",
        org: "미분류",
        workplace: "본사",
        role: "대표",
        primaryWork: "기획",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: { worklogAll: true }
      };
      state.selectedDateKey = dateKey;
      state.employeeLogs[dateKey] = {};
      normalizeState();
      enforceAuthProfileBoundary(authState.user);
      normalizeProfilePlacementForAuth();
      enforceAuthProfileBoundary(authState.user);

      const ownId = getOwnEditableEmployeeIdForView("beyond-log");
      const peerProfile = {
        email: entry.peerEmail,
        name: entry.peerName,
        nickname: entry.peerName,
        org: "(주)비욘드컴퍼니",
        workplace: entry.peerWorkplace,
        role: entry.peerRole,
        primaryWork: entry.peerWork,
        approvalStatus: "approved"
      };
      const peer = findEmployeeRecordById(entry.peerId);
      const peerLog = createEmployeeLog({ ...peer, id: "profile-user" }, peerProfile, dateKey);
      peerLog.tasks[0].text = entry.marker;
      mergeVisibleStaffWorklogStates([{
        user_id: "remote-" + entry.key + "-peer",
        updated_at: "2026-08-26T09:00:00.000Z",
        state: {
          profile: peerProfile,
          ownerEmployeeId: entry.peerId,
          ownerWorklogVersion: 2,
          ownerWorklog: peerLog,
          employeeLogs: { [dateKey]: { "profile-user": peerLog } }
        }
      }], dateKey);

      state.selectedEmployeeId = entry.ownId;
      switchView("beyond-log");
      renderEntries();
      const coworkerIds = getCoworkerEmployeesForWorklog(findEmployeeRecordById(entry.ownId), "beyond-log")
        .map(getEmployeeWorklogId);
      state.selectedEmployeeId = entry.peerId;
      renderEntries();
      applyCurrentWorklogPermissionState("beyond-log");
      return JSON.stringify({
        ownId,
        activeView: document.body.dataset.activeView,
        accessibleGroups: getAccessibleWorklogSiteGroupIds(),
        coworkerIds,
        peerText: getEmployeeLogForDate(entry.peerId, dateKey).tasks?.[0]?.text || "",
        peerReadonly: !canEditCurrentWorklog("beyond-log")
          && Boolean(document.querySelector("#view-today .task-text-input")?.disabled),
        ownEditable: canEditEmployeeSlot(entry.ownId),
        canReadFitness: canReadEmployeeWorklog("beyond-fitness-manager"),
        canEditFitness: canEditEmployeeSlot("beyond-fitness-manager"),
        pendingRead: canViewBeyondCompanyFitnessWorklogs({...state.profile,approvalStatus:"pending"}),
        outsideRead: canViewBeyondCompanyFitnessWorklogs({org:"외부",workplace:"기타",approvalStatus:"approved"}),
        canEditPeer: canEditEmployeeSlot(entry.peerId)
      });
    })()`), item);
    const result = JSON.parse(raw);
    if (result.ownId !== item.ownId || result.activeView !== "beyond-log"
      || !result.accessibleGroups.includes("beyond")
      || result.accessibleGroups.includes("bangju")
      || Boolean(result.accessibleGroups.includes("fitness")) !== item.expectFitness
      || result.canReadFitness !== item.expectFitness || result.canEditFitness || result.pendingRead || result.outsideRead
      || !result.coworkerIds.includes(item.peerId)
      || result.peerText !== item.marker
      || !result.peerReadonly || !result.ownEditable || result.canEditPeer) {
      fail("Beyond Company peer worklogs should be mutually visible read-only", JSON.stringify({ item, result }));
    }
    if (errors.length) fail("Beyond Company peer worklog page errors", errors.join(" | "));
    await page.close();
  }
}

async function checkReassignedFinanceEmployeeCanEditOwnProfileWorklog(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-27",
      selectedEmployeeId: "beyond-fitness-manager",
      fitnessWritableEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "onse2@naver.com",
        role: "차장",
        name: "김경희",
        nickname: "김경희",
        org: "(주)방주",
        workplace: "재무",
        primaryWork: "재무",
        secondaryWork: "자금·회계·지출 관리",
        workHours: "08:30-17:30",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {},
      },
      employeeLogs: {},
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.eval(`
      authState.user = { id: "kim-kyunghee", email: "onse2@naver.com" };
      normalizeState();
      switchView(getInitialLandingView());
    `);
  });
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => window.eval(`JSON.stringify({
    activeView: document.body.dataset.activeView,
    selectedEmployeeId: state.selectedEmployeeId,
    representative: isRepresentativeProfile(),
    ownEditableEmployeeId: getOwnEditableEmployeeIdForView(activeView),
    selectedEmployee: getEmployeeAdminLabel(getSelectedEmployee()),
    workplace: getSelectedEmployee().workplace,
    weeklyWorkHours: getSelectedEmployee().weeklyWorkHours,
    header: document.querySelector("#globalHeaderTitle")?.textContent?.trim() || "",
    identityBadge: document.querySelector("#worklogIdentityBadge")?.textContent?.trim() || "",
    lockBanner: document.querySelector("#worklogEditLockBanner")?.textContent?.trim() || "",
    lockHidden: document.querySelector("#worklogEditLockBanner")?.hidden ?? true
  })`));
  const parsed = JSON.parse(metrics);
  if (parsed.representative) fail("reassigned finance employee should not become representative", metrics);
  if (parsed.activeView !== "bangju-log") fail("Kim Kyoung-hee profile should land on Bangju worklog", metrics);
  if (parsed.selectedEmployeeId !== "bangju-finance-kimkyunghee" || parsed.ownEditableEmployeeId !== "bangju-finance-kimkyunghee") {
    fail("Kim Kyoung-hee profile should use the Bangju finance worklog slot", metrics);
  }
  if (/박주홍|센터장|beyond-fitness-manager|홍길동|피트니스|인포/.test(`${parsed.selectedEmployee} ${parsed.header} ${parsed.identityBadge} ${parsed.lockBanner}`)) {
    fail("Kim Kyoung-hee profile inherited legacy fitness identity", metrics);
  }
  if (!/김경희/.test(`${parsed.selectedEmployee} ${parsed.header} ${parsed.identityBadge}`)) {
    fail("Kim Kyoung-hee profile identity should be visible on own worklog", metrics);
  }
  if (!/방주/.test(`${parsed.header} ${parsed.identityBadge}`) || parsed.workplace !== "재무") {
    fail("worklog should show Bangju identity and retain the finance workplace", metrics);
  }
  if (!parsed.lockHidden && /열람 전용|본인 업무일지만/.test(parsed.lockBanner)) {
    fail("own Bangju finance worklog should not show readonly banner", metrics);
  }
  await page.fill("#worklogTaskBoard .task-text-input", "김경희 재무 업무 입력 저장 확인");
  await page.waitForFunction(() => {
    const snapshot = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    return snapshot.employeeLogs?.[snapshot.selectedDateKey]?.["bangju-finance-kimkyunghee"]?.tasks?.[0]?.text === "김경희 재무 업무 입력 저장 확인";
  });
  const saveMetrics = await page.evaluate(() => window.eval(`JSON.stringify({
    disabled: document.querySelector("#worklogTaskBoard .task-text-input")?.disabled ?? true,
    value: document.querySelector("#worklogTaskBoard .task-text-input")?.value || "",
    selectedDateKey: state.selectedDateKey,
    savedText: state.employeeLogs?.[state.selectedDateKey]?.["bangju-finance-kimkyunghee"]?.tasks?.[0]?.text || "",
    storageText: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").employeeLogs?.[state.selectedDateKey]?.["bangju-finance-kimkyunghee"]?.tasks?.[0]?.text || ""
  })`));
  const saved = JSON.parse(saveMetrics);
  if (saved.disabled) fail("Kim Kyoung-hee own finance worklog input should be enabled", saveMetrics);
  if (saved.value !== "김경희 재무 업무 입력 저장 확인" || saved.savedText !== saved.value || saved.storageText !== saved.value) {
    fail("Kim Kyoung-hee own finance worklog input should persist to finance worklog", saveMetrics);
  }
  if (errors.length) fail("Kim Kyoung-hee finance identity regression page errors", errors.join(" | "));
  await page.close();
}

async function checkUnclassifiedFitnessEmployeeCanEditOwnProfileWorklog(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-27",
      selectedEmployeeId: "beyond-fitness-manager",
      fitnessWritableEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "moonseongae@example.com",
        role: "직원",
        name: "문성애",
        nickname: "문성애",
        org: "(주)비욘드컴퍼니",
        workplace: "비욘드 피트니스",
        primaryWork: "센터 운영 보조",
        workHours: "16:00-20:00",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {},
      },
      employeeLogs: {},
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.eval(`
      authState.user = { id: "moon-seongae-user", email: "moonseongae@example.com" };
      normalizeState();
      switchView(getInitialLandingView());
    `);
  });
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => window.eval(`JSON.stringify({
    activeView: document.body.dataset.activeView,
    selectedEmployeeId: state.selectedEmployeeId,
    fitnessWritableEmployeeId: state.fitnessWritableEmployeeId,
    ownEditableEmployeeId: getOwnEditableEmployeeIdForView(activeView),
    canEdit: canEditCurrentWorklog(activeView),
    selectedEmployee: getEmployeeAdminLabel(getSelectedEmployee()),
    header: document.querySelector("#globalHeaderTitle")?.textContent?.trim() || "",
    identityBadge: document.querySelector("#fitnessIdentityText")?.textContent?.trim() || "",
    lockBanner: document.querySelector("#fitnessReadOnlyNotice")?.textContent?.trim() || "",
    lockHidden: document.querySelector("#fitnessReadOnlyNotice")?.hidden ?? true,
    taskDisabled: document.querySelector("#fitnessTaskBoard .task-text-input")?.disabled ?? true,
    scheduleTimes: (state.employeeLogs?.[state.selectedDateKey]?.["fitness-info-moonseongae"]?.schedule || []).map((entry) => entry.time)
  })`));
  const parsed = JSON.parse(metrics);
  if (parsed.activeView !== "fitness-log") fail("unclassified fitness employee should land on fitness worklog", metrics);
  if (parsed.selectedEmployeeId !== "fitness-info-moonseongae" || parsed.fitnessWritableEmployeeId !== "fitness-info-moonseongae") {
    fail("named fitness employee should use the canonical Moon Seongae worklog slot", metrics);
  }
  if (parsed.ownEditableEmployeeId !== "fitness-info-moonseongae" || !parsed.canEdit || parsed.taskDisabled) {
    fail("named fitness employee own worklog should be editable", metrics);
  }
  if (!/문성애/.test(`${parsed.selectedEmployee} ${parsed.header} ${parsed.identityBadge}`)) {
    fail("unclassified fitness employee identity should be visible", metrics);
  }
  if (!parsed.lockHidden && /열람 전용|본인 업무일지만/.test(parsed.lockBanner)) {
    fail("unclassified fitness employee own page should not show readonly banner", metrics);
  }
  if (parsed.scheduleTimes[0] !== "16:00" || parsed.scheduleTimes.at(-1) !== "20:00" || parsed.scheduleTimes.includes("08:00")) {
    fail("unclassified fitness employee schedule should follow profile work hours", metrics);
  }
  await page.click("#fitnessCoachingTicker");
  await page.waitForTimeout(120);
  const coachingClosePlacement = await page.evaluate(() => {
    const sheet = document.querySelector("#fitnessCoachingSheet");
    const close = document.querySelector("#fitnessCoachingCloseButton");
    const sheetRect = sheet?.getBoundingClientRect();
    const closeRect = close?.getBoundingClientRect();
    return {
      visible: Boolean(sheet && !sheet.hidden && sheet.classList.contains("is-open")),
      topGap: sheetRect && closeRect ? closeRect.top - sheetRect.top : 999,
      rightGap: sheetRect && closeRect ? sheetRect.right - closeRect.right : 999,
    };
  });
  if (!coachingClosePlacement.visible || coachingClosePlacement.topGap > 14 || coachingClosePlacement.rightGap > 14) {
    fail("fitness coaching close button should stay at the sheet's upper-right corner", JSON.stringify(coachingClosePlacement));
  }
  await page.click("#fitnessCoachingCloseButton");
  await page.waitForTimeout(180);
  await page.fill("#fitnessTaskBoard .task-text-input", "문성애 업무 입력 저장 확인");
  await page.waitForFunction(() => {
    const snapshot = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    return snapshot.employeeLogs?.[snapshot.selectedDateKey]?.["fitness-info-moonseongae"]?.tasks?.[0]?.text === "문성애 업무 입력 저장 확인";
  });
  const saveMetrics = await page.evaluate(() => window.eval(`JSON.stringify({
    disabled: document.querySelector("#fitnessTaskBoard .task-text-input")?.disabled ?? true,
    value: document.querySelector("#fitnessTaskBoard .task-text-input")?.value || "",
    selectedDateKey: state.selectedDateKey,
    savedText: state.employeeLogs?.[state.selectedDateKey]?.["fitness-info-moonseongae"]?.tasks?.[0]?.text || "",
    storageText: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").employeeLogs?.[state.selectedDateKey]?.["fitness-info-moonseongae"]?.tasks?.[0]?.text || ""
  })`));
  const saved = JSON.parse(saveMetrics);
  if (saved.disabled) fail("unclassified fitness employee input should remain enabled", saveMetrics);
  if (saved.value !== "문성애 업무 입력 저장 확인" || saved.savedText !== saved.value || saved.storageText !== saved.value) {
    fail("unclassified fitness employee input should persist to profile worklog", saveMetrics);
  }
  if (errors.length) fail("unclassified fitness employee regression page errors", errors.join(" | "));
  await page.close();
}

async function checkFitnessManagerCanEditOwnWorklog(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.clock.setFixedTime(new Date("2026-08-02T01:00:00Z"));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-27",
      selectedEmployeeId: "fitness-weekday-info",
      fitnessWritableEmployeeId: "fitness-weekday-info",
      fitnessLogPage: 2,
      profile: {
        email: "pjhong0@naver.com",
        role: "센터장",
        name: "박주홍",
        nickname: "박주홍",
        org: "(주)비욘드컴퍼니",
        workplace: "비욘드 피트니스",
        primaryWork: "피트니스 운영총괄 PT 수업",
        workHours: "06:00-24:00",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {},
      },
      employeeLogs: {
        "2026-07-26": {
          "beyond-fitness-manager": {
            employeeId: "beyond-fitness-manager",
            tasks: [],
            schedule: [],
            fitnessOps: { ptRegular: "2", consultation: "1" },
            fitnessOpsManual: { ptRegular: true, consultation: true },
          },
        },
        "2026-07-27": {
          "beyond-fitness-manager": {
            employeeId: "beyond-fitness-manager",
            tasks: [],
            schedule: [],
            fitnessOps: { ptRegular: "3", ptFree: "1", consultation: "2", customerNew: "1" },
            fitnessOpsManual: { ptRegular: true, ptFree: true, consultation: true, customerNew: true },
          },
          "fitness-trainer-1": {
            employeeId: "fitness-trainer-1",
            tasks: [{ priority: "A", text: "홍현규 전용 PT 업무", status: "예정", done: false }],
            schedule: [],
            report: "홍현규 전용 보고",
            fitnessOps: { ptRegular: "7", ptOther: "1" },
            fitnessOpsManual: { ptRegular: true, ptOther: true },
          },
        },
        "2026-08-01": {
          "beyond-fitness-manager": {
            employeeId: "beyond-fitness-manager",
            tasks: [],
            schedule: [],
            fitnessOps: { ptRegular: "11", consultation: "4" },
            fitnessOpsManual: { ptRegular: true, consultation: true },
          },
        },
      },
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await seedActiveTrainer(page);
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.eval(`
      authState.user = { id: "park-juhong-user", email: "pjhong0@naver.com" };
      normalizeState();
      switchView(getInitialLandingView());
      const qaFitnessLog = getSelectedLog();
      qaFitnessLog.fitnessOpsManual = { ...createFitnessOpsManual(), ...(qaFitnessLog.fitnessOpsManual || {}), ptRegular: true };
      renderFitnessOperations(qaFitnessLog);
    `);
  });
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => window.eval(`JSON.stringify({
    activeView: document.body.dataset.activeView,
    selectedEmployeeId: state.selectedEmployeeId,
    fitnessWritableEmployeeId: state.fitnessWritableEmployeeId,
    ownEditableEmployeeId: getOwnEditableEmployeeIdForView(activeView),
    currentEmployeeId: getCurrentWorklogEmployeeId(activeView),
    canEdit: canEditCurrentWorklog(activeView),
    selectedEmployee: getEmployeeAdminLabel(getSelectedEmployee()),
    header: document.querySelector("#globalHeaderTitle")?.textContent?.trim() || "",
    identityBadge: document.querySelector("#fitnessIdentityText")?.textContent?.trim() || "",
    lockBanner: document.querySelector("#fitnessReadOnlyNotice")?.textContent?.trim() || "",
    lockHidden: document.querySelector("#fitnessReadOnlyNotice")?.hidden ?? true,
    taskDisabled: document.querySelector("#fitnessTaskBoard .task-text-input")?.disabled ?? true,
    scheduleTimes: (state.employeeLogs?.[state.selectedDateKey]?.["beyond-fitness-manager"]?.schedule || []).map((entry) => entry.time),
    managerCandidateIds: getFitnessEmployeeLogCandidateIds(getFitnessCenterEmployees().find((employee) => isFitnessManagerRosterIdentity(employee)) || {}),
    managerVisibleTask: document.querySelector("#fitnessTaskBoard .task-text-input")?.value || "",
    ownPageClass: document.querySelector("#view-fitness-log")?.classList.contains("is-own-page") || false,
    ownPanelBackground: getComputedStyle(document.querySelector("#view-fitness-log .fitness-log-task-panel")).backgroundImage,
    personalMonthHidden: document.querySelector("#fitnessPersonalMonthSummary")?.hidden ?? false,
    representativeAnalysisHidden: document.querySelector("#fitnessRepresentativeEmployeeAnalysis")?.hidden ?? false,
    compactTotals: [...document.querySelectorAll("#fitnessOpsSummaryButton .ops-summary-metric strong")].map((node) => node.textContent.trim()),
    manualCounterClass: document.querySelector('[data-fitness-field="ptRegular"]')?.className || "",
    autoCounterClass: document.querySelector('[data-fitness-field="snsPromotion"]')?.className || "",
    manualCounterSource: document.querySelector('[data-fitness-field="ptRegular"]')?.closest("label")?.dataset.valueSource || "",
    autoCounterSource: document.querySelector('[data-fitness-field="snsPromotion"]')?.closest("label")?.dataset.valueSource || "",
    julyManager: buildFitnessCenterEmployeeMonthRow(getFitnessCenterEmployees().find((employee) => isFitnessManagerRosterIdentity(employee)), "2026-07").ops,
    augustManager: buildFitnessCenterEmployeeMonthRow(getFitnessCenterEmployees().find((employee) => isFitnessManagerRosterIdentity(employee)), "2026-08").ops,
    julyTrainer: buildFitnessCenterEmployeeMonthRow(getFitnessCenterEmployees().find((employee) => /가상트레이너/.test(employee.name || "")), "2026-07").ops,
  })`));
  const parsed = JSON.parse(metrics);
  if (parsed.activeView !== "fitness-log") fail("Park fitness manager should land on fitness worklog", metrics);
  if (parsed.selectedEmployeeId !== "beyond-fitness-manager" || parsed.fitnessWritableEmployeeId !== "beyond-fitness-manager") {
    fail("Park fitness manager should use the center manager worklog slot", metrics);
  }
  if (parsed.ownEditableEmployeeId !== "beyond-fitness-manager" || parsed.currentEmployeeId !== "beyond-fitness-manager" || !parsed.canEdit || parsed.taskDisabled) {
    fail("Park fitness manager own worklog should be editable", metrics);
  }
  if (!/박주홍/.test(`${parsed.selectedEmployee} ${parsed.header} ${parsed.identityBadge}`) || !/센터장/.test(`${parsed.selectedEmployee} ${parsed.header} ${parsed.identityBadge}`)) {
    fail("Park fitness manager identity should be visible", metrics);
  }
  if (!parsed.lockHidden && /열람 전용|본인 업무일지만/.test(parsed.lockBanner)) {
    fail("Park fitness manager own page should not show readonly banner", metrics);
  }
  if (parsed.managerCandidateIds.includes("fitness-trainer-1") || parsed.managerVisibleTask === "홍현규 전용 PT 업무") {
    fail("Park fitness manager must not inherit Hong Hyeon-gyu's trainer worklog", metrics);
  }
  if (!parsed.ownPageClass || !parsed.ownPanelBackground.includes("gradient")) {
    fail("Park own worklog should use the distinct own-page background", metrics);
  }
  if (!parsed.personalMonthHidden || parsed.compactTotals.join(",") !== "0/11,0/0,0/4,0/0,0/0"
    || Number(parsed.julyManager.ptRegular) !== 5 || Number(parsed.julyManager.consultation) !== 3
    || Number(parsed.augustManager.ptRegular) !== 11 || Number(parsed.julyTrainer.ptRegular) !== 7) {
    fail("fitness personal totals must accumulate within the selected month and reset for the next month", metrics);
  }
  if (!parsed.manualCounterClass.includes("is-manual-value") || !parsed.autoCounterClass.includes("is-auto-value")
    || parsed.manualCounterSource !== "작성자 확정" || parsed.autoCounterSource !== "자동 집계") {
    fail("fitness counters should visually distinguish automatic values from employee-confirmed values", metrics);
  }
  if (!parsed.representativeAnalysisHidden) {
    fail("employee own worklog must not expose representative attendance and competency analysis", metrics);
  }
  if (parsed.scheduleTimes[0] !== "06:00" || parsed.scheduleTimes.at(-1) !== "24:00" || parsed.scheduleTimes.includes("08:00") === false) {
    fail("Park fitness manager schedule should follow 06:00-24:00 profile work hours", metrics);
  }
  const fitnessAiBefore = await page.evaluate(() => ({
    task: getComputedStyle(document.querySelector("#view-fitness-log .fitness-log-task-panel .ai-section-button")).display,
    schedule: getComputedStyle(document.querySelector("#view-fitness-log .fitness-log-schedule-panel .ai-section-button")).display,
  }));
  if (fitnessAiBefore.task !== "none" || fitnessAiBefore.schedule !== "none") {
    fail("fitness coaching buttons should stay hidden outside expanded panels", JSON.stringify(fitnessAiBefore));
  }
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => {
    document.body.dataset.viewMode = "ceo";
    renderResponsiveMode();
  });
  await page.click('#view-fitness-log .fitness-log-task-panel [data-mobile-focus-open="tasks"]');
  await page.waitForTimeout(120);
  const fitnessTaskFocus = await page.evaluate(() => {
    const view = document.querySelector("#view-fitness-log");
    const panel = view?.querySelector(".fitness-log-task-panel");
    const board = panel?.querySelector(".worklog-task-board");
    const rect = panel?.getBoundingClientRect();
    const close = panel?.querySelector("[data-mobile-focus-close]");
    return {
      focused: view?.classList.contains("is-focus-tasks") || false,
      bodyLocked: document.body.classList.contains("is-fitness-focus-open"),
      position: panel ? getComputedStyle(panel).position : "",
      viewportFit: Boolean(rect && Math.abs(rect.left) < 2 && Math.abs(rect.top) < 2
        && Math.abs(rect.width - innerWidth) < 2 && Math.abs(rect.height - innerHeight) < 2),
      scheduleHidden: getComputedStyle(view.querySelector(".fitness-log-schedule-panel")).display === "none",
      aiVisible: getComputedStyle(panel.querySelector(".ai-section-button")).display !== "none",
      closeVisible: getComputedStyle(close).display !== "none",
      closeLabel: close?.textContent?.trim() || "",
      role: panel?.getAttribute("role") || "",
      modal: panel?.getAttribute("aria-modal") || "",
      scrollable: ["auto", "scroll"].includes(getComputedStyle(board).overflowY),
      maxRowHeight: Math.max(0, ...[...panel.querySelectorAll(".task-row")].map((row) => row.getBoundingClientRect().height)),
      boardAlign: getComputedStyle(board).alignContent,
    };
  });
  if (!fitnessTaskFocus.focused || !fitnessTaskFocus.bodyLocked || fitnessTaskFocus.position !== "fixed"
    || !fitnessTaskFocus.viewportFit || !fitnessTaskFocus.scheduleHidden || !fitnessTaskFocus.aiVisible
    || !fitnessTaskFocus.closeVisible || fitnessTaskFocus.closeLabel !== "닫기"
    || fitnessTaskFocus.role !== "dialog" || fitnessTaskFocus.modal !== "true" || !fitnessTaskFocus.scrollable
    || fitnessTaskFocus.maxRowHeight > 72 || fitnessTaskFocus.boardAlign !== "start") {
    fail("fitness priority-task expand button should open a full-screen coaching workspace", JSON.stringify(fitnessTaskFocus));
  }
  await page.click('#view-fitness-log .fitness-log-task-panel [data-section-ai="fitness-tasks"]');
  await page.waitForTimeout(120);
  const fitnessTaskCoaching = await page.evaluate(() => {
    const panel = document.querySelector("#view-fitness-log .fitness-log-task-panel");
    const sheet = document.querySelector("#fitnessCoachingSheet");
    const backdrop = document.querySelector("#fitnessCoachingBackdrop");
    const sheetRect = sheet?.getBoundingClientRect();
    return {
      visible: Boolean(sheet && !sheet.hidden && sheet.classList.contains("is-open") && Number(getComputedStyle(sheet).opacity) > 0),
      backdropVisible: Boolean(backdrop && !backdrop.hidden),
      abovePanel: Number(getComputedStyle(sheet).zIndex) > Number(getComputedStyle(panel).zIndex),
      backdropAbovePanel: Number(getComputedStyle(backdrop).zIndex) > Number(getComputedStyle(panel).zIndex),
      insideViewport: Boolean(sheetRect && sheetRect.top >= 0 && sheetRect.bottom <= innerHeight + 1),
      subtitle: document.querySelector("#fitnessCoachingSheetSub")?.textContent?.trim() || "",
      coachingCount: document.querySelectorAll("#fitnessCoachingDetailList article").length,
      focusRemainsOpen: document.querySelector("#view-fitness-log")?.classList.contains("is-focus-tasks") || false,
    };
  });
  if (!fitnessTaskCoaching.visible || !fitnessTaskCoaching.backdropVisible || !fitnessTaskCoaching.abovePanel
    || !fitnessTaskCoaching.backdropAbovePanel || !fitnessTaskCoaching.insideViewport
    || fitnessTaskCoaching.subtitle !== "오늘의 우선업무 실행 코칭" || fitnessTaskCoaching.coachingCount < 3
    || !fitnessTaskCoaching.focusRemainsOpen) {
    fail("fitness coaching sheet should stay visible above the expanded task workspace", JSON.stringify(fitnessTaskCoaching));
  }
  await page.click("#fitnessCoachingCloseButton");
  await page.waitForTimeout(180);
  const fitnessTaskCoachingClosed = await page.evaluate(() => ({
    hidden: document.querySelector("#fitnessCoachingSheet")?.hidden ?? false,
    focusRemainsOpen: document.querySelector("#view-fitness-log")?.classList.contains("is-focus-tasks") || false,
    triggerFocused: document.activeElement?.matches?.('[data-section-ai="fitness-tasks"]') || false,
  }));
  if (!fitnessTaskCoachingClosed.hidden || !fitnessTaskCoachingClosed.focusRemainsOpen || !fitnessTaskCoachingClosed.triggerFocused) {
    fail("closing fitness coaching should return to the expanded task workspace", JSON.stringify(fitnessTaskCoachingClosed));
  }
  await page.click("#view-fitness-log .fitness-log-task-panel [data-mobile-focus-close]");
  await page.waitForTimeout(120);
  const fitnessTaskRestored = await page.evaluate(() => ({
    restored: !document.querySelector("#view-fitness-log")?.classList.contains("is-mobile-focus-active"),
    bodyUnlocked: !document.body.classList.contains("is-fitness-focus-open"),
    aiHidden: getComputedStyle(document.querySelector("#view-fitness-log .fitness-log-task-panel .ai-section-button")).display === "none",
  }));
  if (!fitnessTaskRestored.restored || !fitnessTaskRestored.bodyUnlocked || !fitnessTaskRestored.aiHidden) {
    fail("fitness priority-task close button should restore the normal worklog", JSON.stringify(fitnessTaskRestored));
  }
  await page.click('#view-fitness-log .fitness-log-schedule-panel [data-mobile-focus-open="schedule"]');
  await page.waitForTimeout(120);
  const fitnessScheduleFocus = await page.evaluate(() => {
    const view = document.querySelector("#view-fitness-log");
    const panel = view?.querySelector(".fitness-log-schedule-panel");
    const list = panel?.querySelector(".worklog-appointment-list");
    const rect = panel?.getBoundingClientRect();
    const close = panel?.querySelector("[data-mobile-focus-close]");
    return {
      focused: view?.classList.contains("is-focus-schedule") || false,
      bodyLocked: document.body.classList.contains("is-fitness-focus-open"),
      position: panel ? getComputedStyle(panel).position : "",
      viewportFit: Boolean(rect && Math.abs(rect.left) < 2 && Math.abs(rect.top) < 2
        && Math.abs(rect.width - innerWidth) < 2 && Math.abs(rect.height - innerHeight) < 2),
      taskHidden: getComputedStyle(view.querySelector(".fitness-log-task-panel")).display === "none",
      aiVisible: getComputedStyle(panel.querySelector(".ai-section-button")).display !== "none",
      closeVisible: getComputedStyle(close).display !== "none",
      closeLabel: close?.textContent?.trim() || "",
      role: panel?.getAttribute("role") || "",
      modal: panel?.getAttribute("aria-modal") || "",
      scrollable: ["auto", "scroll"].includes(getComputedStyle(list).overflowY),
    };
  });
  if (!fitnessScheduleFocus.focused || !fitnessScheduleFocus.bodyLocked || fitnessScheduleFocus.position !== "fixed"
    || !fitnessScheduleFocus.viewportFit || !fitnessScheduleFocus.taskHidden || !fitnessScheduleFocus.aiVisible
    || !fitnessScheduleFocus.closeVisible || fitnessScheduleFocus.closeLabel !== "닫기"
    || fitnessScheduleFocus.role !== "dialog" || fitnessScheduleFocus.modal !== "true" || !fitnessScheduleFocus.scrollable) {
    fail("fitness schedule expand button should open a full-screen coaching workspace", JSON.stringify(fitnessScheduleFocus));
  }
  await page.click("#view-fitness-log .fitness-log-schedule-panel .fitness-appointment-summary");
  await page.waitForTimeout(120);
  const fitnessScheduleEditorLayer = await page.evaluate(() => {
    const panel = document.querySelector("#view-fitness-log .fitness-log-schedule-panel");
    const editor = document.querySelector("#fitnessScheduleEditor");
    const backdrop = document.querySelector("#fitnessScheduleEditorBackdrop");
    const typeButton = editor?.querySelector("[data-fitness-schedule-type]");
    const editorRect = editor?.getBoundingClientRect();
    return {
      editorVisible: Boolean(editor && !editor.hidden && getComputedStyle(editor).visibility !== "hidden" && Number(getComputedStyle(editor).opacity) > 0),
      backdropVisible: Boolean(backdrop && !backdrop.hidden),
      editorAbovePanel: Number(getComputedStyle(editor).zIndex) > Number(getComputedStyle(panel).zIndex),
      backdropAbovePanel: Number(getComputedStyle(backdrop).zIndex) > Number(getComputedStyle(panel).zIndex),
      typeButtonVisible: Boolean(typeButton && getComputedStyle(typeButton).display !== "none" && typeButton.getBoundingClientRect().height > 0),
      insideViewport: Boolean(editorRect && editorRect.top >= 0 && editorRect.bottom <= innerHeight + 1),
    };
  });
  if (!fitnessScheduleEditorLayer.editorVisible || !fitnessScheduleEditorLayer.backdropVisible
    || !fitnessScheduleEditorLayer.editorAbovePanel || !fitnessScheduleEditorLayer.backdropAbovePanel
    || !fitnessScheduleEditorLayer.typeButtonVisible || !fitnessScheduleEditorLayer.insideViewport) {
    fail("fitness schedule type editor should stay visible above the full-screen schedule", JSON.stringify(fitnessScheduleEditorLayer));
  }
  await page.click("#fitnessScheduleEditorClose");
  await page.waitForTimeout(120);
  await page.click("#view-fitness-log .fitness-log-schedule-panel [data-mobile-focus-close]");
  await page.waitForTimeout(120);
  await page.fill("#fitnessTaskBoard .task-text-input", "박주홍 센터 운영 입력 저장 확인");
  await page.click(".fitness-appointment-row .fitness-appointment-summary");
  await page.waitForTimeout(120);
  await page.click('[data-fitness-schedule-type="유료PT"]');
  await page.fill("#fitnessScheduleEditorText", "김영수 수업");
  await page.click("#fitnessScheduleEditorDone");
  await page.waitForTimeout(350);
  const saveMetrics = await page.evaluate(() => window.eval(`JSON.stringify({
    disabled: document.querySelector("#fitnessTaskBoard .task-text-input")?.disabled ?? true,
    value: document.querySelector("#fitnessTaskBoard .task-text-input")?.value || "",
    selectedDateKey: state.selectedDateKey,
    savedTaskText: state.employeeLogs?.[state.selectedDateKey]?.["beyond-fitness-manager"]?.tasks?.[0]?.text || "",
    savedScheduleText: state.employeeLogs?.[state.selectedDateKey]?.["beyond-fitness-manager"]?.schedule?.[0]?.items?.[0]?.text || "",
    savedScheduleType: state.employeeLogs?.[state.selectedDateKey]?.["beyond-fitness-manager"]?.schedule?.[0]?.items?.[0]?.type || "",
    storageTaskText: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").employeeLogs?.[state.selectedDateKey]?.["beyond-fitness-manager"]?.tasks?.[0]?.text || "",
    storageScheduleText: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").employeeLogs?.[state.selectedDateKey]?.["beyond-fitness-manager"]?.schedule?.[0]?.items?.[0]?.text || ""
  })`));
  const saved = JSON.parse(saveMetrics);
  if (saved.disabled) fail("Park fitness manager input should remain enabled", saveMetrics);
  if (saved.value !== "박주홍 센터 운영 입력 저장 확인" || saved.savedTaskText !== saved.value || saved.storageTaskText !== saved.value) {
    fail("Park fitness manager task input should persist", saveMetrics);
  }
  if (saved.savedScheduleType !== "유료PT" || saved.savedScheduleText !== "김영수 수업" || saved.storageScheduleText !== "김영수 수업") {
    fail("Park fitness manager schedule editor should persist", saveMetrics);
  }
  const fitnessRollupRules = await page.evaluate(() => window.eval(`(() => {
    const totals = createFitnessOps();
    applyFitnessOpsItemCount(totals, "유료PT", "김영수 PT, 자세 교정 및 피드백");
    const selectedDay = getFitnessMonthRollupDateKeys("2026-07", "2026-07-24");
    const closedMonth = getFitnessMonthRollupDateKeys("2026-07", "2026-08-01");
    const futureMonth = getFitnessMonthRollupDateKeys("2026-09", "2026-08-01");
    return JSON.stringify({
      paidPt: Number(totals.ptRegular || 0),
      selectedLast: selectedDay.at(-1) || "",
      closedLast: closedMonth.at(-1) || "",
      futureCount: futureMonth.length
    });
  })()`));
  const rollupRules = JSON.parse(fitnessRollupRules);
  if (rollupRules.paidPt !== 1 || rollupRules.selectedLast !== "2026-07-24"
    || rollupRules.closedLast !== "2026-07-31" || rollupRules.futureCount !== 0) {
    fail("fitness class and month rollup rules should count one schedule item and stop at the selected date", fitnessRollupRules);
  }
  await page.evaluate(() => window.eval(`
    state.dagymDaily["2026-07-22"] = { ...createDagymDailyRecord("2026-07-22"), status: "closed", visits: "90", newMembers: "1", renewals: "2", expiring: "8", ptBookings: "7", noShows: "1", sales: "1000000", domains: { sales: { period: "month-to-date" } } };
    state.dagymDaily["2026-07-23"] = { ...createDagymDailyRecord("2026-07-23"), status: "closed", visits: "110", newMembers: "4", renewals: "3", expiring: "9", ptBookings: "8", noShows: "1", sales: "1500000", domains: { sales: { period: "month-to-date" } } };
    setFitnessLogPage(0);
    setFitnessCenterMonth("2026-07");
    renderFitnessYesterdayBrief("2026-07-24");
  `));
  await page.waitForTimeout(220);
  const centerMonth = await page.evaluate(() => ({
    title: document.querySelector("#fitnessCenterMonthTitle")?.textContent?.trim() || "",
    rows: document.querySelector("#fitnessCenterDailyBody")?.textContent?.replace(/\s+/g, " ").trim() || "",
    foot: document.querySelector("#fitnessCenterDailyFoot")?.textContent?.replace(/\s+/g, " ").trim() || "",
    yesterdayTitle: document.querySelector("#fitnessYesterdayBriefTitle")?.textContent?.replace(/\s+/g, " ").trim() || "",
    yesterdayKpis: document.querySelector("#fitnessYesterdayKpis")?.textContent?.replace(/\s+/g, " ").trim() || "",
    yesterdayActions: document.querySelector("#fitnessYesterdayActions")?.textContent?.replace(/\s+/g, " ").trim() || "",
    yesterdayActionCount: document.querySelectorAll("#fitnessYesterdayActions article").length,
    yesterdayFitsViewport: (() => {
      const panel = document.querySelector("#fitnessYesterdayBrief");
      return Boolean(panel && panel.scrollWidth <= panel.clientWidth + 1);
    })(),
  }));
  if (!centerMonth.title.includes("2026.07") || !centerMonth.rows.includes("박주홍") || !centerMonth.rows.includes("가상트레이너")
    || !centerMonth.foot.includes("12") || !centerMonth.foot.includes("1")) {
    fail("fitness center month view must accumulate every employee into the monthly status and total", JSON.stringify(centerMonth));
  }
  if (!centerMonth.yesterdayTitle.includes("07.23") || !centerMonth.yesterdayKpis.includes("50만원")
    || !centerMonth.yesterdayKpis.includes("월 매출")
    || !centerMonth.yesterdayActions.includes("만료회원 후속 분류") || !centerMonth.yesterdayActions.includes("블로그 성과를 SNS로 확장")
    || centerMonth.yesterdayActionCount < 4 || !centerMonth.yesterdayFitsViewport) {
    fail("fitness center previous-day business brief should expose responsive sales, member, and marketing actions", JSON.stringify(centerMonth));
  }
  if (errors.length) fail("Park fitness manager regression page errors", errors.join(" | "));
  await page.close();
}

async function checkFitnessTrainerCanEditOwnWorklog(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-27",
      selectedEmployeeId: "beyond-fitness-manager",
      fitnessWritableEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "active-trainer@example.invalid",
        role: "직원",
        name: "가입직원",
        org: "미분류",
        workplace: "",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {},
      },
      employeeLogs: {},
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await seedActiveTrainer(page);
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.eval(`
      profilePlacementOverrides["active-trainer@example.invalid"] = {
        ...Object.values(profilePlacementOverrides).find(p=>p.mappedEmployeeId==="fitness-trainer-1"),
        name:"가상트레이너",nickname:"가상트레이너"
      };
      authState.user = { id: "qa-active-trainer", email: "active-trainer@example.invalid" };
      normalizeState();
      switchView(getInitialLandingView());
    `);
  });
  await page.waitForTimeout(350);
  await page.fill("#fitnessTaskBoard .task-text-input", "가상트레이너 업무 입력 저장 확인");
  await page.waitForFunction(() => {
    const snapshot = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    return snapshot.employeeLogs?.[snapshot.selectedDateKey]?.["fitness-trainer-1"]?.tasks?.[0]?.text === "가상트레이너 업무 입력 저장 확인";
  });
  const metrics = await page.evaluate(() => window.eval(`JSON.stringify({
    activeView: document.body.dataset.activeView,
    selectedEmployeeId: state.selectedEmployeeId,
    fitnessWritableEmployeeId: state.fitnessWritableEmployeeId,
    canEdit: canEditCurrentWorklog(activeView),
    taskDisabled: document.querySelector("#fitnessTaskBoard .task-text-input")?.disabled ?? true,
    identity: document.querySelector("#fitnessIdentityBadge")?.textContent?.trim() || "",
    savedText: state.employeeLogs?.[state.selectedDateKey]?.["fitness-trainer-1"]?.tasks?.[0]?.text || "",
    storageText: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").employeeLogs?.[state.selectedDateKey]?.["fitness-trainer-1"]?.tasks?.[0]?.text || ""
  })`));
  const parsed = JSON.parse(metrics);
  if (parsed.activeView !== "fitness-log"
    || parsed.selectedEmployeeId !== "fitness-trainer-1"
    || parsed.fitnessWritableEmployeeId !== "fitness-trainer-1"
    || !parsed.canEdit
    || parsed.taskDisabled
    || !/가상트레이너/.test(parsed.identity)
    || parsed.savedText !== "가상트레이너 업무 입력 저장 확인"
    || parsed.storageText !== parsed.savedText) {
    fail("Active trainer should land on and save his own trainer worklog", metrics);
  }
  if (errors.length) fail("Active trainer worklog page errors", errors.join(" | "));
  await page.close();
}

async function checkApprovedEmployeeWorklogEditMatrix(browser) {
  const cases = [
    {
      label: "bangju finance assistant Isomi",
      userId: "isomi-future-user",
      email: "isomi@example.com",
      profile: {
        role: "재무 대리",
        name: "이소미",
        nickname: "이소미",
        org: "(주)방주",
        workplace: "본사",
        primaryWork: "회계 증빙 자금 정산",
      },
      expectedView: "bangju-log",
      expectedEmployeeId: "bangju-finance-assistant",
    },
    {
      label: "bangju finance manager",
      userId: "finance-manager-user",
      email: "finance.manager@example.com",
      profile: {
        role: "재무과장",
        name: "재무과장",
        nickname: "재무",
        org: "(주)방주",
        workplace: "본사",
        primaryWork: "자금 회계 보고",
      },
      expectedView: "bangju-log",
      expectedEmployeeId: "bangju-finance-manager",
    },
    {
      label: "construction finance profile",
      userId: "construction-finance-user",
      email: "construction.finance@example.com",
      profile: {
        role: "재무 대리",
        name: "김성민",
        nickname: "김성민",
        org: "(주)비제이종합건설",
        workplace: "동천체육관 현장",
        primaryWork: "건설현장 지출 정산 노무자료",
      },
      expectedView: "bangju-log",
      expectedEmployeeId: "profile-user",
    },
    {
      label: "beyond shared manager",
      userId: "beyond-shared-user",
      email: "shared.manager@example.com",
      profile: {
        role: "공유사업부 매니저",
        name: "공유사업부 매니저",
        nickname: "공유",
        org: "(주)비욘드컴퍼니",
        workplace: "공유사업부",
        primaryWork: "공유오피스 공유창고 고객관리",
      },
      expectedView: "beyond-log",
      expectedEmployeeId: "beyond-shared-manager",
    },
  ];

  for (const testCase of cases) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((payload) => {
      localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
        selectedDateKey: "2026-07-27",
        selectedEmployeeId: "beyond-fitness-manager",
        fitnessWritableEmployeeId: "beyond-fitness-manager",
        profile: {
          email: payload.email,
          approvalStatus: "approved",
          accessPreset: "employee",
          permissions: {},
          ...payload.profile,
        },
        employeeLogs: {},
      }));
      localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
    }, testCase);
    await page.goto(target, { waitUntil: "domcontentloaded" });
    await page.evaluate((payload) => {
      document.body.classList.add("physical-phone-device");
      document.body.dataset.layoutMode = "phone";
      document.body.dataset.viewMode = "ceo";
      window.eval(`
        authState.user = ${payload.userId ? JSON.stringify({ id: payload.userId, email: payload.email }) : "null"};
        state.profile = {
          ...state.profile,
          email: ${JSON.stringify(payload.email)},
          approvalStatus: "approved",
          accessPreset: "employee",
          permissions: {},
          ...${JSON.stringify(payload.profile)}
        };
        state.selectedDateKey = todayKey;
        normalizeState();
        switchView(getInitialLandingView());
      `);
    }, testCase);
    await page.waitForTimeout(350);
    const marker = `${testCase.label} 입력 저장`;
    await page.fill("#worklogTaskBoard .task-text-input", marker);
    // The immediate per-user draft precedes the idle full-state write.
    await page.waitForFunction(({id,marker})=>{
      const stored=JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
      return stored.employeeLogs?.[stored.selectedDateKey]?.[id]?.tasks?.[0]?.text === marker;
    },{id:testCase.expectedEmployeeId,marker},{timeout:5000});
    const metrics = await page.evaluate((payload) => window.eval(`JSON.stringify({
      activeView: document.body.dataset.activeView,
      selectedEmployeeId: state.selectedEmployeeId,
      ownEditableEmployeeId: getOwnEditableEmployeeIdForView(activeView),
      canEdit: canEditCurrentWorklog(activeView),
      disabled: document.querySelector("#worklogTaskBoard .task-text-input")?.disabled ?? true,
      inputValue: document.querySelector("#worklogTaskBoard .task-text-input")?.value || "",
      selectedDateKey: state.selectedDateKey,
      savedText: state.employeeLogs?.[state.selectedDateKey]?.[${JSON.stringify(payload.expectedEmployeeId)}]?.tasks?.[0]?.text || "",
      profileSavedText: state.employeeLogs?.[state.selectedDateKey]?.["profile-user"]?.tasks?.[0]?.text || "",
      ownPageClass: document.querySelector("#view-today")?.classList.contains("is-own-page") || false,
      ownPageType: document.querySelector("#view-today")?.dataset.worklogPageType || "",
      ownPanelBackground: getComputedStyle(document.querySelector("#view-today .worklog-task-panel")).backgroundImage,
      storage: localStorage.getItem("beyond-worklog-state-v1") || "{}"
    })`), testCase);
    const parsed = JSON.parse(metrics);
    const storage = JSON.parse(parsed.storage || "{}");
    const storedText = storage.employeeLogs?.[parsed.selectedDateKey]?.[testCase.expectedEmployeeId]?.tasks?.[0]?.text
      || storage.employeeLogs?.[parsed.selectedDateKey]?.["profile-user"]?.tasks?.[0]?.text
      || "";
    if (parsed.activeView !== testCase.expectedView) fail("approved employee landed on wrong worklog view", `${testCase.label}: ${metrics}`);
    if (parsed.selectedEmployeeId !== testCase.expectedEmployeeId) fail("approved employee did not select own editable sheet", `${testCase.label}: ${metrics}`);
    if (parsed.ownEditableEmployeeId !== testCase.expectedEmployeeId || !parsed.canEdit || parsed.disabled) {
      fail("approved employee own worklog should be editable", `${testCase.label}: ${metrics}`);
    }
    if (!parsed.ownPageClass || parsed.ownPageType !== "own" || !parsed.ownPanelBackground.includes("gradient")) {
      fail("approved employee own worklog should use the distinct own-page background", `${testCase.label}: ${metrics}`);
    }
    const savedText = parsed.savedText || parsed.profileSavedText || "";
    if (parsed.inputValue !== marker || savedText !== marker || storedText !== marker) {
      fail("approved employee worklog input should persist", `${testCase.label}: ${JSON.stringify({ parsed, storedText })}`);
    }
    if (errors.length) fail("approved employee edit matrix page errors", `${testCase.label}: ${errors.join(" | ")}`);
    await page.close();
  }
}

async function checkPriorityCarryoverAndDateRules(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await seedApprovedBangjuEmployee(page);
  const metrics = await page.evaluate(() => window.eval(`(() => {
    const employee = findEmployeeRecordById("bangju-finance-manager");
    const sourceDateKey = "2026-08-02";
    const activeDateKey = "2026-08-03";
    const sourceLog = createEmployeeLog(employee, state.profile, sourceDateKey);
    sourceLog.tasks = [
      { id: "open-task", priority: "A", text: "미처리 이월 업무", status: "미완료", done: false },
      { id: "progress-task", priority: "B", text: "진행중 이월 업무", status: "진행중", done: false },
      { id: "spaced-progress-task", priority: "B", text: "공백 표기 진행 중 업무", status: "진행 중", done: true },
      { id: "done-task", priority: "A", text: "완료 업무", status: "완료", done: true },
      { id: "cancel-task", priority: "B", text: "취소 업무", status: "취소", done: false },
      { id: "delegate-task", priority: "B", text: "위임 업무", status: "위임", done: false, delegate: "담당자" },
      { id: "postpone-task", priority: "C", text: "연기 업무", status: "연기", done: false, postponeDate: "2026-08-10" }
    ];
    const currentLog = createEmployeeLog(employee, state.profile, activeDateKey);
    const originalTodayKey = todayKey;
    todayKey = sourceDateKey;
    const futureBeforeArrival = isWorklogTaskDueForDate(sourceLog.tasks[0], sourceDateKey, activeDateKey);
    todayKey = activeDateKey;
    const nextDayArrived = isWorklogTaskDueForDate(sourceLog.tasks[0], sourceDateKey, activeDateKey);
    todayKey = "2026-08-09";
    const postponedBeforeDate = isWorklogTaskDueForDate(sourceLog.tasks[6], sourceDateKey, "2026-08-09");
    todayKey = "2026-08-10";
    const postponedDateArrived = isWorklogTaskDueForDate(sourceLog.tasks[6], sourceDateKey, "2026-08-10");
    const postponedFutureDay = isWorklogTaskDueForDate(sourceLog.tasks[6], sourceDateKey, "2026-08-11");
    todayKey = "2026-08-11";
    const postponedNextDayArrived = isWorklogTaskDueForDate(sourceLog.tasks[6], sourceDateKey, "2026-08-11");
    todayKey = originalTodayKey;
    state.selectedDateKey = activeDateKey;
    state.selectedEmployeeId = "bangju-finance-manager";
    state.employeeLogs = {
      [sourceDateKey]: { "bangju-finance-manager": sourceLog },
      [activeDateKey]: { "bangju-finance-manager": currentLog }
    };
    const preInputReport = buildWorklogDailyReportModel({ employee, log: currentLog, dateKey: activeDateKey });
    const preInputReportTasks = preInputReport.tasks.map((task) => ({
      text: task.text,
      detail: task.detail,
      carryoverSourceDate: task.carryoverSourceDate
    }));
    currentLog.tasks = [{
      id: "daily-direct-task",
      priority: "A",
      text: "오늘 직접 작성한 업무",
      status: "미완료",
      done: false
    }];
    const dailyInputReport = buildWorklogDailyReportModel({ employee, log: currentLog, dateKey: activeDateKey });
    const dailyInputReportTasks = dailyInputReport.tasks.map((task) => ({
      text: task.text,
      carryoverSourceDate: task.carryoverSourceDate
    }));
    currentLog.tasks = [];
    const refs = getWorklogTaskRefs(currentLog);
    const carryovers = refs.filter((ref) => ref.isCarryover);
    const deleteCarryoverTask = {
      id: "delete-carryover-task",
      priority: "A",
      text: "삭제 즉시 반영 이월 업무",
      status: "미완료",
      done: false
    };
    sourceLog.tasks.push(deleteCarryoverTask);
    const deleteCarryoverRef = getWorklogTaskRefs(currentLog)
      .find((ref) => ref.task.id === "delete-carryover-task");
    const carryoverDeletePersisted = persistWorklogCarryoverDeletion(deleteCarryoverRef);
    const carryoverDeleteStillVisible = getWorklogTaskRefs(currentLog)
      .some((ref) => ref.task.id === "delete-carryover-task");
    const carryoverDeleteSourceQueued = Boolean(authState.saveTimers?.get(sourceDateKey));
    const carryoverDeleteActiveQueued = Boolean(authState.saveTimers?.get(activeDateKey));
    [sourceDateKey, activeDateKey].forEach((dateKey) => {
      const timer = authState.saveTimers?.get(dateKey);
      if (timer) window.clearTimeout(timer);
      authState.saveTimers?.delete(dateKey);
    });
    const openRef = carryovers.find((ref) => ref.task.id === "open-task");
    const materialized = materializeWorklogCarryover(openRef, currentLog);
    cycleWorklogTaskStatus(materialized.task);
    const delegatedRow = renderWorklogTaskRow({
      task: sourceLog.tasks.find((task) => task.id === "delegate-task"),
      index: 5,
      log: sourceLog,
      sourceDateKey,
      isCarryover: false,
      isPostponedFromOtherDate: false
    }, sourceLog);
    document.body.appendChild(delegatedRow);
    const strike = getComputedStyle(delegatedRow.querySelector(".task-text-cell"),"::after");
    const delegatedDecoration = strike.content !== "none" && parseFloat(strike.height) >= 1 &&
      strike.backgroundColor.startsWith("rgba(201, 50, 43,") && strike.top !== "auto";
    const delegatedSelect = delegatedRow.querySelector(".priority-select");
    const statusOptionCounts = ["진행중", "위임", "연기", "취소"].map((value) => delegatedSelect.querySelectorAll('option[value="' + value + '"]').length);
    const postponedPreviewTask = { ...sourceLog.tasks[6] };
    const sourceRow = renderWorklogTaskRow({
      task: postponedPreviewTask, index:6, log:sourceLog, sourceDateKey,
      isCarryover:false, isPostponedFromOtherDate:false
    },sourceLog);
    const postponedPreviewRow = renderWorklogTaskRow({
      task: postponedPreviewTask,
      index: 6,
      log: sourceLog,
      sourceDateKey,
      isCarryover: true,
      isPostponedFromOtherDate: true
    }, currentLog);
    document.body.appendChild(postponedPreviewRow);
    const postponedPreview = {
      sourceStrike: sourceRow.classList.contains("status-postpone"),
      sourceValue: sourceRow.querySelector(".priority-select")?.value,
      hasPostponeStrike: postponedPreviewRow.classList.contains("status-postpone"),
      selectedValue: postponedPreviewRow.querySelector(".priority-select")?.value || ""
    };
    const postponedMaterialized = materializeWorklogCarryover({
      task: postponedPreviewTask,
      index: 6,
      log: sourceLog,
      sourceDateKey,
      isCarryover: true,
      isPostponedFromOtherDate: true
    }, currentLog).task;
    const priorityActionTask = { priority: "A", text: "메뉴 처리 검증", status: "미완료", done: false };
    updateWorklogTaskPriority(priorityActionTask, "위임");
    const delegatedFromMenu = { status: priorityActionTask.status, priority: priorityActionTask.priority };
    updateWorklogTaskPriority(priorityActionTask, "연기");
    const postponedFromMenu = { status: priorityActionTask.status, priority: priorityActionTask.priority };
    updateWorklogTaskPriority(priorityActionTask, "진행중");
    const progressingFromMenu = { status: priorityActionTask.status, priority: priorityActionTask.priority };
    updateWorklogTaskPriority(priorityActionTask, "취소");
    const canceledFromMenu = { status: priorityActionTask.status, priority: priorityActionTask.priority };
    updateWorklogTaskPriority(priorityActionTask, "B");
    const restoredPriority = { status: priorityActionTask.status, priority: priorityActionTask.priority };
    const cycleOnlyTask = { priority: "A", text: "체크 순환 검증", status: "미완료", done: false };
    const cycleStatuses = [];
    for (let index = 0; index < 9; index += 1) {
      cycleWorklogTaskStatus(cycleOnlyTask);
      cycleStatuses.push(cycleOnlyTask.status);
    }
    const cycleGuideLabels = cycleStatuses.slice(0, 3).map((status) => {
      showTaskStatusGuide(taskStatusGuideLabels[status] || status);
      return document.getElementById("taskStatusGuide")?.textContent || "";
    });

    const postponedSelectionSourceDate = "2026-08-06";
    const postponedSelectionTargetDate = "2026-08-09";
    const postponedSelectionSourceLog = createEmployeeLog(employee, state.profile, postponedSelectionSourceDate);
    const postponedSelectionTask = {
      id: "postpone-selection-source",
      priority: "B",
      text: "날짜 선택 연기 업무",
      status: "미완료",
      done: false
    };
    postponedSelectionSourceLog.tasks = [postponedSelectionTask];
    state.employeeLogs[postponedSelectionSourceDate] = { "bangju-finance-manager": postponedSelectionSourceLog };
    updateWorklogTaskPriority(postponedSelectionTask, "연기");
    const postponedSelectionLabel = renderTaskActionControl(postponedSelectionTask, postponedSelectionSourceLog).includes(">날자<");
    const postponedSelectionRow = renderWorklogTaskRow({
      task: postponedSelectionTask,
      index: 0,
      log: postponedSelectionSourceLog,
      sourceDateKey: postponedSelectionSourceDate,
      isCarryover: false,
      isPostponedFromOtherDate: false
    }, postponedSelectionSourceLog);
    document.body.appendChild(postponedSelectionRow);
    const postponedSelectionDecoration = getComputedStyle(postponedSelectionRow.querySelector(".task-text-input")).textDecorationLine;
    const postponedSelectionScheduled = scheduleWorklogPostponedTask(
      postponedSelectionTask,
      postponedSelectionSourceLog,
      postponedSelectionTargetDate,
      postponedSelectionSourceDate
    );
    const postponedSelectionScheduledAgain = scheduleWorklogPostponedTask(
      postponedSelectionTask,
      postponedSelectionSourceLog,
      postponedSelectionTargetDate,
      postponedSelectionSourceDate
    );
    const postponedSelectionTargets = (getEmployeeLogForDate("bangju-finance-manager", postponedSelectionTargetDate).tasks || [])
      .filter((task) => task?.postponedFrom === postponedSelectionTask.postponeId);
    const postponedSelectionTarget = postponedSelectionTargets[0] || {};
    const postponedSelectionAutoCarryover = isWorklogTaskDueForDate(
      postponedSelectionTask,
      postponedSelectionSourceDate,
      postponedSelectionTargetDate
    );
    persistPostponedTaskSelection(postponedSelectionSourceDate, postponedSelectionTargetDate);
    const postponedSelectionSourceQueued = Boolean(authState.saveTimers?.get(postponedSelectionSourceDate));
    const postponedSelectionTargetQueued = Boolean(authState.saveTimers?.get(postponedSelectionTargetDate));
    [postponedSelectionSourceDate, postponedSelectionTargetDate].forEach((dateKey) => {
      const timer = authState.saveTimers?.get(dateKey);
      if (timer) window.clearTimeout(timer);
      authState.saveTimers?.delete(dateKey);
    });
    const originalLeaveRequests = state.laborLeaveRequests;
    const originalWeek = state.profile.weeklyWorkHours;
    state.profile.weeklyWorkHours = {...bangjuFinanceWeekdayWorkHours};
    const delayTask = { id: "delay-day-task", priority: "A", text: "근무일 기준 지연 업무", status: "미완료", done: false };
    const delayInfo = getWorklogTaskDelayInfo(delayTask, "2026-08-03", "2026-08-07", "bangju-finance-manager");
    const terminalDelayInfo = getWorklogTaskDelayInfo(
      { ...delayTask, status: "완료", done: true },
      "2026-08-03",
      "2026-08-07",
      "bangju-finance-manager"
    );
    state.laborLeaveRequests = [
      ...(Array.isArray(originalLeaveRequests) ? originalLeaveRequests : []),
      {
        id: "delay-day-approved-leave",
        employeeId: "bangju-finance-manager",
        startDate: "2026-08-05",
        endDate: "2026-08-05",
        status: "approved",
        leaveType: "annual"
      }
    ];
    const delayWithLeave = getWorklogTaskDelayInfo(delayTask, "2026-08-03", "2026-08-10", "bangju-finance-manager");
    state.laborLeaveRequests = originalLeaveRequests;
    state.profile.weeklyWorkHours = originalWeek;
    const saturdayOnlyDelay = getWorklogTaskDelayInfo(
      delayTask,
      "2026-08-01",
      "2026-08-29",
      "fitness-weekday-info-idabin"
    );
    const delayTagHtml = renderWorklogTaskDelayTag(delayInfo);
    postponedSelectionRow.remove();
    delegatedRow.remove();
    postponedPreviewRow.remove();
    const originalExecutiveWorklogs = state.executiveWorklogs;
    const originalSelectedDateKey = state.selectedDateKey;
    const originalTodayKeyForExecutive = todayKey;
    const executiveSourceDate = "2026-08-01";
    const executiveMiddleDate = "2026-08-02";
    const executiveActiveDate = "2026-08-03";
    state.executiveWorklogs = {
      [executiveSourceDate]: {
        ...createExecutiveWorklog(executiveSourceDate),
        tasks: [{ id: "executive-root", priority: "A", text: "대표 이월 중복 방지", status: "미완료", done: false }]
      },
      [executiveMiddleDate]: {
        ...createExecutiveWorklog(executiveMiddleDate),
        tasks: [{ id: "executive-middle", priority: "A", text: "대표 이월 중복 방지", status: "미완료", done: false, carryoverForkFrom: "2026-08-01:executive-root" }]
      },
      [executiveActiveDate]: {
        ...createExecutiveWorklog(executiveActiveDate),
        tasks: [{ id: "executive-current", priority: "A", text: "대표 이월 중복 방지", status: "완료", done: true, carryoverForkFrom: "2026-08-02:executive-middle" }]
      }
    };
    state.selectedDateKey = executiveActiveDate;
    todayKey = executiveActiveDate;
    const executiveDuplicateRefs = getExecutiveWorklogTaskRefs(getExecutiveWorklog(executiveActiveDate), executiveActiveDate)
      .filter((ref) => ref.task.text === "대표 이월 중복 방지")
      .map((ref) => ({ id: ref.task.id, sourceDateKey: ref.sourceDateKey, done: ref.task.done }));
    state.executiveWorklogs[executiveSourceDate].tasks[0].status = "완료";
    state.executiveWorklogs[executiveSourceDate].tasks[0].done = true;
    state.executiveWorklogs[executiveActiveDate].tasks[0] = {
      id: "executive-stale-copy",
      priority: "A",
      text: "대표 완료 후 남은 복제본",
      status: "미완료",
      done: false,
      carryoverForkFrom: "2026-08-01:executive-root"
    };
    const executiveRepairedCarryoverDates = reconcileExecutiveWorklogTerminalCarryovers();
    const executiveStaleCopy = state.executiveWorklogs[executiveActiveDate].tasks[0];
    const executiveStaleCopyRefs = getExecutiveWorklogTaskRefs(getExecutiveWorklog(executiveActiveDate), executiveActiveDate)
      .filter((ref) => ref.task.text === "대표 완료 후 남은 복제본");
    const executiveLegacySourceDate = "2026-08-04";
    const executiveLegacyActiveDate = "2026-08-05";
    state.executiveWorklogs[executiveLegacySourceDate] = {
      ...createExecutiveWorklog(executiveLegacySourceDate),
      tasks: [{ id: "executive-legacy-source", priority: "B", text: "완료된 기존 형식 이월 업무", status: "완료", done: true }]
    };
    state.executiveWorklogs[executiveLegacyActiveDate] = {
      ...createExecutiveWorklog(executiveLegacyActiveDate),
      // 이전 형식은 carryoverForkFrom 없이 문구만 복제되어 있었습니다.
      tasks: [{ id: "executive-legacy-copy", priority: "B", text: "완료된 기존 형식 이월 업무", status: "미완료", done: false }]
    };
    const executiveLegacyRefsBeforeRepair = getExecutiveWorklogTaskRefs(
      getExecutiveWorklog(executiveLegacyActiveDate),
      executiveLegacyActiveDate
    ).filter((ref) => ref.task.text === "완료된 기존 형식 이월 업무");
    const executiveLegacyRepairedCarryoverDates = reconcileExecutiveWorklogTerminalCarryovers();
    const executiveLegacyStaleCopy = state.executiveWorklogs[executiveLegacyActiveDate].tasks[0];
    const executiveTerminalSourceDate = "2026-08-10";
    const executiveTerminalCopyDate = "2026-08-11";
    const executiveTerminalActiveDate = "2026-08-12";
    state.executiveWorklogs[executiveTerminalSourceDate] = {
      ...createExecutiveWorklog(executiveTerminalSourceDate),
      tasks: [{ id: "executive-terminal-root", priority: "A", text: "완료한 이월 업무 재생성 방지", status: "미완료", done: false }]
    };
    state.executiveWorklogs[executiveTerminalCopyDate] = {
      ...createExecutiveWorklog(executiveTerminalCopyDate),
      tasks: [{ id: "executive-terminal-copy", priority: "A", text: "완료한 이월 업무 재생성 방지", status: "완료", done: true, carryoverForkFrom: "2026-08-10:executive-terminal-root" }]
    };
    state.executiveWorklogs[executiveTerminalActiveDate] = createExecutiveWorklog(executiveTerminalActiveDate);
    const executiveTerminalDescendantRefs = getExecutiveWorklogTaskRefs(
      getExecutiveWorklog(executiveTerminalActiveDate),
      executiveTerminalActiveDate
    ).filter((ref) => ref.task.text === "완료한 이월 업무 재생성 방지");
    const executiveDeletionInvariantLog = {
      ...createExecutiveWorklog("2026-08-13"),
      tasks: [
        { id: "executive-delete-before", priority: "A", text: "삭제 전 완료 업무", status: "완료", done: true },
        { id: "executive-delete-target", priority: "A", text: "삭제 대상 업무", status: "미완료", done: false },
        { id: "executive-delete-after", priority: "B", text: "삭제 후 완료 업무", status: "완료", done: true }
      ]
    };
    clearExecutiveWorklogTaskAt(executiveDeletionInvariantLog, 1, "2026-08-13");
    const executiveDeletionInvariant = {
      beforeDone: executiveDeletionInvariantLog.tasks[0].done,
      clearedText: executiveDeletionInvariantLog.tasks[1].text,
      replacementId: executiveDeletionInvariantLog.tasks[1].id,
      afterDone: executiveDeletionInvariantLog.tasks[2].done,
      afterId: executiveDeletionInvariantLog.tasks[2].id
    };
    // A representative can delete a carryover after it has been materialized
    // into the current date. The local fork and its original source must both
    // be persisted; otherwise the source is restored on the next hydration.
    const executiveCarryoverDeleteSourceDate = "2026-08-14";
    const executiveCarryoverDeleteActiveDate = "2026-08-15";
    state.executiveWorklogs[executiveCarryoverDeleteSourceDate] = {
      ...createExecutiveWorklog(executiveCarryoverDeleteSourceDate),
      tasks: [{ id: "executive-carryover-delete-root", priority: "A", text: "대표 이월 삭제 서버 반영", status: "미완료", done: false }]
    };
    state.executiveWorklogs[executiveCarryoverDeleteActiveDate] = {
      ...createExecutiveWorklog(executiveCarryoverDeleteActiveDate),
      tasks: [{ id: "executive-carryover-delete-copy", priority: "A", text: "대표 이월 삭제 서버 반영", status: "미완료", done: false, carryoverForkFrom: "2026-08-14:executive-carryover-delete-root", carryoverSourceDate: "2026-08-14" }]
    };
    state.selectedDateKey = executiveCarryoverDeleteActiveDate;
    todayKey = executiveCarryoverDeleteActiveDate;
    const executiveCarryoverDeleteRef = getExecutiveWorklogTaskRefs(
      getExecutiveWorklog(executiveCarryoverDeleteActiveDate),
      executiveCarryoverDeleteActiveDate
    ).find((ref) => ref.task.id === "executive-carryover-delete-copy");
    const staleResult = removeExecutiveWorklogTaskRef({
      ...executiveCarryoverDeleteRef,
      task:{...executiveCarryoverDeleteRef.task,id:"no-longer-present"}
    }, getExecutiveWorklog(executiveCarryoverDeleteActiveDate));
    if (staleResult.ok || state.executiveWorklogs[executiveCarryoverDeleteSourceDate].tasks[0].carryoverDeletedFrom ||
        state.executiveWorklogs[executiveCarryoverDeleteActiveDate].tasks[0].id !== "executive-carryover-delete-copy") {
      throw Error("stale deletion affected the source or a different row");
    }
    const currentRows = state.executiveWorklogs[executiveCarryoverDeleteActiveDate].tasks;
    currentRows.push({...currentRows[0]});
    const duplicate = removeExecutiveWorklogTaskRef(executiveCarryoverDeleteRef,state.executiveWorklogs[executiveCarryoverDeleteActiveDate]);
    if (duplicate.ok || !currentRows[0].text || state.executiveWorklogs[executiveCarryoverDeleteSourceDate].tasks[0].carryoverDeletedFrom) {
      throw Error("ambiguous deletion must not touch either day");
    }
    currentRows.pop();
    const normalized = getExecutiveWorklog(executiveCarryoverDeleteActiveDate);
    if (normalized === executiveCarryoverDeleteRef.log) throw Error("fixture must replace the rendered diary");
    const executiveCarryoverDeleteResult = removeExecutiveWorklogTaskRef(executiveCarryoverDeleteRef, normalized);
    const executiveCarryoverDeleteSourceTask = state.executiveWorklogs[executiveCarryoverDeleteSourceDate].tasks[0];
    const executiveCarryoverDeleteCurrentTask = state.executiveWorklogs[executiveCarryoverDeleteActiveDate].tasks[0];
    const executiveCarryoverDeleteRefs = getExecutiveWorklogTaskRefs(
      getExecutiveWorklog(executiveCarryoverDeleteActiveDate),
      executiveCarryoverDeleteActiveDate
    ).filter((ref) => ref.task.text === "대표 이월 삭제 서버 반영");
    const executiveCarryoverDeleteSourceQueued = Boolean(authState.saveTimers?.get(executiveCarryoverDeleteSourceDate));
    const executiveCarryoverDeleteActiveQueued = Boolean(authState.saveTimers?.get(executiveCarryoverDeleteActiveDate));
    [executiveCarryoverDeleteSourceDate, executiveCarryoverDeleteActiveDate].forEach((dateKey) => {
      const timer = authState.saveTimers?.get(dateKey);
      if (timer) window.clearTimeout(timer);
      authState.saveTimers?.delete(dateKey);
    });
    state.selectedDateKey = executiveActiveDate;
    todayKey = executiveActiveDate;
    const executivePostponeSourceDate = "2026-08-06";
    const executivePostponeTargetDate = "2026-08-09";
    const executivePostponeTask = { id: "executive-postpone-selection", priority: "C", text: "대표 날짜 선택 연기 업무", status: "미완료", done: false };
    const executivePostponeSourceLog = {
      ...createExecutiveWorklog(executivePostponeSourceDate),
      tasks: [executivePostponeTask]
    };
    state.executiveWorklogs[executivePostponeSourceDate] = executivePostponeSourceLog;
    updateExecutiveWorklogTaskPriority(executivePostponeTask, "연기");
    const executivePostponeLabel = renderExecutiveTaskActionControl(executivePostponeTask, 0).includes(">날자<");
    const executivePostponeScheduled = scheduleExecutiveWorklogPostponedTask(
      executivePostponeTask,
      executivePostponeSourceLog,
      executivePostponeTargetDate,
      executivePostponeSourceDate
    );
    const executivePostponeScheduledAgain = scheduleExecutiveWorklogPostponedTask(
      executivePostponeTask,
      executivePostponeSourceLog,
      executivePostponeTargetDate,
      executivePostponeSourceDate
    );
    const executivePostponeTargets = (getExecutiveWorklog(executivePostponeTargetDate).tasks || [])
      .filter((task) => task?.postponedFrom === executivePostponeTask.postponeId);
    const executivePostponeTarget = executivePostponeTargets[0] || {};
    const executivePostponeAutoCarryover = isWorklogTaskDueForDate(
      executivePostponeTask,
      executivePostponeSourceDate,
      executivePostponeTargetDate
    );
    persistPostponedTaskSelection(executivePostponeSourceDate, executivePostponeTargetDate, { executive: true });
    const executivePostponeSourceQueued = Boolean(authState.saveTimers?.get(executivePostponeSourceDate));
    const executivePostponeTargetQueued = Boolean(authState.saveTimers?.get(executivePostponeTargetDate));
    [executivePostponeSourceDate, executivePostponeTargetDate].forEach((dateKey) => {
      const timer = authState.saveTimers?.get(dateKey);
      if (timer) window.clearTimeout(timer);
      authState.saveTimers?.delete(dateKey);
    });
    state.executiveWorklogs = originalExecutiveWorklogs;
    state.selectedDateKey = originalSelectedDateKey;
    todayKey = originalTodayKeyForExecutive;
    return JSON.stringify({
      carryoverIds: carryovers.map((ref) => ref.task.id),
      carryoverDeletePersisted,
      carryoverDeleteMarker: deleteCarryoverTask.carryoverDeletedFrom || "",
      carryoverDeleteStillVisible,
      carryoverDeleteSourceQueued,
      carryoverDeleteActiveQueued,
      sourceStatus: sourceLog.tasks[0].status,
      sourceDeletedFrom: sourceLog.tasks[0].carryoverDeletedFrom || "",
      targetStatus: materialized.task.status,
      targetSourceDate: materialized.task.carryoverSourceDate || "",
      delegatedClass: getWorklogTaskStatusClass(sourceLog.tasks[5]),
      delegatedDecoration,
      delegatedSelectValue: delegatedSelect.value,
      delegatedHasInput: Boolean(delegatedRow.querySelector(".delegate-input")),
      statusOptionCounts,
      delegatedFromMenu,
      postponedFromMenu,
      progressingFromMenu,
      canceledFromMenu,
      restoredPriority,
      cycleStatuses,
      cycleGuideLabels,
      futureBeforeArrival,
      nextDayArrived,
      postponedBeforeDate,
      postponedDateArrived,
      postponedFutureDay,
      postponedNextDayArrived,
      postponedSelection: {
        label: postponedSelectionLabel,
        decoration: postponedSelectionDecoration,
        scheduled: postponedSelectionScheduled,
        scheduledAgain: postponedSelectionScheduledAgain,
        sourceStatus: postponedSelectionTask.status,
        sourcePriority: postponedSelectionTask.priority,
        sourceDate: postponedSelectionTask.postponeDate,
        targetCount: postponedSelectionTargets.length,
        targetPriority: postponedSelectionTarget.priority,
        targetStatus: postponedSelectionTarget.status,
        targetDone: postponedSelectionTarget.done,
        targetSourceDate: postponedSelectionTarget.postponedSourceDate,
        autoCarryover: postponedSelectionAutoCarryover,
        sourceQueued: postponedSelectionSourceQueued,
        targetQueued: postponedSelectionTargetQueued
      },
      delay: {
        days: delayInfo.days,
        visible: delayInfo.visible,
        label: delayInfo.label,
        tagHtml: delayTagHtml,
        terminalVisible: terminalDelayInfo.visible,
        leaveDays: delayWithLeave.days,
        leaveVisible: delayWithLeave.visible,
        saturdayOnlyDays: saturdayOnlyDelay.days,
        saturdayOnlyVisible: saturdayOnlyDelay.visible
      },
      beforeCount:preInputReport.backlogCount,
      afterCount:dailyInputReport.backlogCount,
      preInputReportTasks,
      dailyInputReportTasks,
      postponedPreview,
      sourceUnchanged: postponedPreviewTask.status==="연기" && postponedPreviewTask.postponeDate==="2026-08-10",
      postponedMaterializedStatus: postponedMaterialized.status,
      postponedMaterializedDate: postponedMaterialized.postponeDate,
      within48Hours: isWithinWorklogEditWindow("2026-08-01", new Date(2026, 7, 3, 23, 59)),
      at48HourDeadline: isWithinWorklogEditWindow("2026-08-01", new Date(2026, 7, 4, 0, 0)),
      olderDate: isWithinWorklogEditWindow("2026-07-31", new Date(2026, 7, 3, 9, 0)),
      futureDate: isWithinWorklogEditWindow("2026-08-10", new Date(2026, 7, 3, 15, 0)),
      executiveDuplicateRefs,
      executiveRepairedCarryoverDates,
      executiveStaleCopyText: executiveStaleCopy.text,
      executiveStaleCopyRefs: executiveStaleCopyRefs.length,
      executiveLegacyRepairedCarryoverDates,
      executiveLegacyRefsBeforeRepair: executiveLegacyRefsBeforeRepair.length,
      executiveLegacyStaleCopyText: executiveLegacyStaleCopy.text,
      executiveTerminalDescendantRefs: executiveTerminalDescendantRefs.length,
      executiveDeletionInvariant,
      executiveCarryoverDeletion: {
        ok: executiveCarryoverDeleteResult.ok,
        sourceMarker: executiveCarryoverDeleteSourceTask.carryoverDeletedFrom || "",
        currentText: executiveCarryoverDeleteCurrentTask.text,
        remainingRefs: executiveCarryoverDeleteRefs.length,
        sourceQueued: executiveCarryoverDeleteSourceQueued,
        activeQueued: executiveCarryoverDeleteActiveQueued
      },
      executivePostpone: {
        label: executivePostponeLabel,
        scheduled: executivePostponeScheduled,
        scheduledAgain: executivePostponeScheduledAgain,
        sourceStatus: executivePostponeTask.status,
        sourcePriority: executivePostponeTask.priority,
        sourceDate: executivePostponeTask.postponeDate,
        targetCount: executivePostponeTargets.length,
        targetPriority: executivePostponeTarget.priority,
        targetStatus: executivePostponeTarget.status,
        targetDone: executivePostponeTarget.done,
        targetSourceDate: executivePostponeTarget.postponedSourceDate,
        autoCarryover: executivePostponeAutoCarryover,
        sourceQueued: executivePostponeSourceQueued,
        targetQueued: executivePostponeTargetQueued
      }
    });
  })()`));
  const parsed = JSON.parse(metrics);
  if (parsed.carryoverIds.join(",") !== "open-task,progress-task,spaced-progress-task") {
    fail("only unresolved priority tasks should carry into the next day", metrics);
  }
  if (!parsed.carryoverDeletePersisted
    || parsed.carryoverDeleteMarker !== "2026-08-03"
    || parsed.carryoverDeleteStillVisible
    || !parsed.carryoverDeleteSourceQueued
    || !parsed.carryoverDeleteActiveQueued) {
    fail("deleting a carried priority must hide it immediately and persist both the source and active worklog dates", metrics);
  }
  // The diary exposes the three unresolved IDs checked above in a separate
  // backlog. Counting them again as today's work inflated the report.
  if (parsed.preInputReportTasks.length !== 0 || parsed.beforeCount !== 3 ||
      parsed.afterCount !== 3 || parsed.dailyInputReportTasks.length !== 1 ||
      parsed.dailyInputReportTasks[0].text !== "오늘 직접 작성한 업무" ||
      parsed.dailyInputReportTasks[0].carryoverSourceDate) {
    fail("report must separate backlog and today's input before and after typing", metrics);
  }
  if (parsed.futureBeforeArrival || !parsed.nextDayArrived || parsed.postponedBeforeDate
    || parsed.postponedDateArrived || parsed.postponedFutureDay || parsed.postponedNextDayArrived) {
    fail("priority work should roll one reached day at a time while a postponed source never auto-rolls over", metrics);
  }
  if (!parsed.sourceUnchanged || !parsed.postponedPreview.sourceStrike || parsed.postponedPreview.sourceValue !== "연기"
    || parsed.postponedPreview.hasPostponeStrike || parsed.postponedPreview.selectedValue !== "C"
    || parsed.postponedMaterializedStatus !== "미완료" || parsed.postponedMaterializedDate !== "") {
    fail("postponement must strike only the original and keep the destination actionable", metrics);
  }
  const postponeSelection = parsed.postponedSelection;
  if (!postponeSelection.label || !postponeSelection.decoration.includes("line-through")
    || !postponeSelection.scheduled || !postponeSelection.scheduledAgain
    || postponeSelection.sourceStatus !== "연기" || postponeSelection.sourcePriority !== "B"
    || postponeSelection.sourceDate !== "2026-08-09" || postponeSelection.targetCount !== 1
    || postponeSelection.targetPriority !== "B" || postponeSelection.targetStatus !== "미완료"
    || postponeSelection.targetDone || postponeSelection.targetSourceDate !== "2026-08-06"
    || postponeSelection.autoCarryover || !postponeSelection.sourceQueued || !postponeSelection.targetQueued) {
    fail("postponing must retain the struck-through source, create exactly one unfinished target with the original priority, and queue both dates for server persistence", metrics);
  }
  const delay = parsed.delay;
  if (delay.days !== 3 || !delay.visible || delay.label !== "지연 3일"
    || !delay.tagHtml.includes("task-delay-tag") || !delay.tagHtml.includes("지연 3일")
    || delay.terminalVisible || delay.leaveDays !== 3 || !delay.leaveVisible
    || delay.saturdayOnlyDays !== 3 || !delay.saturdayOnlyVisible) {
    fail("delay labels should begin after three scheduled workdays, excluding approved leave and off-days while excluding terminal tasks", metrics);
  }
  const executivePostpone = parsed.executivePostpone;
  if (!executivePostpone.label || !executivePostpone.scheduled || !executivePostpone.scheduledAgain
    || executivePostpone.sourceStatus !== "연기" || executivePostpone.sourcePriority !== "C"
    || executivePostpone.sourceDate !== "2026-08-09" || executivePostpone.targetCount !== 1
    || executivePostpone.targetPriority !== "C" || executivePostpone.targetStatus !== "미완료"
    || executivePostpone.targetDone || executivePostpone.targetSourceDate !== "2026-08-06"
    || executivePostpone.autoCarryover || !executivePostpone.sourceQueued || !executivePostpone.targetQueued) {
    fail("executive postponement must follow the same one-source, one-target, server-persisted rule", metrics);
  }
  if (parsed.sourceStatus !== "미완료" || parsed.sourceDeletedFrom !== "2026-08-03"
    || parsed.targetStatus !== "완료" || parsed.targetSourceDate !== "2026-08-02") {
    fail("resolving a carryover should preserve the source and materialize today's event", metrics);
  }
  if (parsed.delegatedClass !== "status-delegate" || !parsed.delegatedDecoration) {
    fail("delegated priority work should receive the red strike treatment", metrics);
  }
  if (parsed.delegatedSelectValue !== "위임"
    || !parsed.delegatedHasInput
    || parsed.statusOptionCounts.join(",") !== "1,1,1,1"
    || parsed.delegatedFromMenu.status !== "위임"
    || parsed.delegatedFromMenu.priority !== "A"
    || parsed.postponedFromMenu.status !== "연기"
    || parsed.postponedFromMenu.priority !== "A"
    || parsed.progressingFromMenu.status !== "진행중"
    || parsed.progressingFromMenu.priority !== "A"
    || parsed.canceledFromMenu.status !== "취소"
    || parsed.canceledFromMenu.priority !== "A"
    || parsed.restoredPriority.status !== "미완료"
    || parsed.restoredPriority.priority !== "B"
    || parsed.cycleStatuses.some((status) => ["위임", "연기"].includes(status))
    || parsed.cycleStatuses.slice(0, 3).join(",") !== "완료,진행중,미완료"
    || parsed.cycleGuideLabels.join(",") !== "완료,진행중,해제") {
    fail("all action statuses should exist once in the priority menu while checkbox cycling stays complete-progress-clear", metrics);
  }
  if (!parsed.within48Hours || parsed.at48HourDeadline || parsed.olderDate || !parsed.futureDate) {
    fail("worklog edit window should allow future dates and 48 hours after a past workday ends", metrics);
  }
  if (parsed.executiveDuplicateRefs.length !== 1
    || parsed.executiveDuplicateRefs[0].id !== "executive-current"
    || parsed.executiveDuplicateRefs[0].sourceDateKey !== "2026-08-03"
    || !parsed.executiveDuplicateRefs[0].done) {
    fail("executive priority carryover should display only the latest task in its carryover lineage", metrics);
  }
  if (!parsed.executiveRepairedCarryoverDates.includes("2026-08-02")
    || !parsed.executiveRepairedCarryoverDates.includes("2026-08-03")
    || parsed.executiveStaleCopyText
    || parsed.executiveStaleCopyRefs !== 0) {
    fail("completed executive priorities must clear every unfinished carryover copy instead of returning the next day", metrics);
  }
  if (parsed.executiveLegacyRefsBeforeRepair !== 0
    || !parsed.executiveLegacyRepairedCarryoverDates.includes("2026-08-05")
    || parsed.executiveLegacyStaleCopyText) {
    fail("legacy executive carryover copies without a lineage key must not revive completed priorities on the next day", metrics);
  }
  if (parsed.executiveTerminalDescendantRefs !== 0) {
    fail("a task completed on an earlier carryover copy must not be recreated from its original source on the following day", metrics);
  }
  if (!parsed.executiveDeletionInvariant.beforeDone
    || parsed.executiveDeletionInvariant.clearedText
    || parsed.executiveDeletionInvariant.replacementId === "executive-delete-target"
    || !parsed.executiveDeletionInvariant.afterDone
    || parsed.executiveDeletionInvariant.afterId !== "executive-delete-after") {
    fail("deleting an executive task must only clear its own row without changing neighboring completion states", metrics);
  }
  if (!parsed.executiveCarryoverDeletion.ok
    || parsed.executiveCarryoverDeletion.sourceMarker !== "2026-08-15"
    || parsed.executiveCarryoverDeletion.currentText
    || parsed.executiveCarryoverDeletion.remainingRefs !== 0
    || !parsed.executiveCarryoverDeletion.sourceQueued
    || !parsed.executiveCarryoverDeletion.activeQueued) {
    fail("deleting a materialized executive carryover must clear the current fork and persist its hidden source lineage", metrics);
  }
  const employeeFutureMatrix = await page.evaluate(() => window.eval(`(() => {
    const futureDate1 = formatDateKey(new Date(parseDateKey(todayKey).getTime() + 86400000));
    const futureDate2 = formatDateKey(new Date(parseDateKey(todayKey).getTime() + (2 * 86400000)));
    const cases = [
      ["이소미", "재무 대리", "(주)방주", "본사", "회계 정산", "isomi@example.com", "bangju-finance-assistant", "bangju-log"],
      ["최희진", "재무과장", "(주)방주", "본사", "자금 회계", "finance.manager@example.com", "bangju-finance-manager", "bangju-log"],
      ["김성민", "실장", "(주)비욘드컴퍼니", "TBA studio", "시공 상담", "ksm@example.com", "beyond-company-leader", "beyond-log"],
      ["추소영", "공유사업부 매니저", "(주)비욘드컴퍼니", "공유사업부", "공유오피스", "choo@example.com", "beyond-shared-manager", "beyond-log"],
      ["박주홍", "센터장", "비욘드 피트니스", "비욘드 피트니스", "운영총괄", "pjhong0@naver.com", "beyond-fitness-manager", "fitness-log"],
      ["홍현규", "트레이너", "비욘드 피트니스", "비욘드 피트니스", "PT 회원관리", "gusrd1005@gmail.com", "fitness-trainer-1", "fitness-log", false],
      ["문성애", "인포데스크", "비욘드 피트니스", "비욘드 피트니스", "주중 인포", "moonseongae@example.com", "fitness-info-moonseongae", "fitness-log"],
      ["이다빈", "인포데스크", "비욘드 피트니스", "비욘드 피트니스", "토요일 인포", "idabin@example.com", "fitness-weekday-info-idabin", "fitness-log"],
      ["김영채", "인포데스크", "비욘드 피트니스", "비욘드 피트니스", "일요일 인포", "yckim1558@naver.com", "fitness-info-kimyoungchae", "fitness-log", false]
    ];
    const results = cases.map(([name, role, org, workplace, primaryWork, email, expectedId, view, expectedEditable=true], index) => {
      authState.user = { id: "future-user-" + index, email };
      state.profile = { ...defaultProfile, name, nickname: name, role, org, workplace, primaryWork, email, approvalStatus: "approved", accessPreset: "employee", permissions: {} };
      state.selectedDateKey = futureDate1;
      normalizeState();
      state.selectedEmployeeId = expectedId;
      if (view === "fitness-log") {
        state.fitnessWritableEmployeeId = expectedId;
        state.fitnessLogPage = getFitnessLogPages().findIndex((entry) => entry.id === expectedId);
      }
      return { name, expectedId, expectedEditable, mappedId: getProfileMappedEmployeeId(), editable: canEditCurrentWorklog(view) };
    });
    authState.saveTimers?.forEach((timer) => clearTimeout(timer));
    authState.saveTimers = new Map();
    authState.user = { id: "isomi-future-save", email: "isomi@example.com" };
    state.profile = { ...defaultProfile, name: "이소미", nickname: "이소미", role: "재무 대리", org: "(주)방주", workplace: "본사", approvalStatus: "approved", accessPreset: "employee", permissions: {} };
    state.selectedEmployeeId = "bangju-finance-assistant";
    state.selectedDateKey = futureDate1;
    getEmployeeLogForDate("bangju-finance-assistant", futureDate1).tasks[0].text = "미래 업무 저장 검증";
    saveState({ fastSave: true });
    state.selectedDateKey = futureDate2;
    saveState({ fastSave: true });
    const queuedDates = [...authState.saveTimers.keys()].sort();
    authState.saveTimers.forEach((timer) => clearTimeout(timer));
    authState.saveTimers = new Map();
    return JSON.stringify({ results, queuedDates, expectedDates: [futureDate1, futureDate2] });
  })()`));
  const futureMatrix = JSON.parse(employeeFutureMatrix);
  const brokenFutureEmployees = futureMatrix.results.filter((item) => item.mappedId !== item.expectedId || item.editable !== item.expectedEditable);
  if (brokenFutureEmployees.length) {
    fail("active staff can edit their future worklog and departed slots stay locked", JSON.stringify(brokenFutureEmployees));
  }
  if (futureMatrix.queuedDates.join(",") !== futureMatrix.expectedDates.join(",")) {
    fail("rapid date navigation must not cancel a pending future-date remote save", employeeFutureMatrix);
  }
  if (errors.length) fail("priority carryover/date-rule page errors", errors.join(" | "));
  await page.close();
}

async function checkScheduleBoundaryAndPriorityWarning(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await seedApprovedBangjuEmployee(page);
  const schedule = await page.evaluate(() => window.eval(`(() => {
    state.profile = {
      ...state.profile,
      name: "최희진",
      nickname: "최희진",
      role: "재무과장",
      workHours: "08:30-17:30"
    };
    state.selectedDateKey = todayKey;
    state.selectedEmployeeId = "bangju-finance-manager";
    const employee = findEmployeeRecordById("bangju-finance-manager");
    const log = createEmployeeLog(employee, state.profile, todayKey);
    log.employeeId = "bangju-finance-manager";
    log.workHoursOverride = "08:30-17:30";
    log.scheduleUnit = "60";
    normalizeEmployeeLogRows(log, todayKey);
    state.employeeLogs[todayKey] = { "bangju-finance-manager": log };
    switchView("bangju-log");
    renderEntries();
    return JSON.stringify(log.schedule.map((entry) => entry.time));
  })()`));
  const times = JSON.parse(schedule);
  if (times[0] !== "08:00" || times.at(-1) !== "18:00" || times.length !== 11) {
    fail("08:30-17:30 work hours should create hourly rows from 08:00 through 18:00", schedule);
  }
  const taskInput = page.locator("#worklogTaskBoard .task-text-input").first();
  await taskInput.fill("중요도 누락 경고 검증");
  await taskInput.blur();
  await page.waitForTimeout(120);
  const missing = await page.evaluate(() => ({
    row: document.querySelector("#worklogTaskBoard .worklog-task-row")?.classList.contains("is-priority-missing"),
    invalid: document.querySelector("#worklogTaskBoard .priority-select")?.getAttribute("aria-invalid"),
    inline: document.querySelector("#worklogTaskBoard .task-priority-warning")?.hidden === false,
    summary: document.querySelector("#worklogTaskBoard [data-priority-warning-summary]")?.textContent || "",
    toast: document.getElementById("appToast")?.textContent || "",
  }));
  if (!missing.row || missing.invalid !== "true" || !missing.inline
    || !missing.summary.includes("최희진") || !missing.summary.includes("A·B·C") || !missing.toast.includes("중요도")) {
    fail("text-only priority work should show a personalized persistent warning", JSON.stringify(missing));
  }
  await page.selectOption("#worklogTaskBoard .priority-select", "A");
  await page.waitForTimeout(120);
  const resolved = await page.evaluate(() => ({
    row: document.querySelector("#worklogTaskBoard .worklog-task-row")?.classList.contains("is-priority-missing"),
    invalid: document.querySelector("#worklogTaskBoard .priority-select")?.getAttribute("aria-invalid"),
    summaryHidden: document.querySelector("#worklogTaskBoard [data-priority-warning-summary]")?.hidden,
  }));
  if (resolved.row || resolved.invalid !== "false" || !resolved.summaryHidden) {
    fail("selecting A/B/C should clear the priority warning", JSON.stringify(resolved));
  }
  if (errors.length) fail("schedule boundary and priority warning page errors", errors.join(" | "));
  await page.close();
}

async function checkStaffDirectoryListAndDetail(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "owner-user", email: "j3010@ymail.com" };
      authState.approvalRows = [
        {
          id: "kimkyunghee-profile",
          email: "onse2@naver.com",
          name: "김경희",
          org: "(주)방주",
          role: "직원",
          workplace: "재무",
          primary_work: "재무",
          secondary_work: "자금·회계·지출 관리",
          work_hours: "08:30-17:30",
          employment_type: "직원",
          approval_status: "approved",
          updated_at: "2026-07-27T09:00:00.000Z"
        },
        {
          id: "isomi-profile",
          email: "isomi@example.com",
          name: "이소미",
          org: "(주)방주",
          role: "재무 대리",
          workplace: "본사",
          primary_work: "지출 정산 문서",
          work_hours: "08:00-18:00",
          employment_type: "직원",
          approval_status: "approved",
          updated_at: "2026-07-27T09:00:00.000Z"
        },
        {
          id: "beyond-kim-profile",
          email: "ksm@example.com",
          name: "김성민",
          org: "(주)비욘드컴퍼니",
          role: "실장",
          workplace: "TBA studio",
          primary_work: "TBA studio 운영 인월바스 시공",
          work_hours: "08:00-18:00",
          employment_type: "직원",
          approval_status: "approved",
          updated_at: "2026-07-27T09:00:00.000Z"
        },
        {
          id: "beyond-choo-profile",
          email: "choo@example.com",
          name: "추소영",
          org: "(주)비욘드컴퍼니",
          role: "공유사업부 매니저",
          workplace: "공유사업부",
          primary_work: "공유오피스 공유창고 운영관리",
          work_hours: "09:00-18:00",
          employment_type: "직원",
          approval_status: "approved",
          updated_at: "2026-07-27T09:00:00.000Z"
        }
      ];
      authState.approvalRowsLoaded = true;
      state.profile = {
        ...state.profile,
        email: "j3010@ymail.com",
        name: "정찬훈",
        nickname: "베니",
        role: "대표",
        org: "(주)방주",
        approvalStatus: "approved"
      };
      switchView("staff");
      renderStaffMaster();
    `);
  });
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".staff-master-table tbody tr")].map((row) => row.textContent.replace(/\s+/g, " ").trim());
    return {
      activeView: document.body.dataset.activeView,
      rows,
      isomiCount: rows.filter((text) => text.includes("이소미")).length,
      hasKimKyunghee: rows.some((text) => text.includes("김경희") && text.includes("onse2@naver.com") && text.includes("재무")),
      hasKim: rows.some((text) => text.includes("김성민") && text.includes("(주)비욘드컴퍼니")),
      hasChoo: rows.some((text) => text.includes("추소영") && text.includes("(주)비욘드컴퍼니")),
      hasGenericBeyondLeader: rows.some((text) => text.includes("비욘드 실장") && !text.includes("김성민")),
      hasGenericSharedManager: rows.some((text) => text.includes("공유사업부 매니저") && !text.includes("추소영")),
      firstPanelTitle: document.querySelector(".staff-master-panel h3")?.textContent.trim() || "",
    };
  });
  if (metrics.activeView !== "staff") fail("staff directory active view mismatch", metrics.activeView);
  if (metrics.firstPanelTitle !== "전체 직원 명부") fail("staff directory should show master list first", metrics.firstPanelTitle);
  if (metrics.isomiCount !== 1) fail("staff directory should not duplicate Isomi", JSON.stringify(metrics.rows));
  if (!metrics.hasKimKyunghee) fail("staff directory should include approved Kim Kyoung-hee finance profile", JSON.stringify(metrics.rows));
  if (!metrics.hasKim || !metrics.hasChoo) fail("staff directory should include approved Beyond Company employees", JSON.stringify(metrics.rows));
  if (metrics.hasGenericBeyondLeader || metrics.hasGenericSharedManager) fail("staff directory should replace generic Beyond slots with approved people", JSON.stringify(metrics.rows));

  await page.click(".staff-master-table tbody tr[data-staff-detail-id]");
  await page.waitForTimeout(150);
  const detail = await page.evaluate(() => ({
    visible: Boolean(document.querySelector("#staffDetailOverlay .staff-detail-card")),
    text: document.querySelector("#staffDetailOverlay")?.textContent || "",
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  if (!detail.visible || !detail.text.includes("직원") || detail.overflow > 2) {
    fail("staff detail modal should open without horizontal overflow", JSON.stringify(detail));
  }
  await page.evaluate(() => window.closeStaffDetail?.());
  await page.click('tr[data-staff-detail-id="bangju-finance-manager"] button[data-staff-detail-id="bangju-finance-manager"]');
  await page.waitForTimeout(120);
  await page.fill('[data-staff-edit-field="name"]', "재무총괄");
  await page.fill('[data-staff-edit-field="role"]', "재무총괄");
  await page.click('[data-staff-profile-save="bangju-finance-manager"]');
  await page.waitForTimeout(180);
  const editMetrics = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".staff-master-table tbody tr")].map((row) => row.textContent.replace(/\s+/g, " ").trim());
    const override = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").employeeDirectoryOverrides || {};
    return {
      hasEditedName: rows.some((text) => text.includes("재무총괄")),
      statusText: document.querySelector("#staffDetailSaveStatus")?.textContent || "",
      overrideName: override["bangju-finance-manager"]?.name || "",
    };
  });
  if (!editMetrics.hasEditedName || editMetrics.overrideName !== "재무총괄") {
    fail("staff detail editor should save manager edits", JSON.stringify(editMetrics));
  }
  const fallbackMetrics = await page.evaluate(() => window.eval(`(async () => {
    const calls = [];
    const fakeClient = {
      from(table) {
        return {
          update(payload) {
            calls.push({ table, payload: { ...payload } });
            return {
              eq() { return this; },
              select() { return this; },
              maybeSingle() {
                if (Object.prototype.hasOwnProperty.call(payload, "pending_profile_changes")) {
                  return Promise.resolve({
                    error: {
                      message: "Could not find the 'pending_profile_changes' column of 'profiles' in the schema cache",
                    },
                  });
                }
                if (Object.prototype.hasOwnProperty.call(payload, "assigned_mission")) {
                  return Promise.resolve({
                    error: {
                      message: "Could not find the 'assigned_mission' column of 'profiles' in the schema cache",
                    },
                  });
                }
                return Promise.resolve({ data: { id: "profile-1" }, error: null });
              }
            };
          }
        };
      }
    };
    const result = await updateProfileRowWithSchemaFallback("profile-1", {
      name: "박주홍",
      pending_profile_changes: {},
      profile_change_requested_at: null,
      assigned_mission: "센터 운영 총괄",
      approved_at: "2026-07-30T00:00:00.000Z"
    }, fakeClient);
    return JSON.stringify({
      error: result.error?.message || "",
      removedColumns: result.removedColumns,
      callCount: calls.length,
      finalPayload: calls.at(-1)?.payload || {},
    });
  })()`));
  const parsedFallback = JSON.parse(fallbackMetrics);
  if (parsedFallback.error || parsedFallback.callCount !== 3) {
    fail("profile schema fallback should retry missing profile columns", fallbackMetrics);
  }
  if (
    !parsedFallback.removedColumns.includes("pending_profile_changes")
    || !parsedFallback.removedColumns.includes("assigned_mission")
    || Object.prototype.hasOwnProperty.call(parsedFallback.finalPayload, "pending_profile_changes")
    || Object.prototype.hasOwnProperty.call(parsedFallback.finalPayload, "assigned_mission")
    || parsedFallback.finalPayload.name !== "박주홍"
  ) {
    fail("profile schema fallback should preserve safe fields only", fallbackMetrics);
  }
  if (errors.length) fail("staff directory page errors", errors.join(" | "));
  await page.close();
}

async function checkCalendarAnnotations(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.evaluate(() => {
    window.switchView?.("bangju-log");
    window.setSelectedDateKey?.("2026-07-23");
  });
  await page.waitForTimeout(250);
  await page.click("#selectedDateButton");
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const gridText = document.querySelector("#calendarDayGrid")?.textContent || "";
    const holidayCount = document.querySelectorAll("#calendarDayGrid button.is-holiday").length;
    const lunarCount = document.querySelectorAll("#calendarDayGrid button.has-lunar-anchor").length;
    const selectedAria = document.querySelector("#calendarDayGrid button.is-selected")?.getAttribute("aria-label") || "";
    return {
      visible: !document.querySelector("#worklogCalendarPopover")?.hidden,
      gridText,
      holidayCount,
      lunarCount,
      selectedAria,
    };
  });
  if (!metrics.visible) fail("calendar popover did not open");
  if (!metrics.gridText.includes("제헌절")) fail("calendar should show Korean national days", metrics.gridText);
  if (!metrics.gridText.includes("음 6.10")) fail("calendar should show lunar anchor labels", metrics.gridText);
  if (metrics.holidayCount < 1) fail("calendar holiday classes missing", String(metrics.holidayCount));
  if (metrics.lunarCount < 3) fail("calendar lunar anchor classes missing", String(metrics.lunarCount));
  if (!metrics.selectedAria.includes("음 6.10")) fail("calendar aria label should include lunar info", metrics.selectedAria);
  if (errors.length) fail("calendar page errors", errors.join(" | "));
  await page.close();
}

async function checkPostponeCalendarResponsiveBounds(browser) {
  const viewports = [
    { label: "iPhone", width: 390, height: 844, phone: true },
    { label: "iPad", width: 1024, height: 768 },
    { label: "desktop", width: 1440, height: 900 },
  ];
  for (const viewport of viewports) {
    const { page, errors } = await openPage(browser, viewport);
    await seedApprovedBangjuEmployee(page);
    const sourceDateKey = "2026-08-06";
    const targetDateKey = "2026-08-09";
    const raw = await page.evaluate(({ sourceDateKey, targetDateKey, phone }) => window.eval(`(() => {
      const employee = findEmployeeRecordById("bangju-finance-manager");
      const log = createEmployeeLog(employee, state.profile, ${JSON.stringify(sourceDateKey)});
      const task = {
        id: "postpone-calendar-bounds",
        priority: "C",
        text: "반응형 연기 달력 검증",
        status: "연기",
        done: false,
        postponeDate: ""
      };
      log.tasks = [task];
      state.employeeLogs = {
        ...state.employeeLogs,
        [${JSON.stringify(sourceDateKey)}]: { "bangju-finance-manager": log }
      };
      state.selectedEmployeeId = "bangju-finance-manager";
      state.selectedDateKey = ${JSON.stringify(sourceDateKey)};
      if (${phone ? "true" : "false"}) {
        document.body.dataset.layoutMode = "phone";
        document.body.classList.add("physical-phone-device");
      }
      openPostponeCalendar(task, { log, sourceDateKey: ${JSON.stringify(sourceDateKey)} });
      const popover = document.getElementById("worklogCalendarPopover");
      const rect = popover.getBoundingClientRect();
      const sourceButton = [...document.querySelectorAll("#calendarDayGrid button")]
        .find((button) => button.getAttribute("aria-label")?.startsWith(formatKoreanDate(${JSON.stringify(sourceDateKey)})));
      const before = {
        visible: !popover.hidden,
        inViewport: rect.left >= -1 && rect.top >= -1 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1,
        sourceDisabled: Boolean(sourceButton?.disabled),
        title: document.getElementById("calendarSelectedLabel")?.textContent || "",
      };
      authState.applyingRemote = true;
      selectCalendarDate(${JSON.stringify(targetDateKey)});
      authState.applyingRemote = false;
      const targetTasks = getEmployeeLogForDate("bangju-finance-manager", ${JSON.stringify(targetDateKey)}).tasks
        .filter((candidate) => candidate.postponedFrom === task.postponeId);
      return JSON.stringify({
        before,
        targetCount: targetTasks.length,
        target: targetTasks[0] || {},
      });
    })()`), { sourceDateKey, targetDateKey, phone: Boolean(viewport.phone) });
    await page.waitForTimeout(220);
    const after = await page.evaluate(() => ({
      hidden: document.getElementById("worklogCalendarPopover")?.hidden ?? false,
      sourceStatus: state.employeeLogs?.["2026-08-06"]?.["bangju-finance-manager"]?.tasks?.[0]?.status || "",
    }));
    const metrics = JSON.parse(raw);
    if (!metrics.before.visible || !metrics.before.inViewport || !metrics.before.sourceDisabled || !metrics.before.title.includes("연기일")) {
      fail("postpone calendar should stay visible and within the viewport", `${viewport.label}: ${raw}`);
    }
    if (metrics.targetCount !== 1 || metrics.target.priority !== "C" || metrics.target.done || metrics.target.status !== "미완료" || after.sourceStatus !== "연기" || !after.hidden) {
      fail("postpone calendar should create one unfinished target task and close", `${viewport.label}: ${JSON.stringify({ metrics, after })}`);
    }
    if (errors.length) fail("postpone calendar page errors", `${viewport.label}: ${errors.join(" | ")}`);
    await page.close();
  }
}

async function checkExecutiveManagementPage(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-22",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "정찬훈",
        nickname: "베니",
        approvalStatus: "approved",
      },
      employeeLogs: {},
    }));
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.switchView?.("executive");
  });
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => {
    const header = document.querySelector(".worklog-header");
    const hero = document.querySelector(".executive-hero");
    const title = document.querySelector(".executive-hero h2");
    const dateButton = document.querySelector("#executiveDateButton");
    const menuButton = document.querySelector("#executiveMenuButton");
    const menuRect = menuButton?.getBoundingClientRect();
    const firstClosed = document.querySelector('[data-executive-section="score"]');
    return {
      activeView: document.body.dataset.activeView,
      headerHeight: header?.getBoundingClientRect().height || 0,
      heroSticky: hero ? getComputedStyle(hero).position : "",
      titleText: title?.textContent?.trim() || "",
      titleColor: title ? getComputedStyle(title).color : "",
      todayText: dateButton?.textContent?.trim() || "",
      todayFits: dateButton ? dateButton.scrollWidth <= dateButton.clientWidth + 2 : false,
      dateClientWidth: dateButton?.clientWidth || 0,
      dateScrollWidth: dateButton?.scrollWidth || 0,
      dateGridColumns: dateButton?.parentElement ? getComputedStyle(dateButton.parentElement).gridTemplateColumns : "",
      kpiButtonCount: document.querySelectorAll("#executiveKpiGrid button[data-executive-jump]").length,
      menuVisible: Boolean(menuButton?.offsetWidth),
      menuLabel: menuButton?.textContent?.trim() || "",
      menuWidth: menuRect?.width || 0,
      menuHeight: menuRect?.height || 0,
      menuInViewport: Boolean(menuRect && menuRect.left >= 0 && menuRect.right <= window.innerWidth && menuRect.top >= 0),
      closedContentHidden: firstClosed ? getComputedStyle(firstClosed.querySelector(".executive-site-priorities")).display === "none" : false,
    };
  });
  if (metrics.activeView !== "executive") fail("executive active view mismatch", metrics.activeView);
  if (metrics.headerHeight > 1) fail("executive duplicate top header should be visually removed", `${metrics.headerHeight}px`);
  if (metrics.heroSticky !== "sticky") fail("executive hero should be sticky", metrics.heroSticky);
  if (metrics.titleText !== "전문경영 실행실") fail("executive title mismatch", metrics.titleText);
  if (metrics.titleColor !== "rgb(255, 247, 207)") fail("executive title color should stand out", metrics.titleColor);
  if (!/^\d{4}\.\d{2}\.\d{2}\([日月火水木金土]\)$/.test(metrics.todayText)) fail("executive date button should show compact date", metrics.todayText);
  if (!metrics.todayFits) fail("executive date button is clipped", JSON.stringify(metrics));
  if (metrics.kpiButtonCount !== 6) fail("executive KPI buttons should be six navigators", String(metrics.kpiButtonCount));
  if (!metrics.menuVisible) fail("executive menu button should be docked inside the active section");
  if (!metrics.menuInViewport) fail("executive menu button should stay in viewport", JSON.stringify(metrics));
  if (metrics.menuLabel !== "메뉴") fail("executive menu label should be consistent", metrics.menuLabel);
  if (metrics.menuWidth < 44 || metrics.menuWidth > 64 || metrics.menuHeight < 44 || metrics.menuHeight > 64) {
    fail("executive menu size should match section chrome", `${metrics.menuWidth}x${metrics.menuHeight}`);
  }
  if (!metrics.closedContentHidden) fail("executive detail sections should start summarized");
  await page.click("#executiveMenuButton");
  await page.waitForTimeout(120);
  const menuState = await page.evaluate(() => {
    const popover = document.querySelector("#mainMenuPopover");
    const firstButton = popover?.querySelector("button:not([hidden])");
    const rect = popover?.getBoundingClientRect();
    return {
      hidden: popover?.hidden ?? true,
      aria: document.querySelector("#settingsGearButton")?.getAttribute("aria-expanded"),
      hasVisibleItem: Boolean(firstButton?.offsetWidth),
      inViewport: rect ? rect.width > 0 && rect.height > 0 && rect.right <= window.innerWidth && rect.left >= 0 : false,
    };
  });
  if (menuState.hidden || menuState.aria !== "true" || !menuState.hasVisibleItem || !menuState.inViewport) {
    fail("executive menu button should open the main menu", JSON.stringify(menuState));
  }
  await page.keyboard.press("Escape");
  await page.click('[data-executive-jump="score"]');
  await page.waitForTimeout(150);
  const opened = await page.evaluate(() => document.querySelector('[data-executive-section="score"]')?.classList.contains("is-open"));
  if (!opened) fail("executive KPI button did not open target section");

  // 아이패드에서는 대표 본인 사업장(또는 주소가 설정된 첫 사업장) 기준의
  // 날씨를 쓰고, 마지막으로 열람한 직원의 소속에 따라 날짜 줄이 흔들리면 안 된다.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => {
    document.body.classList.remove("physical-phone-device");
    document.body.dataset.layoutMode = "wide";
    state.profile = {
      ...state.profile,
      org: "(주)방주",
      workplace: "본사",
      role: "대표",
    };
    state.selectedEmployeeId = "bangju-finance-manager";
    state.siteWeatherAddresses = {
      ...(state.siteWeatherAddresses || {}),
      "비욘드 피트니스": "울산광역시 남구 대공원로 99번길 20-1",
    };
    const siteKey = "비욘드 피트니스";
    state.weatherCache = {
      ...(state.weatherCache || {}),
      [getWeatherCacheKey(siteKey, todayKey)]: {
        siteKey,
        address: state.siteWeatherAddresses[siteKey],
        dateKey: todayKey,
        fetchedAt: new Date().toISOString(),
        temperatureMin: 24,
        temperatureMax: 31,
        weatherCode: 0,
        condition: "맑음",
      },
    };
    normalizeState();
    renderResponsiveMode();
    switchView("executive", { skipRemoteRefresh: true });
    renderAll();
  });
  await page.waitForTimeout(120);
  const tabletChrome = await page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const date = rect("#executiveDateButton");
    const weather = rect("#executiveTodayButton");
    const command = rect(".executive-hero-actions .global-command-button");
    const menu = rect("#executiveMenuButton");
    const headerItems = [date, weather, command, menu].filter(Boolean);
    const hasOverlap = headerItems.some((item, index) => headerItems.slice(index + 1).some((next) => item.right > next.left + 1));
    const weatherButton = document.querySelector("#executiveTodayButton");
    return {
      title: document.querySelector(".executive-hero h2")?.textContent?.trim() || "",
      weatherText: weatherButton?.textContent?.replace(/\s+/g, " ").trim() || "",
      weatherStatus: weatherButton?.dataset.weatherStatus || "",
      weatherWidth: weather?.width || 0,
      weatherHeight: weather?.height || 0,
      menuWidth: menu?.width || 0,
      menuHeight: menu?.height || 0,
      hasOverlap,
      headerItemRects: headerItems.map((item) => ({
        left: Math.round(item.left),
        right: Math.round(item.right),
        top: Math.round(item.top),
        bottom: Math.round(item.bottom),
      })),
      inViewport: headerItems.every((item) => item.left >= 0 && item.right <= window.innerWidth && item.top >= 0 && item.bottom <= window.innerHeight),
      fits: document.documentElement.scrollWidth <= window.innerWidth + 2,
    };
  });
  if (tabletChrome.title !== "전문경영 실행실") fail("tablet executive title mismatch", tabletChrome.title);
  if (tabletChrome.weatherStatus !== "ready" || !tabletChrome.weatherText.includes("24°/31°")) {
    fail("tablet executive weather should use the representative weather site", JSON.stringify(tabletChrome));
  }
  if (tabletChrome.weatherWidth < 148 || tabletChrome.weatherHeight < 56 || tabletChrome.menuWidth < 44 || tabletChrome.menuHeight < 44
    || tabletChrome.hasOverlap || !tabletChrome.inViewport || !tabletChrome.fits) {
    fail("tablet executive header controls should be spaced, tappable, and fit", JSON.stringify(tabletChrome));
  }
  if (errors.length) fail("executive page errors", errors.join(" | "));
  await page.close();
}

async function checkAiMissionArchitect(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-22",
      selectedEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "정찬훈",
        nickname: "베니",
        approvalStatus: "approved",
      },
      employeeLogs: {},
    }));
  });
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.switchView?.("ai"));
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => ({
    activeView: document.body.dataset.activeView,
    missionTitle: document.querySelector(".ai-mission-command-card strong")?.textContent?.trim() || "",
    applyButtons: document.querySelectorAll("#view-ai [data-ai-mission-apply]").length,
  }));
  if (metrics.activeView !== "ai") fail("AI coaching view did not open", metrics.activeView);
  if (metrics.missionTitle !== "업무·프로젝트 제안") fail("AI mission architect title missing", metrics.missionTitle);
  if (metrics.applyButtons) fail("representative must not receive buttons that write into an employee worklog");
  const applied = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    const logs = stored.employeeLogs?.[stored.selectedDateKey] || {};
    return Object.values(logs).some((log) => (log.tasks || []).some((task) => String(task.text || "").includes("[AI미션]")));
  });
  if (applied) fail("representative AI coaching must not write into an employee worklog");
  if (errors.length) fail("AI mission page errors", errors.join(" | "));
  await page.close();
}

async function checkPremiumOperatingSystem(browser) {
  for (const viewport of [
    { label: "phone", width: 390, height: 844 },
    { label: "desktop", width: 1280, height: 900 },
  ]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
        selectedDateKey: "2026-07-22",
        selectedEmployeeId: "beyond-fitness-manager",
        profile: {
          email: "j3010@ymail.com",
          role: "대표",
          name: "정찬훈",
          nickname: "베니",
          approvalStatus: "approved",
        },
        employeeLogs: {
          "2026-07-22": {
            "beyond-fitness-manager": {
              tasks: [
                { id: "t1", priority: "A", text: "재등록 후보 3명 연락", status: "완료", done: true },
                { id: "t2", priority: "B", text: "샤워실 청결 점검", status: "미완료", done: false },
              ],
              schedule: [
                { time: "08:00", text: "(P/T) 김영수", items: [{ type: "P/T", text: "김영수" }] },
                { time: "10:00", text: "(상담) 재등록 상담", items: [{ type: "상담", text: "재등록 상담" }] },
              ],
              clockIn: "06:00",
              clockOut: "",
              fitnessOps: { ptRegular: 1, consultation: 1, customerRenewal: 1 },
              report: "재등록 후보 확인 및 센터 청결 점검 진행",
            },
          },
        },
      }));
    });
    await page.goto(target, { waitUntil: "domcontentloaded" });
    await page.evaluate((label) => {
      document.body.classList.toggle("physical-phone-device", label === "phone");
      document.body.dataset.layoutMode = label === "phone" ? "phone" : "classic";
      document.body.dataset.viewMode = label === "phone" ? "ceo" : "classic";
      window.switchView?.("premium");
    }, viewport.label);
    await page.waitForTimeout(350);
    const metrics = await page.evaluate(() => {
      const hero = document.querySelector(".premium-operating-hero");
      const firstAgent = document.querySelector(".premium-agent-grid button");
      return {
        activeView: document.body.dataset.activeView,
        title: document.querySelector(".premium-operating-hero h2")?.textContent?.trim() || "",
        score: Number(document.querySelector("#premiumReadinessScore")?.textContent?.trim() || 0),
        proofCount: document.querySelectorAll(".premium-proof-grid article").length,
        agentCount: document.querySelectorAll(".premium-agent-grid button").length,
        roadmapCount: document.querySelectorAll(".premium-roadmap-card article").length,
        heroWidth: hero?.getBoundingClientRect().width || 0,
        firstAgentVisible: Boolean(firstAgent?.offsetWidth),
      };
    });
    if (metrics.activeView !== "premium") fail("premium OS did not open", `${viewport.label}: ${metrics.activeView}`);
    if (metrics.title !== "AI 운영진단") fail("premium OS title missing", `${viewport.label}: ${metrics.title}`);
    if (metrics.score <= 0 || metrics.score > 100) fail("premium readiness score invalid", `${viewport.label}: ${metrics.score}`);
    if (metrics.proofCount !== 6) fail("premium proof grid should have six cards", `${viewport.label}: ${metrics.proofCount}`);
    if (metrics.agentCount !== 4) fail("premium agent grid should have four lanes", `${viewport.label}: ${metrics.agentCount}`);
    if (metrics.roadmapCount !== 5) fail("premium roadmap should have five steps", `${viewport.label}: ${metrics.roadmapCount}`);
    if (!metrics.firstAgentVisible || metrics.heroWidth <= 0) fail("premium OS is not visually rendered", `${viewport.label}: ${JSON.stringify(metrics)}`);
    await page.click(".premium-agent-grid button");
    await page.waitForTimeout(160);
    const jumpedView = await page.evaluate(() => document.body.dataset.activeView);
    if (!["control", "ai", "worklog", "attendance", "fitness-log", "bangju-log", "beyond-log"].includes(jumpedView)) {
      fail("premium agent lane did not navigate", `${viewport.label}: ${jumpedView}`);
    }
    if (errors.length) fail("premium OS page errors", `${viewport.label}: ${errors.join(" | ")}`);
    await page.close();
  }
}

async function checkSectionAiWorklogActions(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.evaluate(() => {
    window.eval(`
      state.profile = {
        ...state.profile,
        email: "finance@example.com",
        role: "재무과장",
        name: "재무과장",
        nickname: "재무",
        org: "(주)방주",
        approvalStatus: "approved"
      };
      state.selectedDateKey = todayKey;
      state.selectedEmployeeId = "bangju-finance-manager";
      authState.user = { id: "qa-user", email: "finance@example.com" };
      normalizeState();
    `);
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.switchView?.("bangju-log");
  });
  await page.waitForTimeout(250);
  await page.click('.worklog-task-panel [data-mobile-focus-open="tasks"]');
  await page.waitForTimeout(120);
  await page.click('.worklog-task-panel [data-section-ai="tasks"]');
  await page.waitForTimeout(250);
  await page.click('.worklog-task-panel [data-mobile-focus-close]');
  await page.waitForTimeout(120);
  await page.click('.worklog-schedule-panel [data-mobile-focus-open="schedule"]');
  await page.waitForTimeout(120);
  await page.click('.worklog-schedule-panel [data-section-ai="schedule"]');
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const log = window.eval(`state.employeeLogs?.[getActiveDateKey()]?.["bangju-finance-manager"]`);
    return {
      activeView: document.body.dataset.activeView,
      taskTexts: (log?.tasks || []).map((task) => task.text || ""),
      scheduleTexts: (log?.schedule || []).map((entry) => window.getScheduleEntryText ? window.getScheduleEntryText(entry) : entry.text || ""),
      toast: document.querySelector("#appToast")?.textContent?.trim() || "",
    };
  });
  if (metrics.activeView !== "bangju-log") fail("section AI worklog view mismatch", metrics.activeView);
  if (!metrics.taskTexts.some((text) => text.includes("[AI미션]"))) fail("section AI task button did not create an AI mission", metrics.taskTexts.join(" | "));
  if (!metrics.scheduleTexts.some((text) => text.includes("AI") || text.includes("핵심업무") || text.includes("리스크") || text.includes("출결"))) {
    fail("section AI schedule button did not create an execution slot", metrics.scheduleTexts.join(" | "));
  }
  if (errors.length) fail("section AI worklog errors", errors.join(" | "));
  await page.close();
}

async function checkSectionChromeReleasePolish(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-24",
      selectedEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "정찬훈",
        nickname: "베니",
        approvalStatus: "approved",
      },
      employeeLogs: {},
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#worklogOpening").waitFor({state:"detached",timeout:3500});
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
  });

  const views = ["bangju-log", "beyond-log", "fitness-log", "attendance", "report", "settings", "auth", "staff", "ai"];
  for (const view of views) {
    await page.evaluate((targetView) => window.switchView?.(targetView), view);
    // Wait for the menu to finish moving with the section before measuring it.
    await page.waitForFunction(() => {
      const rect = document.querySelector(".worklog-view.is-active .section-menu-dock #settingsGearButton")?.getBoundingClientRect();
      return rect && rect.width && rect.top >= 0 && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
    },null,{timeout:2500});
    const metrics = await page.evaluate(() => {
      const panel = document.querySelector(".worklog-view.is-active");
      const dock = panel?.querySelector(".section-menu-dock");
      const menuButton = dock?.querySelector("#settingsGearButton");
      const dockRect = dock?.getBoundingClientRect();
      const buttonRect = menuButton?.getBoundingClientRect();
      const activeViews = [...document.querySelectorAll(".worklog-view.is-active")].map((node) => node.id);
      return {
        activeView: document.body.dataset.activeView,
        panelId: panel?.id || "",
        activeViews,
        horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
        dockVisible: Boolean(dockRect && dockRect.width > 0 && dockRect.height > 0),
        menuVisible: Boolean(buttonRect && buttonRect.width > 0 && buttonRect.height > 0),
        menuInViewport: Boolean(buttonRect && buttonRect.left >= 0 && buttonRect.right <= window.innerWidth && buttonRect.top >= 0),
        menuLabel: menuButton?.textContent?.trim() || "",
        menuWidth: buttonRect?.width || 0,
        menuHeight: buttonRect?.height || 0,
      };
    });
    if (metrics.activeViews.length !== 1) fail("only one active section should be visible", `${view}: ${metrics.activeViews.join(",")}`);
    if (metrics.horizontalOverflow > 2) fail("section has horizontal overflow", `${view}: ${metrics.horizontalOverflow}px`);
    if (!metrics.dockVisible || !metrics.menuVisible || !metrics.menuInViewport) {
      fail("section menu dock is not release-ready", `${view}: ${JSON.stringify(metrics)}`);
    }
    if (metrics.menuLabel !== "메뉴") fail("section menu label should be consistent", `${view}: ${metrics.menuLabel}`);
    if (metrics.menuWidth < 44 || metrics.menuWidth > 64 || metrics.menuHeight < 44 || metrics.menuHeight > 64) {
      fail("section menu size should be consistent", `${view}: ${metrics.menuWidth}x${metrics.menuHeight}`);
    }
    await page.click(".worklog-view.is-active .section-menu-dock #settingsGearButton");
    await page.waitForTimeout(120);
    const menuState = await page.evaluate(() => {
      const popover = document.querySelector("#mainMenuPopover");
      const rect = popover?.getBoundingClientRect();
      return {
        hidden: popover?.hidden ?? true,
        hasItems: document.querySelectorAll("#mainMenuPopover button:not([hidden])").length,
        position: popover ? getComputedStyle(popover).position : "",
        inViewport: Boolean(rect && rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight),
      };
    });
    if (menuState.hidden || !menuState.hasItems || !menuState.inViewport) {
      fail("section menu popover is clipped or empty", `${view}: ${JSON.stringify(menuState)}`);
    }
    if (menuState.position !== "fixed") {
      fail("phone section menu popover should escape rounded section containers", `${view}: ${menuState.position}`);
    }
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.closeMainMenuPopover?.());
  }
  await page.evaluate(() => window.switchView?.("worklog-overview"));
  await page.waitForTimeout(220);
  const overviewMenuMetrics = await page.evaluate(() => {
    const nav = document.querySelector("#overviewDateSwipeArea");
    const menuButton = nav?.querySelector("#settingsGearButton");
    const buttonRect = menuButton?.getBoundingClientRect();
    return {
      activeView: document.body.dataset.activeView,
      menuVisible: Boolean(buttonRect && buttonRect.width > 0 && buttonRect.height > 0),
      menuInViewport: Boolean(buttonRect && buttonRect.left >= 0 && buttonRect.right <= window.innerWidth && buttonRect.top >= 0),
      menuLabel: menuButton?.textContent?.trim() || "",
    };
  });
  if (overviewMenuMetrics.activeView !== "worklog-overview") fail("overview menu test active view mismatch", JSON.stringify(overviewMenuMetrics));
  if (!overviewMenuMetrics.menuVisible || !overviewMenuMetrics.menuInViewport || overviewMenuMetrics.menuLabel !== "메뉴") {
    fail("overview menu button should be visible in date nav", JSON.stringify(overviewMenuMetrics));
  }
  await page.click("#overviewDateSwipeArea #settingsGearButton");
  await page.waitForTimeout(120);
  const overviewMenuState = await page.evaluate(() => {
    const popover = document.querySelector("#mainMenuPopover");
    const rect = popover?.getBoundingClientRect();
    return {
      hidden: popover?.hidden ?? true,
      parent: popover?.parentElement?.id || popover?.parentElement?.className || "",
      hasItems: document.querySelectorAll("#mainMenuPopover button:not([hidden])").length,
      position: popover ? getComputedStyle(popover).position : "",
      inViewport: Boolean(rect && rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight),
    };
  });
  if (overviewMenuState.hidden || !overviewMenuState.hasItems || !overviewMenuState.inViewport || overviewMenuState.position !== "fixed") {
    fail("overview menu popover should open without clipping", JSON.stringify(overviewMenuState));
  }
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.closeMainMenuPopover?.());
  if (errors.length) fail("section chrome polish errors", errors.join(" | "));
  await page.close();
}

async function checkReportArchiveVault(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-24",
      selectedEmployeeId: "beyond-fitness-manager",
      profile: {
        email: "j3010@ymail.com",
        role: "대표",
        name: "정찬훈",
        nickname: "베니",
        approvalStatus: "approved",
      },
      employeeLogs: {
        "2026-07-24": {
          "beyond-fitness-manager": {
            employeeId: "beyond-fitness-manager",
            org: "(주)방주 / 비욘드 피트니스 지사",
            role: "센터장",
            clockIn: "06:00",
            clockOut: "17:00",
            tasks: [{ priority: "A", text: "센터 운영점검", status: "완료", done: true }],
            schedule: [{ time: "08:00", items: [{ type: "P/T", text: "김영수" }], status: "예정" }],
            scheduleUnit: "60",
            report: "센터 운영 정상",
            memo: "",
            fitnessOps: { ptRegular: "1", ptFree: "", ptOther: "", customerNew: "", customerRenewal: "", dayPass: "", consultation: "1", outbound: "", outsideSales: "", shiftNote: "", specialReport: "락커 점검 필요" },
          },
        },
      },
    }));
    localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    document.body.classList.add("physical-phone-device");
    document.body.dataset.layoutMode = "phone";
    document.body.dataset.viewMode = "ceo";
    window.switchView?.("report");
  });
  await page.waitForTimeout(300);
  await page.click('[data-section-shortcut="daily-report"]');
  await page.waitForTimeout(220);
  await page.fill("#reportArchiveDate", "2026-07-24");
  await page.selectOption("#reportArchiveSite", "fitness");
  await page.selectOption("#reportArchiveType", "fitness");
  await page.waitForTimeout(180);
  const metrics = await page.evaluate(() => {
    const card = document.querySelector(".report-archive-card");
    const preview = document.querySelector("#reportArchivePreview");
    const listItems = [...document.querySelectorAll("#reportArchiveList button")].map((button) => button.textContent.trim());
    const rect = card?.getBoundingClientRect();
    return {
      activeView: document.body.dataset.activeView,
      cardVisible: Boolean(rect && rect.width > 0 && rect.height > 0),
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
      listCount: listItems.length,
      listText: listItems.join(" | "),
      previewText: preview?.textContent || "",
      dateValue: document.querySelector("#reportArchiveDate")?.value || "",
      siteValue: document.querySelector("#reportArchiveSite")?.value || "",
      typeValue: document.querySelector("#reportArchiveType")?.value || "",
    };
  });
  if (metrics.activeView !== "report") fail("report archive active view mismatch", metrics.activeView);
  if (!metrics.cardVisible) fail("report archive card should be visible");
  if (metrics.horizontalOverflow > 2) fail("report archive has horizontal overflow", `${metrics.horizontalOverflow}px`);
  if (metrics.dateValue !== "2026-07-24" || metrics.siteValue !== "fitness" || metrics.typeValue !== "fitness") {
    fail("report archive filters did not settle", JSON.stringify(metrics));
  }
  if (metrics.listCount < 2 || !metrics.listText.includes("피트니스") || !metrics.previewText.includes("비욘드 피트니스")) {
    fail("report archive should expose fitness center and employee reports", JSON.stringify(metrics));
  }
  if (errors.length) fail("report archive errors", errors.join(" | "));
  await page.close();
}

async function checkFitnessCenterReportConfirmation(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  let aiCoachRequest = null;
  await page.route("**/api/fitness-coach", async (route) => {
    aiCoachRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        model: "gpt-5.6-qa",
        generatedAt: "2026-07-24T12:00:00.000Z",
        coaching: {
          praise: "직원 운영기록을 빠짐없이 취합한 점이 좋습니다.",
          feedback: "상담 결과의 후속 담당자를 한 명씩 지정해주세요.",
          nextAction: "내일 첫 근무 전에 만료 예정 회원 후속조치를 확인하세요.",
          manualReminder: "센터장 매뉴얼의 마감 인수인계 기준을 확인해주세요.",
          evidence: ["직원 운영기록", "센터 보고 확정"],
        },
      }),
    });
  });
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "fitness-manager-auth", email: "pjhong0@naver.com" };
      state.profile = {
        ...state.profile,
        authUserId: "fitness-manager-auth",
        email: "pjhong0@naver.com",
        role: "센터장",
        name: "박주홍",
        nickname: "센터장",
        org: "(주)비욘드컴퍼니",
        workplace: "비욘드 피트니스",
        primaryWork: "피트니스 운영총괄",
        approvalStatus: "approved",
        workHours: "06:00-24:00"
      };
      state.selectedDateKey = "2026-07-24";
      state.fitnessWritableEmployeeId = "beyond-fitness-manager";
      state.fitnessLogPage = 0;
      state.fitnessLogPageId = "fitness-center";
      authState.approvalRows = [{
        id: "remote-dabin",
        email: "dabin@example.com",
        name: "이다빈",
        nickname: "다빈",
        org: "(주)비욘드컴퍼니",
        role: "인포데스크",
        workplace: "비욘드 피트니스",
        primary_work: "고객응대, 센터관리",
        employment_type: "직원",
        work_hours: "16:00-20:00",
        approval_status: "approved"
      }];
      authState.approvalRowsLoaded = true;
      const log = getEmployeeLogForDate("beyond-fitness-manager", "2026-07-24");
      log.clockIn = "06:00";
      log.clockOut = "12:00";
      log.fitnessOps = { ...createFitnessOps(), ptRegular: "2", consultation: "1", dayPass: "1", contractOther: "1", outsideSales: "1", customerOther: "1" };
      log.fitnessOpsManual = { ...createFitnessOpsManual(), ptRegular: true, consultation: true, dayPass: true, contractOther: true, outsideSales: true, customerOther: true };
      const priorManagerLog = getEmployeeLogForDate("beyond-fitness-manager", "2026-07-23");
      priorManagerLog.fitnessOps = { ...createFitnessOps(), ptRegular: "3", ptFree: "1" };
      priorManagerLog.fitnessOpsManual = { ...createFitnessOpsManual(), ptRegular: true, ptFree: true };
      state.dagymDaily = {
        ...(state.dagymDaily || {}),
        "2026-07-23": { ...createDagymDailyRecord("2026-07-23"), status: "closed", domains: { sales: { period: "daily" } }, visits: "110", newMembers: "4", renewals: "8", expiring: "9", ptBookings: "8", noShows: "1", sales: "1500000", closedAt: "2026-07-23T14:00:00.000Z" },
        "2026-07-24": { ...createDagymDailyRecord("2026-07-24"), status: "closed", domains: { sales: { period: "daily" } }, visits: "95", newMembers: "2", renewals: "3", expiring: "12", ptBookings: "9", noShows: "3", sales: "900000", closedAt: "2026-07-24T14:00:00.000Z" }
      };
      state.fitnessDailyGuidance = {
        ...(state.fitnessDailyGuidance || {}),
        "2026-07-24": [{
          id: "qa-manager-mission",
          dateKey: "2026-07-24",
          sourceDateKey: "2026-07-23",
          dueTime: "11:00",
          title: "만료회원 후속 2건",
          detail: "전일 만료회원 후속 결과를 확인합니다.",
          resultPrompt: "상담 결과와 다음 연락일 기록",
          targetEmployeeId: "beyond-fitness-manager",
          targetName: "박주홍",
          targetRole: "센터장",
          status: "completed",
          resultNote: "재등록 1건 · 재연락 1건",
          completedAt: "2026-07-24T08:10:00.000Z",
          updatedAt: "2026-07-24T08:10:00.000Z"
        }]
      };
      state.siteWeatherAddresses = { ...(state.siteWeatherAddresses || {}), "비욘드 피트니스": "울산광역시 남구" };
      state.weatherCache = {
        ...(state.weatherCache || {}),
        [getWeatherCacheKey("비욘드 피트니스", "2026-07-24")]: {
          siteKey: "비욘드 피트니스",
          address: "울산광역시 남구",
          location: "울산 남구",
          dateKey: "2026-07-24",
          condition: "맑음",
          weatherCode: 0,
          temperatureMin: 24,
          temperatureMax: 31,
          fetchedAt: new Date().toISOString()
        }
      };
      weatherRemoteDates.add(authState.user.id + "::2026-07-24");
      const dabinLog = getEmployeeLogForDate("fitness-weekday-info", "2026-07-24");
      dabinLog.clockIn = "16:00";
      dabinLog.clockOut = "20:00";
      dabinLog.fitnessOps = { ...createFitnessOps(), ptRegular: "1", ptFree: "1", consultation: "2", inbound: "1" };
      dabinLog.fitnessOps.specialReport = "마감 정리 완료";
      const kimLog = createEmployeeLog({
        id: "profile-user",
        name: "김영채",
        email: "yckim1558@naver.com",
        org: "(주)비욘드컴퍼니",
        workplace: "비욘드 피트니스",
        role: "인포데스크"
      }, {}, "2026-07-24");
      kimLog.tasks[0].text = "일요일 센터 청결 점검";
      kimLog.tasks[1].text = "회원 문의 회신";
      kimLog.tasks[2].text = "비품 재고 확인";
      kimLog.tasks[3].text = "마감 인수인계 작성";
      kimLog.tasks[4].text = "블로그 게시물 점검";
      kimLog.schedule[0].text = "출근보고, 종이컵 채우기, 여자탈의실 청소";
      kimLog.schedule[1].text = "세탁완료물 정리, 블로그 작성 및 업데이트";
      kimLog.schedule[2].text = "회원 문의 응대 기록";
      kimLog.schedule[3].text = "비품 창고 정리";
      kimLog.report = "금일 센터 운영 업무보고 원문";
      kimLog.record = "현장 실행기록 원문";
      kimLog.memo = "다음 근무자 인수인계 원문";
      kimLog.fitnessOps.specialReport = "피트니스 특이사항 원문";
      const moonLog = getEmployeeLogForDate("fitness-info-moonseongae", "2026-07-24");
      moonLog.tasks[0].text = "문성애 고객응대 우선업무";
      moonLog.schedule[0].items[0].text = "문성애 센터 오픈 점검";
      syncScheduleEntryText(moonLog.schedule[0]);
      moonLog.report = "문성애 업무보고 원문";
      moonLog.record = "문성애 실행기록 원문";
      moonLog.memo = "문성애 인수인계 원문";
      moonLog.fitnessOps.specialReport = "문성애 특이사항 원문";
      mergeVisibleStaffWorklogStates([{
        user_id: "kimyoungchae-auth",
        state: {
          profile: {
            name: "김영채",
            email: "yckim1558@naver.com",
            org: "(주)비욘드컴퍼니",
            workplace: "비욘드 피트니스",
            role: "인포데스크",
            approvalStatus: "approved"
          },
          selectedEmployeeId: "profile-user",
          employeeLogs: { "2026-07-24": { "profile-user": kimLog } }
        }
      }], "2026-07-24");
      saveState({ fastSave: true });
      document.body.classList.add("physical-phone-device");
      document.body.dataset.layoutMode = "phone";
      document.body.dataset.viewMode = "ceo";
      switchView("fitness-log");
    `);
  });
  await page.waitForTimeout(350);
  const before = await page.evaluate(() => ({
    activeView: document.body.dataset.activeView,
    pageTitle: document.querySelector("#fitnessLogPageTitle")?.textContent?.trim() || "",
    disabled: document.querySelector("[data-fitness-center-report-confirm]")?.disabled ?? true,
    text: document.querySelector("#fitnessCenterConfirmPanel")?.textContent?.trim() || "",
    centerRows: [...document.querySelectorAll("#fitnessCenterDailyBody tr")].map((row) => row.textContent.replace(/\s+/g, " ").trim()),
    pageTitles: getFitnessLogPages().map((page) => page.title),
    kimLog: (() => {
      if (getFitnessCenterEmployees().some(item => ["김영채", "신세민"].includes(item.name))) throw new Error("Former staff in active roster");
      const employee = employees.find(item => item.id === "fitness-info-kimyoungchae");
      const log = getFitnessEmployeeLogForDate(employee, "2026-07-24");
      const model = buildFitnessReportModel({ employee, dateKey: "2026-07-24", isCenter: false });
      const html = renderFitnessReportTemplate(model);
      return {
        task: log?.tasks?.[0]?.text || "",
        schedule: (log?.schedule || []).map((entry) => entry.text || "").filter(Boolean),
        reportTaskCount: model.topTasks.filter(Boolean).length,
        reportSchedule: getFitnessReportScheduleRows(model.schedule).map((entry) => entry.text).filter(Boolean),
        reportIssues: model.issueRows.filter(Boolean),
        reportExportHeight: getFitnessReportExportHeight(model),
        reportHtml: html,
      };
    })(),
    moonLog: (() => {
      const employee = getFitnessCenterEmployees().find((item) => item.name === "문성애");
      const model = buildFitnessReportModel({ employee, dateKey: "2026-07-24", isCenter: false });
      return {
        candidateIds: getFitnessEmployeeLogCandidateIds(employee),
        reportHtml: renderFitnessReportTemplate(model),
      };
    })(),
    managerClassStats: (() => {
      const employee = getFitnessCenterEmployees().find((item) => item.id === "beyond-fitness-manager");
      const model = buildFitnessReportModel({ employee, dateKey: "2026-07-24", isCenter: false });
      const doc = new DOMParser().parseFromString(renderFitnessReportTemplate(model), "text/html");
      const table = doc.querySelector(".fitness-paper-kpi table");
      return {
        stats: model.classStats,
        labels: model.kpis.map(([label]) => label),
        values: model.kpis.map(([, value]) => value),
        html: doc.body.innerHTML,
        headers: [...table.tHead.rows[0].cells].map(cell=>cell.textContent),
        rendered: [...table.tBodies[0].rows].map(row=>[...row.cells].map(cell=>cell.textContent)),
      };
    })(),
  }));
  if (before.activeView !== "fitness-log" || !before.pageTitle.includes("센터")) {
    fail("fitness center report confirmation should start on center page", JSON.stringify(before));
  }
  if (before.disabled) fail("fitness center manager should be able to confirm the center report", JSON.stringify(before));
  ["재무과장", "재무 대리", "공유사업부 매니저", "김성민", "피트니스 예비", "토요 인포", "일요 인포"].forEach((label) => {
    if (before.centerRows.some((row) => row.includes(label))) {
      fail("fitness center roster should only show assigned fitness staff", `${label} leaked into ${JSON.stringify(before.centerRows)}`);
    }
  });
  ["박주홍", "이다빈"].forEach((label) => {
    if (!before.centerRows.some((row) => row.includes(label))) {
      fail("fitness center roster should include active fitness staff", `${label} missing from ${JSON.stringify(before.centerRows)}`);
    }
  });
  const parkRows = before.centerRows.filter((row) => row.includes("박주홍"));
  if (parkRows.length !== 1) {
    fail("fitness center roster should show only one Park Ju-hong manager account", JSON.stringify(before.centerRows));
  }
  if (before.pageTitles.filter((title) => title === "이다빈").length !== 1) {
    fail("fitness roster should show Lee Da-bin only once", JSON.stringify(before.pageTitles));
  }
  if (before.kimLog.task !== "일요일 센터 청결 점검"
    || before.kimLog.schedule.length !== 4
    || !before.kimLog.schedule[0].includes("출근보고, 종이컵 채우기, 여자탈의실 청소")
    || !before.kimLog.schedule[1].includes("세탁완료물 정리, 블로그 작성 및 업데이트")) {
    fail("representative fitness view should load Kim Young-chae's profile-user worklog", JSON.stringify(before));
  }
  if (before.kimLog.reportTaskCount !== 5 || before.kimLog.reportSchedule.length !== 4 || before.kimLog.reportExportHeight <= 1754) {
    fail("personal fitness report should include every recorded task and schedule row", JSON.stringify(before.kimLog));
  }
  ["일요일 센터 청결 점검", "블로그 게시물 점검", "회원 문의 응대 기록", "비품 창고 정리", "금일 센터 운영 업무보고 원문", "현장 실행기록 원문", "다음 근무자 인수인계 원문", "피트니스 특이사항 원문"].forEach((label) => {
    if (!before.kimLog.reportHtml.includes(label)) {
      fail("personal fitness report should preserve all worklog source content", `${label} missing`);
    }
  });
  if (before.moonLog.candidateIds.some((id) => id === "fitness-weekday-info" || id === "fitness-weekday-info-idabin")) {
    fail("named fitness employees must not read another info employee's worklog", JSON.stringify(before.moonLog.candidateIds));
  }
  ["문성애 고객응대 우선업무", "문성애 센터 오픈 점검", "문성애 업무보고 원문", "문성애 실행기록 원문", "문성애 인수인계 원문", "문성애 특이사항 원문"].forEach((label) => {
    if (!before.moonLog.reportHtml.includes(label)) {
      fail("Moon Seongae's personal report should preserve every worklog source field", `${label} missing`);
    }
  });
  if (before.managerClassStats.stats?.paid?.today !== 2
    || before.managerClassStats.stats?.paid?.month !== 5
    || before.managerClassStats.stats?.free?.today !== 0
    || before.managerClassStats.stats?.free?.month !== 1
    || before.managerClassStats.labels[0] !== "유료PT"
    || before.managerClassStats.labels[1] !== "무료PT"
    || before.managerClassStats.values[0] !== "2/5"
    || before.managerClassStats.values[1] !== "0/1"
    || before.managerClassStats.values[2] !== "1/1"
    || before.managerClassStats.values[3] !== "2/2"
    || before.managerClassStats.values[4] !== "0/0"
    || before.managerClassStats.values[5] !== "0/0"
    || before.managerClassStats.values[6] !== "1/1"
    || before.managerClassStats.headers.join(",") !== "개인 실적,당일,월누계"
    || before.managerClassStats.rendered.length !== 7
    || before.managerClassStats.rendered.some(([label,day,month],i) =>
      label !== before.managerClassStats.labels[i] || day+"/"+month !== before.managerClassStats.values[i])) {
    fail("personal fitness report should show every performance count as today/month totals", JSON.stringify(before.managerClassStats));
  }
  [
    "전일 다짐 브리프 · 오늘 미션",
    "전일 매출",
    "방문·신규",
    "PT 예약",
    "만료·재등록",
    "해당 회원 후속 2건",
    "재등록 1건 · 재연락 1건",
    "개인정보 비표시",
  ].forEach((label) => {
    if (!before.managerClassStats.html.includes(label)) {
      fail("personal fitness report should preserve the prior-day DaGym brief and employee mission audit", `${label} missing`);
    }
  });
  if (before.managerClassStats.html.includes("data-fitness-report-guidance-open")) {
    fail("historical fitness report must keep mission evidence read-only", "live mission action leaked into historical report");
  }
  ["pjhong1", "pjhong9"].forEach((retiredEmailPrefix) => {
    if (before.centerRows.some((row) => row.includes(retiredEmailPrefix))) {
      fail("fitness center roster should hide retired Park manager accounts", `${retiredEmailPrefix} leaked into ${JSON.stringify(before.centerRows)}`);
    }
  });
  await page.click("[data-fitness-center-report-confirm]");
  await page.waitForTimeout(220);
  const confirmed = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    return {
      statusText: document.querySelector("#fitnessCenterConfirmPanel")?.textContent?.trim() || "",
      stored: stored.fitnessCenterReports?.["2026-07-24"] || null,
    };
  });
  if (confirmed.stored?.status !== "confirmed" || !confirmed.stored?.confirmedAt || !confirmed.statusText.includes("확정")) {
    fail("fitness center report confirmation was not persisted", JSON.stringify(confirmed));
  }
  await page.evaluate(() => {
    authState.session = { access_token: "qa-access-token" };
  });
  await page.click("#fitnessReportMenuButton");
  await page.waitForTimeout(450);
  const reportState = await page.evaluate(() => ({
    buttonHidden: document.querySelector("#fitnessReportConfirmButton")?.hidden ?? true,
    buttonText: document.querySelector("#fitnessReportConfirmButton")?.textContent?.trim() || "",
    previewText: document.querySelector("#fitnessReportPreview")?.textContent?.trim() || "",
    coachButtonAbsent: !document.querySelector("#fitnessReportCoachButton"),
    aiStatusText: document.querySelector("#fitnessReportAiStatus")?.textContent?.trim() || "",
    aiStatusHidden: document.querySelector("#fitnessReportAiStatus")?.hidden ?? false,
    ownerText: document.querySelector("#fitnessReportPreview .fitness-paper-owner")?.textContent?.replace(/\s+/g, " ").trim() || "",
    dagymText: document.querySelector("#fitnessReportPreview .fitness-paper-dagym")?.textContent?.replace(/\s+/g, " ").trim() || "",
    attendanceWarningText: document.querySelector("#fitnessReportPreview .fitness-paper-warning-banner")?.textContent?.replace(/\s+/g, " ").trim() || "",
    warningColor: getComputedStyle(document.querySelector("#fitnessReportPreview .fitness-paper-warning-banner") || document.body).color,
    weatherText: document.querySelector("#fitnessReportPreview .fitness-paper-approval")?.textContent?.replace(/\s+/g, " ").trim() || "",
    ledgerCount: document.querySelectorAll("#fitnessReportPreview [data-report-ledger]").length,
    commandText: document.querySelector("#fitnessReportPreview .fitness-paper-command")?.textContent?.replace(/\s+/g, " ").trim() || "",
    commandKpiCount: document.querySelectorAll("#fitnessReportPreview .fitness-paper-command-kpis > div").length,
    commandActionCount: document.querySelectorAll("#fitnessReportPreview .fitness-paper-command-actions > p").length,
    monthlyLegendCount: [...document.querySelectorAll("#fitnessReportPreview .fitness-paper-center-ops-table h3")].filter((node) => node.textContent.includes("당일/월누계")).length,
    managerAttendancePtText: [...document.querySelectorAll("#fitnessReportPreview [data-report-ledger='attendance-pt'] tbody tr")].find((row) => row.textContent.includes("박주홍"))?.textContent?.replace(/\s+/g, " ").trim() || "",
    managerContractCustomerText: [...document.querySelectorAll("#fitnessReportPreview [data-report-ledger='contract-customer'] tbody tr")].find((row) => row.textContent.includes("박주홍"))?.textContent?.replace(/\s+/g, " ").trim() || "",
    reportContentFits: (() => {
      const report = document.querySelector("#fitnessReportPreview .fitness-report-page");
      return !report || report.scrollHeight <= report.clientHeight + 2;
    })(),
  }));
  if (reportState.buttonHidden || reportState.buttonText !== "확정 취소" || !reportState.previewText.includes("확정")) {
    fail("fitness report preview should expose confirmation state", JSON.stringify(reportState));
  }
  if (aiCoachRequest !== null
    || !reportState.coachButtonAbsent
    || !reportState.aiStatusHidden
    || !reportState.ownerText.includes("담당자")
    || !reportState.ownerText.includes("박주홍")
    || reportState.previewText.includes("AI 코칭 · ChatGPT")
    || reportState.previewText.includes("직원 운영기록을 빠짐없이 취합한 점이 좋습니다.")) {
    fail("historical fitness reports should omit AI coaching and avoid an AI request", JSON.stringify({ aiCoachRequest, reportState }));
  }
  if (!reportState.dagymText.includes("다짐 운영현황·변이 분석")
    || !reportState.dagymText.includes("-600,000")
    || !reportState.dagymText.includes("원인·개선 방향")
    || !reportState.attendanceWarningText.includes("48시간")
    || !reportState.warningColor.includes("177, 38, 38")
    || !reportState.reportContentFits
    || !reportState.weatherText.includes("맑음")
    || !reportState.weatherText.includes("24°/31°")
    || !reportState.commandText.includes("센터장 데일리 브리핑")
    || !reportState.commandText.includes("운영 준비도")
    || !reportState.commandText.includes("출결 완결")
    || !reportState.commandText.includes("PT 실행")
    || !reportState.commandText.includes("계약 성과")
    || !reportState.commandText.includes("회원 전환")
    || !reportState.commandText.includes("즉시 확인")
    || !reportState.commandText.includes("출결 완결2/3")
    || reportState.commandKpiCount !== 4
    || reportState.commandActionCount !== 3
    || reportState.monthlyLegendCount !== 2
    || !reportState.managerAttendancePtText.includes("2/5")
    || !reportState.managerAttendancePtText.includes("0/1")
    || !reportState.managerAttendancePtText.includes("2/6")
    || !reportState.managerContractCustomerText.includes("2/2")
    || !reportState.managerContractCustomerText.includes("1/1")
    || reportState.ledgerCount !== 2) {
    fail("center report should show current weather, Dagym changes, red warnings, and 48-hour attendance correction guidance", JSON.stringify(reportState));
  }
  ["명일 예정업무", "출결현황", "PT수업", "유료PT", "무료PT", "계약현황", "신규", "재등록", "일일권", "고객관리", "인바운드", "아웃바운드", "외부영업", "상담", "소계", "비고", "오늘의 기록", "담당", "팀장", "센터장"].forEach((label) => {
    if (!reportState.previewText.includes(label)) {
      fail("fitness center report should preserve handwritten report fields", `${label} missing`);
    }
  });
  ["이다빈", "16:00", "20:00", "마감 정리 완료"].forEach((label) => {
    if (!reportState.previewText.includes(label)) {
      fail("fitness center report should include approved staff attendance records", `${label} missing`);
    }
  });
  ["시간별 세부업무", "근태"].forEach((label) => {
    if (reportState.previewText.includes(label)) {
      fail("fitness center report should use the compact center operations sheet", `${label} should be removed`);
    }
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(() => fitFitnessReportPreview());
  await page.waitForTimeout(120);
  const galaxyReportLayout = await page.evaluate(() => {
    const sheet = document.querySelector("#fitnessReportSheet");
    const header = sheet?.querySelector(":scope > header");
    const preview = document.querySelector("#fitnessReportPreview");
    const report = preview?.querySelector(".fitness-report-page");
    const rect = (node) => {
      const value = node?.getBoundingClientRect();
      return value ? { left: value.left, right: value.right, width: value.width } : null;
    };
    return {
      viewportWidth: window.innerWidth,
      sheet: rect(sheet),
      header: rect(header),
      preview: rect(preview),
      report: rect(report),
      previewOverflowX: preview ? getComputedStyle(preview).overflowX : "",
      previewScrollLeft: preview?.scrollLeft || 0,
      scale: report?.offsetWidth ? report.getBoundingClientRect().width / report.offsetWidth : 0,
    };
  });
  const galaxyTolerance = 1.5;
  if (!galaxyReportLayout.sheet
    || !galaxyReportLayout.header
    || !galaxyReportLayout.preview
    || !galaxyReportLayout.report
    || galaxyReportLayout.sheet.left < -galaxyTolerance
    || galaxyReportLayout.sheet.right > galaxyReportLayout.viewportWidth + galaxyTolerance
    || galaxyReportLayout.header.left < galaxyReportLayout.sheet.left - galaxyTolerance
    || galaxyReportLayout.header.right > galaxyReportLayout.sheet.right + galaxyTolerance
    || galaxyReportLayout.report.left < galaxyReportLayout.preview.left - galaxyTolerance
    || galaxyReportLayout.report.right > galaxyReportLayout.preview.right + galaxyTolerance
    || galaxyReportLayout.previewOverflowX !== "hidden"
    || galaxyReportLayout.previewScrollLeft !== 0
    || galaxyReportLayout.scale <= 0
    || galaxyReportLayout.scale >= 0.6) {
    fail("Galaxy portrait fitness report should scale inside the modal without horizontal clipping", JSON.stringify(galaxyReportLayout));
  }
  if (errors.length) fail("fitness center confirmation page errors", errors.join(" | "));
  await page.close();
}

async function checkReportArchiveFitnessSubmission(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
      selectedDateKey: "2026-07-24",
      selectedEmployeeId: "beyond-fitness-manager",
      fitnessWritableEmployeeId: "beyond-fitness-manager",
      profile: {
        authUserId: "fitness-manager-auth",
        email: "pjhong0@naver.com",
        role: "센터장",
        name: "박주홍",
        nickname: "센터장",
        org: "(주)비욘드컴퍼니",
        workplace: "비욘드 피트니스",
        primaryWork: "피트니스 운영총괄",
        approvalStatus: "approved",
        workHours: "06:00-24:00",
      },
      employeeLogs: {
        "2026-07-24": {
          "beyond-fitness-manager": {
            employeeId: "beyond-fitness-manager",
            org: "(주)방주 / 비욘드 피트니스 지사",
            role: "센터장",
            clockIn: "06:00",
            clockOut: "17:00",
            tasks: [{ priority: "A", text: "센터 운영점검", status: "완료", done: true }],
            schedule: [{ time: "08:00", items: [{ type: "P/T", text: "김영수" }], status: "예정" }],
            scheduleUnit: "60",
            report: "센터 운영 정상",
            memo: "",
            fitnessOps: { ptRegular: "1", ptFree: "", ptOther: "", customerNew: "", customerRenewal: "", dayPass: "", consultation: "1", outbound: "", outsideSales: "", shiftNote: "", specialReport: "" },
          },
        },
      },
    }));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "fitness-manager-auth", email: "pjhong0@naver.com" };
      document.body.classList.add("physical-phone-device");
      document.body.dataset.layoutMode = "phone";
      document.body.dataset.viewMode = "ceo";
      switchView("report");
    `);
  });
  await page.waitForTimeout(250);
  await page.click('[data-section-shortcut="daily-report"]');
  await page.waitForTimeout(220);
  await page.fill("#reportArchiveDate", "2026-07-24");
  await page.selectOption("#reportArchiveSite", "fitness");
  await page.selectOption("#reportArchiveType", "fitness");
  await page.click('[data-report-archive-id="employee:beyond-fitness-manager"]');
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => ({
    hasPaper: Boolean(document.querySelector("#reportArchivePreview .fitness-report-page.is-personal-report")),
    hasSubmit: Boolean(document.querySelector("[data-report-submit-worklog]")),
    previewText: document.querySelector("#reportArchivePreview")?.textContent || "",
  }));
  if (!before.hasPaper || !before.hasSubmit || !before.previewText.includes("비욘드 피트니스 업무일지")) {
    fail("fitness archive employee report should render as a submittable report form", JSON.stringify(before));
  }
  await page.click("[data-report-submit-worklog]");
  await page.waitForTimeout(220);
  const after = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    return {
      submission: stored.worklogReportSubmissions?.["2026-07-24:beyond-fitness-manager"] || null,
      previewText: document.querySelector("#reportArchivePreview")?.textContent || "",
    };
  });
  if (after.submission?.status !== "submitted" || !after.submission?.submittedAt || !after.previewText.includes("제출 완료")) {
    fail("fitness archive employee report submission was not persisted", JSON.stringify(after));
  }
  if (errors.length) fail("fitness archive submission page errors", errors.join(" | "));
  await page.close();
}

async function checkRealDeviceRegressionLayouts(browser) {
  const cases = [
    { view: "attendance", label: "labor" },
    { view: "fitness-log", label: "fitness" },
    { view: "bangju-log", label: "general-worklog" },
  ];

  for (const item of cases) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem("beyond-worklog-state-v1", JSON.stringify({
        selectedDateKey: "2026-07-24",
        selectedEmployeeId: "bangju-finance-manager",
        fitnessWritableEmployeeId: "beyond-fitness-manager",
        profile: {
          email: "j3010@ymail.com",
          role: "대표",
          name: "정찬훈",
          nickname: "베니",
          approvalStatus: "approved",
        },
        employeeLogs: {},
      }));
      localStorage.setItem("beyond-worklog-global-view-mode", "ceo");
    });
    await page.goto(target, { waitUntil: "domcontentloaded" });
    await page.evaluate((targetView) => {
      document.body.classList.add("physical-phone-device");
      document.body.dataset.layoutMode = "phone";
      document.body.dataset.viewMode = "ceo";
      window.switchView?.(targetView);
    }, item.view);
    // The control KPI grid is rendered on demand. Visit it once before checking
    // that the labor desk remains connected to the command board.
    if (item.view === "attendance") {
      await page.evaluate(() => {
        window.switchView?.("control");
        window.switchView?.("attendance");
      });
    }
    await page.waitForTimeout(350);

    const metrics = await page.evaluate(() => {
      const rect = (selector) => {
        const node = document.querySelector(selector);
        if (!node) return null;
        const box = node.getBoundingClientRect();
        return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
      };
      const overlaps = (a, b) => Boolean(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
      const fitnessDate = document.querySelector("#fitnessWorklogDate");
      const worklogDate = document.querySelector("#worklogDayTitle");
      const taskPanel = document.querySelector("#view-today .worklog-task-panel");
      const schedulePanel = document.querySelector("#view-today .worklog-schedule-panel");
      const dock = rect(".worklog-view.is-active .section-menu-dock");
      const todayDate = rect("#view-today .worklog-today-title");
      const fitnessCoaching = rect("#view-fitness-log .fitness-coaching-row");
      const fitnessDateButton = rect("#fitnessDateButton");
      const fitnessPrev = rect("#fitnessPrevDateButton");
      const fitnessNext = rect("#fitnessNextDateButton");
      const pager = rect("#fitnessLogPager");
      const ops = rect("#view-fitness-log .fitness-ops-section");
      const fitnessTask = rect("#view-fitness-log .fitness-log-task-panel");
      const fitnessSchedule = rect("#view-fitness-log .fitness-log-schedule-panel");
      const hero = rect("#view-attendance .work-history-hero");
      const laborConsole = rect("#view-attendance .labor-ops-console");
      const futureAttendanceStatus = getAttendanceStatusForLog(
        { id: "qa-future-worker", workHours: "09:00-18:00" },
        {},
        getNextDateKey(todayKey),
        new Date(todayKey + "T10:00:00")
      );
      const laborEmployee = getOwnLaborEmployee();
      const laborArchive = buildLaborArchiveReport(laborEmployee, todayKey);
      const remoteSnapshot = buildRemoteSnapshot();
      return {
        activeView: document.body.dataset.activeView,
        horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
        fitnessDateFits: !fitnessDate || fitnessDate.scrollWidth <= fitnessDate.clientWidth + 2,
        worklogDateFits: !worklogDate || worklogDate.scrollWidth <= worklogDate.clientWidth + 2,
        pagerBeforeOps: !pager || !ops || pager.bottom <= ops.top + 1,
        fitnessOpsBeforePanels: !ops || !fitnessTask || !fitnessSchedule || (ops.bottom <= fitnessTask.top + 1 && fitnessTask.bottom <= fitnessSchedule.top + 1),
        heroBeforeLabor: !hero || !laborConsole || hero.bottom <= laborConsole.top + 2,
        laborPracticeCount: document.querySelectorAll("#view-attendance .labor-practice-card").length,
        laborCloseStepCount: document.querySelectorAll("#view-attendance .labor-close-step").length,
        laborIntegrationCount: document.querySelectorAll("#view-attendance [data-labor-route]").length,
        laborWorkspaceTabCount: document.querySelectorAll("#view-attendance [data-labor-workspace-tab]").length,
        laborWorkspaceSticky: getComputedStyle(document.querySelector("#laborWorkspaceNav") || document.body).position === "sticky",
        laborEmployeeSelector: Boolean(document.querySelector("#laborEmployeeSelect")),
        laborSinglePanel: Boolean(document.querySelector("#view-attendance .labor-ops-console"))
          && !document.querySelector("#view-attendance #laborRegister")
          && !document.querySelector("#view-attendance #payrollStatement"),
        laborHasLegalNote: Boolean(document.querySelector("#view-attendance .labor-legal-note")?.textContent.includes("공인노무사")),
        laborReportOption: Boolean(document.querySelector('#reportArchiveType option[value="labor"]')),
        controlHasLaborKpi: Boolean(document.querySelector("#controlKpiGrid")?.textContent.includes("노무 월 마감")),
        laborArchiveKind: laborArchive.kind,
        laborSnapshotProtectsPayroll: !Object.prototype.hasOwnProperty.call(remoteSnapshot, "laborPayroll") && typeof saveRemoteLaborPayrollDraft === "function",
        laborPayDayConnected: getPayrollPayDate({}, todayKey.slice(0, 7), { payDay: "15" }).endsWith("-15"),
        futureAttendanceStatus,
        dockOverlapsDate: overlaps(dock, todayDate),
        dockOverlapsFitnessCoaching: overlaps(dock, fitnessCoaching),
        fitnessDateNavClear: !fitnessDateButton || (!overlaps(fitnessDateButton, fitnessPrev) && !overlaps(fitnessDateButton, fitnessNext)),
        taskWidth: taskPanel?.getBoundingClientRect().width || 0,
        scheduleWidth: schedulePanel?.getBoundingClientRect().width || 0,
        taskHeaderHeight: rect("#view-today .worklog-task-panel h3")?.height || 0,
        scheduleHeaderHeight: rect("#view-today .worklog-schedule-panel h3")?.height || 0,
      };
    });

    if (metrics.activeView !== item.view) fail("real-device active view mismatch", `${item.label}: ${metrics.activeView}`);
    if (metrics.horizontalOverflow > 2) fail("real-device horizontal overflow", `${item.label}: ${metrics.horizontalOverflow}px`);
    if (!metrics.fitnessDateFits) fail("fitness date is clipped on phone", item.label);
    if (!metrics.worklogDateFits) fail("worklog date is clipped on phone", item.label);
    if (!metrics.pagerBeforeOps) fail("fitness pager overlaps the operations summary", JSON.stringify(metrics));
    if (!metrics.fitnessOpsBeforePanels) fail("fitness operations summary overlaps worklog panels", JSON.stringify(metrics));
    if (!metrics.heroBeforeLabor) fail("labor hero overlaps the operations console", JSON.stringify(metrics));
    if (item.view === "attendance" && (metrics.laborPracticeCount !== 10 || metrics.laborCloseStepCount !== 5 || !metrics.laborHasLegalNote)) {
      fail("labor operations desk should expose ten review domains, five close steps, and a legal review note", JSON.stringify(metrics));
    }
    if (item.view === "attendance" && (metrics.laborIntegrationCount !== 6 || !metrics.laborReportOption || !metrics.controlHasLaborKpi)) {
      fail("labor operations must stay connected to six app sources, report archive, and control tower", JSON.stringify(metrics));
    }
    if (item.view === "attendance" && (metrics.laborWorkspaceTabCount !== 5 || !metrics.laborWorkspaceSticky || !metrics.laborEmployeeSelector || !metrics.laborSinglePanel)) {
      fail("labor workspace must provide a sticky five-tab employee and month navigator with one compact panel", JSON.stringify(metrics));
    }
    if (item.view === "attendance" && (metrics.laborArchiveKind !== "labor" || !metrics.laborSnapshotProtectsPayroll || !metrics.laborPayDayConnected)) {
      fail("labor reports, protected payroll persistence, and employee pay dates must share one data flow", JSON.stringify(metrics));
    }
    if (item.view === "attendance" && metrics.futureAttendanceStatus !== "예정") {
      fail("future attendance rows must remain scheduled instead of becoming absence", JSON.stringify(metrics));
    }
    if (item.view === "attendance") {
      const workspaceFlows = await page.evaluate(() => {
        const previous = {
          tab: state.laborWorkspaceTab,
          site: state.laborSiteScope,
          dateKey: state.selectedDateKey,
        };
        const current = parseDateKey(`${todayKey.slice(0, 7)}-01`);
        current.setMonth(current.getMonth() - 1);
        const pastMonth = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}`;
        state.selectedDateKey = `${pastMonth}-01`;
        state.laborWorkspaceTab = "register";
        renderAttendance();
        const archiveReady = document.querySelector("#laborMonthInput")?.value === pastMonth
          && Boolean(document.querySelector("#laborRegister"))
          && !document.querySelector(".labor-ops-console");
        state.laborWorkspaceTab = "sites";
        state.laborSiteScope = "all";
        renderAttendance();
        const siteSummaryCount = document.querySelectorAll(".labor-site-summary-grid [data-labor-site-scope]").length;
        const firstSite = getLaborSiteGroupsForScope()[0]?.id || "";
        state.laborSiteScope = firstSite;
        renderAttendance();
        const employeeCount = document.querySelectorAll("[data-labor-employee]").length;
        const selectedSiteLedgerCount = document.querySelectorAll(".site-labor-ledger").length;
        state.laborWorkspaceTab = previous.tab;
        state.laborSiteScope = previous.site;
        state.selectedDateKey = previous.dateKey;
        renderAttendance();
        return { archiveReady, siteSummaryCount, employeeCount, selectedSiteLedgerCount };
      });
      if (!workspaceFlows.archiveReady || workspaceFlows.siteSummaryCount < 1 || workspaceFlows.employeeCount < 1 || workspaceFlows.selectedSiteLedgerCount > 1) {
        fail("labor workspace monthly archive and site-to-employee drilldown must stay compact and navigable", JSON.stringify(workspaceFlows));
      }
    }
    if (metrics.dockOverlapsDate) fail("worklog menu dock overlaps the date band", JSON.stringify(metrics));
    if (metrics.dockOverlapsFitnessCoaching) fail("fitness menu overlaps the AI coaching band", JSON.stringify(metrics));
    if (!metrics.fitnessDateNavClear) fail("fitness date navigation controls overlap", JSON.stringify(metrics));
    if (metrics.taskWidth && metrics.scheduleWidth) {
      const ratio = metrics.taskWidth / Math.max(1, metrics.scheduleWidth);
      if (ratio < 0.9 || ratio > 1.1) fail("real-device worklog split is not 50:50", `${item.label}: ${ratio}`);
    }
    if (metrics.taskHeaderHeight > 54 || metrics.scheduleHeaderHeight > 54) {
      fail("real-device worklog panel header is too tall", `${item.label}: ${metrics.taskHeaderHeight}/${metrics.scheduleHeaderHeight}`);
    }
    if (errors.length) fail("real-device layout page errors", `${item.label}: ${errors.join(" | ")}`);
    await page.close();
  }
}

async function checkFitnessNewEmployeeRegistrationFlow(browser) {
  const viewports = [
    { width: 390, height: 844, label: "phone" },
    { width: 820, height: 1180, label: "tablet" },
    { width: 1280, height: 820, label: "desktop" },
  ];

  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
    const errors = [];
    const dialogs = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.accept();
    });
    // The production page pins a version and requests the UMD bundle below
    // the package root. Intercept every Supabase CDN variant so this test
    // exercises the intended RPC path instead of the live client.
    await page.route(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2(?:\.[^/]*)?\/dist\/umd\/supabase\.js/, async (route) => {
      await route.fulfill({
        contentType: "application/javascript",
        body: `
          window.supabase = {
            createClient() {
              return {
                rpc(name, payload) {
                  window.__rpcCalls = window.__rpcCalls || [];
                  window.__rpcCalls.push({ name, payload });
                  window.__lastRpc = { name, payload };
                  if (name === "check_registration_email") {
                    return Promise.resolve({ data: { exists: false, profileExists: false, authExists: false }, error: null });
                  }
                  if (name === "repair_profile_approval_queue") {
                    return Promise.resolve({ data: 0, error: null });
                  }
	                  return Promise.resolve({ data: null, error: { message: "unknown rpc " + name } });
                },
                auth: {
                  getSession: () => Promise.resolve({ data: { session: null } }),
                  onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
                  signUp(payload) {
                    window.__signupPayloads.push(payload);
                    return Promise.resolve({
                      data: {
                        user: {
                          id: "new-fitness-user",
                          email: payload.email,
                          raw_user_meta_data: payload.options?.data || {},
                        },
                        session: null,
                      },
                      error: null,
                    });
                  },
                  signInWithPassword: () => Promise.resolve({ data: { session: null }, error: null }),
                  resend: () => Promise.resolve({ data: {}, error: null }),
                  signOut: () => Promise.resolve({ error: null }),
                },
                from() {
                  return {
                    select() { return this; },
                    eq() { return this; },
                    in() { return this; },
                    order() { return this; },
                    limit() { return this; },
                    maybeSingle: () => Promise.resolve({ data: null, error: null }),
                    insert: () => Promise.resolve({ data: null, error: null }),
                    update() { return this; },
                    upsert: () => Promise.resolve({ data: null, error: null }),
                  };
                },
              };
            },
          };
        `,
      });
    });
    await page.addInitScript(() => {
      localStorage.clear();
      window.__signupPayloads = [];
    });
    await page.goto(target, { waitUntil: "domcontentloaded" });
    await page.evaluate((mode) => {
      document.body.classList.toggle("physical-phone-device", mode === "phone");
      document.body.dataset.layoutMode = mode === "phone" ? "phone" : "classic";
      document.body.dataset.viewMode = mode === "phone" ? "ceo" : "classic";
      window.switchView?.("auth");
    }, viewport.label);
    await page.waitForTimeout(250);

    await page.click("#signupButton");
    await page.waitForTimeout(120);
    const initiallyOpened = await page.evaluate(() => ({
      loginHidden: document.querySelector(".login-card")?.hidden,
      sheetVisible: !document.querySelector("#auth-panel-personal")?.hidden,
      emailCheckInLogin: Boolean(document.querySelector(".login-card #emailCheckButton")),
      confirmInLogin: Boolean(document.querySelector(".login-card #authPasswordConfirm")),
      emailCheckInSheet: Boolean(document.querySelector("#auth-panel-personal #emailCheckButton")),
      confirmInSheet: Boolean(document.querySelector("#auth-panel-personal #authPasswordConfirm")),
    }));
    if (!initiallyOpened.loginHidden || !initiallyOpened.sheetVisible) {
      fail("employee registration should open the sheet without login-only checks", `${viewport.label}: ${JSON.stringify(initiallyOpened)}`);
    }
    if (initiallyOpened.emailCheckInLogin || initiallyOpened.confirmInLogin || !initiallyOpened.emailCheckInSheet || !initiallyOpened.confirmInSheet) {
      fail("duplicate email and password confirmation controls should live inside the registration sheet", `${viewport.label}: ${JSON.stringify(initiallyOpened)}`);
    }

    await page.fill("#registrationEmail", "newfitness@example.com");
    await page.fill("#registrationPassword", "beyond3010");
    await page.fill("#authPasswordConfirm", "wrong3010");
    await page.click("#emailCheckButton");
    await page.waitForTimeout(160);
    const emailCheck = await page.evaluate(() => ({
      status: document.querySelector("#emailCheckStatus")?.dataset.status || "",
      text: document.querySelector("#emailCheckStatus")?.textContent?.trim() || "",
      rpc: window.__lastRpc,
      rpcCalls: window.__rpcCalls || [],
    }));
    if (emailCheck.status !== "available" || !emailCheck.text.includes("사용 가능한")) {
      fail("email duplicate check should approve unused email", `${viewport.label}: ${JSON.stringify(emailCheck)}`);
    }
    const emailDuplicateRpc = emailCheck.rpcCalls.find((call) => call?.name === "check_registration_email");
    if (!emailDuplicateRpc || emailDuplicateRpc.payload?.email_to_check !== "newfitness@example.com") {
      fail("email duplicate check did not call the expected RPC", `${viewport.label}: ${JSON.stringify(emailCheck.rpcCalls)}`);
    }

    await page.fill('[data-profile-field="name"]', "비욘드신입");
    await page.fill('[data-profile-field="nickname"]', "신입");
    await page.fill('[data-profile-field="phone"]', "01012345678");
    await page.selectOption('[data-registration-org-select]', "(주)비욘드컴퍼니");
    await page.waitForTimeout(80);
    const workplaceOptions = await page.evaluate(() => [...document.querySelectorAll('[data-registration-workplace-select] option')].map((option) => option.value));
    if (!workplaceOptions.includes("비욘드 피트니스") || !workplaceOptions.includes("TBA studio")) {
      fail("Beyond Company workplace options are incomplete", `${viewport.label}: ${workplaceOptions.join(",")}`);
    }
    await page.selectOption('[data-registration-workplace-select]', "비욘드 피트니스");
    await page.fill('[data-profile-field="workHours"]', "16:00-20:00");
    await page.fill('[data-profile-field="laborId"]', "900101");
    await page.fill('[data-profile-field="address"]', "울산 남구");
    await page.fill('[data-profile-work-hours-day="mon"]', "16:00-20:00");
    await page.fill('[data-profile-work-hours-day="tue"]', "16:00-20:00");

    await page.click("#saveProfileButton");
    await page.waitForTimeout(120);
    if (!dialogs.some((message) => message.includes("비밀번호 확인이 일치하지 않습니다"))) {
      fail("registration should block mismatched passwords", viewport.label);
    }

    await page.fill("#authPasswordConfirm", "beyond3010");
    const opened = await page.evaluate(() => ({
      authTabs: document.querySelectorAll(".auth-tabs[data-auth-registration]").length,
      roleField: Boolean(document.querySelector('[data-profile-field="role"]')),
      employmentField: Boolean(document.querySelector('[data-profile-field="employmentType"]')),
      primaryWorkField: Boolean(document.querySelector('[data-profile-field="primaryWork"]')),
      wageField: Boolean(document.querySelector('[data-profile-field="hourlyWage"], [data-profile-field="dailyWage"]')),
    }));
    if (opened.authTabs || opened.roleField || opened.employmentField || opened.primaryWorkField || opened.wageField) {
      fail("employee registration sheet still exposes approver-only fields", `${viewport.label}: ${JSON.stringify(opened)}`);
    }

    await page.click("#saveProfileButton");
    await page.waitForTimeout(200);

    const submitted = await page.evaluate(() => {
      const payload = window.__signupPayloads?.[0] || {};
      return {
        payload,
        sheetHidden: document.querySelector("#auth-panel-personal")?.hidden,
        loginHidden: document.querySelector(".login-card")?.hidden,
        savedState: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}"),
      };
    });
    const metadata = submitted.payload.options?.data || {};
    if (submitted.payload.email !== "newfitness@example.com") fail("signup email mismatch", `${viewport.label}: ${submitted.payload.email}`);
    if (metadata.name !== "비욘드신입" || metadata.phone !== "010-1234-5678") {
      fail("signup metadata should contain normalized personal info", `${viewport.label}: ${JSON.stringify(metadata)}`);
    }
    if (metadata.org !== "(주)비욘드컴퍼니" || metadata.workplace !== "비욘드 피트니스" || metadata.workHours !== "16:00-20:00") {
      fail("signup metadata should contain fitness placement", `${viewport.label}: ${JSON.stringify(metadata)}`);
    }
    if (metadata.role !== "직원" || metadata.primaryWork !== "" || metadata.secondaryWork !== "" || metadata.employmentType !== "직원" || metadata.hourlyWage !== "" || metadata.dailyWage !== "") {
      fail("signup metadata should leave approver-only fields for approval", `${viewport.label}: ${JSON.stringify(metadata)}`);
    }
    if (metadata.weeklyWorkHours?.mon !== "16:00-20:00" || metadata.weeklyWorkHours?.tue !== "16:00-20:00") {
      fail("weekly work hours were not submitted", `${viewport.label}: ${JSON.stringify(metadata.weeklyWorkHours)}`);
    }
    if (!submitted.sheetHidden || submitted.loginHidden) {
      fail("successful registration should close the sheet and return to the account card", `${viewport.label}: ${JSON.stringify(submitted)}`);
    }
    if (errors.length) fail("fitness registration flow page errors", `${viewport.label}: ${errors.join(" | ")}`);
    await page.close();
  }
}

async function checkSiteWeatherAndGeneralDailyReport(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.evaluate(() => {
    const employee = employees.find((item) => item.id === "bangju-finance-manager") || employees.find((item) => !/피트니스/i.test(`${item.org} ${item.workplace}`));
    state.profile = { ...state.profile, approvalStatus: "approved", accessPreset: "owner", role: "대표" };
    state.selectedEmployeeId = employee.id;
    state.selectedDateKey = todayKey;
    switchView("bangju-log");
    const selectedEmployee = getSelectedEmployee();
    const log = getEmployeeLogForDate(selectedEmployee.id, todayKey);
    log.clockIn = "08:00";
    log.clockOut = "18:00";
    log.tasks[0] = { priority: "A", text: "월 마감 자료 검토", status: "완료", done: true };
    log.tasks[1] = { priority: "B", text: "거래처 증빙 대조", status: "진행", done: false };
    log.tasks[2] = { priority: "A", text: "세무 자료 위임", status: "위임", delegate: "재무 대리", done: false };
    log.tasks[3] = { priority: "B", text: "은행 방문 연기", status: "연기", postponeDate: "2026-08-11", done: false };
    log.tasks[4] = { priority: "C", text: "중복 결재 취소", status: "취소", done: false };
    log.tasks[5] = { priority: "?", text: "명일 자금계획", status: "미완료", done: false };
    log.schedule[0] = { time: "08:00", text: "재무 자료 취합", status: "완료" };
    log.schedule[1] = { time: "09:00", text: "세금계산서 원장 대조", status: "진행" };
    log.schedule[2] = { time: "12:00", text: "중식", status: "완료" };
    log.schedule[3] = { time: "13:00", text: "급여 지급과 4대보험 신고", status: "완료" };
    log.report = "월 마감 자료 검토와 증빙 취합을 완료했습니다.";
    log.record = "회계 원장 실행기록을 저장했습니다.";
    log.memo = "명일 거래처 확인이 필요합니다.";
    const siteKey = getSiteWeatherKeyForEmployee(selectedEmployee);
    state.siteWeatherAddresses[siteKey] = "울산광역시 남구";
    state.weatherCache[getWeatherCacheKey(siteKey, todayKey)] = {
      siteKey,
      dateKey: todayKey,
      condition: "맑음",
      temperature: 27,
      temperatureMin: 23,
      temperatureMax: 30,
      humidity: 61,
      fetchedAt: new Date().toISOString(),
    };
    renderEntries();
  });
  await page.click("#worklogReportMenuButton");
  await page.waitForTimeout(220);
  const metrics = await page.evaluate(() => {
    const sheet = document.querySelector("#worklogReportSheet");
    const preview = document.querySelector("#worklogReportPreview");
    const employee = getSelectedEmployee();
    const archive = buildEmployeeArchiveReport(employee, todayKey);
    const pastUrl = buildWeatherRequestUrl({ latitude: 35.5, longitude: 129.3 }, "2026-07-31");
    const futureDate = new Date(`${todayKey}T00:00:00+09:00`);
    futureDate.setDate(futureDate.getDate() + 1);
    const futureDateKey = futureDate.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
    const futureUrl = buildWeatherRequestUrl({ latitude: 35.5, longitude: 129.3 }, futureDateKey);
    const todayUrl = buildWeatherRequestUrl({ latitude: 35.5, longitude: 129.3 }, todayKey);
    const weatherExpression = formatWeatherSummary({ weatherCode: 2, temperatureMin: 21, temperatureMax: 29 }, { compact: true });
    const ulsanRegion = getWeatherRegionCoordinates("울산광역시 남구 옥동 123");
    const seoulRegion = getWeatherRegionCoordinates("서울특별시 중구 세종대로 110");
    const unknownRegion = getWeatherRegionCoordinates("해외 사업장 주소");
    const rainAdvice = buildWeatherAdvice({ weatherCode: 61, condition: "비", precipitation: 1 });
    const freshWeather = isWeatherRecordFresh({ fetchedAt: new Date().toISOString() });
    const staleWeather = isWeatherRecordFresh({ fetchedAt: new Date(Date.now() - weatherFreshnessMs - 1000).toISOString() });
    state.siteWeatherAddresses["기타"] = "개인 임시 주소";
    state.weatherCache[getWeatherCacheKey("기타", todayKey)] = { siteKey: "기타", dateKey: todayKey, condition: "맑음" };
    const sharedWeatherMergeCount = mergeSharedSiteWeatherSettings([{ site_key: "기타", address: "대표 공용 주소" }]);
    const sharedWeatherAddress = getSiteWeatherAddress("기타");
    const sharedWeatherClearedStaleCache = !getWeatherRecordForSite("기타", todayKey);
    const snapshot = buildRemoteSnapshot();
    const retryKey = getWeatherCacheKey(getSiteWeatherKeyForEmployee(employee), todayKey);
    const savedWeather = state.weatherCache[retryKey];
    delete state.weatherCache[retryKey];
    markWeatherRequestFailure(retryKey, new Error("QA weather delay"));
    renderWeatherDateButton(document.querySelector("#todayJumpButton"), employee, todayKey);
    const weatherRetryState = {
      status: document.querySelector("#todayJumpButton")?.dataset.weatherStatus || "",
      text: document.querySelector("#todayJumpButton")?.textContent?.replace(/\s+/g, "").trim() || "",
      blocked: !canAutomaticallyRequestWeather(retryKey),
      helperReady: typeof fetchWeatherJson === "function",
    };
    clearWeatherRequestFailure(retryKey);
    state.weatherCache[retryKey] = savedWeather;
    renderWeatherDateButton(document.querySelector("#todayJumpButton"), employee, todayKey);
    return {
      sheetOpen: !sheet.hidden && sheet.classList.contains("is-open"),
      previewText: preview.textContent || "",
      previewOverflow: preview.scrollHeight - preview.clientHeight,
      archiveHasDesignedReport: archive.html.includes("worklog-daily-report-page"),
      pastUsesArchive: pastUrl.includes("archive-api.open-meteo.com") && pastUrl.includes("start_date=2026-07-31"),
      futureUsesForecast: pastUrl !== futureUrl && futureUrl.includes("api.open-meteo.com/v1/forecast") && futureUrl.includes(`start_date=${futureDateKey}`),
      todayUsesBeyondWeatherRange: todayUrl.includes("daily=temperature_2m_max,temperature_2m_min") && todayUrl.includes("forecast_days=1"),
      weatherExpression,
      beyondWorkRegionCoordinates: {
        ulsan: ulsanRegion,
        seoul: seoulRegion,
        unknown: unknownRegion,
        ulsanRequest: buildWeatherRequestUrl(ulsanRegion, todayKey)
      },
      rainAdvice,
      freshWeather,
      staleWeather,
      sharedWeatherMergeCount,
      sharedWeatherAddress,
      sharedWeatherClearedStaleCache,
      weatherRetryState,
      todayWeatherButtonText: document.querySelector("#todayJumpButton")?.textContent?.replace(/\s+/g, "").trim() || "",
      todayWeatherButtonActive: document.querySelector("#todayJumpButton")?.classList.contains("is-weather-today") || false,
      todayWeatherButtonDisabled: document.querySelector("#todayJumpButton")?.disabled || false,
      todayWeatherButtonLayout: (() => {
        const button = document.querySelector("#todayJumpButton");
        const icon = button?.querySelector("i");
        const range = button?.querySelector("small");
        const iconRect = icon?.getBoundingClientRect();
        const rangeRect = range?.getBoundingClientRect();
        return {
          display: button ? getComputedStyle(button).display : "",
          icon: icon?.textContent?.trim() || "",
          range: range?.textContent?.trim() || "",
          iconSize: icon ? Number.parseFloat(getComputedStyle(icon).fontSize) : 0,
          singleLine: Boolean(iconRect && rangeRect && Math.abs((iconRect.top + iconRect.bottom) / 2 - (rangeRect.top + rangeRect.bottom) / 2) <= 3),
          width: button?.getBoundingClientRect().width || 0,
        };
      })(),
      standaloneWeatherRowsHidden: ["worklogWeatherRow", "fitnessWeatherRow"].every((id) => getComputedStyle(document.getElementById(id)).display === "none"),
      snapshotHasWeather: Boolean(snapshot.siteWeatherAddresses && snapshot.weatherCache),
      fitnessReportPreserved: Boolean(document.querySelector("#fitnessReportMenuButton") && document.querySelector("#fitnessReportSheet")),
      exportButtons: ["worklogReportImageButton", "worklogReportPdfButton", "worklogReportShareButton", "worklogReportPrintButton"]
        .every((id) => Boolean(document.getElementById(id))),
      reportPrintIsolated: typeof printReportCanvas === "function"
        && !String(printWorklogDailyReport).includes("window.print")
        && !String(printFitnessReport).includes("window.print"),
      reportOwnerText: preview.querySelector(".worklog-report-owner")?.textContent?.replace(/\s+/g, " ").trim() || "",
      reportAiTitle: preview.querySelector(".worklog-report-ai-coaching h3")?.textContent?.replace(/\s+/g, " ").trim() || "",
      reportAiRows: [...preview.querySelectorAll(".worklog-report-ai-coaching p")].map((row) => row.textContent?.replace(/\s+/g, " ").trim() || ""),
      reportAiStatus: document.getElementById("worklogReportAiStatus")?.textContent?.trim() || "",
      reportAiContext: buildWorklogDailyReportModel().aiContext,
      reportTaskStatuses: [...preview.querySelectorAll(".worklog-report-status")].map((badge) => ({
        label: badge.querySelector("b")?.textContent?.trim() || "",
        text: badge.textContent?.replace(/\s+/g, " ").trim() || "",
        classes: [...badge.classList],
      })),
      reportScheduleTypes: [...(preview.querySelectorAll(".worklog-report-table-section")[1]?.querySelectorAll("tbody tr") || [])].map((row) => row.lastElementChild?.textContent?.trim() || ""),
      reportMainGrid: (() => {
        const grid = preview.querySelector(".worklog-report-main-grid");
        const sections = [...(grid?.querySelectorAll(":scope > .worklog-report-table-section") || [])];
        const taskRect = sections[0]?.getBoundingClientRect();
        const scheduleRect = sections[1]?.getBoundingClientRect();
        return {
          columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
          sideBySide: Boolean(taskRect && scheduleRect && Math.abs(taskRect.top - scheduleRect.top) <= 2 && taskRect.right <= scheduleRect.left),
          titles: sections.map((section) => section.querySelector("h3")?.textContent?.trim() || ""),
        };
      })(),
      directReportTypes: {
        meal: getScheduleEntryReportType({ time: "12:00", text: "중식" }, employee),
        payroll: getScheduleEntryReportType({ time: "13:00", text: "급여 지급과 4대보험 신고" }, employee),
      },
    };
  });
  const exportMetrics = await page.evaluate(async () => {
    const model = buildWorklogDailyReportModel();
    const longModel = {
      ...model,
      tasks: Array.from({ length: 18 }, (_, index) => ({
        priority: index % 3 === 0 ? "A" : "B",
        text: `TBA 장문 우선업무 ${index + 1} · 설계 검토와 현장 협의 및 발주 일정 확인`,
        key: index % 2 === 0 ? "complete" : "planned",
        label: index % 2 === 0 ? "완료" : "예정",
        detail: index % 2 === 0 ? "처리 완료" : "미완료",
      })),
      schedule: Array.from({ length: 28 }, (_, index) => ({
        time: `${String(8 + Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`,
        text: `TBA 스튜디오 장문 실행 내역 ${index + 1} · 자재 리스트와 도면 및 고객 협의사항 확인`,
        type: index % 3 === 0 ? "설계/디자인" : "발주/구매",
      })),
      reportText: `${model.reportText} 장문 보고 내용 `.repeat(30),
    };
    const measuredLongHeight = await measureWorklogReportExportHeight(longModel);
    const canvas = await renderWorklogReportCanvas();
    const jpeg = await canvasToBlob(canvas, "image/jpeg", 0.94);
    const pdf = createPdfBlobFromCanvas(canvas);
    return { width: canvas.width, height: canvas.height, measuredLongHeight, jpegSize: jpeg.size, jpegType: jpeg.type, pdfSize: pdf.size, pdfType: pdf.type };
  });
  const dateWeatherMetrics = await page.evaluate(() => {
    const employee = getSelectedEmployee();
    const siteKey = getSiteWeatherKeyForEmployee(employee);
    state.selectedDateKey = "2026-07-31";
    state.weatherCache[getWeatherCacheKey(siteKey, state.selectedDateKey)] = {
      siteKey,
      dateKey: state.selectedDateKey,
      location: "울산 남구",
      condition: "비",
      weatherCode: 61,
      temperatureMin: 22,
      temperatureMax: 27,
      precipitation: 3,
      fetchedAt: new Date().toISOString(),
    };
    renderEntries();
    const past = {
      todayText: document.getElementById("todayJumpButton")?.textContent?.trim() || "",
      todayDisabled: document.getElementById("todayJumpButton")?.disabled || false,
      worklogHistorical: document.getElementById("worklogPulse")?.classList.contains("is-historical-weather") || false,
      worklogWeatherText: document.getElementById("worklogPulseText")?.textContent?.replace(/\s+/g, " ").trim() || "",
      fitnessHistorical: document.getElementById("fitnessCoachingTicker")?.classList.contains("is-historical-weather") || false,
    };
    const futureSelectedDate = new Date(`${todayKey}T00:00:00+09:00`);
    futureSelectedDate.setDate(futureSelectedDate.getDate() + 1);
    state.selectedDateKey = futureSelectedDate.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
    renderEntries();
    const future = {
      todayText: document.getElementById("todayJumpButton")?.textContent?.trim() || "",
      todayDisabled: document.getElementById("todayJumpButton")?.disabled || false,
      worklogHistorical: document.getElementById("worklogPulse")?.classList.contains("is-historical-weather") || false,
      fitnessHistorical: document.getElementById("fitnessCoachingTicker")?.classList.contains("is-historical-weather") || false,
    };
    return { past, future };
  });
  ["오늘의 우선업무", "시간별일정", "이슈·리스크·지원 요청", "명일 계획·인수인계", "재무·자금관리 AI 코칭", "성과 하이라이트", "핵심 피드백", "다음 실행", "직무 기준", "Bangju Action Brief", "맑음", "월 마감 자료 검토", "거래처 증빙 대조", "재무 자료 취합", "세금계산서 원장 대조", "회계 원장 실행기록을 저장했습니다.", "명일 거래처 확인이 필요합니다."].forEach((label) => {
    if (!metrics.previewText.includes(label)) fail("general daily report should include corporate and Bangju report sections", `${label} missing · AI=${metrics.reportAiTitle || "none"}`);
  });
  if (metrics.reportMainGrid.columns !== 2
    || !metrics.reportMainGrid.sideBySide
    || metrics.reportMainGrid.titles.join("|") !== "1. 오늘의 우선업무|2. 시간별일정") {
    fail("general daily report should place priority work and hourly schedule side by side", JSON.stringify(metrics.reportMainGrid));
  }
  if (!metrics.sheetOpen || metrics.previewOverflow < 0) fail("general daily report sheet should open and remain scrollable", JSON.stringify(metrics));
  if (!metrics.archiveHasDesignedReport || !metrics.pastUsesArchive || !metrics.futureUsesForecast || !metrics.snapshotHasWeather || !metrics.fitnessReportPreserved || !metrics.exportButtons || !metrics.reportPrintIsolated || !metrics.reportOwnerText.includes("담당자")) {
    fail("site weather and general report data flow should remain connected without changing fitness report", JSON.stringify(metrics));
  }
  if (!metrics.reportAiTitle.includes("재무·자금관리")
    || metrics.reportAiRows.length !== 4
    || metrics.reportAiContext?.businessArea?.key !== "finance"
    || !metrics.reportAiContext?.manual?.title?.includes("재무")
    || !metrics.reportAiStatus.includes("기본 코칭")) {
    fail("general worklog reports should include automatic business-specific AI coaching", JSON.stringify(metrics));
  }
  const statusMap = Object.fromEntries(metrics.reportTaskStatuses.map((status) => [status.label, status.classes]));
  if (!["완료", "진행중", "위임", "연기", "취소", "예정"].every((label) => statusMap[label]?.some((name) => name.startsWith("is-")))) {
    fail("general reports should give every priority result a distinct status badge", JSON.stringify(metrics.reportTaskStatuses));
  }
  if (metrics.directReportTypes.meal !== "휴게" || metrics.directReportTypes.payroll !== "급여/4대보험") {
    fail("report schedule classification should recognize meals and detailed finance work from raw text", JSON.stringify(metrics.directReportTypes));
  }
  if (!metrics.todayUsesBeyondWeatherRange || metrics.weatherExpression !== "구름 조금 · 21°/29°" || !metrics.rainAdvice.includes("10~15분") || !metrics.freshWeather || metrics.staleWeather) {
    fail("weather should mirror Beyond Work range, advice, and two-hour refresh logic", JSON.stringify(metrics));
  }
  if (metrics.beyondWorkRegionCoordinates?.ulsan?.latitude !== 35.5396
    || metrics.beyondWorkRegionCoordinates?.seoul?.longitude !== 126.978
    || metrics.beyondWorkRegionCoordinates?.unknown !== null
    || !metrics.beyondWorkRegionCoordinates?.ulsanRequest?.includes("latitude=35.5396")
    || !metrics.beyondWorkRegionCoordinates?.ulsanRequest?.includes("longitude=129.3115")) {
    fail("known Korean site addresses should use Beyond Work regional coordinates before geocoding", JSON.stringify(metrics.beyondWorkRegionCoordinates));
  }
  if (metrics.sharedWeatherMergeCount !== 1 || metrics.sharedWeatherAddress !== "대표 공용 주소" || !metrics.sharedWeatherClearedStaleCache) {
    fail("representative weather address should replace employee-local settings and invalidate stale weather", JSON.stringify(metrics));
  }
  if (metrics.weatherRetryState.status !== "retry" || metrics.weatherRetryState.text !== "↻재시도"
    || !metrics.weatherRetryState.blocked || !metrics.weatherRetryState.helperReady) {
    fail("weather failures should render a retry state and pause repeated requests", JSON.stringify(metrics.weatherRetryState));
  }
  if (!metrics.todayWeatherButtonActive || !metrics.todayWeatherButtonDisabled || !metrics.todayWeatherButtonText.includes("☀️") || !metrics.todayWeatherButtonText.includes("23°/30°") || !metrics.standaloneWeatherRowsHidden) {
    fail("today date row should replace the Today button with compact weather", JSON.stringify(metrics));
  }
  if (metrics.todayWeatherButtonLayout.display !== "flex"
    || metrics.todayWeatherButtonLayout.icon !== "☀️"
    || metrics.todayWeatherButtonLayout.range !== "23°/30°"
    || metrics.todayWeatherButtonLayout.iconSize < 14
    || !metrics.todayWeatherButtonLayout.singleLine
    || metrics.todayWeatherButtonLayout.width > 96) {
    fail("today weather should use a compact one-line icon and low/high layout", JSON.stringify(metrics.todayWeatherButtonLayout));
  }
  if (dateWeatherMetrics.past.todayText !== "오늘" || dateWeatherMetrics.past.todayDisabled || !dateWeatherMetrics.past.worklogHistorical || !dateWeatherMetrics.past.fitnessHistorical || !dateWeatherMetrics.past.worklogWeatherText.includes("비 · 22°/27°")) {
    fail("past date should keep the Today return button and replace coaching with recorded weather", JSON.stringify(dateWeatherMetrics));
  }
  if (dateWeatherMetrics.future.todayText !== "오늘" || dateWeatherMetrics.future.todayDisabled || dateWeatherMetrics.future.worklogHistorical || dateWeatherMetrics.future.fitnessHistorical) {
    fail("future date should keep the Today return button and regular coaching", JSON.stringify(dateWeatherMetrics));
  }
  if (exportMetrics.width !== 1240 || exportMetrics.height < 1754 || exportMetrics.measuredLongHeight < 2600 || exportMetrics.jpegSize < 10000 || exportMetrics.jpegType !== "image/jpeg" || exportMetrics.pdfSize < 10000 || exportMetrics.pdfType !== "application/pdf") {
    fail("general worklog report should export valid JPEG and PDF artifacts", JSON.stringify(exportMetrics));
  }
  if (errors.length) fail("site weather and general report page errors", errors.join(" | "));
  await page.close();
}

async function checkApprovalRepairRevealsPendingFitnessSignup(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2(?:\.[^/]*)?\/dist\/umd\/supabase\.js/, async (route) => {
    await route.fulfill({
      contentType: "application/javascript",
      body: `
        (() => {
          const ownerRow = {
            id: "owner-user",
            email: "j3010@ymail.com",
            name: "정찬훈",
            nickname: "Benny",
            org: "(주)방주",
            workplace: "본사",
            role: "대표",
            primary_work: "기획/관리",
            work_hours: "08:00-18:00",
            employment_type: "관리자",
            approval_status: "approved",
            updated_at: "2026-07-30T00:00:00.000Z"
          };
          const hongTrainerRow = {
            id: "hong-trainer-user",
            email: "gusrd1005@gmail.com",
            name: "홍현규",
            nickname: "현규",
            org: "(주)비욘드컴퍼니",
            workplace: "비욘드 피트니스",
            role: "직원",
            primary_work: "",
            secondary_work: "",
            work_hours: "06:00-24:00",
            employment_type: "직원",
            approval_status: "pending",
            updated_at: "2026-07-30T00:02:00.000Z"
          };
          let repaired = false;
          window.__approvalRepairCalls = 0;
          window.supabase = {
            createClient() {
              return {
                rpc(name) {
                  if (name === "repair_profile_approval_queue") {
                    repaired = true;
                    window.__approvalRepairCalls += 1;
                    return Promise.resolve({ data: 1, error: null });
                  }
                  return Promise.resolve({ data: null, error: { message: "unknown rpc " + name } });
                },
                auth: {
                  getSession: () => Promise.resolve({ data: { session: null } }),
                  onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
                  signOut: () => Promise.resolve({ error: null }),
                },
                from(table) {
                  const chain = {
                    select() { return this; },
                    eq() { return this; },
                    in() { return this; },
                    order() { return this; },
                    limit() { return this; },
                    then(resolve, reject) {
                      if (table === "profiles") return Promise.resolve({ data: repaired ? [hongTrainerRow, ownerRow] : [ownerRow], error: null }).then(resolve, reject);
                      return Promise.resolve({ data: [], error: null }).then(resolve, reject);
                    },
                    update() { return this; },
                    maybeSingle: () => Promise.resolve({ data: null, error: null }),
                    insert: () => Promise.resolve({ data: null, error: null }),
                    upsert: () => Promise.resolve({ data: null, error: null }),
                  };
                  return chain;
                },
              };
            },
          };
        })();
      `,
    });
  });
  await page.addInitScript(() => localStorage.clear());
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    await window.eval(`(async () => {
      authState.user = { id: "owner-user", email: "j3010@ymail.com" };
      authState.approvalRows = [];
      authState.approvalRowsLoaded = false;
      authState.approvalRepairTried = false;
      authState.selectedApprovalId = "";
      state.profile = {
        ...state.profile,
        email: "j3010@ymail.com",
        name: "정찬훈",
        nickname: "Benny",
        org: "(주)방주",
        workplace: "본사",
        role: "대표",
        primaryWork: "기획/관리",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: {}
      };
      switchView("settings");
      switchSettingsTab("approval");
      await loadApprovalRequests({ repair: true, manual: true });
    })()`);
  });
  await page.waitForTimeout(200);
  const metrics = await page.evaluate(() => ({
    repairCalls: window.__approvalRepairCalls || 0,
    pendingCount: document.querySelector(".approval-queue-group[data-status='pending'] header span")?.textContent?.trim() || "",
    hasHong: document.querySelector("#approvalRequestList")?.textContent?.includes("홍현규") || false,
    hasFitness: document.querySelector("#approvalRequestList")?.textContent?.includes("비욘드 피트니스") || false,
    selectedTitle: document.querySelector(".approval-request-title")?.textContent?.replace(/\s+/g, " ").trim() || "",
    actionCount: document.querySelector("[data-status='action'] strong")?.textContent?.trim() || "",
  }));
  if (metrics.repairCalls < 1) fail("approval queue should run repair before fetching pending signups", JSON.stringify(metrics));
  if (!metrics.hasHong || !metrics.hasFitness || metrics.actionCount !== "1") {
    fail("approval queue should reveal pending fitness signup after repair", JSON.stringify(metrics));
  }
  if (!metrics.selectedTitle.includes("홍현규")) {
    fail("pending fitness signup should be selected for representative review", JSON.stringify(metrics));
  }
  if (errors.length) fail("approval repair queue page errors", errors.join(" | "));
  await page.close();
}

async function checkApprovalRepairMissingRpcFallsBack(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2(?:\.[^/]*)?\/dist\/umd\/supabase\.js/, async (route) => {
    await route.fulfill({
      contentType: "application/javascript",
      body: `
        (() => {
          const ownerRow = {
            id: "owner-user",
            email: "j3010@ymail.com",
            name: "정찬훈",
            nickname: "Benny",
            org: "(주)방주",
            workplace: "본사",
            role: "대표",
            primary_work: "기획/관리",
            work_hours: "08:00-18:00",
            employment_type: "관리자",
            approval_status: "approved",
            updated_at: "2026-07-30T00:00:00.000Z"
          };
          const pendingRow = {
            id: "pending-user",
            email: "fallback@example.com",
            name: "대기직원",
            nickname: "대기",
            org: "(주)비욘드컴퍼니",
            workplace: "비욘드 피트니스",
            role: "직원",
            primary_work: "",
            secondary_work: "",
            work_hours: "16:00-20:00",
            employment_type: "직원",
            approval_status: "pending",
            updated_at: "2026-07-30T00:02:00.000Z"
          };
          window.__approvalRepairCalls = 0;
          window.supabase = {
            createClient() {
              return {
                rpc(name) {
                  if (name === "repair_profile_approval_queue") {
                    window.__approvalRepairCalls += 1;
                    return Promise.resolve({
                      data: null,
                      error: {
                        code: "PGRST202",
                        message: "Could not find the function public.repair_profile_approval_queue without parameters in the schema cache"
                      }
                    });
                  }
                  return Promise.resolve({ data: null, error: { message: "unknown rpc " + name } });
                },
                auth: {
                  getSession: () => Promise.resolve({ data: { session: null } }),
                  onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
                  signOut: () => Promise.resolve({ error: null }),
                },
                from(table) {
                  const chain = {
                    select() { return this; },
                    eq() { return this; },
                    in() { return this; },
                    order() { return this; },
                    limit() { return this; },
                    then(resolve, reject) {
                      if (table === "profiles") return Promise.resolve({ data: [pendingRow, ownerRow], error: null }).then(resolve, reject);
                      return Promise.resolve({ data: [], error: null }).then(resolve, reject);
                    },
                    update() { return this; },
                    maybeSingle: () => Promise.resolve({ data: null, error: null }),
                    insert: () => Promise.resolve({ data: null, error: null }),
                    upsert: () => Promise.resolve({ data: null, error: null }),
                  };
                  return chain;
                },
              };
            },
          };
        })();
      `,
    });
  });
  await page.addInitScript(() => localStorage.clear());
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    await window.eval(`(async () => {
      authState.user = { id: "owner-user", email: "j3010@ymail.com" };
      authState.approvalRows = [];
      authState.approvalRowsLoaded = false;
      authState.approvalRepairTried = false;
      authState.approvalRepairUnavailable = false;
      authState.selectedApprovalId = "";
      state.profile = {
        ...state.profile,
        email: "j3010@ymail.com",
        name: "정찬훈",
        nickname: "Benny",
        org: "(주)방주",
        workplace: "본사",
        role: "대표",
        primaryWork: "기획/관리",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: {}
      };
      switchView("settings");
      switchSettingsTab("approval");
      await loadApprovalRequests({ repair: true, manual: true });
    })()`);
  });
  await page.waitForTimeout(200);
  const metrics = await page.evaluate(() => ({
    repairCalls: window.__approvalRepairCalls || 0,
    hasFallbackEmployee: document.querySelector("#approvalRequestList")?.textContent?.includes("대기직원") || false,
    actionCount: document.querySelector("[data-status='action'] strong")?.textContent?.trim() || "",
    toast: document.querySelector("#appToast")?.textContent?.trim() || "",
  }));
  if (metrics.repairCalls < 1) fail("missing approval repair rpc should be attempted once", JSON.stringify(metrics));
  if (!metrics.hasFallbackEmployee || metrics.actionCount !== "1") {
    fail("missing approval repair rpc should fall back to visible approval rows", JSON.stringify(metrics));
  }
  if (/승인요청 동기화 실패|schema cache|repair_profile_approval_queue/i.test(metrics.toast)) {
    fail("missing approval repair rpc should not show a scary sync failure toast", JSON.stringify(metrics));
  }
  if (errors.length) fail("missing approval repair rpc fallback page errors", errors.join(" | "));
  await page.close();
}

async function checkDagymPreviousDayGuidanceFlow(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await seedActiveTrainer(page);
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "owner-guidance-qa", email: "j3010@ymail.com" };
      state.profile = {
        ...state.profile,
        authUserId: "owner-guidance-qa",
        email: "j3010@ymail.com",
        name: "정찬훈",
        nickname: "Benny",
        org: "(주)방주",
        workplace: "본사",
        role: "대표",
        primaryWork: "기획/관리",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: { controlTower: true, worklogAll: true }
      };
      state.selectedDateKey = "2026-08-05";
      state.fitnessLogPage = 0;
      state.fitnessLogPageId = "fitness-center";
      state.fitnessDailyGuidance = {};
      state.employeeLogs["2026-08-05"] = {
        ...(state.employeeLogs["2026-08-05"] || {}),
        "beyond-fitness-manager": { ...createEmployeeLog("06:00-24:00"), employeeId: "beyond-fitness-manager", clockIn: "06:00", attendanceStatus: "출근" },
        "fitness-trainer-1": { ...createEmployeeLog("08:00-24:00"), employeeId: "fitness-trainer-1", clockIn: "08:00", attendanceStatus: "출근" },
        "fitness-weekday-info": { ...createEmployeeLog("14:00-20:00"), employeeId: "fitness-weekday-info", clockIn: "14:00", attendanceStatus: "출근" }
      };
      state.dagymDaily = {
        "2026-08-04": {
          ...createDagymDailyRecord("2026-08-04"),
          visits: "120",
          newMembers: "0",
          renewals: "1",
          expiring: "6",
          ptBookings: "8",
          noShows: "2",
          lockerExpiring: "3",
          sales: "450000",
          status: "closed",
          closedAt: "2026-08-04T21:00:00.000Z",
          updatedAt: "2026-08-04T21:00:00.000Z"
        }
      };
      normalizeState();
      generateTodayFitnessGuidance({ silent: true });
      switchView("fitness-log");
    `);
  });
  await page.waitForTimeout(250);
  const representative = await page.evaluate(() => {
    const panel = document.querySelector("#fitnessDailyGuidancePanel");
    return {
      hidden: panel?.hidden ?? true,
      source: document.querySelector("#fitnessDailyGuidanceSubtitle")?.textContent?.trim() || "",
      count: panel?.querySelectorAll(".fitness-guidance-item").length || 0,
      accepts: panel?.querySelectorAll("[data-accept-fitness-guidance]").length || 0,
      unassigned: panel?.querySelectorAll(".status-unassigned").length || 0,
      summary: panel?.querySelector(".fitness-guidance-summary")?.textContent?.replace(/\s+/g, " ").trim() || "",
      fits: !panel || panel.scrollWidth <= panel.clientWidth + 2,
      stored: JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}").fitnessDailyGuidance?.["2026-08-05"]?.length || 0,
    };
  });
  if (representative.hidden || representative.count < 4 || representative.stored !== representative.count) {
    fail("closed previous-day DaGym facts should generate today's guidance", JSON.stringify(representative));
  }
  if (!representative.source.includes("08.04") || representative.accepts || representative.unassigned || !representative.summary.includes("배정") || !representative.fits) {
    fail("representative guidance must assign only active staff, show progress, remain read-only, and fit phone width", JSON.stringify(representative));
  }

  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "trainer-guidance-qa", email: "active-trainer@example.invalid" };
      state.profile = {
        ...state.profile,
        authUserId: "trainer-guidance-qa",
        email: "active-trainer@example.invalid",
        name: "가상트레이너",
        nickname: "가상트레이너",
        org: "비욘드 피트니스",
        workplace: "비욘드 피트니스",
        role: "트레이너",
        primaryWork: "PT 회원관리",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {}
      };
      state.fitnessWritableEmployeeId = "fitness-trainer-1";
      state.selectedEmployeeId = "fitness-trainer-1";
      normalizeState();
      const trainerPage = getFitnessLogPages().findIndex((entry) => entry.id === "fitness-trainer-1");
      state.fitnessLogPage = trainerPage;
      ensureOwnAssignedFitnessGuidanceTasks("2026-08-05");
      renderAll();
    `);
  });
  await page.waitForTimeout(180);
  const outcomeSelect = page.locator("[data-fitness-guidance-status]").first();
  const outcomeNote = page.locator("[data-fitness-guidance-note]").first();
  const saveButton = page.locator("[data-save-fitness-guidance]").first();
  if (await outcomeSelect.count() !== 1 || await outcomeNote.count() !== 1 || await saveButton.count() !== 1) {
    fail("assigned trainer should see mission outcome controls");
  }
  await outcomeSelect.selectOption("other");
  await outcomeNote.fill("회원 일정 확인 후 보강수업으로 재예약");
  await saveButton.click();
  await page.waitForTimeout(150);
  const employee = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("beyond-worklog-state-v1") || "{}");
    const tasks = stored.employeeLogs?.["2026-08-05"]?.["fitness-trainer-1"]?.tasks || [];
    const guidance = stored.fitnessDailyGuidance?.["2026-08-05"] || [];
    return {
      linkedTask: tasks.find((task) => task.guidanceId) || null,
      outcome: guidance.find((item) => item.targetEmployeeId === "fitness-trainer-1")?.status || "",
      resultNote: guidance.find((item) => item.targetEmployeeId === "fitness-trainer-1")?.resultNote || "",
      panelFits: document.querySelector("#fitnessDailyGuidancePanel")?.scrollWidth <= document.querySelector("#fitnessDailyGuidancePanel")?.clientWidth + 2,
    };
  });
  if (!employee.linkedTask?.text?.startsWith("[전일 다짐 미션]") || employee.outcome !== "other" || !employee.resultNote.includes("재예약") || !employee.panelFits) {
    fail("assigned guidance should become a linked task and preserve direct outcome notes", JSON.stringify(employee));
  }
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "owner-guidance-qa", email: "j3010@ymail.com" };
      state.profile = {
        ...state.profile,
        authUserId: "owner-guidance-qa",
        email: "j3010@ymail.com",
        name: "정찬훈",
        org: "(주)방주",
        workplace: "본사",
        role: "대표",
        approvalStatus: "approved",
        accessPreset: "owner",
        permissions: { controlTower: true, worklogAll: true }
      };
      state.fitnessLogPage = 0;
      state.fitnessLogPageId = "fitness-center";
      renderAll();
    `);
  });
  const centerResult = await page.locator("#fitnessDailyGuidancePanel .fitness-guidance-result").allTextContents();
  if (!centerResult.some((text) => text.includes("재예약"))) {
    fail("employee mission outcome should be visible on the center operations view", JSON.stringify(centerResult));
  }
  if (errors.length) fail("DaGym guidance page errors", errors.join(" | "));
  await page.close();
}

async function checkFitnessRosterHoursAndCompactTotals(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "fitness-hours-qa", email: "pjhong0@naver.com" };
      state.profile = {
        ...state.profile,
        authUserId: "fitness-hours-qa",
        email: "pjhong0@naver.com",
        name: "박주홍",
        nickname: "센터장",
        org: "(주)방주 / 비욘드 피트니스 지사",
        workplace: "비욘드 피트니스",
        role: "센터장",
        primaryWork: "운영총괄, PT 수업",
        workHours: "06:00-24:00",
        approvalStatus: "approved",
        accessPreset: "employee",
        permissions: {}
      };
      state.selectedDateKey = "2026-08-04";
      state.fitnessWritableEmployeeId = "beyond-fitness-manager";
      state.selectedEmployeeId = "beyond-fitness-manager";
      authState.approvalRows = [{
        id: "qa-saturday-profile",
        email: "saturday-only@example.com",
        name: "토요 근무자",
        nickname: "토요 근무자",
        org: "(주)방주 / 비욘드 피트니스 지사",
        workplace: "비욘드 피트니스",
        role: "토요 인포",
        primary_work: "토요일 고객응대, 센터관리",
        work_hours: "10:00-18:00",
        weekly_work_hours: { sat: "10:00-18:00" },
        approval_status: "approved"
      }];
      authState.approvalRowsLoaded = true;
      const manager = employees.find((item) => item.id === "beyond-fitness-manager");
      const kim = employees.find((item) => item.id === "fitness-info-kimyoungchae");
      const ida = employees.find((item) => item.id === "fitness-weekday-info-idabin");
      const priorManager = createEmployeeLog(manager, state.profile, "2026-08-03");
      priorManager.fitnessOps.ptRegular = "10";
      priorManager.fitnessOpsManual.ptRegular = true;
      const todayManager = createEmployeeLog(manager, state.profile, "2026-08-04");
      todayManager.employeeId = "fitness-trainer-1";
      todayManager.scheduleUnit = "30";
      todayManager.fitnessOps.ptRegular = "3";
      todayManager.fitnessOpsManual.ptRegular = true;
      const wrongKim = createEmployeeLog(manager, state.profile, "2026-08-04");
      wrongKim.employeeId = "beyond-fitness-manager";
      wrongKim.scheduleUnit = "30";
      const wrongIda = createEmployeeLog(manager, state.profile, "2026-08-04");
      wrongIda.employeeId = "beyond-fitness-manager";
      wrongIda.scheduleUnit = "30";
      state.employeeLogs = {
        "2026-08-03": { "beyond-fitness-manager": priorManager },
        "2026-08-04": {
          "beyond-fitness-manager": todayManager,
          "fitness-info-kimyoungchae": wrongKim,
          "fitness-weekday-info-idabin": wrongIda
        }
      };
      state.fitnessScheduleUnitDefaultApplied = true;
      normalizeState();
      const managerLog = getFitnessEmployeeLogForDate(manager, "2026-08-04");
      const kimLog = getFitnessEmployeeLogForDate(kim, "2026-08-04");
      const idaLog = getFitnessEmployeeLogForDate(ida, "2026-08-04");
      const managerSundayLog = createEmployeeLog(manager, state.profile, "2026-08-02");
      managerSundayLog.scheduleUnit = "60";
      normalizeEmployeeLogRows(managerSundayLog, "2026-08-02");
      const idaSaturdayLog = createEmployeeLog(ida, state.profile, "2026-08-08");
      idaSaturdayLog.scheduleUnit = "60";
      normalizeEmployeeLogRows(idaSaturdayLog, "2026-08-08");
      const kimSundayLog = createEmployeeLog(kim, state.profile, "2026-08-09");
      kimSundayLog.scheduleUnit = "60";
      normalizeEmployeeLogRows(kimSundayLog, "2026-08-09");
      const saturdayOnlyEmployee = getStaffDirectoryEmployees().find((item) => item.sourceProfileId === "qa-saturday-profile");
      const saturdayOnlyId = getEmployeeWorklogId(saturdayOnlyEmployee);
      const fridayLog = createEmployeeLog(saturdayOnlyEmployee, state.profile, "2026-08-07");
      const saturdayLog = createEmployeeLog(saturdayOnlyEmployee, state.profile, "2026-08-08");
      saturdayLog.scheduleUnit = "60";
      normalizeEmployeeLogRows(saturdayLog, "2026-08-08");
      state.employeeLogs["2026-08-07"] = { [saturdayOnlyId]: fridayLog };
      state.employeeLogs["2026-08-08"] = {
        [saturdayOnlyId]: saturdayLog,
        "fitness-weekday-info-idabin": idaSaturdayLog
      };
      state.employeeLogs["2026-08-09"] = { "fitness-info-kimyoungchae": kimSundayLog };
      const fridayOffHours = getOverviewScheduledWorkHours(saturdayOnlyEmployee, "2026-08-07", fridayLog);
      const fridayOffStatus = getAttendanceStatusForLog(saturdayOnlyEmployee, fridayLog, "2026-08-07", new Date("2026-08-08T12:00:00+09:00"));
      const fridayOffTimes = fridayLog.schedule.map((entry) => entry.time);
      const fridayOffWarnings = getFitnessReportAttendanceWarnings([{ employee: saturdayOnlyEmployee, log: fridayLog }], "2026-08-07", new Date("2026-08-08T12:00:00+09:00"));
      fridayLog.workHoursOverride = getEmployeeSubstituteWorkHours(saturdayOnlyId, state.profile);
      normalizeEmployeeLogRows(fridayLog, "2026-08-07");
      const plannedSubstitute = {
        hours: getEmployeeWorkHours(saturdayOnlyId, state.profile, "2026-08-07"),
        times: fridayLog.schedule.map((entry) => entry.time),
        blankRows: fridayLog.schedule.every((entry) => !getScheduleEntryText(entry))
      };
      fridayLog.workHoursOverride = "";
      normalizeEmployeeLogRows(fridayLog, "2026-08-07");
      fridayLog.clockIn = "09:35";
      fridayLog.attendanceStatus = "출근";
      fridayLog.attendanceStep = "in";
      normalizeEmployeeLogRows(fridayLog, "2026-08-07");
      const substituteActive = {
        status: getAttendanceStatusForLog(saturdayOnlyEmployee, fridayLog, "2026-08-07", new Date("2026-08-08T12:00:00+09:00")),
        overview: getOverviewWorkStatus(saturdayOnlyEmployee, fridayLog, "2026-08-07", new Date("2026-08-08T12:00:00+09:00")).label,
        times: fridayLog.schedule.map((entry) => entry.time)
      };
      fridayLog.clockOut = "13:20";
      fridayLog.attendanceStatus = "퇴근";
      fridayLog.attendanceStep = "out";
      normalizeEmployeeLogRows(fridayLog, "2026-08-07");
      const saturdayLabor = buildMonthlyLaborSummary(saturdayOnlyId, saturdayOnlyEmployee, "2026-08");
      window.__fitnessRosterHoursQA = {
        manager: { id: managerLog.employeeId, unit: managerLog.scheduleUnit, times: managerLog.schedule.map((entry) => entry.time) },
        managerSunday: { hours: getOverviewScheduledWorkHours(manager, "2026-08-02", managerSundayLog), times: managerSundayLog.schedule.map((entry) => entry.time) },
        kim: {
          monday: {
            id: kimLog.employeeId,
            hours: getOverviewScheduledWorkHours(kim, "2026-08-04", kimLog),
            times: kimLog.schedule.map((entry) => entry.time),
            warnings: getFitnessReportAttendanceWarnings([{ employee: kim, log: kimLog }], "2026-08-04", new Date("2026-08-05T12:00:00+09:00")).length
          },
          sunday: {
            hours: getOverviewScheduledWorkHours(kim, "2026-08-09", kimSundayLog),
            times: getFitnessEmployeeLogForDate(kim, "2026-08-09").schedule.map((entry) => entry.time)
          }
        },
        ida: {
          monday: {
            id: idaLog.employeeId,
            hours: getOverviewScheduledWorkHours(ida, "2026-08-04", idaLog),
            times: idaLog.schedule.map((entry) => entry.time),
            warnings: getFitnessReportAttendanceWarnings([{ employee: ida, log: idaLog }], "2026-08-04", new Date("2026-08-05T12:00:00+09:00")).length
          },
          saturday: {
            hours: getOverviewScheduledWorkHours(ida, "2026-08-08", idaSaturdayLog),
            times: getFitnessEmployeeLogForDate(ida, "2026-08-08").schedule.map((entry) => entry.time)
          }
        },
        saturdayOnly: {
          fridayHours: fridayOffHours,
          fridayStatus: fridayOffStatus,
          fridayTimes: fridayOffTimes,
          fridayWarnings: fridayOffWarnings.length,
          fridayScheduled: saturdayLabor.dayRows.find((row) => row.dateKey === "2026-08-07")?.scheduled,
          plannedSubstitute,
          substituteActive,
          substituteDone: {
            status: getAttendanceStatusForLog(saturdayOnlyEmployee, fridayLog, "2026-08-07", new Date("2026-08-08T12:00:00+09:00")),
            overview: getOverviewWorkStatus(saturdayOnlyEmployee, fridayLog, "2026-08-07", new Date("2026-08-08T12:00:00+09:00")).label,
            times: fridayLog.schedule.map((entry) => entry.time),
            worked: saturdayLabor.dayRows.find((row) => row.dateKey === "2026-08-07")?.worked,
            laborStatus: saturdayLabor.dayRows.find((row) => row.dateKey === "2026-08-07")?.status
          },
          saturdayHours: getOverviewScheduledWorkHours(saturdayOnlyEmployee, "2026-08-08", saturdayLog),
          saturdayTimes: saturdayLog.schedule.map((entry) => entry.time),
          saturdayScheduled: saturdayLabor.dayRows.find((row) => row.dateKey === "2026-08-08")?.scheduled
        }
      };
      state.fitnessLogPage = getFitnessLogPages().findIndex((entry) => entry.id === "beyond-fitness-manager");
      switchView("fitness-log");
    `);
  });
  await page.waitForTimeout(220);
  const metrics = await page.evaluate(() => ({
    schedules: window.__fitnessRosterHoursQA,
    summaryValues: [...document.querySelectorAll("#fitnessOpsSummaryButton .ops-summary-metric strong")].map((node) => node.textContent.trim()),
    monthlyPanelHidden: document.querySelector("#fitnessPersonalMonthSummary")?.hidden ?? false,
    summaryFits: document.querySelector("#fitnessOpsSummaryButton")?.scrollWidth <= document.querySelector("#fitnessOpsSummaryButton")?.clientWidth + 2,
  }));
  const expected = [
    ["manager", "beyond-fitness-manager", "06:00", "24:00", 19],
  ];
  expected.forEach(([key, id, first, last, count]) => {
    const item = metrics.schedules?.[key];
    if (item?.id !== id || item?.unit !== "60" || item?.times?.[0] !== first || item?.times?.at(-1) !== last || item?.times?.length !== count) {
      fail("fitness schedule should follow each employee's roster hours", `${key}: ${JSON.stringify(item)}`);
    }
  });
  const managerSunday = metrics.schedules?.managerSunday;
  if (managerSunday?.hours !== "06:00-24:00" || managerSunday?.times?.[0] !== "06:00" || managerSunday?.times?.at(-1) !== "24:00" || managerSunday?.times?.length !== 19) {
    fail("fitness manager should use 06:00-24:00 on all seven days", JSON.stringify(managerSunday));
  }
  const ida = metrics.schedules?.ida;
  const kim = metrics.schedules?.kim;
  if (ida?.monday?.id !== "fitness-weekday-info-idabin" || ida?.monday?.hours !== "휴무" || ida?.monday?.times?.length !== 0 || ida?.monday?.warnings !== 0
    || ida?.saturday?.hours !== "16:00-20:00" || ida?.saturday?.times?.[0] !== "16:00" || ida?.saturday?.times?.at(-1) !== "20:00" || ida?.saturday?.times?.length !== 5) {
    fail("Idabin should be recognized only as the Saturday information-desk worker", JSON.stringify(ida));
  }
  if (kim?.monday?.id !== "fitness-info-kimyoungchae" || kim?.monday?.hours !== "휴무" || kim?.monday?.times?.length !== 0 || kim?.monday?.warnings !== 0
    || kim?.sunday?.hours !== "10:00-18:00" || kim?.sunday?.times?.[0] !== "10:00" || kim?.sunday?.times?.at(-1) !== "18:00" || kim?.sunday?.times?.length !== 9) {
    fail("Kim Youngchae should be recognized only as the Sunday information-desk worker", JSON.stringify(kim));
  }
  const saturdayOnly = metrics.schedules?.saturdayOnly;
  if (saturdayOnly?.fridayHours !== "휴무" || saturdayOnly?.fridayStatus !== "휴무" || saturdayOnly?.fridayTimes?.length !== 0 || saturdayOnly?.fridayWarnings !== 0 || saturdayOnly?.fridayScheduled !== 0
    || saturdayOnly?.saturdayHours !== "10:00-18:00" || saturdayOnly?.saturdayTimes?.[0] !== "10:00" || saturdayOnly?.saturdayTimes?.at(-1) !== "18:00"
    || saturdayOnly?.saturdayTimes?.length !== 9 || saturdayOnly?.saturdayScheduled !== 480) {
    fail("worklog, attendance, and center labor views should share each employee's weekly hours", JSON.stringify(saturdayOnly));
  }
  if (saturdayOnly?.plannedSubstitute?.hours !== "10:00-18:00"
    || saturdayOnly?.plannedSubstitute?.times?.[0] !== "10:00"
    || saturdayOnly?.plannedSubstitute?.times?.at(-1) !== "18:00"
    || saturdayOnly?.plannedSubstitute?.times?.length !== 9
    || !saturdayOnly?.plannedSubstitute?.blankRows) {
    fail("off-day substitute-work planning should create blank rows from the employee's configured hours", JSON.stringify(saturdayOnly?.plannedSubstitute));
  }
  if (saturdayOnly?.substituteActive?.status !== "대체근무" || saturdayOnly?.substituteActive?.overview !== "대체근무중"
    || saturdayOnly?.substituteActive?.times?.join("|") !== "09:00"
    || saturdayOnly?.substituteDone?.status !== "대체근무 완료" || saturdayOnly?.substituteDone?.overview !== "대체근무"
    || saturdayOnly?.substituteDone?.times?.join("|") !== "09:00|10:00|11:00|12:00|13:00"
    || saturdayOnly?.substituteDone?.worked !== 225 || saturdayOnly?.substituteDone?.laborStatus !== "대체근무 완료") {
    fail("off-day attendance should become substitute work and open only the actual attendance time range", JSON.stringify(saturdayOnly));
  }
  if (metrics.summaryValues[0] !== "3/13" || metrics.summaryValues.length !== 5 || !metrics.monthlyPanelHidden || !metrics.summaryFits) {
    fail("fitness totals should use compact today/month notation without another panel", JSON.stringify(metrics));
  }
  if (errors.length) fail("fitness roster hours page errors", errors.join(" | "));
  await page.close();
}

async function checkDagymDirectReportImport(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  let directSyncRequest = null;
  await page.route("**/api/dagym-sync", async (route) => {
    directSyncRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        provider: "dagym-manager",
        dateKey: "2026-08-08",
        syncedAt: "2026-08-08T12:30:00.000Z",
        metrics: { visits: 132, newMembers: 5, renewals: 8, expiring: 10, ptBookings: 16, noShows: 1, lockerExpiring: 4, sales: 1380000 },
      }),
    });
  });
  const result = await page.evaluate(() => {
    window.eval(`
      authState.user = { id: "fitness-import-qa", email: "pjhong0@naver.com" };
      state.profile = {
        ...state.profile,
        authUserId: "fitness-import-qa",
        email: "pjhong0@naver.com",
        name: "박주홍",
        nickname: "센터장",
        org: "(주)비욘드컴퍼니",
        workplace: "비욘드 피트니스",
        role: "센터장",
        primaryWork: "피트니스 운영총괄",
        approvalStatus: "approved"
      };
      state.selectedDateKey = "2026-08-08";
      state.dagymDaily = {};
      applyDagymImport(
        "오늘 출석,128\\n신규 등록,4\\n재등록,7\\n만료 예정,11\\nPT 예약,15\\n노쇼/취소,2\\n락커 만료,3\\n결제/매출,1,250,000",
        { source: "file", fileName: "dagym-daily-2026-08-08.csv" }
      );
      switchView("fitness-log");
      state.fitnessLogPageId = "fitness-center";
      renderFitnessCenterDaily();
    `);
    const record = state.dagymDaily["2026-08-08"];
    const actions = document.querySelector(".dagym-actions");
    return {
      values: [record.visits, record.newMembers, record.renewals, record.expiring, record.ptBookings, record.noShows, record.lockerExpiring, record.sales],
      source: record.importSource,
      fileName: record.importFileName,
      importedAt: record.importedAt,
      meta: document.getElementById("dagymImportMeta")?.textContent?.trim() || "",
      actionOverflow: actions ? actions.scrollWidth - actions.clientWidth : 0,
    };
  });
  const expected = ["128", "4", "7", "11", "15", "2", "3", "1250000"];
  if (JSON.stringify(result.values) !== JSON.stringify(expected)
    || result.source !== "file"
    || result.fileName !== "dagym-daily-2026-08-08.csv"
    || !result.importedAt
    || !result.meta.includes("dagym-daily-2026-08-08.csv")
    || result.actionOverflow > 2) {
    fail("DaGym report import should map daily metrics and fit the phone layout", JSON.stringify(result));
  }
  const directResult = await page.evaluate(async () => {
    return window.eval(`(async () => {
      authState.session = { access_token: "dagym-direct-sync-qa-token" };
      const ok = await syncDagymDirect();
      const record = state.dagymDaily["2026-08-08"];
      return {
        ok,
        values: [record.visits, record.newMembers, record.renewals, record.expiring, record.ptBookings, record.noShows, record.lockerExpiring, record.sales],
        source: record.importSource,
        syncMode: record.syncMode,
        providerUpdatedAt: record.providerUpdatedAt,
        meta: document.getElementById("dagymImportMeta")?.textContent?.trim() || "",
      };
    })()`);
  });
  const expectedDirect = ["132", "5", "8", "10", "16", "1", "4", "1380000"];
  if (!directResult.ok
    || JSON.stringify(directResult.values) !== JSON.stringify(expectedDirect)
    || directResult.source !== "direct"
    || directResult.syncMode !== "direct"
    || !directResult.providerUpdatedAt
    || !directResult.meta.includes("다짐 직접 동기화")
    || directSyncRequest?.dateKey !== "2026-08-08") {
    fail("DaGym server sync should replace aggregate metrics without exposing member data", JSON.stringify({ directResult, directSyncRequest }));
  }
  if (errors.length) fail("DaGym direct import page errors", errors.join(" | "));
  await page.close();
}

async function checkDagymTrainerScheduleProjection(browser) {
  const { page, errors } = await openPage(browser, { width: 1024, height: 768 });
  await seedActiveTrainer(page);
  const result = await page.evaluate(() => window.eval(`(() => {
    authState.user = { id: "dagym-owner-qa", email: "j3010@ymail.com" };
    state.profile = {
      ...state.profile,
      authUserId: "dagym-owner-qa",
      email: "j3010@ymail.com",
      name: "대표",
      role: "대표",
      approvalStatus: "approved"
    };
    const trainer = findEmployeeRecordById("fitness-trainer-1");
    const previousNickname = trainer.nickname;
    trainer.nickname = "홍트";
    const tomorrow = parseDateKey(todayKey);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowKey = formatDateKey(tomorrow);
    const yesterday = parseDateKey(todayKey);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    const rows = [
      { id: "dagym-manager-future", trainer_name: "센터장 박주홍", trainer_employee_id: "beyond-fitness-manager", scheduled_at: tomorrowKey + "T09:00:00+09:00", session_type: "paid", status: "scheduled", active: true },
      { id: "dagym-trainer-future", trainer_name: "홍트 코치님", trainer_employee_id: "fitness-trainer-1", scheduled_at: tomorrowKey + "T10:00:00+09:00", session_type: "free", status: "scheduled", active: true },
      { id: "dagym-external-id", trainer_name: "박주홍 센터장", trainer_employee_id: "dagym-instructor-park-opaque", scheduled_at: tomorrowKey + "T12:00:00+09:00", session_type: "paid", status: "scheduled", active: true },
      { id: "dagym-past", trainer_name: "박주홍", trainer_employee_id: "beyond-fitness-manager", scheduled_at: yesterdayKey + "T09:00:00+09:00", session_type: "paid", status: "scheduled", active: true },
      { id: "dagym-conflict", trainer_name: "박주홍", trainer_employee_id: "fitness-trainer-1", scheduled_at: tomorrowKey + "T11:00:00+09:00", session_type: "paid", status: "scheduled", active: true }
    ];
    applyDagymPtScheduleMonth(rows, tomorrowKey);
    const sourceIds = (employeeId, dateKey) => getEmployeeLogForDate(employeeId, dateKey).schedule
      .flatMap((entry) => entry.items || [])
      .filter((item) => item.source === "dagym-monthly-pt")
      .map((item) => item.sourceId)
      .sort();
    const metrics = {
      managerFuture: sourceIds("beyond-fitness-manager", tomorrowKey),
      trainerFuture: sourceIds("fitness-trainer-1", tomorrowKey),
      managerPast: sourceIds("beyond-fitness-manager", yesterdayKey),
      trainerPast: sourceIds("fitness-trainer-1", yesterdayKey)
    };
    trainer.nickname = previousNickname;
    return metrics;
  })()`));
  if (result.managerFuture.join("|") !== "dagym-external-id|dagym-manager-future"
    || result.trainerFuture.join("|") !== "dagym-trainer-future"
    || result.managerPast.length
    || result.trainerPast.length) {
    fail("DaGym monthly lessons should map exact trainer names and nicknames only to future owner worklogs", JSON.stringify(result));
  }
  if (errors.length) fail("DaGym trainer schedule projection page errors", errors.join(" | "));
  await page.close();
}

async function checkDagymTrainerScheduleMissingWarning(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  const raw = await page.evaluate(() => window.eval(`(() => {
    const dateKey = getDagymScheduleKstParts(new Date()).dateKey;
    const monthKey = dateKey.slice(0, 7);
    authState.user = { id: "dagym-warning-qa", email: "pjhong0@naver.com" };
    state.profile = {
      ...state.profile,
      authUserId: "dagym-warning-qa",
      email: "pjhong0@naver.com",
      org: "(주)비욘드컴퍼니",
      workplace: "비욘드 피트니스",
      role: "센터장",
      name: "박주홍",
      nickname: "박주홍",
      approvalStatus: "approved"
    };
    state.selectedDateKey = dateKey;
    state.fitnessWritableEmployeeId = "beyond-fitness-manager";
    state.selectedEmployeeId = "beyond-fitness-manager";
    state.fitnessLogPageId = "beyond-fitness-manager";
    authState.dagymPtScheduleMonthCache.set(monthKey, { rows: [], loadedAt: Date.now() });
    renderFitnessDagymScheduleWarning(getCurrentFitnessLogPage());
    const warning = document.getElementById("fitnessDagymScheduleWarning");
    const missingWarning = !warning.hidden && warning.textContent.includes("수업 시간표 확인 필요");

    authState.dagymPtScheduleMonthCache.set(monthKey, {
      rows: [{
        id: "dagym-warning-registered",
        trainer_name: "박주홍 센터장",
        trainer_employee_id: "dagym-opaque-park-id",
        scheduled_at: dateKey + "T09:00:00+09:00",
        active: true
      }],
      loadedAt: Date.now()
    });
    renderFitnessDagymScheduleWarning(getCurrentFitnessLogPage());
    const registeredScheduleHidesWarning = warning.hidden;

    authState.user = { id: "dagym-warning-representative", email: "j3010@ymail.com" };
    state.profile = {
      ...state.profile,
      authUserId: "dagym-warning-representative",
      email: "j3010@ymail.com",
      role: "대표",
      name: "대표"
    };
    authState.dagymPtScheduleMonthCache.set(monthKey, { rows: [], loadedAt: Date.now() });
    renderFitnessDagymScheduleWarning(getCurrentFitnessLogPage());
    const representativeViewHidesWarning = warning.hidden;
    return JSON.stringify({ missingWarning, registeredScheduleHidesWarning, representativeViewHidesWarning });
  })()`));
  const result = JSON.parse(raw);
  if (!result.missingWarning || !result.registeredScheduleHidesWarning || !result.representativeViewHidesWarning) {
    fail("DaGym missing schedule warning should target only the trainer's own worklog and disappear after schedule registration", raw);
  }
  if (errors.length) fail("DaGym missing schedule warning page errors", errors.join(" | "));
  await page.close();
}

async function checkLaborLeaveWorkflow(browser) {
  const { page, errors } = await openPage(browser, { width: 390, height: 844 });
  const result = await page.evaluate(() => window.eval(`(() => {
    const employee = employees.find((item) => item.id === "bangju-finance-assistant");
    authState.user = { id: "owner-leave-qa", email: "j3010@ymail.com" };
    state.profile = {
      ...state.profile,
      authUserId: "owner-leave-qa",
      email: "j3010@ymail.com",
      name: "대표",
      role: "대표",
      approvalStatus: "approved"
    };
    state.laborLeaveRequests = [
      { id: "leave-full", userId: "employee-a", employeeId: employee.id, employeeName: employee.name, leaveType: "annual", startDate: "2026-08-10", endDate: "2026-08-10", status: "approved", requestedAt: "2026-08-08T01:00:00Z" },
      { id: "leave-half", userId: "employee-a", employeeId: employee.id, employeeName: employee.name, leaveType: "morning-half", startDate: "2026-08-11", endDate: "2026-08-11", status: "approved", requestedAt: "2026-08-08T02:00:00Z" },
      { id: "leave-hourly", userId: "employee-a", employeeId: employee.id, employeeName: employee.name, leaveType: "hourly", startDate: "2026-08-12", endDate: "2026-08-12", startTime: "10:00", endTime: "12:00", status: "approved", requestedAt: "2026-08-08T03:00:00Z" },
      { id: "leave-pending", userId: "employee-a", employeeId: employee.id, employeeName: employee.name, leaveType: "sick", startDate: "2026-08-13", endDate: "2026-08-13", reason: "진료", status: "pending", requestedAt: "2026-08-08T04:00:00Z" }
    ].map(normalizeLaborLeaveRequest);
    state.employeeLogs["2026-08-10"] = { [employee.id]: createEmployeeLog(employee, state.profile, "2026-08-10") };
    state.employeeLogs["2026-08-11"] = { [employee.id]: createEmployeeLog(employee, state.profile, "2026-08-11") };
    state.employeeLogs["2026-08-12"] = { [employee.id]: createEmployeeLog(employee, state.profile, "2026-08-12") };
    const fullLog = state.employeeLogs["2026-08-10"][employee.id];
    const halfLog = state.employeeLogs["2026-08-11"][employee.id];
    const hourlyLog = state.employeeLogs["2026-08-12"][employee.id];
    fullLog.scheduleUnit = halfLog.scheduleUnit = hourlyLog.scheduleUnit = "60";
    normalizeEmployeeLogRows(fullLog, "2026-08-10");
    normalizeEmployeeLogRows(halfLog, "2026-08-11");
    normalizeEmployeeLogRows(hourlyLog, "2026-08-12");
    const labor = buildMonthlyLaborSummary(employee.id, employee, "2026-08");
    const host = document.getElementById("attendanceList");
    host.innerHTML = renderLaborLeaveWorkspace(employee);
    const workspace = document.getElementById("laborLeaveWorkspace");
    return JSON.stringify({
      fullHours: getOverviewScheduledWorkHours(employee, "2026-08-10", fullLog),
      fullStatus: getAttendanceStatusForLog(employee, fullLog, "2026-08-10", new Date("2026-08-11T12:00:00+09:00")),
      fullOverview: getOverviewWorkStatus(employee, fullLog, "2026-08-10", new Date("2026-08-11T12:00:00+09:00")).label,
      fullTimes: fullLog.schedule.map((entry) => entry.time),
      fullWarnings: getFitnessReportAttendanceWarnings([{ employee, log: fullLog }], "2026-08-10", new Date("2026-08-11T12:00:00+09:00")).length,
      halfHours: getOverviewScheduledWorkHours(employee, "2026-08-11", halfLog),
      halfTimes: halfLog.schedule.map((entry) => entry.time),
      hourlyTimes: hourlyLog.schedule.map((entry) => entry.time),
      leaveDays: labor.leaveDays,
      absenceCount: labor.absenceCount,
      pendingButtons: workspace.querySelectorAll('[data-leave-decision]').length,
      fits: workspace.scrollWidth <= workspace.clientWidth + 2
    });
  })()`));
  const metrics = JSON.parse(result);
  if (metrics.fullHours !== "휴무" || metrics.fullStatus !== "연차" || metrics.fullOverview !== "연차" || metrics.fullTimes.length || metrics.fullWarnings !== 0
    || metrics.halfHours !== "13:00-18:00" || metrics.halfTimes[0] !== "13:00" || metrics.halfTimes.at(-1) !== "18:00"
    || metrics.hourlyTimes.includes("10:00") || metrics.hourlyTimes.includes("11:00")
    || metrics.leaveDays !== 1.75 || metrics.absenceCount !== 0 || metrics.pendingButtons !== 2 || !metrics.fits) {
    fail("approved leave should adjust attendance, schedule, labor totals, and mobile approval UI", JSON.stringify(metrics));
  }
  if (errors.length) fail("labor leave workflow page errors", errors.join(" | "));
  await page.close();
}

async function checkUnifiedCommandPalette(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.eval(`
    authState.user = { id: "qa-command-owner", email: "j3010@ymail.com" };
    state.profile = { ...state.profile, email: "j3010@ymail.com", role: "대표", name: "정찬훈", approvalStatus: "approved", permissions: {} };
    normalizeState();
    switchView("worklog-overview");
    openGlobalCommandPalette();
  `));
  await page.waitForTimeout(120);
  await page.fill("#globalCommandInput", "이다빈");
  await page.waitForTimeout(100);
  const metrics = await page.evaluate(() => {
    const palette = document.getElementById("globalCommandPalette");
    const rect = palette?.getBoundingClientRect();
    return {
      hidden: palette?.hidden ?? true,
      resultCount: document.querySelectorAll("#globalCommandList [data-global-command-index]").length,
      text: document.getElementById("globalCommandList")?.textContent?.replace(/\s+/g, " ").trim() || "",
      inViewport: Boolean(rect && rect.left >= 0 && rect.right <= window.innerWidth && rect.top >= 0 && rect.bottom <= window.innerHeight),
    };
  });
  if (metrics.hidden || metrics.resultCount < 1 || !metrics.text.includes("이다빈") || !metrics.inViewport) {
    fail("unified command palette should find an employee without clipping", JSON.stringify(metrics));
  }
  await page.click("#globalCommandList [data-global-command-index]");
  await page.waitForTimeout(180);
  const destination = await page.evaluate(() => ({
    view: document.body.dataset.activeView,
    employeeId: state.selectedEmployeeId,
    paletteHidden: document.getElementById("globalCommandPalette")?.hidden,
  }));
  if (destination.view !== "fitness-log" || destination.employeeId !== "fitness-weekday-info-idabin" || !destination.paletteHidden) {
    fail("employee command should open the correct worklog", JSON.stringify(destination));
  }
  if (errors.length) fail("unified command palette page errors", errors.join(" | "));
  await page.close();
}

async function checkFitnessPaidPtCanonicalLedger(browser) {
  const { page, errors } = await openPage(browser, { width: 1180, height: 820 });
  await seedActiveTrainer(page);
  const raw = await page.evaluate(() => window.eval(`(() => {
    const manager = getFitnessCenterEmployees().find((employee) => isFitnessManagerRosterIdentity(employee));
    const trainer = getFitnessCenterEmployees().find((employee) => /가상트레이너/.test(employee.name || employee.nickname || ""));
    if (!manager || !trainer) return JSON.stringify({ missingRoster: true });

    const makeLog = (employee, dateKey) => {
      const log = createEmployeeLog(employee, state.profile, dateKey);
      log.schedule = [];
      log.fitnessOps = createFitnessOps();
      log.fitnessOpsManual = createFitnessOpsManual();
      state.employeeLogs[dateKey] = { ...(state.employeeLogs[dateKey] || {}), [getEmployeeWorklogId(employee)]: log };
      return log;
    };
    const addPt = (log, time, memberName, sourceId = "") => {
      log.schedule.push({
        time,
        text: memberName + " PT 수업",
        items: [{ type: "유료PT", text: memberName + " PT 수업", memberName, sourceId }],
        status: "예정",
        mergeDown: false,
      });
    };

    const managerAug1 = makeLog(manager, "2026-08-01");
    addPt(managerAug1, "09:00", "회원A", "paper-a");
    managerAug1.fitnessOps.ptRegular = "1";
    managerAug1.fitnessOpsManual.ptRegular = true;

    const managerAug2 = makeLog(manager, "2026-08-02");
    addPt(managerAug2, "10:00", "회원B", "app-b");
    addPt(managerAug2, "10:00", "회원B", "app-b");

    const managerAug3 = makeLog(manager, "2026-08-03");
    addPt(managerAug3, "11:00", "회원C", "paper-c");
    managerAug3.fitnessOps.ptRegular = "3";
    managerAug3.fitnessOpsManual.ptRegular = true;

    makeLog(trainer, "2026-08-01");
    const trainerId = getEmployeeWorklogId(trainer);
    authState.dagymPtScheduleMonthCache.set("2026-08", {
      rows: [
        { id: "dagym-1", trainer_name: trainer.name, trainer_employee_id: trainerId, member_name: "회원D", scheduled_at: "2026-08-01T19:00:00+09:00", session_type: "paid", status: "completed", active: true },
        { id: "dagym-1", trainer_name: trainer.name, trainer_employee_id: trainerId, member_name: "회원D", scheduled_at: "2026-08-01T19:00:00+09:00", session_type: "paid", status: "completed", active: true },
        { id: "dagym-2", trainer_name: trainer.name, trainer_employee_id: trainerId, member_name: "회원E", scheduled_at: "2026-08-01T20:00:00+09:00", session_type: "paid", status: "no-show", active: true },
        { id: "dagym-3", trainer_name: trainer.name, trainer_employee_id: trainerId, member_name: "회원F", scheduled_at: "2026-08-01T21:00:00+09:00", session_type: "paid", status: "scheduled", active: true },
      ],
    });

    const ledger = buildFitnessPaidPtLedger([manager, trainer], "2026-08", "2026-08-03");
    const managerRow = getFitnessPtLedgerEmployeeRow(ledger, manager);
    const trainerRow = getFitnessPtLedgerEmployeeRow(ledger, trainer);
    return JSON.stringify({
      managerPaid: managerRow?.paid,
      trainerPaid: trainerRow?.paid,
      centerPaid: ledger.totals.paid,
      duplicateRows: ledger.audit.duplicateRows,
      excludedRows: ledger.audit.excludedRows,
      manualDays: ledger.audit.manualDays,
      managerAug2: managerRow?.byDate?.["2026-08-02"]?.paid,
      managerAug3: managerRow?.byDate?.["2026-08-03"]?.paid,
    });
  })()`));
  const result = JSON.parse(raw);
  if (result.missingRoster || result.managerPaid !== 5 || result.trainerPaid !== 2 || result.centerPaid !== 7
    || result.managerAug2 !== 1 || result.managerAug3 !== 3 || result.duplicateRows < 1
    || result.excludedRows !== 1 || result.manualDays !== 2) {
    fail("paid PT canonical ledger must deduplicate app/DaGym rows, exclude pending lessons, and honor paper-confirmed counts", raw);
  }
  if (errors.length) fail("paid PT canonical ledger page errors", errors.join(" | "));
  await page.close();
}

async function checkStaffParticipationManagement(browser) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 1000 }]) {
    const page = await browser.newPage({ viewport });
    await page.route(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2(?:\.[^/]*)?\/dist\/umd\/supabase\.js/, async route => route.fulfill({ contentType: "application/javascript", body: `
      window.supabase = { createClient() { return {
        auth: { getSession: async()=>({data:{session:null}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}) },
        from() { return {
          update(payload) {
            window.__profilePayload=payload;
            this.maybeSingle=async()=>({data:{id:window.__participationRow.id}});
            return this;
          },
          select(){return this},eq(){return this},in(){return this},order(){return this},limit(){return this},maybeSingle:async()=>({data:null}),then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject)} }; },
        async rpc(name, args) {
          if(name !== 'set_staff_worklog_participation') return {data:[],error:null};
          window.__participationCalls = (window.__participationCalls || 0)+1;
          if(window.__staleResponse) return {data:window.__participationRow,error:null};
          if(window.__rejectParticipation) return {data:null,error:{message:'denied'}};
          window.__participationRow = { ...window.__participationRow, worklog_status:args.target_status, worklog_participation_mode:args.target_mode, worklog_excluded_from:args.effective_from, worklog_excluded_until:args.effective_until, worklog_status_reason:args.change_reason };
          return {data:window.__participationRow,error:null};
        }
      }; } };
    ` }));
    await page.goto(target, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => window.eval(`(() => {
      authState.user={id:"qa-manager",email:"manager@example.com"};
      state.profile={...defaultProfile,name:"관리자",role:"직원",email:"manager@example.com",org:"(주)방주",approvalStatus:"approved",accessPreset:"operations_admin",permissions:{staffManage:true}};
      window.__participationRow={id:"qa-member",name:"상태검증",email:"member@example.com",role:"직원",org:"(주)방주",workplace:"재무",approval_status:"approved",worklog_status:"active"};
      authState.approvalRows=[window.__participationRow];
      authState.approvalRowsLoaded=true;
      state.staffMasterTab="participation"; state.staffMasterSite="all";
      switchView("staff"); renderStaffMaster();
    })()`));
    await page.click('[data-staff-participation-id="profile-qa-member"]');
    await page.selectOption('[data-staff-edit-field="worklogStatus"]', "sick_leave");
    await page.selectOption('[data-staff-edit-field="worklogParticipationMode"]', "included");
    await page.fill('[data-staff-edit-field="worklogExcludedFrom"]', "2026-10-01");
    await page.fill('[data-staff-edit-field="worklogStatusReason"]', "병가 중 업무일지 참여 요청");
    await page.click('[data-staff-participation-save]');
    await page.waitForFunction(() => document.getElementById('staffParticipationSaveStatus')?.textContent.includes('저장되었습니다'));
    const saved = await page.evaluate(() => window.eval(`(() => {
      const employee=getStaffDirectoryEmployees().find(e=>e.sourceProfileId==='qa-member');
      const participation=getEmployeeWorklogParticipation(employee,todayKey);
      return {status:employee.worklogStatus,mode:employee.worklogParticipationMode,participating:participation.participating,overflow:document.documentElement.scrollWidth-window.innerWidth};
    })()`));
    if(saved.status!=='sick_leave'||saved.mode!=='included'||!saved.participating||saved.overflow>2) fail('manager participation save',JSON.stringify({viewport,...saved}));
    // A failed server update must not change the locally displayed status.
    await page.evaluate(() => { window.__rejectParticipation=true; });
    await page.selectOption('[data-staff-edit-field="worklogParticipationMode"]', "excluded");
    await page.click('[data-staff-participation-save]');
    await page.waitForFunction(() => document.getElementById('staffParticipationSaveStatus')?.textContent.includes('저장하지 못했습니다'));
    const permissions=await page.evaluate(()=>window.eval(`(() => {
      const mode=getStaffDirectoryEmployees().find(e=>e.sourceProfileId==='qa-member').worklogParticipationMode;
      const manualExcluded=!getEmployeeWorklogParticipation({worklogStatus:'active',worklogParticipationMode:'excluded'},todayKey).participating;
      const resignedExcluded=!getEmployeeWorklogParticipation({worklogStatus:'resigned',worklogParticipationMode:'included'},todayKey).participating;
      state.profile={...state.profile,accessPreset:'employee',permissions:{}};
      const employeeDenied=!canManageStaffWorklogParticipation()&&!getVisibleStaffMasterTabs().some(([key])=>key==='participation');
      state.profile={...state.profile,accessPreset:'operations_admin',permissions:{staffManage:false}};
      const revokedDenied=!canManageStaffWorklogParticipation();
      state.profile={...state.profile,role:'대표',email:'j3010@ymail.com'};authState.user.email='j3010@ymail.com';
      return {mode,manualExcluded,resignedExcluded,employeeDenied,revokedDenied,representativeAllowed:canManageStaffWorklogParticipation()};
    })()`));
    if(permissions.mode!=='included'||!permissions.manualExcluded||!permissions.resignedExcluded||!permissions.employeeDenied||!permissions.revokedDenied||!permissions.representativeAllowed) fail('participation permissions',JSON.stringify(permissions));
    // Representative: both save buttons must persist status; stale local mirrors must not reactivate it.
    await page.evaluate(() => window.eval(`(() => {
      window.__rejectParticipation=false;
      window.__participationCalls=0;
      window.__participationRow={...window.__participationRow,worklog_status:"active",worklog_participation_mode:"auto",worklog_excluded_from:null,worklog_status_reason:""};
      authState.approvalRows=[window.__participationRow];
      state.employeeDirectoryOverrides={};
      openStaffDetail("profile-qa-member");
    })()`));
    await page.selectOption('[data-staff-edit-field="worklogStatus"]', "resigned");
    await page.click('[data-staff-profile-save]');
    await page.waitForFunction(() => window.__participationCalls === 1, null, {timeout:3000});
    await page.waitForFunction(() => document.getElementById("staffParticipationSaveStatus")?.textContent.includes("저장되었습니다"));
    const serverRow = await page.evaluate(() => window.__participationRow);
    if (serverRow.worklog_status !== "resigned" || !serverRow.worklog_excluded_from || !serverRow.worklog_status_reason) fail("resignation missing");
    await page.reload({waitUntil:"domcontentloaded"});
    const restored = await page.evaluate(row => {
      window.__participationRow=row;
      return window.eval(`(() => {
        const email=[...controlTowerEmails][0];
        authState.user={id:"qa-owner",email};
        state.profile={...defaultProfile,email,role:"대표",approvalStatus:"approved"};
        authState.approvalRows=[window.__participationRow];
        authState.approvalRowsLoaded=true;
        state.employeeDirectoryOverrides={"profile-qa-member":{worklogStatus:"active",worklogParticipationMode:"included"}};
        switchView("staff");
        openStaffDetail("profile-qa-member");
        const member=e=>e.sourceProfileId==="qa-member";
        return isArchivedStaffEmployee(getEmployeeMasterRows().find(member))
          && !getEmployeeOptions().some(member)
          && !getMissionProposalQueue(100).some(m=>m.employeeId==="profile-qa-member")
          && !("worklog_status" in profileToRemoteRow());
      })()`);
    },serverRow);
    if (!restored || await page.inputValue('[data-staff-edit-field="worklogStatus"]')!=="resigned") fail("resigned staff returned after reload");
    await page.selectOption('[data-staff-edit-field="worklogStatus"]', "active");
    await page.click('[data-staff-participation-save]');
    await page.waitForFunction(() => window.__participationRow.worklog_status==="active");
    await page.evaluate(() => { window.__staleResponse=true; });
    await page.selectOption('[data-staff-edit-field="worklogStatus"]', "resigned");
    await page.fill('[data-staff-edit-field="role"]', "과장");
    await page.click('[data-staff-profile-save]');
    await page.waitForFunction(() => document.getElementById("staffDetailSaveStatus")?.textContent.includes("저장하지 못했습니다"));
    if (await page.evaluate(() => Boolean(window.__profilePayload))) fail("profile saved after status mismatch");
    await page.evaluate(() => { window.__staleResponse=false; });
    await page.click('[data-staff-profile-save]');
    await page.waitForFunction(() => window.__profilePayload?.role==="과장");
    if (!await page.evaluate(() => window.__participationRow.worklog_status==="resigned"
      && !("worklog_status" in window.__profilePayload)
      && document.querySelector('[data-staff-edit-field="worklogStatus"]').value==="resigned")) fail("combined staff save");
    console.log("Representative resignation, reload, archive and return passed",viewport.width);
    await page.close();
  }
}

async function checkRetiredStaffArchiveAndCanonicalKim(browser) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 1000 }]) {
    const { page, errors } = await openPage(browser, viewport);
    const metrics = await page.evaluate(() => window.eval(`(() => {
      authState.user = { id: "archive-owner", email: "j3010@ymail.com" };
      state.profile = { ...defaultProfile, name: "대표", role: "대표", email: "j3010@ymail.com", approvalStatus: "approved" };
      authState.approvalRows = [
        { id: "kim-current", email: "onse2@naver.com", name: "김경희", org: "(주)방주", workplace: "재무", role: "차장", approval_status: "approved" },
        { id: "kim-duplicate", email: "projch@naver.com", name: "김경희", org: "(주)방주", workplace: "재무", role: "직원", approval_status: "approved" },
        { id: "archive-former", email: "former@example.com", name: "퇴사확인", org: "(주)방주", role: "직원", approval_status: "approved", worklog_status: "resigned", worklog_excluded_from: "2026-01-01", worklog_excluded_until: "2026-01-02" }
      ];
      state.staffMasterTab = "staff-archive";
      state.staffMasterSite = "all";
      switchView("staff");
      renderStaffMaster();
      const directory = getStaffDirectoryEmployees();
      const former = directory.find(e => e.name === "퇴사확인");
      const result = {
        kimCount: directory.filter(e => e.name === "김경희").length,
        kimEmail: directory.find(e => e.name === "김경희")?.email,
        hiddenCurrent: !getEmployeeOptions().some(e => e.name === "퇴사확인"),
        preserved: Boolean(former),
        stillResigned: !getEmployeeWorklogParticipation(former, todayKey).participating,
        archiveVisible: canViewStaffArchive() && document.getElementById("staffMasterGrid").textContent.includes("퇴사확인"),
        archiveButton: Boolean(document.querySelector("[data-staff-archive-id]")),
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
      state.staffMasterTab = "staff-list";
      renderStaffMaster();
      result.hiddenCurrentDirectory = !document.getElementById("staffMasterGrid").textContent.includes("퇴사확인");
      authState.user = { id: "archive-manager", email: "manager@example.com" };
      state.profile = { ...defaultProfile, name: "관리자", role: "직원", email: "manager@example.com", accessPreset: "operations_admin", permissions: {}, approvalStatus: "approved" };
      result.managerAllowed = canViewStaffArchive() && getVisibleStaffMasterTabs().some(([key]) => key === "staff-archive");
      authState.user = { id: "archive-employee", email: "ordinary@example.com" };
      state.profile = { ...defaultProfile, name: "직원", role: "직원", email: "ordinary@example.com", accessPreset: "employee", permissions: {}, approvalStatus: "approved" };
      result.employeeDenied = !canViewStaffArchive() && !getVisibleStaffMasterTabs().some(([key]) => key === "staff-archive");
      return result;
    })()`));
    if (metrics.kimCount !== 1 || metrics.kimEmail !== "onse2@naver.com" || !metrics.hiddenCurrent || !metrics.preserved || !metrics.stillResigned || !metrics.archiveVisible || !metrics.archiveButton || !metrics.hiddenCurrentDirectory || !metrics.employeeDenied || !metrics.managerAllowed || metrics.overflow > 2) {
      fail("retired staff archive and canonical Kim identity", JSON.stringify({ viewport, ...metrics }));
    }
    if (errors.length) fail("archive page errors", errors.join(" | "));
    await page.close();
  }
}

async function checkRetiredFitnessRosterFallbacks(browser) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 1000 }]) {
  const { page } = await openPage(browser, viewport);
  const result = await page.evaluate(() => window.eval(`(() => {
    authState.user={id:"qa-viewer",email:"viewer@example.com"};
    state.profile={...defaultProfile,name:"검증직원",email:"viewer@example.com",role:"직원",org:"(주)비욘드컴퍼니",workplace:"비욘드 피트니스",approvalStatus:"approved",accessPreset:"employee",permissions:{}};
    const ids=["fitness-trainer-1","fitness-info-kimyoungchae","fitness-info-shinsemin"];
    authState.approvalRows=[]; authState.coworkerEmployees=[];
    const fallbackNames=getFitnessEmployees().map(e=>e.name);
    if (fallbackNames.includes("홍현규") || fallbackNames.includes("김영채") || fallbackNames.includes("신세민")) throw new Error("Retired default roster visible without directory data");
    authState.approvalRows=ids.map((id,i)=>{ const e=employees.find(e=>e.id===id); return {id:"retired-"+i,name:e.name,email:e.email,org:e.org,workplace:"비욘드 피트니스",role:e.role,approval_status:"approved",worklog_status:id==="fitness-info-shinsemin"?"active":"resigned",worklog_excluded_from:"2026-01-01"}; });
    state.employeeLogs[todayKey]={};
    ids.forEach(id=>{const e=employees.find(e=>e.id===id);state.employeeLogs[todayKey][id]={name:e.name,role:e.role,org:e.org,schedule:[],tasks:[]};});
    const before=JSON.stringify(state.employeeLogs);
    const employeeNames=getFitnessEmployees().map(e=>e.name);
    const centerNames=getFitnessCenterEmployees().map(e=>e.name);
    const preserved=before===JSON.stringify(state.employeeLogs);
    state.profile.accessPreset="operations_admin";state.profile.permissions={staffManage:true};
    const archives=getStaffDirectoryEmployees().filter(isArchivedStaffEmployee).map(e=>e.name);
    return {employeeNames,centerNames,preserved,archives};
  })()`));
  for (const name of ["홍현규","김영채","신세민"]) {
    if(result.employeeNames.includes(name)||result.centerNames.includes(name)||!result.archives.includes(name)||!result.preserved) fail("Retired fitness fallback suppression",JSON.stringify(result));
  }
  await page.close();
  }
  console.log("Retired fitness roster fallback regression passed");
}

async function checkFitnessOperationsTips(browser) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 1000 }]) {
    const { page, errors } = await openPage(browser, viewport);
    const result = await page.evaluate(() => window.eval(`(() => {
      const context = { dateKey: "2026-10-19", employee: { name: "문성애", role: "직원", primaryWork: "청소" }, taskSummary: { items: [{ text: "웨이트존 청소, 수건 정리" }] } };
      const first = getFitnessOperationsTip(context);
      const same = getFitnessOperationsTip(context);
      const next = getFitnessOperationsTip({ ...context, dateKey: "2026-10-20" });
      const rows = getFitnessReportCoachingRows({ aiContext: context });
      const roles = ["센터장", "인포", "트레이너", "상담", "마케팅", "시설", "청소"];
      const allRoles = roles.every(role => Boolean(getFitnessOperationsTip({ dateKey: context.dateKey, employee: { role } })?.check));
      return { stable: first.title === same.title, rotates: first.title !== next.title, relevant: first.topic === "청결", allRoles, labels: rows.map(row => row[0]), complete: rows.every(row => row[1]) };
    })()`));
    if (!result.stable || !result.rotates || !result.relevant || !result.allRoles || !result.complete || result.labels.join(",") !== "운영 노하우,실무 팁,다음 근무 실행,확인 기준" || errors.length) {
      fail("Fitness operations tips regression", JSON.stringify({ viewport, result, errors }));
    }
    await page.close();
  }
  console.log("Fitness operations tips passed: context, daily rotation, role fallback, report rows");
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(localChrome ? { executablePath: localChrome } : {}),
  });
  try {
    if (process.env.STAFF_ONLY === "1") {
      await checkStaffParticipationManagement(browser);
      await checkRetiredStaffArchiveAndCanonicalKim(browser);
      await checkStaffDirectoryListAndDetail(browser);
      return;
    }
    await checkRetiredFitnessRosterFallbacks(browser);
    await checkUnclassifiedFitnessEmployeeCanEditOwnProfileWorklog(browser);
    await checkFitnessOperationsTips(browser);
    await checkStaffParticipationManagement(browser);
    await checkRetiredStaffArchiveAndCanonicalKim(browser);
    await checkTabletRepresentativeWorklogChrome(browser);
    await checkDesktopEmployeeWorklog(browser);
    await checkPhoneWorklog(browser);
    await checkWorklogInputResponsiveness(browser);
    await checkExplicitWorklogExpandOutsidePhoneMode(browser);
    await checkOverviewCommandBoard(browser);
    await checkControlTower(browser);
    await checkExecutiveManagementPage(browser);
    await checkAiMissionArchitect(browser);
    await checkPremiumOperatingSystem(browser);
    await checkSectionAiWorklogActions(browser);
    await checkSectionChromeReleasePolish(browser);
    await checkReportArchiveVault(browser);
    await checkFitnessCenterReportConfirmation(browser);
    await checkReportArchiveFitnessSubmission(browser);
    await checkSiteWeatherAndGeneralDailyReport(browser);
    await checkRealDeviceRegressionLayouts(browser);
    await checkFitnessNewEmployeeRegistrationFlow(browser);
    await checkApprovalRepairRevealsPendingFitnessSignup(browser);
    await checkApprovalRepairMissingRpcFallsBack(browser);
    await checkDagymPreviousDayGuidanceFlow(browser);
    await checkDagymDirectReportImport(browser);
    await checkDagymTrainerScheduleProjection(browser);
    await checkDagymTrainerScheduleMissingWarning(browser);
    await checkFitnessPaidPtCanonicalLedger(browser);
    await checkFitnessRosterHoursAndCompactTotals(browser);
    await checkLaborLeaveWorkflow(browser);
    await checkUnifiedCommandPalette(browser);
    await checkRepresentativeProfileSeparation(browser);
    await checkNonControlRoleTextDoesNotBecomeRepresentative(browser);
    await checkDelegatedPermissionMenus(browser);
    await checkKimSungminBeyondFitnessReadScope(browser);
    await checkBeyondCompanyPeerWorklogSharing(browser);
    await checkReassignedFinanceEmployeeCanEditOwnProfileWorklog(browser);
    await checkFitnessTrainerCanEditOwnWorklog(browser);
    await checkFitnessManagerCanEditOwnWorklog(browser);
    await checkApprovedEmployeeWorklogEditMatrix(browser);
    await checkSameSiteCoworkerReadonlyAndHistoricalAi(browser);
    await checkResponsiveCoworkerWorkspace(browser);
    await checkPriorityCarryoverAndDateRules(browser);
    await checkScheduleBoundaryAndPriorityWarning(browser);
    await checkStaffDirectoryListAndDetail(browser);
    await checkCalendarAnnotations(browser);
    await checkPostponeCalendarResponsiveBounds(browser);
  } finally {
    await browser.close();
  }
  console.log("Visual smoke passed");
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
