(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FitnessCustomerCare = api;
})(typeof globalThis === 'object' ? globalThis : this, function() {
  'use strict';
  const DAY = 86400000;
  function day(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const n = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(n) && new Date(n).toISOString().slice(0,10) === value ? n : null;
  }
  function koreaToday() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10); }
  function week(date) {
    const n = day(date);
    if (n === null) return '';
    return new Date(n - ((new Date(n).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0,10);
  }
  function eligible(m) {
    return m.status === 'active' && m.requiredUseConsent === true && m.marketingConsent === true
      && m.channelConsents?.sms === true && m.consentVerified === true;
  }
  function recommendation(m, date) {
    if (!eligible(m) || m.membershipPending || day(date) === null) return null;
    // Pending work takes precedence; do not create a second competing contact task.
    if ((m.followups || []).some(f => ['pending','assigned','scheduled','contacted'].includes(f.status))) return null;
    const last = (m.followups || []).filter(f => f.status === 'completed')
      .map(f => Date.parse(f.updatedAt)).filter(Number.isFinite);
    if (last.some(n => n >= day(date) - 7 * DAY)) return null;
    const expiry = day(m.membershipExpiresOn);
    const days = expiry === null ? null : (expiry - day(date)) / DAY;
    const name = m.name || '회원';
    if (days !== null && days >= 0 && days <= 30) return {
      type: 'renewal', title: days <= 7 ? '만료 7일 이내 · 재등록 상담' : '만료 30일 이내 · 이용계획 확인',
      reason: `이용권 만료 ${m.membershipExpiresOn} · D-${days}`,
      text: days <= 7
        ? `${name}님, 비욘드피트니스입니다. 이용권이 ${m.membershipExpiresOn}에 만료될 예정입니다. 운동을 이어가실 계획이라면 이용 가능한 상품과 조건을 안내해드리겠습니다. 상담을 원하시면 답장 부탁드립니다.`
        : `${name}님, 비욘드피트니스입니다. 이용권 만료일은 ${m.membershipExpiresOn}입니다. 앞으로의 운동계획과 이용 중 불편했던 점을 함께 확인해드리고 싶습니다. 상담 가능한 시간을 알려주세요.`
    };
    if (days !== null && days <= -3 && days >= -30 && !(m.followups || []).some(f => f.actionType === 'recontact' && Date.parse(f.updatedAt) >= expiry - 9*3600000)) return {
      type: 'recontact', title: '종료 후 3~30일 · 복귀 의향 확인',
      reason: '재등록·휴회 여부 확인 후 1회만 안내',
      text: `${name}님, 비욘드피트니스입니다. 운동을 쉬게 된 이유가 시간대나 운동 방법 때문이셨나요? 원하시면 가능한 시간에 맞춰 짧은 복귀 루틴을 안내해 드릴게요.`
    };
    const added = day(m.addedOn);
    if (added !== null && day(date) >= added && day(date) - added < 7 * DAY && (days === null || days > 30)) return {
      type: 'consultation', title: '신규 명단 · 첫 방문 여부 확인',
      reason: '최근 7일 내 명단 등록 · 기존 회원 이관 여부를 먼저 확인',
      text: `${name}님, 비욘드피트니스입니다. 첫 운동은 어느 요일이 편하세요? 가능한 시간 두 가지를 알려주시면 기구 안내와 다음 방문을 함께 잡아 드릴게요.`
    };
    if (Number.isInteger(m.ptRemainingCount) && m.ptRemainingCount > 0 && m.ptRemainingCount <= 5) return {
      type: 'pt-followup', title: 'PT 잔여 5회 이하 · 다음 목표 상담',
      reason: `PT 잔여 ${m.ptRemainingCount}회 · 수업 결과 확인 후 상담`,
      text: `${name}님, 비욘드피트니스입니다. 현재 PT 잔여 수업은 ${m.ptRemainingCount}회입니다. 다음 수업에서 지금까지의 운동 변화와 앞으로의 목표를 함께 정리해보면 어떨까요?`
    };
    return null;
  }
  function escape(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function draft(text) {
    return `<label class="customer-care-draft">문자 초안 · 발송 전 수정<textarea rows="5" aria-label="문자 초안">${escape(text)}</textarea></label>`;
  }
  function render(members, date, canManage) {
    const start = week(date);
    if (!start) return '';
    const candidates = members.map(member => ({member, action: recommendation(member, date)})).filter(row => row.action);
    const weeklyText = '안녕하세요, 비욘드피트니스입니다. 이번 주 운동계획은 정하셨나요? 기구 사용이나 운동 순서가 어려우시면 데스크에 말씀해주세요. 방문 시 편하게 문의해주세요.';
    return `<section class="customer-care-plan" aria-label="이번 주 고객관리 알림">
      <strong>고객관리 실행 알림 · ${escape(date)}</strong>
      <p>종료 상태 ${members.filter(m=>m.status==="expired").length}명 · 계약 갱신·휴회·수신 거절 여부를 먼저 확인하세요. 종료 상태의 연락처는 제안에서 제외합니다.</p>
      <p>개별 상담 제안 ${candidates.length}명 · 기존 후속업무와 최근 7일 내 결과 기록은 중복 제안에서 제외합니다.</p>
      <p>문자 발송 기능은 연결 전입니다. 초안 검토와 담당자 업무 생성만 지원합니다. 발송 전 최신 계약·동의·전체 및 개별 연락 이력을 확인하세요.</p>
      ${canManage ? `<details><summary>주 1회 전체 안내 준비 · ${escape(start)} 시작 주</summary>
        <p>이번 주 발송 여부와 승인된 운영정보를 확인하세요. 개별 연락 대상은 중복 제외하고, 내용이 없으면 이번 주는 건너뜁니다.</p>
        ${draft(weeklyText)}
      </details>` : ''}
      ${candidates.map(({member:m,action:a}) => `<details><summary>${escape(m.name || '회원')} · ${escape(a.title)}</summary>
        <p>${escape(a.reason)} · 담당 ${escape(m.assignedEmployeeId || '미배정')} · 계약 갱신 ${escape(m.contractUpdatedAt || '확인 필요')}</p>
        ${draft(a.text)}
        <button type="button" data-member-followup="${escape(m.id)}" data-followup-type="${escape(a.type)}" data-followup-reason="${escape(a.reason)}">담당자 확인 과제 생성</button>
      </details>`).join('')}
      <p>광고성 내용은 광고 표시·발신자·무료 수신거부 안내를 갖춘 승인 문구로 발송하세요. 초안 열람·과제 생성은 발송 완료가 아닙니다.</p>
      <details><summary>방문 유지 문자 예시 · 대상 직접 확인</summary>
        <p>출석자료의 누락 여부가 확인되지 않아 미방문 회원을 자동 선정하지 않습니다. 휴회·여행·최근 방문을 확인한 뒤 사용하세요.</p>
        ${draft('[이름]님, 비욘드피트니스입니다. 요즘 운동하러 오시기 어려우셨나요? 이용시간이나 운동 방법에 불편한 점이 있다면 알려주세요. 다시 시작하시기 편하도록 도와드리겠습니다.')}
      </details>
      <p>결과 기록: 응답 여부 → 상담 약속 → 실제 방문·재등록 확인 / 보류 이유 / 필요한 지원과 담당자·확인일</p>
    </section>`;
  }
  return {day, week, koreaToday, eligible, recommendation, render};
});
