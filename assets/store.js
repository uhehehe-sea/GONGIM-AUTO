/* =======================================================================
   GONGIM AUTO v3 — 공용 스토어 (데이터 계층)
   v2.4 모놀리스(admin.html 기준 + index.html 고객 변경/취소 함수)에서 추출.
   스토어 키 gongim_twin_v2 · 스키마 v2 유지 — 구 데이터 그대로 읽힘.
   슬롯은 실제 영업시간 반영 (평일 08:30–19:00 / 토 08:30–15:00 / 일 휴무).
   ======================================================================= */


'use strict';
/* =======================================================================
   GONGIM AUTO v2 — ① 플랫폼 / ② 트윈 / ③ 상태
   단일 파일 · 의존성: Three.js(CDN, 선택) · Supabase JS(키 입력 시에만)
   ======================================================================= */

/* ---------------- 상수 ---------------- */
const STAGES = ['예약', '입고', '점검', '작업중', '검수', '출고'];
const STAGE_DESC = ['예약 접수 · 시간 확정', '입고 완료 · 키 수령', '점검 / 진단', '정비 작업 중', '최종 검수 / 시운전', '출고 가능 · 안내'];
const STATUS = {
  waiting: { label: '대기', color: '#f59e0b' },
  working: { label: '작업중', color: '#3b82f6' },
  delayed: { label: '지연', color: '#ef4444' },
  ready: { label: '출고가능', color: '#10b981' }
};
const TYPE_LABEL = { sedan: '승용', suv: 'SUV', large: '대형' };
const TYPE_SAMPLE = { sedan: '캠리 · 어코드', suv: 'RAV4 · CR-V', large: 'F-150 · 실버라도' };
/* v3.2: 예전 시드에 들어 있던 임의 작성 후기 id — 저장된 기존 데이터에서도 화면에 표시하지 않는다 */
const SEED_REVIEW_IDS = ['r1', 'r2', 'r3'];
function realReviews() { return (state.reviews || []).filter(function (r) { return r && SEED_REVIEW_IDS.indexOf(r.id) < 0; }); }

/* 실제 매장 구조: 좌측 2주식 3기 + 우측 전면 드라이브온 + 야외 대기 2슬롯 */
const SLOTS = [
  /* 배치: 2026-12-07 사장님 스케치 — 뒷벽 쪽 왼쪽부터 2주식 · 2주식 · 얼라인 · 2주식, 앞면 왼쪽 1층 사무실 */
  { id: 'BAY 1', kind: 'bay', lift: '2post', note: '2주식 리프트 · 사무실 옆', pos: [-7.2, -4.6], face: 1 },
  { id: 'BAY 2', kind: 'bay', lift: '2post', note: '2주식 리프트 · 1번 셔터', pos: [-1.8, -4.6], face: 1 },
  { id: 'BAY 3', kind: 'bay', lift: 'platform', note: '얼라인 · 드라이브온 플랫폼', pos: [3.6, -3.2], face: -1 },
  { id: 'BAY 4', kind: 'bay', lift: '2post', note: '2주식 리프트 · 오일탱크', pos: [9.2, -4.6], face: 1 },
  { id: 'WAIT 1', kind: 'wait', lift: 'none', note: '야외 대기 · 입구 앞', pos: [-6.2, 13.4], face: 1 },
  { id: 'WAIT 2', kind: 'wait', lift: 'none', note: '야외 대기 · 입구 앞', pos: [-0.4, 13.4], face: 1 }
];

/* ---------------- ① 예약 슬롯 · ④ 부품 직배송 (v2.4 추가) ---------------- */
/* ---------------- ① 예약 슬롯 (v3: 실제 영업시간 반영) ----------------
   영업시간(구글 지도 기준): 평일 08:30–19:00, 토 08:30–15:00, 일 휴무.
   30분 단위 슬롯, 개점 08:30부터. 점심 12:30–13:30 제외. 슬롯당 정원 1대(= 시간당 2대), 관리자창에서 슬롯별 조정.
   마지막 슬롯은 기존과 같음 (평일 18:30, 토 14:30).
   토요일 그리드는 평일 그리드의 부분집합이라 정원 기본값은 평일 그리드로 초기화해도 전 시간을 커버한다. */
const SLOT_STEP_MIN = 30;
function slotGrid(first, last) {
  const out = [], toMin = function (t) { return +t.slice(0, 2) * 60 + +t.slice(3); };
  for (let m = toMin(first); m <= toMin(last); m += SLOT_STEP_MIN) {
    if (m >= 12 * 60 + 30 && m < 13 * 60 + 30) continue; /* 점심 */
    out.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')); /* pad2는 아래에서 const로 정의돼 여기선 못 씀 */
  }
  return out;
}
const SLOT_TIMES_WEEKDAY = slotGrid('08:30', '18:30');
const SLOT_TIMES_SAT = slotGrid('08:30', '14:30');
const SLOT_TIMES_SUN = [];
function slotTimesFor(dateKey) {
  const d = new Date(dateKey + 'T12:00:00');
  const w = d.getDay();
  if (w === 0) return SLOT_TIMES_SUN;
  if (w === 6) return SLOT_TIMES_SAT;
  return SLOT_TIMES_WEEKDAY;
}
function slotPast(dateKey, t) {
  if (dateKey !== todayKey()) return false;
  return new Date(dateKey + 'T' + t + ':00').getTime() <= Date.now();
}
const SLOT_TIMES = SLOT_TIMES_WEEKDAY; /* 평일 그리드 — 요일 구분이 필요 없는 곳의 기본값 */
const CHANGE_CUTOFF_MIN = 120; /* 데모 기본값(수정본 §4 정책 1): 예약 시간 2시간 전까지 셀프 변경·취소 */
function todayKey() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function dateKeyOf(ts) { if (!ts) return ''; const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function defaultSlotSettings() {
  const cap = {};
  SLOT_TIMES.forEach(function (t) { cap[t] = 1; }); /* 30분 슬롯당 1대 = 시간당 2대 (수정본 §4 정책 2) */
  return { capacity: cap, allowUrgent: true, blocks: {} };
}
function normalizeSlotSettings(s) {
  if (!s || typeof s !== 'object') return defaultSlotSettings();
  const out = defaultSlotSettings();
  if (s.capacity) Object.keys(s.capacity).forEach(function (t) { if (typeof s.capacity[t] === 'number') out.capacity[t] = Math.max(0, Math.min(9, s.capacity[t])); });
  /* 구 시간표 키는 그대로 보존 — 새 시간표 키는 기본값 1대 */
  if (s.allowUrgent === false) out.allowUrgent = false;
  if (s.blocks && typeof s.blocks === 'object') out.blocks = s.blocks;
  return out;
}
function migrateVehicle(v) {
  if (!v || typeof v.stage !== 'number') return;
  if (!v.status) v.status = 'active';
  if (typeof v.cancelReason !== 'string') v.cancelReason = '';
  if (typeof v.cancelledAt !== 'number') v.cancelledAt = 0;
  if (!v.resvType) v.resvType = 'normal';
  if (!v.dateKey) v.dateKey = dateKeyOf(v.wantAt) || todayKey();
  if (!v.slotTime) v.slotTime = v.wantAt ? pad2(new Date(v.wantAt).getHours()) + ':' + pad2(new Date(v.wantAt).getMinutes()) : '08:30';
  if (!v.partsMode) v.partsMode = 'self';
  if (typeof v.partName !== 'string') v.partName = '';
  if (typeof v.carrier !== 'string') v.carrier = '';
  if (typeof v.trackingNo !== 'string') v.trackingNo = '';
  if (!v.partsStatus) v.partsStatus = v.partsMode === 'direct' ? (v.trackingNo ? 'in_transit' : 'pending') : 'none';
  if (typeof v.partsReceivedAt !== 'number') v.partsReceivedAt = 0;
  if (typeof v.partsLocation !== 'string') v.partsLocation = '';
  if (typeof v.partsIssueNote !== 'string') v.partsIssueNote = '';
}
/* 연식·주행거리(선택 입력) 표시용: 둘 다 없으면 빈 문자열 */
function carExtra(v) {
  if (!v) return '';
  let s = '';
  if (v.modelYear) s += ' · ' + v.modelYear + '년식';
  if (v.mileage) s += ' · ' + Number(v.mileage).toLocaleString('en-US') + ' mi';
  return s;
}
function slotCap(t) { const c = state.slotSettings && state.slotSettings.capacity; return (c && typeof c[t] === 'number') ? c[t] : 1; }
function slotCount(dateKey, t) {
  let n = 0;
  const count = function (v) { if (v && v.status !== 'cancelled' && v.dateKey === dateKey && v.slotTime === t) n++; };
  state.slots.forEach(function (s) { count(s.vehicle); });
  state.queue.forEach(count);
  (state.future || []).forEach(count);
  return n;
}
function slotBlocked(dateKey, t) { const b = state.slotSettings && state.slotSettings.blocks; return !!(b && b[dateKey + '|' + t]); }
function slotAvail(dateKey, t) {
  if (slotBlocked(dateKey, t)) return { ok: false, blocked: true, used: slotCount(dateKey, t), cap: slotCap(t), left: 0 };
  const used = slotCount(dateKey, t), cap = slotCap(t);
  return { ok: used < cap, blocked: false, used: used, cap: cap, left: Math.max(0, cap - used) };
}
function partsStatusLabel(v) {
  if (!v || v.partsMode !== 'direct') return '-';
  return ({ pending: '송장 미등록', in_transit: '배송중', received: '수령 완료', issue: '확인 필요', none: '-' })[v.partsStatus || 'pending'] || '-';
}
function partsOverdue(v) {
  return !!(v && v.partsMode === 'direct' && v.partsStatus !== 'received' && v.dateKey && v.dateKey <= todayKey());
}
function partsBadgeHTML(v) {
  if (!v || v.partsMode === 'ones') return '<span class="chip ghost" style="font-size:10.5px">원스톱</span>';
  if (v.partsMode === 'self') return '<span class="chip ghost" style="font-size:10.5px">지참</span>';
  if (v.partsStatus === 'received') return '<span class="chip" style="background:#e9fbf3;color:#047857;border-color:#b7ecd9;font-size:10.5px">직배송-수령완료</span>';
  if (v.partsStatus === 'issue') return '<span class="chip" style="background:#fef2f2;color:#b91c1c;border-color:#f4c7c7;font-size:10.5px">확인 필요</span>';
  if (v.partsStatus === 'in_transit') return '<span class="chip" style="background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe;font-size:10.5px">직배송-배송중</span>';
  return '<span class="chip" style="background:#fffbeb;color:#92400e;border-color:#fde68a;font-size:10.5px">직배송-미도착</span>';
}
function partsLineHTML(v) {
  if (!v) return '';
  if (v.partsMode !== 'direct') return '<div class="bd-sub" style="margin-top:8px">부품: ' + (v.partsMode === 'ones' ? '원스톱(매장 부품)' : '부품 지참') + '</div>';
  let line = '<div class="bd-sub" style="margin-top:8px">부품 직배송: ' + esc(v.partName || '미입력') + ' · ' + partsStatusLabel(v);
  if (v.partsStatus === 'received') line += ' · ' + fmtDT(v.partsReceivedAt) + (v.partsLocation ? ' · 보관 ' + esc(v.partsLocation) : '');
  if (v.partsStatus === 'in_transit' && v.trackingNo) line += ' · ' + esc(v.carrier || '') + ' ' + esc(v.trackingNo);
  if (v.partsStatus === 'issue' && v.partsIssueNote) line += ' · ' + esc(v.partsIssueNote);
  line += '</div>';
  if (partsOverdue(v)) line += '<div class="parts-warn">부품 미도착 — 예약 당일인데 아직 도착하지 않았습니다. 매장에 문의해 주세요.</div>';
  return line;
}


function canSelfChange(v) {
  if (!v || v.status === 'cancelled') return { ok: false, reason: 'cancelled' };
  if (v.stage !== 0) return { ok: false, reason: 'arrived' };
  if (v.wantAt && v.wantAt - Date.now() < CHANGE_CUTOFF_MIN * 60000) return { ok: false, reason: 'cutoff' };
  return { ok: true };
}

function removeVehicleFromBuckets(v) {
  for (let i = 0; i < state.slots.length; i++) if (state.slots[i].vehicle === v) state.slots[i].vehicle = null;
  state.queue = state.queue.filter(function (x) { return x !== v; });
  state.future = (state.future || []).filter(function (x) { return x !== v; });
}

function placeVehicleForDate(v) {
  if (v.dateKey !== todayKey()) { state.future.push(v); return 'future'; }
  const w = firstFreeWait();
  if (w >= 0) { state.slots[w].vehicle = v; return SLOTS[w].id; }
  state.queue.push(v); return '입고 대기열';
}

function rescheduleVehicle(v, newDateKey, newSlotTime, urgent) {
  removeVehicleFromBuckets(v);
  v.dateKey = newDateKey;
  v.slotTime = newSlotTime;
  v.wantAt = new Date(newDateKey + 'T' + newSlotTime + ':00').getTime();
  v.resvType = urgent ? 'urgent' : 'normal';
  const place = placeVehicleForDate(v);
  pushLog(v.plate + ' — 예약 변경 ' + newDateKey + ' ' + newSlotTime + ' · ' + place, 'info');
  commit('예약 변경', function () { });
}

function cancelVehicle(v, reason) {
  removeVehicleFromBuckets(v);
  v.status = 'cancelled';
  v.cancelReason = reason;
  v.cancelledAt = Date.now();
  state.cancelled = state.cancelled || [];
  state.cancelled.unshift(v);
  state.cancelled = state.cancelled.slice(0, 30);
  pushLog(v.plate + ' — 예약 취소(' + reason + ') · 슬롯 복구', 'err');
  commit('예약 취소', function () { });
}

function promoteToday() {
  if (!state.future || !state.future.length) return;
  const tk = todayKey();
  const due = state.future.filter(function (v) { return v.dateKey === tk && v.status !== 'cancelled'; });
  if (!due.length) return;
  state.future = state.future.filter(function (v) { return v.dateKey !== tk; });
  due.forEach(function (v) {
    const w = firstFreeWait();
    if (w >= 0) state.slots[w].vehicle = v;
    else state.queue.push(v);
  });
  pushLog('오늘 예약 ' + due.length + '건이 대기 슬롯/대기열로 이동했습니다', 'info');
}

const BAYS = SLOTS.filter(function (s) { return s.kind === 'bay'; });

/* 표준공임표 — Gongim Auto 실제 단가 (usakim 광고, USD). [코드, 공정명, 승용공임, SUV공임, 대형공임, 승용부품, SUV부품, 대형부품]
   공임만 받는 정비소라 부품은 전부 지참(0). labor가 null이면 가격 미정 → "전화 문의"로 표시하고 금액 계산에서는 0으로 취급한다.
   엔진오일 대형은 광고의 +$10~20 중 하한 $10을 적용해 $19.99로 했다. */
const BASE_ITEMS = [
  ['oil', '엔진오일 교환', 9.99, 9.99, 19.99, 0, 0, 0],
  ['tire', '타이어 로테이션', 18, 20, 25, 0, 0, 0],
  ['brake', '브레이크 패드', 50, 50, 50, 0, 0, 0],
  ['mission', '자동변속기 오일 교환', 60, 60, 60, 0, 0, 0],
  ['acgas1', '에어컨 가스 충전(1,000g 미만)', 100, 100, 100, 0, 0, 0],
  ['acgas2', '에어컨 가스 충전(1,000g 이상)', 130, 130, 130, 0, 0, 0],
  ['brakefluid', '브레이크액', 60, 60, 60, 0, 0, 0],
  ['coolant', '냉각수', 50, 50, 50, 0, 0, 0],
  ['steering', '파워스티어링 오일', 40, 40, 40, 0, 0, 0],
  ['puncture', '펑크 수리', 10, 10, 10, 0, 0, 0],
  ['scan', '고장코드 스캔·리셋', 30, 30, 30, 0, 0, 0],
  ['inspect', '육안 점검', 0, 0, 0, 0, 0, 0],
  ['diag', '종합 진단', null, null, null, 0, 0, 0],
  ['battery', '배터리 교체', null, null, null, 0, 0, 0],
  ['align', '휠 얼라인먼트', null, null, null, 0, 0, 0],
  ['under', '하부 방청 코팅', null, null, null, 0, 0, 0],
  ['acfilter', '에어컨 필터', null, null, null, 0, 0, 0]
];
/* 차종별 단가는 표에 적힌 그대로 쓴다 (승용/SUV/대형 열이 각각 있음). 예전 차종별 배율·천원 단위 반올림은 USD에 맞지 않아 삭제했다. */
const SIZE_COL = { sedan: 2, suv: 3, large: 4 };
const SIZE_PCOL = { sedan: 5, suv: 6, large: 7 };
const LABOR = {};
['sedan', 'suv', 'large'].forEach(function (t) {
  LABOR[t] = BASE_ITEMS.map(function (it) {
    return { id: it[0], name: it[1], labor: it[SIZE_COL[t]] == null ? null : Number(it[SIZE_COL[t]]), parts: Number(it[SIZE_PCOL[t]]) || 0 };
  });
});
const itemOf = function (type, id) {
  return (LABOR[type] || []).find(function (x) { return x.id === id; }) || { id: id, name: id, labor: 0, parts: 0 };
};
/* 차량에 전화 문의(가격 미정) 항목이 포함돼 있는지 */
const hasNullPrice = function (v) {
  return (v.items || []).some(function (id) { const it = itemOf(v.type, id); return it && it.labor == null; });
};

/* ---------------- 유틸 ---------------- */
const $ = function (s, r) { return (r || document).querySelector(s); };
const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
/* 미국 업체라 달러 표시. 소수는 최대 2자리 ($9.99는 $9.99, $50은 $50). */
const usd = function (n) {
  n = Number(n || 0);
  return '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
};
/* 단가 표시: null → 전화 문의, 0 → 무료, 그 외 → 달러 */
const priceLabel = function (n) {
  if (n == null) return '전화 문의';
  if (!Number(n)) return '무료';
  return usd(n);
};
const pad2 = function (n) { return String(n).padStart(2, '0'); };
const hhmm = function (ts) { const d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const esc = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
};
const uid = function () { return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
const normPlate = function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); };
const clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };

/* ---------------- 상태 ---------------- */
const LS_KEY = 'gongim_twin_v2';
let state = null;
let screen = 'platform';       // platform | status
var isAdmin = false; // 기본은 고객 페이지. 관리자창 페이지 스크립트에서 isAdmin = true 로 바꾼다.
let selectedSlot = -1;
let custSlot = -1;
let bookingType = 'sedan';
let bookingParts = 'self';
let selSlotTime = '08:30';
let partsOnly = false;
let custLoc = null;      /* 'slot' | 'queue' | 'future' | 'cancelled' */
let custVehicle = null;  /* 조회된 차량 객체 */
let chgDate = '', chgTime = '';
let laborParts = 'self';
let cart = [];                 // 선택한 정비 항목 id
let simTimer = null;
let booted = false;

function statusOf(v) {
  if (!v) return null;
  if (v.delayed) return 'delayed';
  if (v.stage >= 5) return 'ready';
  if (v.stage <= 1) return 'waiting';
  return 'working';
}

function remainingMin(v) { return Math.max(0, Math.round((v.dur || 100) * (5 - v.stage) / 5)); }

function etaLabel(v) {
  if (!v) return '';
  if (v.stage >= 5) return '출고 대기';
  const left = remainingMin(v);
  const at = v.etaAt || (Date.now() + left * 60000);
  if (at <= Date.now()) return '곧 완료';
  return hhmm(at) + ' 완료 예정';
}

function amountOf(v, withParts) {
  return (v.items || []).reduce(function (a, id) {
    const it = itemOf(v.type, id);
    return a + it.labor + (withParts && v.partsMode === 'ones' ? it.parts : 0);
  }, 0);
}

function slotIndexOfVehicle(id) {
  return state.slots.findIndex(function (s) { return s.vehicle && s.vehicle.id === id; });
}

function findVehicleByPlate(plate) {
  const p = normPlate(plate);
  const i = state.slots.findIndex(function (s) { return s.vehicle && normPlate(s.vehicle.plate) === p; });
  if (i >= 0) return { slot: i, vehicle: state.slots[i].vehicle, queued: false, loc: 'slot' };
  const q = state.queue.find(function (v) { return normPlate(v.plate) === p; });
  if (q) return { slot: -1, vehicle: q, queued: true, loc: 'queue' };
  const fu = (state.future || []).find(function (v) { return normPlate(v.plate) === p; });
  if (fu) return { slot: -1, vehicle: fu, queued: false, loc: 'future' };
  const cx = (state.cancelled || []).find(function (v) { return normPlate(v.plate) === p; });
  if (cx) return { slot: -1, vehicle: cx, queued: false, loc: 'cancelled' };
  return null;
}

function allVehicles() {
  const out = state.slots.filter(function (s) { return s.vehicle; }).map(function (s) { return s.vehicle; });
  return out.concat(state.queue);
}

function firstFreeBay() {
  for (let i = 0; i < SLOTS.length; i++) if (SLOTS[i].kind === 'bay' && !state.slots[i].vehicle) return i;
  return -1;
}

function firstFreeWait() {
  for (let i = 0; i < SLOTS.length; i++) if (SLOTS[i].kind === 'wait' && !state.slots[i].vehicle) return i;
  return -1;
}

function makeVehicle(o) {
  const now = Date.now();
  const dur = o.dur || Math.min(240, 40 + (o.items || []).length * 25);
  const v = {
    id: uid(),
    plate: normPlate(o.plate),
    type: o.type || 'sedan',
    stage: typeof o.stage === 'number' ? o.stage : 0,
    delayed: !!o.delayed,
    items: (o.items || []).slice(),
    partsMode: o.partsMode || 'self',
    dur: dur,
    etaAt: 0,
    createdAt: now,
    customer: o.customer || '웹 예약',
    phone: o.phone || '',
    email: o.email || '',
    modelYear: o.modelYear || '',
    mileage: o.mileage || '',
    confirmed: false,
    invoiceNo: '',
    branch: o.branch || '둘루스 본점',
    wantAt: o.wantAt || 0,
    source: o.source || 'booking',
    status: o.status || 'active',
    cancelReason: o.cancelReason || '',
    cancelledAt: o.cancelledAt || 0,
    resvType: o.resvType || 'normal',
    dateKey: o.dateKey || dateKeyOf(o.wantAt) || todayKey(),
    slotTime: o.slotTime || (o.wantAt ? pad2(new Date(o.wantAt).getHours()) + ':' + pad2(new Date(o.wantAt).getMinutes()) : '08:30'),
    partName: o.partName || '',
    carrier: o.carrier || '',
    trackingNo: o.trackingNo || '',
    partsStatus: o.partsStatus || (o.partsMode === 'direct' ? (o.trackingNo ? 'in_transit' : 'pending') : 'none'),
    partsReceivedAt: o.partsReceivedAt || 0,
    partsLocation: o.partsLocation || '',
    partsIssueNote: o.partsIssueNote || ''
  };
  v.etaAt = now + Math.round(dur * (5 - v.stage) / 5) * 60000;
  return v;
}

/* 관리자창 '가짜 화면' 제거: 예전 시드 차량(가짜 고객) 번호판. 저장된 데이터에 남아 있으면 불러올 때 지운다. */
const SEED_PLATES = ['CTR4821', 'PKD2290', 'RVA7315', 'TFG5108', 'BLX6642'];
function isSeedVehicle(v) { return !!(v && SEED_PLATES.indexOf(v.plate) >= 0); }

function seed() {
  const now = Date.now();
  /* 실제 예약만 표시: 시드 차량 없이 빈 현장으로 시작한다 */
  const slots = SLOTS.map(function () { return { vehicle: null }; });
  return {
    v: 2, rev: 1,
    slots: slots,
    queue: [],
    future: [],
    cancelled: [],
    slotSettings: defaultSlotSettings(),
    log: [],
    reviews: [], /* v3.2: 임의 작성 후기 시드 제거 — 실제 고객이 남긴 후기만 표시 */
    qna: [
      { id: 'q1', q: '예약 없이 가도 되나요?', a: '가능하지만 대기열이 있으면 야외 대기 슬롯에서 순서를 기다립니다. 예약 고객이 우선 배정됩니다.', open: true },
      { id: 'q2', q: '부품을 직접 가져가도 되나요?', a: '네. 표준공임표에서 “부품 지참”을 고르면 공임만 청구됩니다.' },
      { id: 'q3', q: '수리 중인 내 차만 보고 싶어요.', a: '고객 뷰에서 차량번호를 조회하면 내 차의 베이와 6단계 진행만 표시되고 다른 차량은 가려집니다.' }
    ],
    myCar: null,
    history: [],
    invoices: [],
    sendLog: [],
    invoiceSeq: {},
    rateCard: null,
    rateCardAt: 0,
    materialRates: null,
    materialRatesAt: 0,
    consumableRates: null,
    consumableRatesAt: 0,
    settings: { sim: false, supabaseUrl: '', supabaseKey: '', invoiceWebhook: '' }, /* 자동 진행(가짜 흐름) 기본 끔 */
    realOnly: 1,
    savedAt: now
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.v !== 2 || !Array.isArray(s.slots) || s.slots.length !== SLOTS.length) return null;
    s.slots = s.slots.map(function (x) { return (x && typeof x === 'object') ? x : { vehicle: null }; });
    if (!Array.isArray(s.queue)) s.queue = [];
    if (!Array.isArray(s.log)) s.log = [];
    if (!Array.isArray(s.reviews)) s.reviews = [];
    if (!Array.isArray(s.qna)) s.qna = [];
    if (!Array.isArray(s.history)) s.history = [];
    if (!s.settings) s.settings = { sim: false };
    if (!Array.isArray(s.invoices)) s.invoices = [];
    if (!Array.isArray(s.sendLog)) s.sendLog = [];
    if (!s.invoiceSeq) s.invoiceSeq = {};
    if (typeof s.rateCardAt !== 'number') s.rateCardAt = 0;
    if (typeof s.materialRatesAt !== 'number') s.materialRatesAt = 0;
    if (typeof s.consumableRatesAt !== 'number') s.consumableRatesAt = 0;
    s.rev = s.rev || 1;
    if (!Array.isArray(s.future)) s.future = [];
    if (!Array.isArray(s.cancelled)) s.cancelled = [];
    s.slotSettings = normalizeSlotSettings(s.slotSettings);
    s.slots.forEach(function (x) { if (x && x.vehicle) migrateVehicle(x.vehicle); });
    s.queue.forEach(migrateVehicle);
    s.future.forEach(migrateVehicle);
    s.cancelled.forEach(migrateVehicle);
    if (!s.realOnly) { /* 1회 정리: 예전 시드 차량 제거, 자동 진행 끔 */
      s.slots.forEach(function (x) { if (isSeedVehicle(x.vehicle)) x.vehicle = null; });
      s.queue = s.queue.filter(function (v) { return !isSeedVehicle(v); });
      s.future = s.future.filter(function (v) { return !isSeedVehicle(v); });
      s.cancelled = s.cancelled.filter(function (v) { return !isSeedVehicle(v); });
      s.history = s.history.filter(function (h) { return !isSeedVehicle(h); });
      s.settings.sim = false;
      s.realOnly = 1;
    }
    return s;
  } catch (e) { return null; }
}

function save() {
  try { state.savedAt = Date.now(); localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경 무시 */ }
}

function pushLog(text, tone) {
  state.log.unshift({ t: Date.now(), text: text, tone: tone || '' });
  state.log = state.log.slice(0, 60);
}

function commit(reason, fn) {
  fn();
  state.rev = (state.rev || 1) + 1;
  save();
  renderAll();
  Bus.publish(reason);
}

const Bus = {
  bc: null,
  sb: null,
  channel: null,
  mode: 'local',
  init: function () {
    try {
      this.bc = new BroadcastChannel('gongim_twin_v2');
      const self = this;
      this.bc.onmessage = function (e) { self.receive(e.data); };
    } catch (e) { this.bc = null; }
    this.renderChips();
  },
  publish: function (reason) {
    try {
      if (this.bc) this.bc.postMessage({ type: 'state', rev: state.rev, reason: reason, snapshot: JSON.parse(JSON.stringify(state)) });
    } catch (e) { /* ignore */ }
    if (this.sb) this.pushAll();
  },
  receive: function (msg) {
    if (!msg || msg.type !== 'state' || !msg.snapshot) return;
    if ((msg.rev || 0) <= (state.rev || 1)) return;
    state = msg.snapshot;
    save();
    renderAll();
    toast('다른 탭에서 <b>' + esc(msg.reason || '상태') + '</b> 갱신을 받았습니다', true);
  },
  async connect(url, key) {
    if (!url || !key) throw new Error('URL과 anon key를 모두 입력하세요');
    const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    const client = mod.createClient(url, key);
    const probe = await client.from('bays').select('id').limit(1);
    if (probe.error) throw new Error('테이블 확인 실패: ' + probe.error.message);
    this.sb = client;
    this.mode = 'supabase';
    const self = this;
    this.channel = client.channel('twin-v2-' + Date.now().toString(36))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_orders' }, function (payload) {
        self.onOrderRow(payload);
      })
      .subscribe(function (status) {
        const el = $('#sbStatus');
        if (el) el.textContent = 'Realtime: ' + status;
        if (status === 'SUBSCRIBED') {
          self.mode = 'supabase';
          self.renderChips();
          toast('Supabase Realtime <b>구독 연결</b>', true);
        }
      });
    state.settings.supabaseUrl = url;
    state.settings.supabaseKey = key;
    save();
    this.renderChips();
    await this.pushAll();
  },
  disconnect: function () {
    try { if (this.channel && this.sb) this.sb.removeChannel(this.channel); } catch (e) { /* ignore */ }
    this.sb = null; this.channel = null; this.mode = 'local';
    state.settings.supabaseUrl = '';
    state.settings.supabaseKey = '';
    save();
    this.renderChips();
  },
  async pushAll() {
    if (!this.sb) return;
    const rows = allVehicles().map(function (v) {
      const idx = slotIndexOfVehicle(v.id);
      return {
        client_id: v.id,
        plate: v.plate,
        vehicle_type: v.type,
        stage: v.stage,
        bay_id: idx >= 0 ? SLOTS[idx].id : null,
        delayed: !!v.delayed,
        items: v.items,
        parts_mode: v.partsMode,
        branch: v.branch,
        customer_name: v.customer,
        scheduled_for: v.wantAt ? new Date(v.wantAt).toISOString() : null,
        updated_at: new Date().toISOString()
      };
    });
    if (!rows.length) return;
    try { await this.sb.from('service_orders').upsert(rows, { onConflict: 'client_id' }); }
    catch (e) { /* 네트워크/권한 실패는 화면을 막지 않는다 */ }
  },
  onOrderRow: function (payload) {
    const row = payload.new || payload.old;
    if (!row || !row.client_id) return;
    let touched = false;
    state.slots.forEach(function (s) {
      if (s.vehicle && s.vehicle.id === row.client_id) {
        if (typeof row.stage === 'number') s.vehicle.stage = clamp(row.stage, 0, 5);
        if (typeof row.delayed === 'boolean') s.vehicle.delayed = row.delayed;
        touched = true;
      }
    });
    if (touched) {
      state.rev++;
      save();
      renderAll();
      pushLog('Supabase Realtime — ' + row.plate + ' 상태 수신', 'info');
      if (typeof renderLog === 'function') renderLog();
    }
  },
  renderChips: function () {
    const label = this.mode === 'supabase' ? 'Supabase Realtime' : (this.bc ? 'BroadcastChannel' : '로컬 저장');
    const t = $('#connText'); if (t) t.textContent = label;
    const bt = $('#barConnText'); if (bt) bt.textContent = label;
    const chip = $('#connChip'); if (chip) chip.className = 'chip ' + (this.mode === 'supabase' ? 'sb' : 'local');
    const kv = $('#kvBus'); if (kv) kv.textContent = label;
  }
};

function createReservation(o) {
  const v = makeVehicle({
    plate: o.plate, type: o.type, stage: 0, items: o.items,
    partsMode: o.partsMode, customer: o.customer, phone: o.phone, email: o.email,
    modelYear: o.modelYear, mileage: o.mileage,
    branch: o.branch, wantAt: o.wantAt, source: 'booking',
    resvType: o.resvType || 'normal', dateKey: o.dateKey, slotTime: o.slotTime,
    partName: o.partName, carrier: o.carrier, trackingNo: o.trackingNo
  });
  /* 당일이 아닌 예약은 future 목록에 두고 3D에 올리지 않는다. 당일이 되면 부팅 시 승격된다. */
  if (v.dateKey !== todayKey()) {
    state.future.push(v);
    pushLog('예약 접수 — ' + v.plate + ' · ' + v.dateKey + ' ' + v.slotTime + ' · 미래 예약', 'ok');
    return { vehicle: v, place: v.dateKey + ' ' + v.slotTime + ' 예약', waitIndex: -1 };
  }
  const wait = firstFreeWait();
  let place;
  if (wait >= 0) { state.slots[wait].vehicle = v; place = SLOTS[wait].id; }
  else { state.queue.push(v); place = '입고 대기열'; }
  pushLog('예약 접수 — ' + v.plate + ' · ' + place + ' · ' + STAGES[0], 'ok');
  return { vehicle: v, place: place, waitIndex: wait };
}

function statusColorOf(v) { const k = statusOf(v); return k ? STATUS[k].color : '#94a3b8'; }

function statusLabelOf(v) { const k = statusOf(v); return k ? STATUS[k].label : '비어 있음'; }

function cartSum(type, partsMode) {
  let labor = 0, parts = 0;
  cart.forEach(function (id) {
    const it = itemOf(type, id);
    labor += it.labor;
    if (partsMode === 'ones') parts += it.parts;
  });
  return { labor: labor, parts: parts, total: labor + parts };
}
