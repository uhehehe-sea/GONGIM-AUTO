/* =======================================================================
   GONGIM AUTO v3 — 공용 UI (토스트/모달/도크/트윈 부착)
   v2.4 모놀리스(index.html 기준)에서 추출. twinPayload/focusTwin/closeDrawer는 고객/관리자 분기 병합.
   ======================================================================= */

function toast(msg, ok) {
  const el = $('#toast');
  el.innerHTML = msg;
  el.className = 'toast show' + (ok ? ' ok' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.className = 'toast'; }, 2800);
}

function openModal(title, body, okText, onOk) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = body;
  $('#modalOk').textContent = okText || '확인';
  $('#modal').classList.remove('hidden');
  $('#modalOk').onclick = function () { $('#modal').classList.add('hidden'); if (onOk) onOk(); };
}

function closeModal() { $('#modal').classList.add('hidden'); }

function renderDockKpis() {
  const box = $('#dockKpis');
  if (!box) return;
  const w = state.slots.filter(function (s) { return s.vehicle && s.vehicle.stage >= 1 && s.vehicle.stage < 5 && !s.vehicle.delayed; }).length;
  const d = state.slots.filter(function (s) { return s.vehicle && s.vehicle.delayed; }).length;
  const r = state.slots.filter(function (s) { return s.vehicle && s.vehicle.stage >= 5; }).length;
  box.innerHTML = '<span class="dk"><i></i>대기 <b>' + state.slots.filter(function (s) { return s.vehicle && s.vehicle.stage <= 1; }).length + '</b></span>' +
    '<span class="dk blue"><i></i>작업 <b>' + w + '</b></span>' +
    (d ? '<span class="dk red"><i></i>지연 <b>' + d + '</b></span>' : '') +
    '<span class="dk green"><i></i>출고가능 <b>' + r + '</b></span>';
}

function openDock(mode) {
  const dock = $('#dock');
  const m = mode || 'half';
  const wasClosed = dock.getAttribute('data-mode') === 'closed';
  dock.setAttribute('data-mode', m);
  $('#dockBackdrop').classList.toggle('on', m === 'full');
  const nav = $('#twinNav');
  if (nav) nav.classList.add('open');
  $$('#twinNavMain, .tmode-seg button, .dock-modes .dk-btn').forEach(function (b) {
    b.classList.toggle('on', b.getAttribute('data-dock') === m);
  });
  const sub = $('#twinNavSub');
  if (sub) sub.textContent = (m === 'full' ? '전체화면' : m === 'mini' ? '미니' : '반화면') + ' · 접기 ✕';
  if (m === 'full') setTimeout(resizeTwinSoon, 300);
  setTimeout(resizeTwinSoon, 60);
  if (m === 'mini') {
    setTimeout(function () { if (window.__twin) window.__twin.setView('mini'); }, 260);
  } else if (wasClosed && m !== 'closed') {
    setTimeout(function () { if (window.__twin) window.__twin.setView('overview'); }, 380);
  }
}

function closeDock() {
  $('#dock').setAttribute('data-mode', 'closed');
  $('#dockBackdrop').classList.remove('on');
  $('#twinNav').classList.remove('open');
  $$('#twinNavMain, .tmode-seg button, .dock-modes .dk-btn').forEach(function (b) { b.classList.remove('on'); });
  const sub = $('#twinNavSub'); if (sub) sub.textContent = '열기 · 반화면';
}

function resizeTwinSoon() {
  window.dispatchEvent(new Event('resize'));
  if (window.__twin && window.__twin.resize) { try { window.__twin.resize(); } catch (e) { /* ignore */ } }
}

function closeDrawer() {
  $('#bayDrawer').classList.remove('open');
  selectedSlot = -1;
  if (typeof renderBays === 'function') renderBays();
  refreshTwin();
}

function mySlotIndex() {
  const p = state.myCar && state.myCar.plate;
  if (!p) return -1;
  const f = findVehicleByPlate(p);
  return f && !f.queued ? f.slot : -1;
}

function focusTwin(i) {
  openDock('half');
  selectedSlot = i;
  if (typeof renderBays === 'function') renderBays();
  if (typeof renderDrawer === 'function') renderDrawer();
  const dr = $('#bayDrawer'); if (dr) dr.classList.add('open');
  if (window.__twin) window.__twin.focus(i);
  setTimeout(function () { refreshTwin(); }, 60);
}

function twinPayload() {
  if (isAdmin) return { slots: state.slots, mode: 'admin', customer: -1, selected: selectedSlot };
  const cust = (custSlot >= 0 && state.slots[custSlot] && state.slots[custSlot].vehicle) ? custSlot : mySlotIndex();
  return { slots: state.slots, mode: 'customer', customer: cust, selected: -1 };
}

function refreshTwin() {
  if (window.__twin) {
    try { window.__twin.sync(twinPayload()); } catch (e) { /* 렌더 실패 무시 */ }
  } else if (window.__twin2d) {
    window.__twin2d(twinPayload());
  }
}

window.App = {
  attachTwin: function (THREE, OrbitControls) {
    if (window.__twin) return;
    try {
      window.__twin = createTwin(THREE, OrbitControls);
      $('#twinFallback').classList.add('hidden');
      refreshTwin();
      if (typeof refreshAssetStatus === 'function') refreshAssetStatus();
      const kv = $('#kvRenderer');
      if (kv) kv.textContent = 'WebGL · Three.js r' + (THREE.REVISION || '169');
      window.dispatchEvent(new Event('resize'));
    } catch (err) {
      console.warn('[twin] 초기화 실패:', err);
      window.App.twinFailed(err && err.message ? err.message : 'Three.js 초기화 실패');
    }
  },
  twinFailed: function (reason) {
    if (window.__twinFailed) return;
    window.__twinFailed = true;
    $('#twinFallback').classList.remove('hidden');
    const h = $('#fbHead');
    if (h) h.textContent = '2D 평면 뷰로 표시합니다 · 예약·단계 변경·KPI는 동일하게 동작';
    const r = $('#fbReason');
    if (r) r.textContent = (reason ? '사유: ' + reason + ' — ' : '') + 'Three.js CDN 또는 WebGL 사용이 제한된 환경입니다.';
    const kv = $('#kvRenderer');
    if (kv) kv.textContent = '2D Canvas 폴백';
    startFallback2D();
  },
  getState: function () { return state; },
  onTwinPick: function (i) {
    if (i < 0) return;
    selectedSlot = i;
    $('#bayDrawer').classList.add('open');
    renderDrawer(); refreshTwin();
    if (window.__twin) window.__twin.focus(i);
  },
  glbRotation: function (kind) {
    return (state.settings && state.settings['rot_' + kind]) || 0;
  }
};

let fallbackTwin = null; /* 2D 폴백 인스턴스 (startFallback2D가 사용) */

function startFallback2D() {
  if (fallbackTwin) return;
  const cv = $('#fbCanvas');
  if (!cv) return;
  const wrap = cv.parentElement;
  const ctx = cv.getContext('2d');
  let last = null;

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = wrap.clientWidth || 600, h = wrap.clientHeight || 300;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const keep = last && last.state;
    last = { w: w, h: h, state: keep };
  }
  function project(x, z, w, h) {
    /* world: x -16..16, z -10..17 */
    const pad = 18;
    const sx = (w - pad * 2) / 32, sy = (h - pad * 2) / 27;
    return { x: pad + (x + 16) * sx, y: pad + (z + 10) * sy, sx: sx, sy: sy };
  }
  function draw() {
    if (!last) size();
    const { w, h } = last;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a1526'; ctx.fillRect(0, 0, w, h);
    /* shop box */
    const a = project(-15.3, -9.3, w, h), b = project(15.3, 9.2, w, h);
    ctx.strokeStyle = '#26384f'; ctx.lineWidth = 1.5;
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.fillStyle = 'rgba(22,58,112,.22)'; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    const oa = project(-15.15, -0.4, w, h), ob = project(-10.2, 9.0, w, h); /* 1층 사무실 */
    ctx.fillStyle = 'rgba(148,163,184,.14)'; ctx.fillRect(oa.x, oa.y, ob.x - oa.x, ob.y - oa.y);
    ctx.strokeRect(oa.x, oa.y, ob.x - oa.x, ob.y - oa.y);
    ctx.fillStyle = '#7f93ab'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('사무실', (oa.x + ob.x) / 2, (oa.y + ob.y) / 2);
    SLOTS.forEach(function (S, i) {
      const v = (last && last.state && last.state.slots[i]) ? last.state.slots[i].vehicle : null;
      const p = project(S.pos[0], S.pos[1], w, h);
      const bw = 3.4 * p.sx, bh = 5.6 * p.sy;
      const col = v ? (v.delayed ? '#ef4444' : v.stage >= 5 ? '#10b981' : v.stage >= 2 ? '#3b82f6' : '#f59e0b') : '#334155';
      ctx.fillStyle = 'rgba(255,255,255,.03)';
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(p.x - bw / 2, p.y - bh / 2, bw, bh, 6);
      else ctx.rect(p.x - bw / 2, p.y - bh / 2, bw, bh);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9fb3cb'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(S.id, p.x, p.y - bh / 2 - 5);
      if (v) {
        ctx.fillStyle = '#e8eefb'; ctx.font = '700 12px system-ui, sans-serif';
        ctx.fillText(v.plate, p.x, p.y + 2);
        ctx.fillStyle = col; ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillText(STAGES[v.stage], p.x, p.y + 15);
      } else {
        ctx.fillStyle = '#55677d'; ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillText('비어 있음', p.x, p.y + 2);
      }
    });
    if (window.__twin2dState && window.__twin2dState.mode === 'customer') {
      const ci = window.__twin2dState.customer;
      ctx.fillStyle = 'rgba(6,12,22,.72)';
      SLOTS.forEach(function (S, i) {
        if (i === ci) return;
        const p = project(S.pos[0], S.pos[1], w, h);
        ctx.fillRect(p.x - 22, p.y - 34, 44, 62);
      });
    }
  }
  cv.addEventListener('click', function (e) {
    const rect = cv.getBoundingClientRect();
    const w = last.w, h = last.h;
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    let best = -1, bestD = 1e9;
    SLOTS.forEach(function (S, i) {
      const p = project(S.pos[0], S.pos[1], w, h);
      const dx = px - p.x, dy = py - p.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0 && bestD < 70 * 70) window.App.onTwinPick(best);
  });
  if (window.ResizeObserver) new ResizeObserver(function () { size(); draw(); }).observe(wrap);
  window.addEventListener('resize', function () { size(); draw(); });
  size();
  fallbackTwin = true;
  window.__twin2d = function (payload) {
    last = last || { w: wrap.clientWidth, h: wrap.clientHeight };
    last.state = payload;
    window.__twin2dState = payload;
    draw();
  };
  if (state) window.__twin2d(twinPayload());
}

/* 드래그로 도킹 높이 조절 */
function initDockDrag() {
  let startY = 0, startH = 0, dragging = false;
  const head = $('#dockHead'), dock = $('#dock');
  head.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button,a')) return;
    dragging = true; startY = e.clientY; startH = dock.getBoundingClientRect().height;
    dock.style.transition = 'none';
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    const h = clamp(startH + (startY - e.clientY), 120, window.innerHeight - 120);
    dock.style.height = h + 'px';
    dock.setAttribute('data-mode', 'half');
  });
  head.addEventListener('pointerup', function () {
    if (!dragging) return;
    dragging = false; dock.style.transition = ''; dock.style.height = '';
    resizeTwinSoon();
  });
}

/* 관리자창을 별도 팝업 창으로 연다 (같은 origin이라 스토어 gongim_twin_v2 공유).
   팝업이 차단되면 새 탭으로 폴백한다. */
function openAdminPopup() {
  const url = 'admin.html';
  const w = window.open(url, 'gongim-admin', 'width=1280,height=900,menubar=no,toolbar=no,location=no,status=no,scrollbars=yes,resizable=yes');
  if (!w) window.open(url, '_blank');
  return w;
}

/* 푸터의 관리자 링크 (모든 고객 페이지) */
(function () {
  const al = document.getElementById('adminLink');
  if (al) al.addEventListener('click', function (e) { e.preventDefault(); openAdminPopup(); });
})();

/* v3.1 — 상단 고정 헤더 높이를 CSS 변수(--top-h)로 넘겨 빠른 메뉴가 헤더 바로 아래에 붙게 한다 */
(function () {
  function setTopH() {
    const t = document.querySelector('.topbar');
    if (t) document.documentElement.style.setProperty('--top-h', t.offsetHeight + 'px');
  }
  setTopH();
  window.addEventListener('resize', setTopH);
  window.addEventListener('load', setTopH);
  if (window.ResizeObserver) {
    const t = document.querySelector('.topbar');
    if (t) new ResizeObserver(setTopH).observe(t);
  }
})();
