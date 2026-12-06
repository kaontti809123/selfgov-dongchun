// 동춘1동 프로그램 시간표 — 관리자용
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ================= 설정 ================= */
const firebaseConfig = {
  apiKey: "AIzaSyD4pYOD0EEZHJq0lpcZkMSQaMbEHFVdy48",
  authDomain: "selfgov-dongchun.firebaseapp.com",
  projectId: "selfgov-dongchun",
  storageBucket: "selfgov-dongchun.firebasestorage.app",
  messagingSenderId: "927465946782",
  appId: "1:927465946782:web:78f1efa5acd4f7c7c8058f",
};
// 관리자 공용 계정 (화면에는 비밀번호만 입력). 비밀번호는 설정 화면에서 바꿀 수 있다.
const ADMIN_EMAIL = "admin@selfgov-dongchun.firebaseapp.com";
// 처음 한 번 계정을 만들 때만 쓰는 초기 비밀번호의 SHA-256 (평문은 코드에 두지 않음)
const INITIAL_PW_HASH = "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9";

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);

/* ================= 상태 ================= */
const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
const CATS = {
  sport: { name: "운동·댄스", re: /요가|필라테스|스트레칭|줌바|댄스|골프|체조|탁구|배드민턴|헬스|근력|태극|걷기/ },
  art: { name: "예술·공예", re: /수채화|캘리|스케치|보태니컬|뜨개|그림|공예|미술|서예|도자|드로잉|퀼트|꽃/ },
  study: { name: "어학·교양", re: /영어|일본어|중국어|외국어|경매|부동산|인문|타로|역사|독서|글쓰기|재테크|심리/ },
  digital: { name: "디지털", re: /AI|스마트폰|컴퓨터|코딩|키오스크|유튜브|디지털|사진|영상/i },
  music: { name: "음악", re: /노래|기타|우쿨렐레|하모니카|악기|합창|피아노|드럼|오카리나/ },
  etc: { name: "기타", re: /.^/ },
};
const TABS = [
  { id: "tt", name: "시간표", icon: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h3M13.5 13.5h3M7.5 17h3"/>' },
  { id: "list", name: "프로그램", icon: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>' },
  { id: "propose", name: "공강 제안", icon: '<path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.5.4.8 1 .8 1.7V16h6v-.1c0-.6.3-1.2.8-1.6A6.5 6.5 0 0 0 12 2.5z"/>' },
  { id: "log", name: "변경 기록", icon: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3.5 2"/>' },
  { id: "settings", name: "설정", icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>' },
];

const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const S = {
  programs: [], removed: [], changes: [], updated: null, source: "",
  proposals: [], propMode: "cloud",
  ui: {
    tab: "tt", mode: ls.get("ttMode", null), day: null,
    place: "", program: "", status: "", q: "", gone: true, showProps: true,
  },
  hours: ls.get("hours", { open: "09:00", close: "22:00", min: 50 }),
};

/* ================= 도우미 ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const toMin = t => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
const hm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const nf = new Intl.NumberFormat("ko-KR");
const won = n => n == null || n === "" ? "-" : Number(n) === 0 ? "무료" : nf.format(n) + "원";
const dur = m => (m >= 60 ? Math.floor(m / 60) + "시간" : "") + (m % 60 ? " " + (m % 60) + "분" : "");
const todayDay = () => DAYS[(new Date().getDay() + 6) % 7];
const isMobile = () => matchMedia("(max-width: 899px)").matches;
async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
const catOf = p => p.category || Object.keys(CATS).find(k => CATS[k].re.test(p.title || "")) || "etc";
const shortTitle = t => String(t || "").replace(/\((성인|성인-여성|성인-남성)\)$/, "").trim();

function state(p) {
  if (p._gone) return "gone";
  const st = p.status || "";
  const full = p.capacity && p.applied >= p.capacity;
  if (/접수중|신청중/.test(st)) return full ? "full" : "open";
  if (full) return "full";
  return "closed";
}
const STATE_NAME = { open: "접수중", full: "정원 마감", closed: "신청 마감", gone: "폐지" };
const chipState = p => { const s = state(p); return `<span class="chip st-${s}"><span class="dot"></span>${STATE_NAME[s]}</span>`; };
const groupSlots = slots => {
  const g = {};
  (slots || []).forEach(s => { const k = s.start + "~" + s.end; (g[k] = g[k] || []).push(s.day); });
  return Object.entries(g).map(([t, ds]) => ds.join("·") + " " + t).join(", ");
};

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("on"), 2600);
}

/* ================= 테마 ================= */
function applyTheme(t) {
  const mode = t === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
  document.documentElement.dataset.theme = mode;
  $("#themeColor").content = mode === "dark" ? "#0f1514" : "#eef2f1";
  $("#themeBtn").setAttribute("aria-label", mode === "dark" ? "라이트 모드로 바꾸기" : "다크 모드로 바꾸기");
}
let themePref = ls.get("themePref", "system");
applyTheme(themePref);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => themePref === "system" && applyTheme("system"));
function setTheme(t) {
  themePref = t;
  ls.set("themePref", t);
  try { localStorage.setItem("theme", t === "system" ? "" : t); } catch {}
  applyTheme(t);
  if (S.ui.tab === "settings") renderSettings();
}

/* ================= 로그인 ================= */
function showLogin() {
  $("#app").hidden = true;
  $("#login").hidden = false;
  setTimeout(() => !isMobile() && $("#pw").focus(), 50);
}
async function onLoginSubmit(e) {
  e.preventDefault();
  const pw = $("#pw").value;
  const err = $("#loginErr");
  const btn = $("#loginBtn");
  err.textContent = "";
  if (pw.length < 6) { err.textContent = "비밀번호는 6자 이상이에요. 다시 확인해 주세요."; $("#pw").focus(); return; }
  btn.disabled = true;
  btn.textContent = "확인하는 중…";
  try {
    await signInWithEmailAndPassword(auth, ADMIN_EMAIL, pw);
  } catch (e1) {
    const code = e1.code || "";
    if (/invalid-credential|user-not-found|wrong-password|invalid-login/.test(code) && (await sha256(pw)) === INITIAL_PW_HASH) {
      // 관리자 계정이 아직 없으면 초기 비밀번호로 한 번 만든다
      try { await createUserWithEmailAndPassword(auth, ADMIN_EMAIL, pw); }
      catch (e2) { err.textContent = loginMsg(e2.code === "auth/email-already-in-use" ? "auth/wrong-password" : e2.code); }
    } else {
      err.textContent = loginMsg(code);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "들어가기";
  }
}
function loginMsg(code = "") {
  if (/too-many/.test(code)) return "시도가 많아 잠시 막혔어요. 몇 분 뒤 다시 입력해 주세요.";
  if (/network/.test(code)) return "인터넷 연결을 확인한 뒤 다시 시도해 주세요.";
  if (/operation-not-allowed/.test(code)) return "Firebase에서 이메일/비밀번호 로그인을 켜 주세요.";
  return "비밀번호가 맞지 않아요. 다시 입력해 주세요.";
}

/* ================= 데이터 ================= */
async function loadData() {
  const bust = "?t=" + Date.now();
  const get = async (f, d) => { try { const r = await fetch("data/" + f + bust, { cache: "no-store" }); return r.ok ? await r.json() : d; } catch { return d; } };
  const [pj, rm, ch] = await Promise.all([get("programs.json", null), get("removed.json", []), get("changes.json", [])]);
  if (pj) {
    S.programs = pj.programs || [];
    S.updated = pj.updated_at;
    S.source = pj.source;
  }
  S.removed = (rm || []).map(p => ({ ...p, _gone: true }));
  S.changes = ch || [];
  const d = S.updated ? new Date(S.updated) : null;
  $("#updated").textContent = d
    ? `연수구청 기준 · ${new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" }).format(d)} 업데이트`
    : "아직 수집된 데이터가 없어요";
}

/* 제안: Firestore에 저장 (규칙이 막혀 있으면 이 기기에만 저장) */
let unsub = null;
function subscribeProposals() {
  unsub && unsub();
  unsub = onSnapshot(collection(db, "proposals"), snap => {
    S.propMode = "cloud";
    S.proposals = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    rerenderSoft();
  }, err => {
    console.warn("제안 저장소 접근 실패", err.code);
    S.propMode = "local";
    S.proposals = ls.get("proposals", []);
    rerenderSoft();
  });
}
const store = {
  async add(p) {
    if (S.propMode === "cloud") return addDoc(collection(db, "proposals"), { ...p, createdAt: serverTimestamp() });
    p.id = "local-" + Date.now(); p.createdAt = Date.now();
    S.proposals.push(p); ls.set("proposals", S.proposals); rerenderSoft();
  },
  async update(id, p) {
    if (S.propMode === "cloud") return updateDoc(doc(db, "proposals", id), p);
    S.proposals = S.proposals.map(x => x.id === id ? { ...x, ...p } : x); ls.set("proposals", S.proposals); rerenderSoft();
  },
  async remove(id) {
    if (S.propMode === "cloud") return deleteDoc(doc(db, "proposals", id));
    S.proposals = S.proposals.filter(x => x.id !== id); ls.set("proposals", S.proposals); rerenderSoft();
  },
};

/* ================= 계산 ================= */
const active = () => S.programs;
const rooms = () => [...new Set(active().map(p => p.place).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
function usedDays() {
  const all = active().concat(S.proposals);
  const days = DAYS.slice(0, 5);
  ["토", "일"].forEach(d => { if (all.some(p => (p.slots || []).some(s => s.day === d) || p.day === d)) days.push(d); });
  return days;
}
const propSlots = p => p.day && p.start && p.end ? [{ day: p.day, start: p.start, end: p.end }] : [];

/** 장소·요일별 공강 (운영시간 안에서 기준 분 이상 비는 시간) */
function freeSlots(room, day) {
  const open = toMin(S.hours.open), close = toMin(S.hours.close), min = Number(S.hours.min) || 50;
  const busy = [];
  active().filter(p => p.place === room).forEach(p => (p.slots || []).forEach(s => s.day === day && busy.push([toMin(s.start), toMin(s.end)])));
  busy.sort((a, b) => a[0] - b[0]);
  const out = [];
  let cur = open;
  busy.forEach(([a, b]) => { if (a - cur >= min) out.push([cur, Math.min(a, close)]); cur = Math.max(cur, b); });
  if (close - cur >= min) out.push([cur, close]);
  // 10분 단위로 다듬기
  return out.map(([a, b]) => [Math.ceil(a / 10) * 10, Math.floor(b / 10) * 10]).filter(([a, b]) => b - a >= min);
}
function conflicts(day, start, end, place, exceptId) {
  const a = toMin(start), b = toMin(end);
  return active().filter(p => (!place || p.place === place) && (p.slots || []).some(s => s.day === day && toMin(s.start) < b && toMin(s.end) > a))
    .concat(S.proposals.filter(p => p.id !== exceptId && p.day === day && (!place || p.place === place) && p.start && toMin(p.start) < b && toMin(p.end) > a));
}

function filtered({ withGone = S.ui.gone } = {}) {
  const { place, status, q } = S.ui;
  const qq = q.trim();
  return active().concat(withGone ? S.removed : []).filter(p =>
    (!place || p.place === place) &&
    (!status || state(p) === status) &&
    (!qq || `${p.title} ${p.instructor || ""} ${p.place || ""} ${CATS[catOf(p)].name}`.includes(qq)));
}

/* ================= 화면 틀 ================= */
function renderTabs() {
  const btn = t => `<button type="button" data-tab="${t.id}" ${S.ui.tab === t.id ? 'aria-current="page"' : ""}><svg aria-hidden="true" viewBox="0 0 24 24">${t.icon}</svg><span>${t.name}</span>${t.id === "propose" && S.proposals.length ? `<span class="count num">${S.proposals.length}</span>` : ""}</button>`;
  $("#tabs").innerHTML = TABS.map(btn).join("");
  $("#bottomTabs").innerHTML = TABS.map(t => btn(t).replace(/<span class="count[^>]*>\d+<\/span>/, "")).join("");
}
function go(tab, { push = true } = {}) {
  if (!TABS.some(t => t.id === tab)) tab = "tt";
  S.ui.tab = tab;
  if (push && location.hash !== "#" + tab) history.replaceState(null, "", "#" + tab);
  TABS.forEach(t => { $("#view-" + t.id).hidden = t.id !== tab; });
  $("#pageTitle").textContent = TABS.find(t => t.id === tab).name;
  renderTabs();
  render();
  window.scrollTo({ top: 0 });
}
function render() {
  ({ tt: renderTT, list: renderList, propose: renderPropose, log: renderLog, settings: renderSettings })[S.ui.tab]();
}
function rerenderSoft() {
  renderTabs();
  if (["tt", "propose"].includes(S.ui.tab)) render();
}

/* ---------- 공통 필터 ---------- */
function filtersHTML({ program = true } = {}) {
  const progs = active().slice().sort((a, b) => a.title.localeCompare(b.title, "ko"));
  return `<div class="filters" role="group" aria-label="보기 조건">
    <div class="sel"><label class="sr" for="fPlace">장소</label><select id="fPlace" name="place" autocomplete="off">
      <option value="">모든 장소</option>${rooms().map(r => `<option ${S.ui.place === r ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></div>
    <div class="sel"><label class="sr" for="fStatus">상태</label><select id="fStatus" name="status" autocomplete="off">
      ${[["", "모든 상태"], ["open", "접수중"], ["full", "정원 마감"], ["closed", "신청 마감"]].map(([v, n]) => `<option value="${v}" ${S.ui.status === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    ${program ? `<div class="sel wide"><label class="sr" for="fProgram">프로그램별 보기</label><select id="fProgram" name="program" autocomplete="off">
      <option value="">프로그램별로 보기…</option>${progs.map(p => `<option value="${esc(p.id)}" ${S.ui.program === p.id ? "selected" : ""}>${esc(shortTitle(p.title))}</option>`).join("")}</select></div>` : ""}
    <div class="wide"><label class="sr" for="fq">검색</label><input id="fq" name="q" type="search" autocomplete="off" placeholder="프로그램·강사 검색…" value="${esc(S.ui.q)}"></div>
  </div>`;
}

function statsHTML() {
  const ps = active();
  const open = ps.filter(p => state(p) === "open").length;
  const applied = ps.reduce((a, p) => a + (p.applied || 0), 0);
  const cap = ps.reduce((a, p) => a + (p.capacity || 0), 0);
  const freeTotal = rooms().reduce((a, r) => a + DAYS.slice(0, 5).reduce((b, d) => b + freeSlots(r, d).reduce((c, [x, y]) => c + y - x, 0), 0), 0);
  return `<div class="stats">${[
    [ps.length + "개", "운영 프로그램"],
    [open + "개", "지금 접수중"],
    [cap ? Math.round(applied / cap * 100) + "%" : "-", `신청률 ${nf.format(applied)}/${nf.format(cap)}명`],
    [Math.round(freeTotal / 60) + "시간", "주중 공강 (장소 합계)"],
    [S.proposals.length + "건", "제안한 프로그램"],
  ].map(([b, s]) => `<div class="card stat"><b>${b}</b><span>${s}</span></div>`).join("")}</div>`;
}

/* ================= 시간표 ================= */
function renderTT() {
  const mode = S.ui.mode || (isMobile() ? "day" : "week");
  const days = usedDays();
  if (!S.ui.day || !days.includes(S.ui.day)) S.ui.day = days.includes(todayDay()) ? todayDay() : days[0];
  const sel = S.ui.program ? active().find(p => p.id === S.ui.program) : null;

  let html = statsHTML() + filtersHTML();
  if (sel) {
    const c = catOf(sel);
    html += `<div class="card focus-card cat-${c}" style="--cfg:var(--c-${c})">
      <div style="min-width:0"><h3>${esc(shortTitle(sel.title))}</h3><p>${esc(groupSlots(sel.slots) || "시간 정보 없음")} · ${esc(sel.place || "")} · ${sel.applied}/${sel.capacity}명</p></div>
      <div style="display:flex;gap:6px;margin-left:auto;flex-wrap:wrap"><button class="btn btn-ghost" type="button" data-open="${esc(sel.id)}">상세 보기</button><button class="btn btn-ghost" type="button" id="clearProg">전체 보기</button></div></div>`;
  }
  html += `<div class="row-between">
    <div class="seg" role="group" aria-label="보기 방식">
      <button type="button" data-mode="day" aria-pressed="${mode === "day"}">하루씩</button>
      <button type="button" data-mode="week" aria-pressed="${mode === "week"}">주간</button>
    </div>
    <div class="legend" aria-label="분류 색">${Object.entries(CATS).filter(([k]) => active().some(p => catOf(p) === k)).map(([k, c]) => `<span class="chip cat cat-${k}">${c.name}</span>`).join("")}<span class="chip" style="color:var(--accent);background:var(--accent-soft)">제안</span></div>
  </div>`;
  html += mode === "day" ? dayView(days) : weekView(days);
  $("#view-tt").innerHTML = html;
}

function ttItems() {
  const items = filtered();
  return S.ui.program ? items.filter(p => p.id === S.ui.program) : items;
}
const ttProps = () => (S.ui.showProps && !S.ui.program) ? S.proposals.filter(p => !S.ui.place || p.place === S.ui.place) : [];

function dayView(days) {
  const today = todayDay();
  const items = ttItems();
  const props = ttProps();
  let html = `<div class="days" style="--n:${days.length}" role="group" aria-label="요일 선택">${days.map(d => {
    const n = items.filter(p => (p.slots || []).some(s => s.day === d)).length;
    return `<button type="button" data-day="${d}" aria-pressed="${S.ui.day === d}" class="${d === today ? "today" : ""}">${d}<small class="num">${n}개</small></button>`;
  }).join("")}</div>`;

  const d = S.ui.day;
  const entries = [];
  items.forEach(p => (p.slots || []).filter(s => s.day === d).forEach(s => entries.push({ p, s, a: toMin(s.start) })));
  props.filter(p => p.day === d).forEach(p => entries.push({ p, s: { start: p.start, end: p.end }, a: toMin(p.start), prop: true }));
  entries.sort((x, y) => x.a - y.a);

  html += `<div class="timeline">`;
  if (!entries.length) html += `<div class="empty">${d}요일에는 조건에 맞는 프로그램이 없어요.</div>`;
  entries.forEach(({ p, s, prop }) => {
    html += `<div class="tl-item"><div class="tl-time">${s.start}<small>${s.end}</small></div>${prop ? propCardSmall(p) : pcard(p)}</div>`;
  });
  html += `</div>`;

  // 이 날의 공강
  const rs = S.ui.program ? [] : S.ui.place ? [S.ui.place] : rooms();
  const frees = rs.flatMap(r => freeSlots(r, d).map(([a, b]) => ({ r, a, b })));
  if (frees.length) {
    html += `<h2 class="section-title">${d}요일 공강 <span class="chip num">${frees.length}</span></h2><div class="timeline">`;
    frees.sort((x, y) => x.a - y.a).forEach(({ r, a, b }) => {
      html += `<div class="free"><div class="tl-time">${hm(a)}<small>${hm(b)}</small></div>
        <div class="free-box"><span><b>${esc(r)}</b> · ${dur(b - a)} 비어 있음</span>
        <button class="btn btn-ghost" type="button" data-propose="${d}|${hm(a)}|${hm(Math.min(b, a + 110))}|${esc(r)}">이 시간에 제안</button></div></div>`;
    });
    html += `</div>`;
  }
  return html;
}

function pcard(p, { dim = false } = {}) {
  const c = catOf(p), st = state(p);
  const pct = p.capacity ? Math.min(100, Math.round(p.applied / p.capacity * 100)) : 0;
  return `<button type="button" class="pcard cat-${c} ${st === "gone" ? "gone" : ""} ${dim ? "dim" : ""}" data-open="${esc(p.id)}">
    <div class="tags">${chipState(p)}<span class="chip">${CATS[c].name}</span>${isNew(p) ? `<span class="chip" style="color:var(--accent)">신규</span>` : ""}</div>
    <h3>${esc(shortTitle(p.title))}</h3>
    <div class="meta"><span>${esc(p.place || "장소 미정")}</span><span>${esc(p.instructor || "")}</span><span class="num">${won(p.fee)}</span>${p.capacity ? `<span class="num">${p.applied}/${p.capacity}명</span>` : ""}</div>
    ${p.capacity && st !== "gone" ? `<div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ""}
  </button>`;
}
function propCardSmall(p) {
  return `<button type="button" class="pcard" style="--cbg:var(--accent-soft);--cfg:var(--accent);border:1.5px dashed var(--accent)" data-editprop="${esc(p.id)}">
    <div class="tags"><span class="chip" style="color:var(--accent)">제안 · ${esc(p.state || "검토중")}</span></div>
    <h3>${esc(p.title)}</h3><div class="meta"><span>${esc(p.place || "")}</span><span>${esc(p.target || "")}</span></div></button>`;
}
function isNew(p) {
  if (!p.first_seen || !S.changes.length) return false;
  const base = S.changes[S.changes.length - 1].date.slice(0, 10);
  return p.first_seen > base && (Date.now() - new Date(p.first_seen)) / 864e5 <= 14;
}

function weekView(days) {
  const items = ttItems();
  const props = ttProps();
  const slots = [];
  items.forEach(p => (p.slots || []).forEach(s => slots.push({ p, ...s, a: toMin(s.start), b: toMin(s.end) })));
  props.forEach(p => propSlots(p).forEach(s => slots.push({ p, ...s, a: toMin(s.start), b: toMin(s.end), prop: true })));
  let lo = toMin(S.hours.open), hi = toMin(S.hours.close);
  slots.forEach(s => { lo = Math.min(lo, Math.floor(s.a / 60) * 60); hi = Math.max(hi, Math.ceil(s.b / 60) * 60); });
  const H = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hour")) || 64;
  const px = m => (m - lo) / 60 * H;
  const today = todayDay();
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();

  let html = `<div class="tt-wrap"><div class="tt" style="grid-template-columns:52px repeat(${days.length},minmax(118px,1fr))" data-lo="${lo}">`;
  html += `<div class="hd corner"></div>` + days.map(d => `<div class="hd ${d === today ? "today" : ""}">${d}${d === today ? "<small>오늘</small>" : ""}</div>`).join("");
  html += `<div class="times" aria-hidden="true">` + Array.from({ length: (hi - lo) / 60 }, (_, i) => `<div>${hm(lo + i * 60)}</div>`).join("") + `</div>`;
  days.forEach(d => {
    const ds = slots.filter(s => s.day === d).sort((x, y) => x.a - y.a || y.b - x.b);
    const lanes = [];
    ds.forEach(s => { let i = lanes.findIndex(end => end <= s.a); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = s.b; s.lane = i; });
    ds.forEach(s => { s.n = Math.max(...ds.filter(o => o.a < s.b && o.b > s.a).map(o => o.lane)) + 1; });
    html += `<div class="col ${d === today ? "today" : ""}" data-col="${d}" style="height:${px(hi)}px" title="빈 곳을 누르면 이 시간에 프로그램을 제안할 수 있어요">`;
    html += ds.map(s => {
      const w = 100 / s.n;
      const pos = `top:${px(s.a) + 1}px;height:${Math.max(px(s.b) - px(s.a) - 2, 24)}px;left:calc(${w * s.lane}% + 3px);width:calc(${w}% - 6px)`;
      if (s.prop) return `<button type="button" class="blk prop" data-editprop="${esc(s.p.id)}" style="${pos}"><span class="t">${esc(s.p.title)}</span><span class="s">제안 · ${s.start}~${s.end}</span></button>`;
      const c = catOf(s.p), st = state(s.p);
      const dim = false;
      return `<button type="button" class="blk cat-${c} ${st === "gone" ? "gone" : ""} ${dim ? "dim" : ""}" data-open="${esc(s.p.id)}" style="${pos}" aria-label="${esc(shortTitle(s.p.title))}, ${d}요일 ${s.start}부터 ${s.end}까지, ${STATE_NAME[st]}">
        <span class="t">${esc(shortTitle(s.p.title))}</span><span class="s">${s.start}~${s.end} · ${esc(s.p.place || "")}</span></button>`;
    }).join("");
    if (d === today && nowMin > lo && nowMin < hi) html += `<div class="now-line" style="top:${px(nowMin)}px" aria-hidden="true"></div>`;
    html += `</div>`;
  });
  html += `</div></div><p class="hint">빈 칸을 누르면 그 시간에 들어갈 프로그램을 제안할 수 있어요. 줄무늬는 폐지된 강좌, 코럴 점선은 제안이에요.</p>`;
  return html;
}

/* ================= 프로그램 목록 ================= */
function renderList() {
  const items = filtered().sort((a, b) => (a._gone ? 1 : 0) - (b._gone ? 1 : 0) || a.title.localeCompare(b.title, "ko"));
  let html = filtersHTML({ program: false });
  if (!items.length) html += `<div class="empty">조건에 맞는 프로그램이 없어요. 검색어나 장소를 바꿔 보세요.</div>`;
  Object.entries(CATS).forEach(([k, c]) => {
    const g = items.filter(p => catOf(p) === k && !p._gone);
    if (!g.length) return;
    html += `<h2 class="section-title"><span class="chip cat cat-${k}">${c.name}</span><span class="num" style="color:var(--sub);font-size:14px">${g.length}개</span></h2><div class="grid-cards">${g.map(p => pcard(p)).join("")}</div>`;
  });
  const gone = items.filter(p => p._gone);
  if (gone.length) html += `<h2 class="section-title">최근 폐지 <span class="chip num">${gone.length}</span></h2><div class="grid-cards">${gone.map(p => pcard(p)).join("")}</div>`;
  $("#view-list").innerHTML = html;
}

/* ================= 공강 제안 ================= */
function renderPropose() {
  let html = "";
  if (S.propMode === "local") html += `<div class="banner" role="note"><span>지금은 제안이 <b>이 기기에만</b> 저장돼요. 관리자끼리 함께 보려면 설정 화면의 "제안 공유 켜기"를 확인해 주세요.</span></div>`;
  html += `<div class="row-between"><p style="margin:0;color:var(--sub);font-size:14px">빈 시간에 들어갈 프로그램을 정리해서 주민자치회의 자료로 출력할 수 있어요.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost" type="button" data-propose="">새 제안 쓰기</button><button class="btn btn-primary" type="button" id="printBtn">회의 자료 만들기</button></div></div>`;

  const order = { "채택": 0, "검토중": 1, "보류": 2 };
  const props = S.proposals.slice().sort((a, b) => (order[a.state] ?? 1) - (order[b.state] ?? 1) || DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || String(a.start).localeCompare(String(b.start)));
  html += `<h2 class="section-title">제안한 프로그램 <span class="chip num">${props.length}</span></h2>`;
  html += props.length ? `<div class="grid-cards">${props.map(p => {
    const c = p.category || "etc";
    const cf = p.day ? conflicts(p.day, p.start, p.end, p.place, p.id) : [];
    return `<article class="card prop-card">
      <div class="tags" style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip" style="color:var(--accent);background:var(--accent-soft)">${esc(p.state || "검토중")}</span><span class="chip cat cat-${c}">${CATS[c]?.name || "기타"}</span>${p.priority ? `<span class="chip">우선순위 ${esc(p.priority)}</span>` : ""}</div>
      <h3>${esc(p.title)}</h3>
      <p class="num">${p.day ? `${esc(p.day)} ${esc(p.start)}~${esc(p.end)}` : "시간 미정"} · ${esc(p.place || "장소 미정")}</p>
      <p>${esc([p.target, p.fee !== "" && p.fee != null ? won(p.fee) : "", p.capacity ? p.capacity + "명" : ""].filter(Boolean).join(" · "))}</p>
      ${p.reason ? `<p>${esc(p.reason)}</p>` : ""}
      ${cf.length ? `<p style="color:var(--warn)">겹치는 시간: ${esc(cf.map(x => shortTitle(x.title)).join(", "))}</p>` : ""}
      <div class="acts"><button class="btn btn-ghost" type="button" data-editprop="${esc(p.id)}">수정</button><button class="btn btn-ghost" type="button" data-delprop="${esc(p.id)}">삭제</button></div>
    </article>`;
  }).join("")}</div>` : `<div class="empty">아직 제안이 없어요. 아래 공강 시간에서 "제안"을 누르거나 시간표의 빈 칸을 눌러 시작하세요.</div>`;

  html += `<h2 class="section-title">장소별 공강 시간</h2><p style="margin:-4px 0 12px;color:var(--sub);font-size:13px">운영시간 ${esc(S.hours.open)}~${esc(S.hours.close)}, ${esc(S.hours.min)}분 이상 비는 시간 기준 (설정에서 바꿀 수 있어요)</p><div class="free-grid">`;
  rooms().forEach(r => {
    const list = usedDays().flatMap(d => freeSlots(r, d).map(([a, b]) => ({ d, a, b })));
    const total = list.reduce((x, s) => x + s.b - s.a, 0);
    html += `<div class="card room-card"><h3>${esc(r)} <span class="chip num">${Math.round(total / 60)}시간</span></h3><div class="slot-list">${list.map(({ d, a, b }) =>
      `<div class="slot"><span><b>${d}</b>${hm(a)}~${hm(b)}</span><button class="btn btn-ghost" type="button" data-propose="${d}|${hm(a)}|${hm(Math.min(b, a + 110))}|${esc(r)}" aria-label="${esc(r)} ${d}요일 ${hm(a)}에 제안">제안</button></div>`).join("") || `<p style="color:var(--sub);font-size:13px;margin:0">빈 시간이 없어요</p>`}</div></div>`;
  });
  html += `</div>`;
  $("#view-propose").innerHTML = html;
}

/* ================= 변경 기록 ================= */
function renderLog() {
  const names = { title: "이름", status: "상태", fee: "수강료", applied: "신청인원", capacity: "정원", slots: "요일·시간", place: "장소", instructor: "강사", edu_start: "시작일", edu_end: "종료일" };
  const fmt = v => Array.isArray(v) ? groupSlots(v) || "없음" : (v ?? "-");
  const df = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  $("#view-log").innerHTML = S.changes.length ? `<div class="card log">${S.changes.map(c => `
    <div class="day"><h3>${df.format(new Date(c.date))} <span class="chip num">${c.count}개 운영</span></h3>
    ${c.changes.length ? `<ul>${c.changes.map(x => `<li><span class="chip" style="${x.type === "신규" ? "color:var(--accent)" : ""}">${esc(x.type)}</span><b>${esc(shortTitle(x.title))}</b>${x.fields ? `<span>${x.fields.map(f => `${names[f] || f} ${esc(fmt(x.before[f]))} → ${esc(fmt(x.after[f]))}`).join(", ")}</span>` : ""}</li>`).join("")}</ul>` : `<p style="margin:0;color:var(--sub);font-size:14px">${c === S.changes[S.changes.length - 1] ? "첫 수집 (이날부터 변경을 기록해요)" : "바뀐 것 없음"}</p>`}
    </div>`).join("")}</div>` : `<div class="empty">아직 변경 기록이 없어요.</div>`;
}

/* ================= 설정 ================= */
let installEvt = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (S.ui.tab === "settings") renderSettings(); });
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;

function renderSettings() {
  $("#view-settings").innerHTML = `<div class="set-list">
    <section class="card set-item" aria-labelledby="s-app">
      <h3 id="s-app">휴대폰에 앱으로 설치</h3>
      ${standalone() ? `<p>지금 앱으로 열려 있어요.</p>` : installEvt
        ? `<p>홈 화면에 아이콘이 생기고, 주소창 없이 앱처럼 열려요.</p><button class="btn btn-primary" type="button" id="installBtn">앱 설치하기</button>`
        : `<p>안드로이드 크롬에서 이렇게 설치할 수 있어요.</p><ol><li>크롬으로 이 사이트 열기</li><li>오른쪽 위 <b>⋮</b> 메뉴 누르기</li><li><b>앱 설치</b> 또는 <b>홈 화면에 추가</b> 누르기</li><li>홈 화면의 <b>동춘 시간표</b> 아이콘으로 열기</li></ol>`}
    </section>
    <section class="card set-item" aria-labelledby="s-theme">
      <h3 id="s-theme">화면 테마</h3><p>시스템을 고르면 휴대폰 설정을 따라가요.</p>
      <div class="seg" role="group" aria-label="테마">${[["light", "라이트"], ["dark", "다크"], ["system", "시스템"]].map(([v, n]) => `<button type="button" data-theme-set="${v}" aria-pressed="${themePref === v}">${n}</button>`).join("")}</div>
    </section>
    <section class="card set-item" aria-labelledby="s-pw">
      <h3 id="s-pw">관리자 비밀번호 바꾸기</h3><p>바꾸면 다른 관리자도 새 비밀번호로 들어와야 해요.</p>
      <form id="pwForm" novalidate>
        <input type="text" name="username" autocomplete="username" value="admin" hidden aria-hidden="true" tabindex="-1">
        <label class="field"><span>지금 비밀번호</span><input name="current" type="password" autocomplete="current-password" required></label>
        <label class="field"><span>새 비밀번호 (6자 이상)</span><input name="next" type="password" autocomplete="new-password" required minlength="6"></label>
        <label class="field"><span>새 비밀번호 확인</span><input name="confirm" type="password" autocomplete="new-password" required minlength="6"></label>
        <p class="err" id="pwErr" role="alert" aria-live="polite"></p>
        <button class="btn btn-primary" type="submit">비밀번호 바꾸기</button>
      </form>
    </section>
    <section class="card set-item" aria-labelledby="s-hours">
      <h3 id="s-hours">공강 계산 기준</h3><p>센터 운영시간 안에서 이 시간 이상 비면 공강으로 보여줘요.</p>
      <form id="hoursForm" class="form-grid">
        <label class="field"><span>운영 시작</span><input name="open" type="time" value="${esc(S.hours.open)}" autocomplete="off"></label>
        <label class="field"><span>운영 종료</span><input name="close" type="time" value="${esc(S.hours.close)}" autocomplete="off"></label>
        <label class="field full"><span>최소 공강 (분)</span><input name="min" type="number" inputmode="numeric" min="20" max="240" step="10" value="${esc(S.hours.min)}" autocomplete="off"></label>
        <div class="full"><button class="btn btn-ghost" type="submit">기준 저장</button></div>
      </form>
    </section>
    <section class="card set-item" aria-labelledby="s-share">
      <h3 id="s-share">제안 공유</h3>
      <p>${S.propMode === "cloud" ? "제안이 관리자 모두에게 공유되고 있어요." : "지금은 제안이 이 기기에만 저장돼요. Firebase 콘솔에서 Firestore 보안 규칙을 저장하면 관리자 모두가 같은 제안을 봐요."}</p>
    </section>
    <section class="card set-item" aria-labelledby="s-data">
      <h3 id="s-data">데이터</h3>
      <p>매일 새벽 3시에 연수구청 사이트에서 동춘1동 강좌를 자동으로 가져와요. ${esc($("#updated").textContent)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn btn-ghost" href="${esc(S.source || "https://www.yeonsu.go.kr/edu/sub/apply.asp?team_idx=24")}" target="_blank" rel="noopener">연수구청 원본 보기</a>
        <button class="btn btn-ghost" type="button" id="reloadBtn">새로고침</button>
      </div>
    </section>
    <section class="card set-item"><h3>로그아웃</h3><p>이 기기에서 로그아웃해요.</p><button class="btn btn-ghost" type="button" id="logoutBtn">로그아웃</button></section>
  </div>`;
}

async function onPwSubmit(form) {
  const err = $("#pwErr");
  const { current, next, confirm } = Object.fromEntries(new FormData(form));
  err.textContent = "";
  if (next.length < 6) { err.textContent = "새 비밀번호는 6자 이상으로 정해 주세요."; form.next.focus(); return; }
  if (next !== confirm) { err.textContent = "새 비밀번호 두 칸이 서로 달라요. 다시 입력해 주세요."; form.confirm.focus(); return; }
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "바꾸는 중…";
  try {
    await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(ADMIN_EMAIL, current));
    await updatePassword(auth.currentUser, next);
    form.reset();
    toast("비밀번호를 바꿨어요");
  } catch (e) {
    err.textContent = /invalid-credential|wrong-password/.test(e.code) ? "지금 비밀번호가 맞지 않아요." : loginMsg(e.code);
  } finally {
    btn.disabled = false; btn.textContent = "비밀번호 바꾸기";
  }
}

/* ================= 시트 (상세·제안 폼·회의 자료) ================= */
let lastFocus = null;
function openSheet(html, title) {
  lastFocus = document.activeElement;
  const sh = $("#sheet");
  sh.innerHTML = `<div class="grab" aria-hidden="true"></div><div class="sheet-head"><h2 id="sheetTitle">${title}</h2><button class="icon-btn" type="button" data-close aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>` + html;
  sh.hidden = false; $("#scrim").hidden = false;
  requestAnimationFrame(() => { sh.classList.add("on"); $("#scrim").classList.add("on"); });
  setTimeout(() => (sh.querySelector("input:not([type=hidden]):not([hidden]),[data-close]"))?.focus({ preventScroll: true }), 60);
  document.body.style.overflow = "hidden";
}
function closeSheet() {
  const sh = $("#sheet");
  if (sh.hidden) return;
  if (sh.dataset.dirty === "1" && !confirm("작성 중인 내용이 있어요. 닫을까요?")) return;
  sh.dataset.dirty = "";
  sh.classList.remove("on"); $("#scrim").classList.remove("on");
  document.body.style.overflow = "";
  setTimeout(() => { sh.hidden = true; $("#scrim").hidden = true; }, 220);
  lastFocus?.focus?.({ preventScroll: true });
}

function openDetail(id) {
  const p = active().concat(S.removed).find(x => x.id === id);
  if (!p) return;
  const counts = Object.entries(p.counts || {}).map(([k, v]) => `${({ online: "인터넷", visit: "방문", total: "전체" })[k] || k} ${v.applied}/${v.capacity}`).join(" · ");
  const rows = [
    ["상태", chipState(p) + (p.status ? ` <span style="color:var(--sub)">${esc(p.status)}</span>` : "")],
    ["분류", `<span class="chip cat cat-${catOf(p)}">${CATS[catOf(p)].name}</span>`],
    ["요일·시간", esc(groupSlots(p.slots) || "정보 없음")],
    ["교육기간", esc(p.edu_start ? `${p.edu_start} ~ ${p.edu_end}` : p.edu_period_text || "-") + (p.sessions ? ` · ${p.sessions}회` : "")],
    ["신청현황", p.capacity ? `<span class="num">${p.applied} / ${p.capacity}명</span> <span style="color:var(--sub)">${esc(counts)}</span>` : "-"],
    ["수강료", esc(p.fee_text || won(p.fee))],
    ["장소", esc(p.place || "-")],
    ["강사", esc(p.instructor || "-")],
    ["대상", esc(p.target || "-")],
    ["기수", esc(p.term || "-")],
    ["신청기간", esc(p.apply_start ? `${p.apply_start} ~ ${p.apply_end}` : "-")],
    ["모집 방식", esc(p.limit_method || "-")],
    ["문의", p.phone ? `<a href="tel:${esc(p.phone.replace(/[^\d]/g, ""))}">${esc(p.phone)}</a>` : "-"],
  ];
  if (p._gone) rows.unshift(["폐지 확인일", esc(p.removed_on || "-")]);
  openSheet(`<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>
    ${p.description ? `<div class="desc">${esc(p.description)}</div>` : ""}
    <div class="acts">
      <button class="btn btn-ghost" type="button" data-showprog="${esc(p.id)}">시간표에서 보기</button>
      <a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener">연수구청에서 보기</a>
    </div>`, esc(shortTitle(p.title)));
}

function openPropForm(pre = {}, editId = null) {
  const p = editId ? S.proposals.find(x => x.id === editId) : null;
  const v = { title: "", category: "etc", day: "", start: "", end: "", place: "", target: "일반", fee: "", capacity: "", reason: "", effect: "", priority: "보통", state: "검토중", ...pre, ...(p || {}) };
  const opt = (arr, cur) => arr.map(([val, name]) => `<option value="${esc(val)}" ${String(cur) === String(val) ? "selected" : ""}>${esc(name)}</option>`).join("");
  openSheet(`<form id="propForm" novalidate data-id="${esc(editId || "")}">
    <label class="field"><span>프로그램 이름 *</span><input name="title" required autocomplete="off" placeholder="예: 시니어 건강체조…" value="${esc(v.title)}"></label>
    <div class="form-grid">
      <label class="field"><span>분류</span><select name="category">${opt(Object.entries(CATS).map(([k, c]) => [k, c.name]), v.category)}</select></label>
      <label class="field"><span>대상</span><select name="target">${opt(["일반", "어르신", "어린이", "청소년", "가족", "직장인"].map(x => [x, x]), v.target)}</select></label>
      <label class="field"><span>요일</span><select name="day"><option value="">미정</option>${opt(DAYS.map(d => [d, d + "요일"]), v.day)}</select></label>
      <label class="field"><span>장소</span><input name="place" list="roomList" autocomplete="off" placeholder="예: 3층 다목적실…" value="${esc(v.place)}"><datalist id="roomList">${rooms().map(r => `<option value="${esc(r)}">`).join("")}</datalist></label>
      <label class="field"><span>시작</span><input name="start" type="time" step="600" value="${esc(v.start)}" autocomplete="off"></label>
      <label class="field"><span>종료</span><input name="end" type="time" step="600" value="${esc(v.end)}" autocomplete="off"></label>
      <label class="field"><span>예상 수강료 (원)</span><input name="fee" type="number" inputmode="numeric" min="0" step="1000" placeholder="45000…" value="${esc(v.fee)}" autocomplete="off"></label>
      <label class="field"><span>정원 (명)</span><input name="capacity" type="number" inputmode="numeric" min="1" placeholder="20…" value="${esc(v.capacity)}" autocomplete="off"></label>
    </div>
    <p class="err" id="conflictMsg" aria-live="polite" style="color:var(--warn)"></p>
    <label class="field"><span>제안 이유</span><textarea name="reason" autocomplete="off" placeholder="예: 평일 오후 어르신 대상 운동 프로그램이 부족해요…">${esc(v.reason)}</textarea></label>
    <label class="field"><span>기대 효과</span><textarea name="effect" autocomplete="off" placeholder="예: 비는 다목적실 활용, 어르신 참여 확대…">${esc(v.effect)}</textarea></label>
    <div class="form-grid">
      <label class="field"><span>우선순위</span><select name="priority">${opt(["높음", "보통", "낮음"].map(x => [x, x]), v.priority)}</select></label>
      <label class="field"><span>진행 상태</span><select name="state">${opt(["검토중", "채택", "보류"].map(x => [x, x]), v.state)}</select></label>
    </div>
    <p class="err" id="propErr" role="alert" aria-live="polite"></p>
    <div class="acts"><button class="btn btn-ghost" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">${editId ? "수정 저장" : "제안 저장"}</button></div>
  </form>`, editId ? "제안 수정" : "새 프로그램 제안");
  checkConflict();
}
function checkConflict() {
  const f = $("#propForm"); if (!f) return;
  const { day, start, end, place } = Object.fromEntries(new FormData(f));
  const msg = $("#conflictMsg");
  if (day && start && end && toMin(end) > toMin(start)) {
    const cf = conflicts(day, start, end, place, f.dataset.id);
    msg.textContent = cf.length ? `같은 장소·시간에 이미 있어요: ${cf.map(x => shortTitle(x.title)).join(", ")}` : "";
  } else msg.textContent = "";
}
async function onPropSubmit(f) {
  const data = Object.fromEntries(new FormData(f));
  const err = $("#propErr");
  err.textContent = "";
  if (!data.title.trim()) { err.textContent = "프로그램 이름을 적어 주세요."; f.title.focus(); return; }
  if ((data.start || data.end) && (!data.start || !data.end || toMin(data.end) <= toMin(data.start))) { err.textContent = "종료 시간이 시작 시간보다 늦어야 해요."; f.end.focus(); return; }
  data.title = data.title.trim();
  data.fee = data.fee === "" ? "" : Number(data.fee);
  data.capacity = data.capacity === "" ? "" : Number(data.capacity);
  const btn = f.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "저장하는 중…";
  try {
    if (f.dataset.id) await store.update(f.dataset.id, data); else await store.add(data);
    $("#sheet").dataset.dirty = "";
    closeSheet();
    toast(f.dataset.id ? "제안을 수정했어요" : "제안을 저장했어요");
  } catch (e) {
    err.textContent = "저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.";
    btn.disabled = false; btn.textContent = "다시 저장";
  }
}

/* ---------- 회의 자료 ---------- */
function openPrintForm() {
  const today = new Date();
  const iso = new Date(today.getTime() - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const props = S.proposals;
  openSheet(`<form id="printForm" novalidate>
    <label class="field"><span>자료 제목</span><input name="title" autocomplete="off" value="동춘1동 주민자치회의 — 신규 프로그램 제안"></label>
    <label class="field"><span>회의 날짜</span><input name="date" type="date" value="${iso}" autocomplete="off"></label>
    <fieldset class="field" style="border:0;padding:0;margin:0 0 14px"><legend style="font-size:13px;font-weight:600;color:var(--sub);margin-bottom:6px">넣을 제안 (${props.length}건)</legend>
      ${props.length ? props.map(p => `<label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" name="pick" value="${esc(p.id)}" ${p.state !== "보류" ? "checked" : ""} style="width:20px;height:20px"> <span>${esc(p.title)} <small style="color:var(--sub)">${esc(p.state || "검토중")}</small></span></label>`).join("") : `<p style="color:var(--sub);font-size:14px;margin:0">제안이 없어도 시간표와 공강 자료는 만들 수 있어요.</p>`}
    </fieldset>
    <label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" name="grid" checked style="width:20px;height:20px"> 장소별 시간표 넣기</label>
    <label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" name="free" checked style="width:20px;height:20px"> 장소별 공강 목록 넣기</label>
    <p style="font-size:13px;color:var(--sub)">휴대폰에서는 인쇄 화면에서 <b>PDF로 저장</b>을 고르면 파일로 받아 카카오톡으로 보낼 수 있어요.</p>
    <div class="acts"><button class="btn btn-ghost" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">인쇄 / PDF 저장</button></div>
  </form>`, "회의 자료 만들기");
}
function buildPrint(f) {
  const fd = new FormData(f);
  const picks = fd.getAll("pick");
  const props = S.proposals.filter(p => picks.includes(p.id));
  const title = fd.get("title") || "신규 프로그램 제안";
  const date = fd.get("date") ? new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" }).format(new Date(fd.get("date") + "T00:00")) : "";
  const ps = active();
  const applied = ps.reduce((a, p) => a + (p.applied || 0), 0), cap = ps.reduce((a, p) => a + (p.capacity || 0), 0);
  const days = usedDays();
  const freeAll = rooms().map(r => ({ r, list: days.flatMap(d => freeSlots(r, d).map(([a, b]) => ({ d, a, b }))) }));
  const freeH = Math.round(freeAll.reduce((x, o) => x + o.list.reduce((y, s) => y + s.b - s.a, 0), 0) / 60);

  let h = `<h1>${esc(title)}</h1><div class="pmeta">${esc(date)} · 동춘1동 주민자치위원회 · 기준 데이터: ${esc($("#updated").textContent)}</div>
    <div class="summary"><div>운영 프로그램<b>${ps.length}개</b></div><div>전체 신청률<b>${cap ? Math.round(applied / cap * 100) : 0}%</b></div><div>주간 공강 (장소 합계)<b>${freeH}시간</b></div><div>이번 제안<b>${props.length}건</b></div></div>`;
  h += `<h2>1. 제안 프로그램</h2>`;
  h += props.length ? `<table><thead><tr><th style="width:4%">No</th><th style="width:20%">프로그램 (분류)</th><th style="width:13%">요일·시간</th><th style="width:12%">장소</th><th style="width:13%">대상·수강료·정원</th><th>제안 이유</th><th>기대 효과</th></tr></thead><tbody>${props.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.title)}</b><br>${esc(CATS[p.category]?.name || "기타")} · ${esc(p.state || "검토중")}</td><td>${p.day ? `${esc(p.day)} ${esc(p.start)}~${esc(p.end)}` : "미정"}</td><td>${esc(p.place || "미정")}</td><td>${esc([p.target, p.fee !== "" && p.fee != null ? won(p.fee) : "", p.capacity ? p.capacity + "명" : ""].filter(Boolean).join(" / "))}</td><td>${esc(p.reason || "")}</td><td>${esc(p.effect || "")}</td></tr>`).join("")}</tbody></table>` : `<p>이번 자료에는 제안이 없습니다.</p>`;

  if (fd.get("grid")) {
    h += `<h2 class="pbreak">2. 장소별 시간표 (기존 강좌 + 제안)</h2><p class="legend-p">회색: 운영 중인 강좌 · 코럴 점선: 이번 제안</p>`;
    const lo = toMin(S.hours.open), hi = toMin(S.hours.close), H = 26;
    const y = m => (m - lo) / 60 * H;
    rooms().concat(props.some(p => p.place && !rooms().includes(p.place)) ? [...new Set(props.map(p => p.place).filter(x => x && !rooms().includes(x)))] : []).forEach(r => {
      h += `<div class="room"><h3>${esc(r)}</h3><div class="pgrid" style="grid-template-columns:30px repeat(${days.length},1fr)"><div class="ph" style="border-left:0"></div>${days.map(d => `<div class="ph">${d}</div>`).join("")}`;
      h += `<div class="pt">${Array.from({ length: (hi - lo) / 60 }, (_, i) => `<div style="height:${H}px">${hm(lo + i * 60).slice(0, 2)}시</div>`).join("")}</div>`;
      days.forEach(d => {
        h += `<div class="pc" style="height:${y(hi)}px;background-size:100% ${H}px">`;
        ps.filter(p => p.place === r).forEach(p => (p.slots || []).filter(s => s.day === d).forEach(s => {
          h += `<div class="pb" style="top:${y(toMin(s.start))}px;height:${Math.max(y(toMin(s.end)) - y(toMin(s.start)) - 1, 9)}px">${esc(shortTitle(p.title))}</div>`;
        }));
        props.filter(p => p.place === r && p.day === d && p.start).forEach(p => {
          h += `<div class="pb pp" style="top:${y(toMin(p.start))}px;height:${Math.max(y(toMin(p.end)) - y(toMin(p.start)) - 1, 9)}px">[제안] ${esc(p.title)}</div>`;
        });
        h += `</div>`;
      });
      h += `</div></div>`;
    });
  }
  if (fd.get("free")) {
    h += `<h2>${fd.get("grid") ? 3 : 2}. 장소별 공강 시간</h2><p class="legend-p">운영시간 ${esc(S.hours.open)}~${esc(S.hours.close)}, ${esc(S.hours.min)}분 이상 비는 시간</p>
      <table><thead><tr><th style="width:22%">장소</th>${days.map(d => `<th>${d}</th>`).join("")}</tr></thead><tbody>${freeAll.map(({ r, list }) => `<tr><td><b>${esc(r)}</b></td>${days.map(d => `<td>${list.filter(s => s.d === d).map(s => `${hm(s.a)}~${hm(s.b)}`).join("<br>") || "-"}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  h += `<div class="sign"><div>검토 의견</div><div>결정 사항</div><div>비고</div></div>`;
  $("#print").innerHTML = h;
}

/* ================= 이벤트 ================= */
document.addEventListener("click", e => {
  const t = e.target;
  const tab = t.closest("[data-tab]");
  if (tab) return go(tab.dataset.tab);
  const open = t.closest("[data-open]");
  if (open) return openDetail(open.dataset.open);
  if (t.closest("[data-close]") || t.id === "scrim") return closeSheet();
  const mode = t.closest("[data-mode]");
  if (mode) { S.ui.mode = mode.dataset.mode; ls.set("ttMode", S.ui.mode); return renderTT(); }
  const day = t.closest("[data-day]");
  if (day) { S.ui.day = day.dataset.day; return renderTT(); }
  const prop = t.closest("[data-propose]");
  if (prop) {
    const [d, s, en, place] = prop.dataset.propose.split("|");
    return openPropForm(prop.dataset.propose ? { day: d, start: s, end: en, place: place || "" } : {});
  }
  const ed = t.closest("[data-editprop]");
  if (ed) return openPropForm({}, ed.dataset.editprop);
  const del = t.closest("[data-delprop]");
  if (del) {
    const p = S.proposals.find(x => x.id === del.dataset.delprop);
    if (p && confirm(`"${p.title}" 제안을 삭제할까요? 되돌릴 수 없어요.`)) store.remove(p.id).then(() => toast("제안을 삭제했어요"));
    return;
  }
  const sp = t.closest("[data-showprog]");
  if (sp) { S.ui.program = sp.dataset.showprog; closeSheet(); return go("tt"); }
  const ts = t.closest("[data-theme-set]");
  if (ts) return setTheme(ts.dataset.themeSet);
  if (t.closest("#themeBtn")) return setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  if (t.closest("#printBtn")) return openPrintForm();
  if (t.closest("#clearProg")) { S.ui.program = ""; return renderTT(); }
  if (t.closest("#installBtn") && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderSettings(); }); return; }
  if (t.closest("#logoutBtn") || t.closest("#logoutRail")) { if (confirm("로그아웃할까요?")) signOut(auth); return; }
  if (t.closest("#reloadBtn")) { loadData().then(() => { render(); toast("최신 데이터로 바꿨어요"); }); return; }
  // 주간 격자 빈 칸 → 제안
  const col = t.closest(".col[data-col]");
  if (col && t === col) {
    const lo = Number(col.closest(".tt").dataset.lo);
    const H = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hour")) || 64;
    const y = e.clientY - col.getBoundingClientRect().top;
    const start = Math.floor((lo + y / H * 60) / 30) * 30;
    openPropForm({ day: col.dataset.col, start: hm(start), end: hm(start + 60), place: S.ui.place });
  }
});
document.addEventListener("input", e => {
  const id = e.target.id;
  if (id === "fq") { S.ui.q = e.target.value; clearTimeout(S._q); S._q = setTimeout(() => { render(); const q = $("#fq"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); return; }
  if (e.target.closest("#propForm")) { $("#sheet").dataset.dirty = "1"; checkConflict(); }
});
document.addEventListener("change", e => {
  const id = e.target.id;
  if (id === "fPlace") { S.ui.place = e.target.value; render(); }
  if (id === "fStatus") { S.ui.status = e.target.value; render(); }
  if (id === "fProgram") {
    S.ui.program = e.target.value;
    const p = active().find(x => x.id === S.ui.program);
    if (p && (S.ui.mode || (isMobile() ? "day" : "week")) === "day" && p.slots?.length) S.ui.day = p.slots[0].day;
    render();
  }
});
document.addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "loginForm") return onLoginSubmit(e);
  if (f.id === "pwForm") return onPwSubmit(f);
  if (f.id === "propForm") return onPropSubmit(f);
  if (f.id === "printForm") { buildPrint(f); closeSheet(); setTimeout(() => window.print(), 300); return; }
  if (f.id === "hoursForm") {
    const d = Object.fromEntries(new FormData(f));
    if (toMin(d.close) <= toMin(d.open)) return toast("운영 종료가 시작보다 늦어야 해요");
    S.hours = { open: d.open, close: d.close, min: Math.max(20, Number(d.min) || 50) };
    ls.set("hours", S.hours);
    toast("공강 기준을 저장했어요");
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeSheet();
  if (e.key === "Tab" && !$("#sheet").hidden) {
    const f = [...$("#sheet").querySelectorAll("button,input,select,textarea,a[href]")].filter(x => !x.disabled && !x.hidden && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});
addEventListener("hashchange", () => go(location.hash.slice(1), { push: false }));
let lastMobile = isMobile();
addEventListener("resize", () => { if (isMobile() !== lastMobile) { lastMobile = isMobile(); if (S.ui.tab === "tt" && !S.ui.mode) renderTT(); } });
addEventListener("beforeunload", e => { if ($("#sheet").dataset.dirty === "1") { e.preventDefault(); e.returnValue = ""; } });

/* ================= 시작 ================= */
let started = false;
onAuthStateChanged(auth, async user => {
  if (!user) { unsub && unsub(); unsub = null; started = false; return showLogin(); }
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#pw").value = "";
  if (started) return;
  started = true;
  const h = new Date().getHours();
  $("#hello").textContent = (h < 11 ? "좋은 아침이에요" : h < 18 ? "안녕하세요" : "오늘도 수고 많으셨어요") + ", 관리자님";
  await loadData();
  subscribeProposals();
  go(location.hash.slice(1) || "tt", { push: false });
});
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
