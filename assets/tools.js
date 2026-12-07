
'use strict';
/* =======================================================================
   관리자 도구 — ① 공임·공정 단가표(CSV) ② 작업 내역 CSV ③ 예약 확정 인보이스
   ======================================================================= */

/* ---------------- 공임·공정 단가표 ---------------- */
function rowsFromBase() {
  return BASE_ITEMS.map(function (r) {
    const id = r[0], name = r[1];
    return {
      id: id, name: name,
      labor: { sedan: r[2] == null ? null : Number(r[2]), suv: r[3] == null ? null : Number(r[3]), large: r[4] == null ? null : Number(r[4]) },
      parts: { sedan: Number(r[5]) || 0, suv: Number(r[6]) || 0, large: Number(r[7]) || 0 }
    };
  });
}
let RATE_ROWS = rowsFromBase();

function rebuildLabor(rows) {
  RATE_ROWS = rows.map(function (r) { return r; });
  ['sedan', 'suv', 'large'].forEach(function (t) {
    LABOR[t] = RATE_ROWS.map(function (r) {
      /* labor null은 가격 미정(전화 문의)이라 0으로 바꾸지 않고 그대로 둔다. 금액 계산에서는 null이 0으로 취급된다. */
      return { id: r.id, name: r.name, labor: r.labor[t] == null ? null : Number(r.labor[t]), parts: Number(r.parts[t]) || 0 };
    });
  });
}
function applyRateCard() {
  if (state && Array.isArray(state.rateCard) && state.rateCard.length) {
    try { rebuildLabor(state.rateCard); } catch (e) { /* 형식이 깨졌으면 기본값 유지 */ }
  }
}





/* ---------------- 작업 내역 CSV ---------------- */
function fmtDT(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function invOf(no) { return (state.invoices || []).find(function (i) { return i.no === no; }); }

/* ---------------- 인보이스 ---------------- */



function invoiceHTML(inv) {
  const v = allVehicles().find(function (x) { return x.id === inv.vehicleId; });
  const bay = v ? (function () { const i = slotIndexOfVehicle(v.id); return i >= 0 ? SLOTS[i].id : '야외/대기'; })() : (inv.bay || '-');
  const lines = (inv.items || []).map(function (id) {
    const it = itemOf(inv.type, id);
    const p = inv.partsMode === 'ones' ? it.parts : 0;
    return '<tr><td>' + esc(it.name) + '</td><td class="num">' + priceLabel(it.labor) + '</td><td class="num">' + (p ? usd(p) : '지참') + '</td><td class="num">' + (it.labor == null ? '전화 문의' : usd((it.labor || 0) + p)) + '</td></tr>';
  }).join('');
  /* 전화 문의 항목이 있으면 합계는 확정 금액이 아니라는 안내를 인보이스 하단에 붙인다. */
  const hasNull = (inv.items || []).some(function (id) { const it = itemOf(inv.type, id); return it && it.labor == null; });
  const sends = (inv.sends || []).map(function (s) {
    return '<span class="' + (s.status === 'failed' ? '' : 'ok') + '">' +
      (s.channel === 'email' ? '메일' : '문자') + ' ' + esc(s.to) + ' · ' +
      (s.status === 'sent' ? '발송' : s.status === 'failed' ? '실패' : s.status === 'pending' ? '대기' : '기록') +
      (s.mode === 'demo' ? ' (모의)' : '') + '</span>';
  }).join('');
  const issued = new Date(inv.issuedAt);
  return '<div class="inv">' +
    '<div class="inv-top">' +
      '<div class="inv-brand">GONGIM AUTO<small>둘루스 본점 · 자동차 정비 · (404) 955-3915</small></div>' +
      '<div class="inv-title"><b>인보이스</b><span>' + esc(inv.no) + '</span></div>' +
    '</div>' +
    '<div class="inv-meta">' +
      '<div>발행일 <b>' + issued.getFullYear() + '.' + pad2(issued.getMonth() + 1) + '.' + pad2(issued.getDate()) + ' ' + pad2(issued.getHours()) + ':' + pad2(issued.getMinutes()) + '</b></div>' +
      '<div>구분 <b>예약 확정 견적</b></div>' +
      '<div>고객 <b>' + esc(inv.customer || '고객') + '</b></div>' +
      '<div>연락처 <b>' + esc(inv.phone || '-') + (inv.email ? ' · ' + esc(inv.email) : '') + '</b></div>' +
      '<div>차량 <b>' + esc(inv.plate) + ' · ' + TYPE_LABEL[inv.type] + '</b></div>' +
      '<div>베이 <b>' + esc(bay) + '</b></div>' +
    '</div>' +
    '<table><thead><tr><th>정비 항목</th><th class="num">공임</th><th class="num">부품</th><th class="num">금액</th></tr></thead><tbody>' + lines + '</tbody></table>' +
    '<div class="inv-total"><span>총 예상 금액 (세금 별도)</span><b>' + usd(inv.total) + '</b></div>' +
    '<div class="inv-send">' + (sends || '<span>발송 기록 없음</span>') + '</div>' +
    '<div class="inv-foot">본 인보이는 예약 확정 시 발행되는 <b>예상 견적</b>입니다. 실제 부품가·추가 진단에 따라 입고 후 조정될 수 있으며, 결제는 출고 시 진행됩니다.<br />' +
      '발송 기록이 (모의)로 표시된 경우 실제 문자·메일은 나가지 않았습니다. 발송 웹훅(또는 Supabase Edge Function)을 연결하면 실제 발송으로 전환됩니다.' + (hasNull ? '<br />※ 전화 문의 항목이 포함되어 있습니다. 확정 금액은 매장에 문의해 주세요.' : '') + '</div>' +
  '</div>';
}

function openInvoice(no) {
  const inv = invOf(no);
  if (!inv) { toast('인보이스를 찾을 수 없습니다'); return; }
  $('#invoiceBody').innerHTML = invoiceHTML(inv);
  $('#invoiceModal').classList.remove('hidden');
  $('#invClose').onclick = function () { $('#invoiceModal').classList.add('hidden'); };
  $('#invPrint').onclick = function () {
    document.body.classList.add('printing');
    setTimeout(function () {
      try { window.print(); } catch (e) { /* print 미지원 환경 */ }
      setTimeout(function () { document.body.classList.remove('printing'); }, 800);
    }, 60);
  };
}

/* ---------------- 관리자 도구 렌더/바인딩 ---------------- */

