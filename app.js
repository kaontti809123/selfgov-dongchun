// 동춘1동 프로그램 시간표 — 관리자용
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { aggregate, expandSpans } from "./stats.js?v=19";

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
  { id: "dash", name: "대시보드", icon: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>' },
  { id: "stats", name: "수강생 현황", icon: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>' },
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
    place: "", program: "", status: "", q: "", gone: ls.get("showGone", false), showProps: true, detail: "",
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

// 폐강 여부는 연수구청 사이트 표기(상태·강좌 이름의 "폐강")만 따른다
const isCancelled = p => !p._gone && /폐강/.test(`${p.status || ""} ${p.title || ""}`);
function state(p) {
  if (p._gone) return "gone";
  if (isCancelled(p)) return "cancel";
  const st = p.status || "";
  const full = p.capacity && p.applied >= p.capacity;
  if (/접수중|신청중/.test(st)) return full ? "full" : "open";
  if (full) return "full";
  return "closed";
}
const seatInfo = p => {
  if (!p.capacity) return { left: null, level: "none", text: "정원 정보 없음" };
  const left = Math.max(0, p.capacity - (p.applied || 0));
  const level = left === 0 ? "full" : (left <= 3 || p.applied / p.capacity >= 0.85) ? "hot" : "ok";
  return { left, level, text: left === 0 ? "정원 마감" : `${left}자리 남음` };
};
const IC = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.3a6.5 6.5 0 0 1 3.5 5.7"/>',
  won: '<path d="M4 7l3 10 3-8 2 0 3 8 3-10M3 11h18M3 14h18"/>',
  check: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  phone: '<path d="M5 3.5h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.6 6.6l1.4-2.3 4.5 1.8V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.1 1.5 1.5 0 0 1 5 3.5z"/>',
  tag: '<path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z"/><circle cx="8.5" cy="8.5" r="1.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V7.5A1.5 1.5 0 0 1 5.5 6H10"/>',
};
const svg = (k, cls = "") => `<svg class="${cls}" aria-hidden="true" viewBox="0 0 24 24">${IC[k]}</svg>`;
const wide = () => matchMedia("(min-width: 1100px)").matches;
const STATE_NAME = { open: "접수중", full: "정원 마감", closed: "신청 마감", gone: "폐지", cancel: "폐강" };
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
  $("#themeColor").content = mode === "dark" ? "#17191f" : "#eef0f5";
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

/* ================= 사이드 메뉴 접기 ================= */
function setRail(min, save = true) {
  $("#app").classList.toggle("rail-min", min);
  const b = $("#railToggle");
  b.setAttribute("aria-expanded", String(!min));
  b.setAttribute("aria-label", min ? "메뉴 펼치기" : "메뉴 접기");
  b.title = min ? "메뉴 펼치기" : "메뉴 접기";
  if (save) ls.set("railMin", min);
  // 폭이 바뀌면 시간표·목록 배치를 다시 계산
  if (save && ["tt", "list", "dash"].includes(S.ui.tab)) setTimeout(() => keepScroll(render), 230);
}
setRail(ls.get("railMin", false), false);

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
const active = () => S.programs.filter(p => !isCancelled(p));
const cancelled = () => S.programs.filter(isCancelled);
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
  return active().concat(withGone ? cancelled().concat(S.removed) : []).filter(p =>
    (!place || p.place === place) &&
    (!status || state(p) === status) &&
    (!qq || `${p.title} ${p.instructor || ""} ${p.place || ""} ${CATS[catOf(p)].name}`.includes(qq)));
}

/* ================= 화면 틀 ================= */
function renderTabs() {
  const btn = t => `<button type="button" data-tab="${t.id}" title="${t.name}" ${S.ui.tab === t.id ? 'aria-current="page"' : ""}><svg aria-hidden="true" viewBox="0 0 24 24">${t.icon}</svg><span>${t.name}</span>${t.id === "propose" && S.proposals.length ? `<span class="count num">${S.proposals.length}</span>` : ""}</button>`;
  $("#tabs").innerHTML = TABS.map(btn).join("");
}

/* 휴대폰 사이드 메뉴 (서랍) */
function setNav(open) {
  const app = $("#app");
  if (open === app.classList.contains("nav-open")) return;
  app.classList.toggle("nav-open", open);
  $("#menuBtn").setAttribute("aria-expanded", String(open));
  if (isMobile()) $("#rail").toggleAttribute("inert", !open);
  if (open) setTimeout(() => ($("#tabs [aria-current]") || $("#navClose")).focus(), 60);
  else if (isMobile()) $("#menuBtn").focus({ preventScroll: true });
}
const syncNavInert = () => { $("#rail").toggleAttribute("inert", isMobile() && !$("#app").classList.contains("nav-open")); if (!isMobile()) setNav(false); };
syncNavInert();
function go(tab, { push = true } = {}) {
  if (!TABS.some(t => t.id === tab)) tab = "tt";
  if ($("#app").classList.contains("nav-open")) { $("#app").classList.remove("nav-open"); $("#menuBtn").setAttribute("aria-expanded", "false"); syncNavInert(); }
  S.ui.tab = tab;
  if (push && location.hash !== "#" + tab) history.replaceState(null, "", "#" + tab);
  TABS.forEach(t => { const v = $("#view-" + t.id); v.hidden = t.id !== tab; if (t.id !== tab) v.innerHTML = ""; });
  $("#pageTitle").textContent = TABS.find(t => t.id === tab).name;
  renderTabs();
  render();
  window.scrollTo({ top: 0 });
}
function render() {
  ({ tt: renderTT, list: renderList, dash: renderDash, stats: renderStats, propose: renderPropose, log: renderLog, settings: renderSettings })[S.ui.tab]();
}
function rerenderSoft() {
  renderTabs();
  if (["tt", "propose"].includes(S.ui.tab)) render();
}

/* ---------- 공통 필터 ---------- */
function filtersHTML({ program = true } = {}) {
  const progs = active().slice().sort((a, b) => a.title.localeCompare(b.title, "ko"));
  const sels = `<div class="sel"><label class="sr" for="fPlace">장소</label><select id="fPlace" name="place" autocomplete="off">
      <option value="">모든 장소</option>${rooms().map(r => `<option ${S.ui.place === r ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></div>
    <div class="sel"><label class="sr" for="fStatus">상태</label><select id="fStatus" name="status" autocomplete="off">
      ${[["", "모든 상태"], ["open", "접수중"], ["full", "정원 마감"], ["closed", "신청 마감"]].map(([v, n]) => `<option value="${v}" ${S.ui.status === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    ${program ? `<div class="sel wide"><label class="sr" for="fProgram">프로그램별 보기</label><select id="fProgram" name="program" autocomplete="off">
      <option value="">프로그램별로 보기…</option>${progs.map(p => `<option value="${esc(p.id)}" ${S.ui.program === p.id ? "selected" : ""}>${esc(shortTitle(p.title))}</option>`).join("")}</select></div>` : ""}`;
  const search = `<div class="wide"><label class="sr" for="fq">검색</label><input id="fq" name="q" type="search" autocomplete="off" placeholder="프로그램·강사 검색…" value="${esc(S.ui.q)}"></div>`;
  // 휴대폰: 검색만 보이고 장소·상태·프로그램은 "필터"를 눌러 펼친다
  if (isMobile()) {
    const n = [S.ui.place, S.ui.status, program && S.ui.program].filter(Boolean).length;
    return `<div class="filters" role="group" aria-label="보기 조건">${search}
      <details class="filter-more" id="filterMore" ${S.ui.filtersOpen ? "open" : ""}><summary><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>필터${n ? ` <span class="n num">${n}</span>` : ""}<svg class="chev" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary>
      <div class="filter-body">${sels}</div></details></div>`;
  }
  return `<div class="filters" role="group" aria-label="보기 조건">
    ${sels}
    ${search}
  </div>`;
}

const goneToggle = () => `<label class="toggle"><input type="checkbox" id="fGone" ${S.ui.gone ? "checked" : ""}> <span>폐강·폐지 함께 보기${cancelled().length + S.removed.length ? ` <b class="num">${cancelled().length + S.removed.length}</b>` : ""}</span></label>`;
function statsHTML() {
  const ps = active();
  const open = ps.filter(p => state(p) === "open").length;
  const applied = ps.reduce((a, p) => a + (p.applied || 0), 0);
  const cap = ps.reduce((a, p) => a + (p.capacity || 0), 0);
  const freeTotal = rooms().reduce((a, r) => a + DAYS.slice(0, 5).reduce((b, d) => b + freeSlots(r, d).reduce((c, [x, y]) => c + y - x, 0), 0), 0);
  return `<div class="stats-box">${[
    [ps.length + "개", `운영 중 (전체 ${S.programs.length}개)`],
    [cancelled().length + "개", cancelled().length ? "폐강 (기본 화면에서 숨김)" : "폐강"],
    [open + "개", "지금 접수중"],
    [cap ? Math.round(applied / cap * 100) + "%" : "-", `신청률 ${nf.format(applied)}/${nf.format(cap)}명`],
    [Math.round(freeTotal / 60) + "시간", "주중 공강 (장소 합계)"],
    [S.proposals.length + "건", "제안한 프로그램"],
  ].map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join("")}</div>`;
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
    <div class="tool-left"><div class="seg" role="group" aria-label="보기 방식">
      <button type="button" data-mode="day" aria-pressed="${mode === "day"}">하루씩</button>
      <button type="button" data-mode="week" aria-pressed="${mode === "week"}">주간</button>
    </div>${goneToggle()}</div>
    ${mode === "week" ? `<div class="legend" aria-label="색 안내"><span class="lg"><i class="lg-open"></i>운영 중</span><span class="lg"><i class="lg-closed"></i>신청 마감</span><span class="lg"><i class="lg-prop"></i>제안</span></div>` : ""}
  </div>`;
  const body = mode === "day" ? dayView(days) : weekView(days);
  const dp = wide() && S.ui.detail ? allProgs().find(x => x.id === S.ui.detail) : null;
  html += dp ? `<div class="split tt-split"><div style="min-width:0">${body}</div><aside class="detail-pane" aria-label="강좌 상세">${detailHTML(dp, { closable: true })}</aside></div>` : body;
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

  if (!entries.length) html += `<div class="empty">${d}요일에는 조건에 맞는 프로그램이 없어요.</div>`;
  else html += `<div class="rows">${entries.map(({ p, s, prop }) => `<div class="tl-row ${prop ? "prop" : ""}"><div class="tl-time">${s.start}<small>${s.end}</small></div>${prop ? propCardSmall(p) : pcard(p)}</div>`).join("")}</div>`;

  // 이 날의 공강
  const rs = S.ui.program ? [] : S.ui.place ? [S.ui.place] : rooms();
  const frees = rs.flatMap(r => freeSlots(r, d).map(([a, b]) => ({ r, a, b })));
  if (frees.length) {
    html += `<h2 class="section-title">${d}요일 공강 <span class="chip num">${frees.length}</span></h2><div class="rows">`;
    frees.sort((x, y) => x.a - y.a).forEach(({ r, a, b }) => {
      html += `<div class="free-row"><span><span class="t">${hm(a)}~${hm(b)}</span><b>${esc(r)}</b> · ${dur(b - a)}</span>
        <button class="btn btn-ghost" type="button" data-propose="${d}|${hm(a)}|${hm(Math.min(b, a + 110))}|${esc(r)}" aria-label="${esc(r)} ${d}요일 ${hm(a)}에 제안">제안</button></div>`;
    });
    html += `</div>`;
  }
  return html;
}

function pcard(p, { dim = false } = {}) {
  const c = catOf(p), st = state(p);
  const pct = p.capacity ? Math.min(100, Math.round(p.applied / p.capacity * 100)) : 0;
  return `<button type="button" class="pcard cat-${c} s-${st} ${st === "gone" || st === "cancel" ? "gone" : ""} ${dim ? "dim" : ""}" data-open="${esc(p.id)}" ${S.ui.detail === p.id ? 'aria-current="true"' : ""}>
    <div class="tags">${chipState(p)}<span class="chip">${CATS[c].name}</span>${isNew(p) ? `<span class="chip" style="color:var(--brand)">신규</span>` : ""}</div>
    <h3>${esc(shortTitle(p.title))}</h3>
    <div class="meta"><span>${esc(p.place || "장소 미정")}</span><span>${esc(p.instructor || "")}</span><span class="num">${won(p.fee)}</span>${p.capacity && st !== "gone" && st !== "cancel" ? `<span class="num" style="font-weight:700;color:${seatInfo(p).level === "hot" ? "var(--hot)" : seatInfo(p).level === "full" ? "var(--muted)" : "var(--brand)"}">${seatInfo(p).text} · ${p.applied}/${p.capacity}명</span>` : ""}</div>
    ${p.capacity && st !== "gone" && st !== "cancel" ? `<div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ""}
  </button>`;
}
function propCardSmall(p) {
  return `<button type="button" class="pcard" data-editprop="${esc(p.id)}">
    <h3>${esc(p.title)}</h3><div class="meta"><span>${esc(p.place || "장소 미정")}</span><span>${esc(p.target || "")}</span><span>${esc(p.state || "검토중")}</span></div></button>`;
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
  html += `<div class="hd corner"></div>` + days.map(d => `<div class="hd ${d === today ? "today" : ""}"><span>${d}</span>${d === today ? "<small>오늘</small>" : ""}</div>`).join("");
  html += `<div class="times" aria-hidden="true">` + Array.from({ length: (hi - lo) / 60 }, (_, i) => `<div>${hm(lo + i * 60)}</div>`).join("") + `</div>`;
  days.forEach(d => {
    const ds = slots.filter(s => s.day === d).sort((x, y) => x.a - y.a || y.b - x.b);
    const lanes = [];
    ds.forEach(s => { let i = lanes.findIndex(end => end <= s.a); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = s.b; s.lane = i; });
    ds.forEach(s => { s.n = Math.max(...ds.filter(o => o.a < s.b && o.b > s.a).map(o => o.lane)) + 1; });
    html += `<div class="col ${d === today ? "today" : ""}" data-col="${d}" style="height:${px(hi)}px" title="빈 곳을 누르면 이 시간에 프로그램을 제안할 수 있어요">`;
    html += ds.map(s => {
      const w = 100 / s.n;
      const bh = Math.max(px(s.b) - px(s.a) - 2, 24);
      // 블록 높이에 맞춰 제목 줄 수를 정해 글자가 중간에 잘리지 않게
      const meta = bh >= 44;
      const lines = Math.max(1, Math.min(3, Math.floor((bh - 12 - (meta ? 16 : 0)) / 15)));
      const pos = `top:${px(s.a) + 1}px;height:${bh}px;left:calc(${w * s.lane}% + 3px);width:calc(${w}% - 6px);--lines:${lines}`;
      const nar = s.n > 1 ? " narrow" : "";
      if (s.prop) return `<button type="button" class="blk prop${nar}" data-editprop="${esc(s.p.id)}" style="${pos}" title="제안: ${esc(s.p.title)} · ${s.start}~${s.end}"><span class="t">${esc(s.p.title)}</span>${meta ? `<span class="s">제안 · ${s.start}~${s.end}</span>` : ""}</button>`;
      const c = catOf(s.p), st = state(s.p);
      const dim = false;
      const si = seatInfo(s.p);
      const seat = st !== "gone" && st !== "cancel" && si.left != null && bh >= 12 + 16 + lines * 15 + 20;
      return `<button type="button" class="blk cat-${c} s-${st} ${st === "gone" || st === "cancel" ? "gone" : ""} ${dim ? "dim" : ""}${nar}" data-open="${esc(s.p.id)}" ${S.ui.detail === s.p.id ? 'aria-current="true"' : ""} style="${pos}" title="${esc(shortTitle(s.p.title))} · ${s.start}~${s.end} · ${esc(s.p.place || "")}" aria-label="${esc(shortTitle(s.p.title))}, ${d}요일 ${s.start}부터 ${s.end}까지, ${si.text}">
        <span class="t">${esc(shortTitle(s.p.title))}</span>${meta ? `<span class="s">${s.start}~${s.end}${s.n > 1 ? "" : ` · ${esc(s.p.place || "")}`}</span>` : ""}${seat ? `<span class="seat ${si.level}">${si.left === 0 ? "마감" : si.left + "자리"}</span>` : ""}</button>`;
    }).join("");
    if (d === today && nowMin > lo && nowMin < hi) html += `<div class="now-line" data-t="${hm(nowMin)}" style="top:${px(nowMin)}px" aria-hidden="true"></div>`;
    html += `</div>`;
  });
  html += `</div></div><p class="hint">빈 칸을 누르면 그 시간에 들어갈 프로그램을 제안할 수 있어요. 줄무늬는 폐강·폐지된 강좌, 라임 점선은 제안이에요.</p>`;
  return html;
}

/* ================= 프로그램 목록 ================= */
function lrow(p) {
  const c = catOf(p), si = seatInfo(p), gone = p._gone || isCancelled(p);
  return `<button type="button" class="lrow cat-${c} s-${state(p)} ${gone ? "gone" : ""}" data-open="${esc(p.id)}" ${S.ui.detail === p.id ? 'aria-current="true"' : ""}>
    <h3>${esc(shortTitle(p.title))}</h3>
    <span class="left ${si.level}">${gone ? `<small>${isCancelled(p) ? "폐강" : "폐지"}</small>` : si.left == null ? `<small>-</small>` : si.left === 0 ? `<b>마감</b><small>${p.applied}/${p.capacity}명</small>` : `<b>${si.left}</b><small>자리 남음</small>`}</span>
    <span class="meta"><span>${esc(groupSlots(p.slots) || "시간 미정")}</span><span>${esc(p.place || "")}</span></span>
  </button>`;
}
function renderList() {
  const off = p => p._gone || isCancelled(p);
  const items = filtered().sort((a, b) => (off(a) ? 1 : 0) - (off(b) ? 1 : 0) || a.title.localeCompare(b.title, "ko"));
  if (wide() && (!S.ui.detail || !items.some(p => p.id === S.ui.detail)) && items.length) S.ui.detail = items[0].id;
  let list = "";
  if (!items.length) list += `<div class="empty">조건에 맞는 프로그램이 없어요. 검색어나 장소를 바꿔 보세요.</div>`;
  Object.entries(CATS).forEach(([k, c]) => {
    const g = items.filter(p => catOf(p) === k && !off(p));
    if (!g.length) return;
    list += `<h2 class="list-group-title"><span class="chip cat cat-${k}">${c.name}</span><span class="num">${g.length}개</span></h2><div class="list-rows">${g.map(lrow).join("")}</div>`;
  });
  const gone = items.filter(off);
  if (gone.length) list += `<h2 class="list-group-title">폐강·폐지 <span class="chip num">${gone.length}</span></h2><div class="list-rows">${gone.map(lrow).join("")}</div>`;
  const dp = S.ui.detail ? allProgs().find(x => x.id === S.ui.detail) : null;
  $("#view-list").innerHTML = filtersHTML({ program: false }) + `<div class="row-between">${goneToggle()}</div>` +
    `<div class="split"><div class="list-col" aria-label="강좌 목록">${list}</div><aside class="detail-pane" aria-label="강좌 상세" aria-live="polite">${dp ? detailHTML(dp) : `<div class="detail-empty">왼쪽에서 강좌를 고르면<br>여기에 자세히 보여요.</div>`}</aside></div>`;
}

/* ================= 대시보드 (연수구 전체 동 분석) ================= */
const D = { data: null, loading: false, term: "", target: "" };
async function loadAll() {
  if (D.data || D.loading) return;
  D.loading = true;
  try { const r = await fetch("data/all/programs.json?t=" + Date.now(), { cache: "no-store" }); D.data = r.ok ? await r.json() : { programs: [] }; }
  catch { D.data = { programs: [] }; }
  D.loading = false;
  if (S.ui.tab === "dash") renderDash();
}
const coreName = t => String(t || "").replace(/\((성인|어린이|청소년|어르신|성인-여성|성인-남성)\)$/, "")
  .replace(/[〔\[(（【][^〕\])）】]*[〕\])）】]/g, " ")
  .replace(/\b[A-Z]\b|[0-9]+기|초급|중급|고급|심화|입문|기초|저녁반|오전반|오후반|야간|취미반|자유반|반$/g, " ")
  .replace(/(옥련|선학|연수|청학|동춘|송도)\s?[0-9]?동/g, " ")
  .replace(/[-–·,]/g, " ").replace(/\s+/g, " ").trim();
/** 교육대상(일반이 대부분)을 강좌 이름·시간으로 보정한 신청층 */
function segment(p) {
  const t = `${p.title || ""}`;
  if (p.target === "어린이" || /어린이|초등|유아|키즈|아동/.test(t)) return "어린이";
  if (p.target === "청소년" || /청소년|중학생|고등학생/.test(t)) return "청소년";
  if (p.target === "어르신" || /어르신|시니어|실버|6[05]세\s*이상|7[05]세\s*이상|5[05]세\s*이상/.test(t)) return "어르신·시니어";
  if (/부모|엄마|아빠|육아|가족/.test(t)) return "부모·가족";
  if (/직장인|야간|저녁/.test(t) || (p.slots?.length && toMin(p.slots[0].start) >= 18 * 60)) return "직장인·저녁";
  if (/여성/.test(t)) return "성인 여성";
  if (/남성/.test(t)) return "성인 남성";
  return "성인 (낮)";
}
/** 신청층 색: 대시보드 모든 패널에서 같은 신청층은 같은 색 */
const SEG_COLOR = { "성인 (낮)": "var(--blue)", "직장인·저녁": "var(--orange)", "어르신·시니어": "var(--purple)", "어린이": "var(--green)", "청소년": "var(--red)", "부모·가족": "var(--c-digital)", "성인 여성": "var(--c-music)", "성인 남성": "var(--slate-3)" };
const segColor = k => SEG_COLOR[k] || "var(--slate-3)";
const catKeyByName = n => Object.keys(CATS).find(k => CATS[k].name === n) || "etc";
const partOfDay = slots => { if (!slots?.length) return null; const m = toMin(slots[0].start); return m < 12 * 60 ? "오전" : m < 18 * 60 ? "오후" : "저녁"; };
const feeBand = f => f == null ? null : f === 0 ? "무료" : f < 30000 ? "3만원 미만" : f < 50000 ? "3~5만원" : f < 70000 ? "5~7만원" : "7만원 이상";
const pctTxt = v => Math.round(v * 100) + "%";
function agg(rows, keyFn, order) {
  const m = new Map();
  rows.forEach(p => { const k = keyFn(p); if (k == null || k === "") return; const o = m.get(k) || { k, n: 0, ap: 0, cap: 0, full: 0 }; o.n++; o.ap += p.applied; o.cap += p.capacity; if (p.applied >= p.capacity) o.full++; m.set(k, o); });
  let arr = [...m.values()].map(o => ({ ...o, rate: o.cap ? o.ap / o.cap : 0 }));
  if (order) arr.sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k)); else arr.sort((a, b) => b.rate - a.rate || b.ap - a.ap);
  return arr;
}
/** 가로 막대: 기본 블루, color로 행마다 색(분야·신청층), 강조 행만 진하게. 숫자는 글자로 함께 보여 표 역할도 한다 */
function hbars(rows, { label = r => r.k, value = r => r.rate, valueTxt = r => pctTxt(r.rate), sub = r => `${r.n}개 강좌 · 신청 ${nf.format(r.ap)}명`, hl = () => false, max = 1, color = () => "" } = {}) {
  return `<div class="hbars" role="table">${rows.map(r => {
    const v = Math.max(0, Math.min(1, value(r) / max));
    const c = color(r);
    return `<div class="hbar ${hl(r) ? "hl" : ""}" role="row"${c ? ` style="--bc:${c}"` : ""} title="${esc(label(r))}: ${esc(valueTxt(r))} · ${esc(sub(r))}">
      <span class="hb-l" role="cell">${esc(label(r))}</span>
      <span class="hb-t" role="cell" aria-hidden="true"><i style="width:${(v * 100).toFixed(1)}%"></i></span>
      <span class="hb-v num" role="cell"><b>${esc(valueTxt(r))}</b><small>${esc(sub(r))}</small></span>
    </div>`;
  }).join("")}</div>`;
}
function renderDash() {
  const v = $("#view-dash");
  if (!D.data) { v.innerHTML = `<div class="empty">연수구 전체 동 데이터를 불러오는 중…</div>`; loadAll(); return; }
  const all = (D.data.programs || []).filter(p => p.capacity > 0 && !/폐강/.test(`${p.status} ${p.title}`));
  if (!all.length) { v.innerHTML = `<div class="empty">아직 전체 동 분석 데이터가 없어요. 매주 월요일 새벽에 자동으로 모아요.</div>`; return; }
  const terms = [...new Set(all.map(p => p.term).filter(Boolean))].sort().reverse();
  const targets = ["성인 (낮)", "직장인·저녁", "어르신·시니어", "어린이", "청소년", "부모·가족", "성인 여성", "성인 남성"].filter(k => all.some(p => segment(p) === k));
  const rows = all.filter(p => (!D.term || p.term === D.term) && (!D.target || segment(p) === D.target));
  const HOME = "동춘1동";
  const home = rows.filter(p => p.dong === HOME);
  const ap = rows.reduce((a, p) => a + p.applied, 0), cap = rows.reduce((a, p) => a + p.capacity, 0);
  const hap = home.reduce((a, p) => a + p.applied, 0), hcap = home.reduce((a, p) => a + p.capacity, 0);
  const fullN = rows.filter(p => p.applied >= p.capacity).length;
  const upd = D.data.updated_at ? new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(new Date(D.data.updated_at)) : "";

  // 인기 프로그램 (신청률 → 신청인원)
  // 같은 동·같은 강좌가 여러 기수에 걸쳐 있으면 하나로 묶는다
  const tg = new Map();
  rows.forEach(p => {
    const k = p.dong + "|" + (coreName(p.title) || p.title);
    const o = tg.get(k) || { p, terms: 0, ap: 0, cap: 0 };
    o.terms++; o.ap += p.applied; o.cap += p.capacity;
    if ((p.term || "") > (o.p.term || "")) o.p = p;
    tg.set(k, o);
  });
  const top = [...tg.values()].map(o => ({ ...o, rate: o.ap / o.cap }))
    .sort((a, b) => b.rate - a.rate || b.ap - a.ap).slice(0, 10);
  const byCat = agg(rows, p => CATS[catOf(p)].name);
  const byTarget = agg(rows, segment);
  const byPart = agg(rows, p => partOfDay(p.slots), ["오전", "오후", "저녁"]);
  const byDay = agg(rows.flatMap(p => (p.slots || []).filter((s, i, a) => a.findIndex(x => x.day === s.day) === i).map(s => ({ ...p, _d: s.day }))), p => p._d, DAYS);
  const byFee = agg(rows, p => feeBand(p.fee), ["무료", "3만원 미만", "3~5만원", "5~7만원", "7만원 이상"]);
  const byDong = agg(rows, p => p.dong);
  // 분야별 주 대상
  const catTarget = byCat.map(c => {
    const t = agg(rows.filter(p => CATS[catOf(p)].name === c.k), segment).sort((a, b) => b.ap - a.ap);
    return { cat: c.k, t };
  });
  // 동춘1동에 없는 인기 프로그램
  const homeCores = new Set(S.programs.concat(home).map(p => coreName(p.title)).filter(Boolean));
  const homeWords = [...homeCores].join(" ");
  const ideas = agg(rows.filter(p => p.dong !== HOME), p => coreName(p.title) || null)
    .filter(g => g.k.length >= 2 && !homeCores.has(g.k) && !g.k.split(" ").some(w => w.length >= 2 && homeWords.includes(w)) && g.cap >= 10)
    .map(g => ({ ...g, dongs: new Set(rows.filter(p => coreName(p.title) === g.k).map(p => p.dong)).size, sample: rows.find(p => coreName(p.title) === g.k) }))
    .sort((a, b) => b.rate - a.rate || b.dongs - a.dongs || b.ap - a.ap).slice(0, 8);

  const opt = (arr, cur, all) => `<option value="">${all}</option>` + arr.map(x => `<option ${cur === x ? "selected" : ""}>${esc(x)}</option>`).join("");
  v.innerHTML = `
    <div class="filters dash-filters" role="group" aria-label="분석 조건">
      <div class="sel"><label class="sr" for="dTerm">기수</label><select id="dTerm" autocomplete="off">${opt(terms, D.term, "최근 기수 전체")}</select></div>
      <div class="sel"><label class="sr" for="dTarget">신청층</label><select id="dTarget" autocomplete="off">${opt(targets, D.target, "모든 신청층")}</select></div>
      <p class="dash-note">연수구 ${D.data.dongs?.length || 15}개 동 · 최근 약 2기수 · ${esc(upd)} 기준 · 폐강 제외</p>
    </div>
    <div class="stats-box">
      ${[[nf.format(rows.length) + "개", "분석한 강좌"], [pctTxt(cap ? ap / cap : 0), `연수구 평균 신청률`], [pctTxt(hcap ? hap / hcap : 0), `동춘1동 평균 신청률`], [pctTxt(rows.length ? fullN / rows.length : 0), `정원이 다 찬 강좌 비율`], [nf.format(ap) + "명", "총 신청 인원"]]
        .map(([b, t]) => `<div class="stat"><b>${b}</b><span>${t}</span></div>`).join("")}
    </div>

    <div class="dash-grid">
      <section class="panel span2" style="--pc:var(--blue)" aria-labelledby="h-top">
        <h2 id="h-top">인기 프로그램 TOP 10 <small>신청률 높은 순 · 같으면 신청 인원 많은 순 · 정원보다 많이 받은 강좌는 100%를 넘어요</small></h2>
        <div class="rows rows-2" style="--rows:${Math.ceil(top.length / 2)}">${top.map(({ p, terms, ap: a, cap: c, rate }, i) => `<div class="rank-row ${p.dong === HOME ? "hl" : ""}">
          <span class="rk num">${i + 1}</span>
          <span class="rn"><b>${esc(shortTitle(p.title))}</b><small>${esc(p.dong)} · ${esc(segment(p))} · ${esc(groupSlots(p.slots) || "")} · ${won(p.fee)}${terms > 1 ? ` · ${terms}개 기수 합산` : ""}</small></span>
          <span class="rv num"><b>${pctTxt(rate)}</b><small>${nf.format(a)}/${nf.format(c)}명</small></span>
        </div>`).join("")}</div>
      </section>

      <section class="panel" style="--pc:var(--green)" aria-labelledby="h-cat">
        <h2 id="h-cat">분야별 인기 <small>평균 신청률</small></h2>
        ${hbars(byCat, { color: r => `var(--c-${catKeyByName(r.k)})` })}
      </section>

      <section class="panel" style="--pc:var(--purple)" aria-labelledby="h-ct">
        <h2 id="h-ct">분야별 주 신청 대상 <small>신청 인원이 가장 많은 대상</small></h2>
        <div class="sk-rows" role="table">${catTarget.map(({ cat, t }) => {
          const tot = Math.max(1, t.reduce((a, y) => a + y.ap, 0));
          const top3 = t.slice(0, 3);
          const rest = tot - top3.reduce((a, y) => a + y.ap, 0);
          return `<div class="sk-row" role="row">
            <span class="sk-l" role="cell">${esc(cat)}</span>
            <span class="sk-bar" aria-hidden="true">${top3.map(x => `<i style="width:${(x.ap / tot * 100).toFixed(1)}%;--bc:${segColor(x.k)}"></i>`).join("")}${rest > 0 ? `<i class="rest" style="width:${(rest / tot * 100).toFixed(1)}%"></i>` : ""}</span>
            <span class="sk-v" role="cell">${top3.map((x, i) => `<span class="${i ? "" : "lead"}" style="--bc:${segColor(x.k)}">${esc(x.k)} <small class="num">${pctTxt(x.ap / tot)}</small></span>`).join("")}</span>
          </div>`;
        }).join("")}</div>
      </section>

      <section class="panel" style="--pc:var(--orange)" aria-labelledby="h-target">
        <h2 id="h-target">신청층별 비중 <small>교육대상 + 강좌 이름·시간으로 나눈 신청 인원</small></h2>
        ${hbars(byTarget.slice().sort((a, b) => b.ap - a.ap), { value: r => r.ap, max: Math.max(...byTarget.map(r => r.ap)), valueTxt: r => pctTxt(ap ? r.ap / ap : 0), sub: r => `${nf.format(r.ap)}명 · 평균 신청률 ${pctTxt(r.rate)}`, color: r => segColor(r.k) })}
      </section>

      <section class="panel rspan2" style="--pc:var(--slate-3)" aria-labelledby="h-dong">
        <h2 id="h-dong">동별 평균 신청률 <small>동춘1동 강조</small></h2>
        ${hbars(byDong, { hl: r => r.k === HOME, sub: r => `${r.n}개 강좌${r.n < 10 ? " (표본 적음)" : ""}` })}
      </section>

      <section class="panel" style="--pc:var(--red)" aria-labelledby="h-fee">
        <h2 id="h-fee">수강료별 신청률</h2>
        ${hbars(byFee)}
      </section>

      <section class="panel span2" style="--pc:var(--blue)" aria-labelledby="h-time">
        <h2 id="h-time">시간대·요일별 신청률</h2>
        <div class="time-wrap">
          <div class="part-tiles" role="table" aria-label="시간대별 신청률">${byPart.map(r => `<div class="ptile" role="row" title="${esc(r.k)}: ${pctTxt(r.rate)} · ${r.n}개 강좌 · 신청 ${nf.format(r.ap)}명">
            <span class="pt-l" role="cell">${esc(r.k)}</span>
            <b class="num" role="cell">${pctTxt(r.rate)}</b>
            <span class="pt-t" aria-hidden="true"><i style="width:${Math.min(100, r.rate * 100).toFixed(1)}%"></i></span>
            <small class="num" role="cell">${r.n}개 강좌 · 신청 ${nf.format(r.ap)}명</small>
          </div>`).join("")}</div>
          <div class="vbars" role="table" aria-label="요일별 신청률">${byDay.map(r => `<div class="vbar" role="row" title="${esc(r.k)}요일: ${pctTxt(r.rate)} · ${r.n}개 강좌">
            <b class="num" role="cell">${pctTxt(r.rate)}</b>
            <span class="vb-t" aria-hidden="true"><i style="height:${Math.min(100, r.rate * 100).toFixed(1)}%"></i></span>
            <span class="vb-l" role="cell">${esc(r.k)}</span>
            <small class="num" role="cell">${r.n}개</small>
          </div>`).join("")}</div>
        </div>
      </section>

      <section class="panel span2" style="--pc:var(--green)" aria-labelledby="h-idea">
        <h2 id="h-idea">동춘1동에 없는 인기 프로그램 <small>다른 동에서 신청률이 높은 강좌 · 공강 제안에 바로 쓸 수 있어요</small></h2>
        ${ideas.length ? `<div class="rows rows-2" style="--rows:${Math.ceil(ideas.length / 2)}">${ideas.map(g => `<div class="rank-row">
          <span class="rn"><b>${esc(g.k)}</b><small>${g.dongs}개 동에서 운영 · ${esc(CATS[catOf(g.sample)].name)} · ${esc(segment(g.sample))} · 예: ${esc(g.sample.dong)} ${esc(groupSlots(g.sample.slots) || "")} ${won(g.sample.fee)}</small></span>
          <span class="rv num"><b>${pctTxt(g.rate)}</b><small>${nf.format(g.ap)}/${nf.format(g.cap)}명</small></span>
          <button class="btn btn-ghost" type="button" data-idea="${esc(JSON.stringify({ title: g.k, category: catOf(g.sample), target: g.sample.target || "일반", fee: g.sample.fee ?? "", capacity: g.sample.capacity || "", reason: `연수구 ${g.dongs}개 동에서 운영, 평균 신청률 ${pctTxt(g.rate)} (${g.ap}/${g.cap}명)` }))}">제안</button>
        </div>`).join("")}</div>` : `<p class="dash-note">지금 조건에서는 찾지 못했어요.</p>`}
      </section>
    </div>`;
}

/* ================= 수강생 현황 (65세 이상·감면자) =================
 * 분기마다 연수구청 '수강생 전체' 엑셀을 올리면 이 기기 안에서만 읽어 강좌별 숫자로 바꾼다.
 * 이름·생년월일·연락처는 저장하지 않는다. 저장되는 건 강좌별·전체 인원 수뿐.
 * 저장 위치: Firestore stats/{2026-Q4} (막혀 있으면 이 기기에만). data/stats.json은 처음 넣어 둔 집계. */
const SV = { seed: [], cloud: [], mode: "cloud", sel: "", sort: "senior", pending: null, loaded: false };
let svUnsub = null;
const svAll = () => {
  const m = new Map();
  SV.seed.forEach(x => m.set(x.key, { ...x, _src: "seed" }));
  SV.cloud.forEach(x => m.set(x.key, { ...x, _src: SV.mode }));
  return [...m.values()].sort((a, b) => b.key.localeCompare(a.key));
};
async function subscribeStats() {
  try { const r = await fetch("data/stats.json?t=" + Date.now(), { cache: "no-store" }); SV.seed = r.ok ? (await r.json()).quarters || [] : []; } catch { SV.seed = []; }
  SV.loaded = true;
  svUnsub && svUnsub();
  svUnsub = onSnapshot(collection(db, "stats"), snap => {
    SV.mode = "cloud";
    SV.cloud = snap.docs.map(d => ({ ...d.data(), key: d.id }));
    if (S.ui.tab === "stats") renderStats();
  }, err => {
    console.warn("현황 저장소 접근 실패", err.code);
    SV.mode = "local";
    SV.cloud = ls.get("stats", []);
    if (S.ui.tab === "stats") renderStats();
  });
  if (S.ui.tab === "stats") renderStats();
}
const svPct = (a, b) => b ? Math.round(a / b * 1000) / 10 + "%" : "-";
const svTypes = t => Object.entries(t || {}).sort((a, b) => b[1] - a[1]);

function renderStats() {
  const v = $("#view-stats");
  if (!SV.loaded) { v.innerHTML = `<div class="empty">현황을 불러오는 중…</div>`; return; }
  const list = svAll();
  const cur = list.find(x => x.key === SV.sel) || list[0];
  const upBtn = `<label class="btn btn-primary sv-up"><input type="file" id="svFile" accept=".xls,.xlsx,.csv,.html,.htm" class="sr">분기 엑셀 올리기</label>`;
  const privacy = `<p class="sv-note">엑셀은 이 기기 안에서만 읽고, 이름·생년월일·연락처는 저장하지 않아요. 강좌별 인원 수만 남겨요.</p>`;
  if (!cur) {
    v.innerHTML = `<div class="row-between"><p class="sv-lead">분기마다 연수구청에서 내려받은 <b>수강생 전체</b> 엑셀을 올리면 65세 이상 수강생과 감면자를 강좌별로 세어 드려요.</p>${upBtn}</div>
      <div class="empty">아직 올린 분기가 없어요.</div>${privacy}`;
    return;
  }
  const T = cur.total;
  const sorters = {
    senior: (a, b) => b.senior - a.senior || b.enroll - a.enroll,
    rate: (a, b) => b.senior / b.enroll - a.senior / a.enroll || b.senior - a.senior,
    reduced: (a, b) => b.reduced - a.reduced || b.enroll - a.enroll,
    name: (a, b) => a.name.localeCompare(b.name, "ko"),
  };
  const sortOpts = [["senior", "65세 이상 많은 순"], ["rate", "비율 높은 순"], ...(cur.hasReduction ? [["reduced", "감면 많은 순"]] : []), ["name", "이름 순"]];
  if (!sortOpts.some(([k]) => k === SV.sort)) SV.sort = "senior";
  const progs = cur.programs.slice().sort(sorters[SV.sort]);
  const maxE = Math.max(1, ...progs.map(p => p.enroll));
  const upd = cur.uploadedAt?.toDate ? cur.uploadedAt.toDate() : cur.uploadedAt ? new Date(cur.uploadedAt) : null;
  const red = cur.hasReduction;
  const statsCards = [
    [nf.format(T.enroll) + "명", "수강 인원 (강좌별 합)"],
    [nf.format(T.people) + "명", "실제 인원 (중복 제외)"],
    [nf.format(T.senior) + "명", `65세 이상 · ${svPct(T.senior, T.enroll)}`],
    [nf.format(T.seniorPeople) + "명", `65세 이상 실제 인원 · ${svPct(T.seniorPeople, T.people)}`],
    red ? [nf.format(T.reduced) + "명", `감면자 · ${svPct(T.reduced, T.enroll)}`] : ["자료 없음", "감면자 (파일에 감면 칸 없음)"],
    [nf.format(progs.length) + "개", "수강생 있는 강좌"],
  ];
  const trend = list.slice().reverse();
  v.innerHTML = `
    <div class="sv-bar">
      <div class="seg sv-qs" role="group" aria-label="분기 선택">${list.map(x => `<button type="button" data-svq="${esc(x.key)}" aria-pressed="${x.key === cur.key}">${esc(x.label)}</button>`).join("")}</div>
      ${upBtn}
    </div>
    <p class="sv-note">65세 이상 = <b>${esc(cur.baseYear)}년생 이하</b> · 취소·대기 ${nf.format(T.cancelled)}건 제외${T.badBirth ? ` · 생년월일 확인 필요 ${T.badBirth}건(65세 미만으로 셈)` : ""}${upd ? ` · ${new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(upd)} 올림` : ""}${cur._src === "local" ? " · 이 기기에만 저장됨" : ""}</p>
    ${red ? "" : `<div class="banner" role="note"><span>이 파일에는 <b>감면 여부 칸이 없어서</b> 감면자는 셀 수 없었어요. 감면 구분이 들어 있는 엑셀을 올리면 함께 세어요.</span></div>`}
    <div class="stats-box">${statsCards.map(([b, t]) => `<div class="stat"><b class="num">${esc(b)}</b><span>${esc(t)}</span></div>`).join("")}</div>

    <div class="sv-grid">
      <section class="panel sv-main" aria-labelledby="h-svp">
        <div class="sv-head">
          <h2 id="h-svp">강좌별 현황 <small>막대: 전체 수강생 중 65세 이상(진한 색)</small></h2>
          <div class="sel"><label class="sr" for="svSort">정렬</label><select id="svSort" autocomplete="off">${sortOpts.map(([k, n]) => `<option value="${k}" ${SV.sort === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        </div>
        <div class="sv-table" role="table" aria-label="강좌별 65세 이상${red ? "·감면자" : ""} 현황">
          <div class="sv-row sv-th" role="row"><span role="columnheader">강좌</span><span role="columnheader">수강</span><span role="columnheader">65세 이상</span>${red ? `<span role="columnheader">감면</span>` : ""}</div>
          ${progs.map(p => `<div class="sv-row" role="row">
            <span class="sv-name" role="cell"><b>${esc(p.name)}</b><span class="sv-track" aria-hidden="true"><i style="width:${(p.enroll / maxE * 100).toFixed(1)}%"><i style="width:${(p.enroll ? p.senior / p.enroll * 100 : 0).toFixed(1)}%"></i></i></span>${red && p.reduced ? `<small>${svTypes(p.types).map(([k, n]) => `${esc(k)} ${n}`).join(" · ")}</small>` : ""}</span>
            <span class="num" role="cell"><em>수강</em>${nf.format(p.enroll)}</span>
            <span class="num sv-sr" role="cell"><em>65세 이상</em><b>${nf.format(p.senior)}</b> <small>${svPct(p.senior, p.enroll)}</small></span>
            ${red ? `<span class="num" role="cell"><em>감면</em>${nf.format(p.reduced)}</span>` : ""}
          </div>`).join("")}
          <div class="sv-row sv-sum" role="row"><span class="sv-name" role="cell"><b>합계</b><small>같은 분이 여러 강좌를 들으면 강좌마다 셌어요</small></span><span class="num" role="cell"><em>수강</em>${nf.format(T.enroll)}</span><span class="num sv-sr" role="cell"><em>65세 이상</em><b>${nf.format(T.senior)}</b> <small>${svPct(T.senior, T.enroll)}</small></span>${red ? `<span class="num" role="cell"><em>감면</em>${nf.format(T.reduced)}</span>` : ""}</div>
        </div>
      </section>

      <div class="sv-side">
        ${red ? `<section class="panel" aria-labelledby="h-svt"><h2 id="h-svt">감면 유형 <small>강좌별 합 · 실제 인원 ${nf.format(T.reducedPeople)}명</small></h2>
          ${svTypes(T.reducedTypes).length ? hbars(svTypes(T.reducedTypes).map(([k, n]) => ({ k, n })), { value: r => r.n, max: Math.max(...Object.values(T.reducedTypes)), valueTxt: r => nf.format(r.n) + "명", sub: r => svPct(r.n, T.enroll) }) : `<p class="sv-note">감면자가 없어요.</p>`}</section>` : ""}
        <section class="panel" aria-labelledby="h-svq"><h2 id="h-svq">분기별 추이 <small>65세 이상${red ? "·감면" : ""} / 수강 인원</small></h2>
          ${trend.length > 1 ? `<div class="rows">${trend.map(x => `<div class="rank-row ${x.key === cur.key ? "hl" : ""}"><span class="rn"><b>${esc(x.label)}</b><small>수강 ${nf.format(x.total.enroll)}명 · 실제 ${nf.format(x.total.people)}명${x.hasReduction ? ` · 감면 ${nf.format(x.total.reduced)}명` : ""}</small></span><span class="rv num"><b>${nf.format(x.total.senior)}명</b><small>${svPct(x.total.senior, x.total.enroll)}</small></span></div>`).join("")}</div>`
            : `<p class="sv-note">다음 분기 파일을 올리면 여기서 분기끼리 비교해 볼 수 있어요.</p>`}
        </section>
        <section class="panel" aria-labelledby="h-svs"><h2 id="h-svs">파일 속 신청 상태 <small>전체 ${nf.format(T.rows)}건</small></h2>
          ${hbars(Object.entries(T.statusCounts).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })), { label: r => r.k.replace(/\s*\(.*\)$/, ""), value: r => r.n, max: T.rows, valueTxt: r => nf.format(r.n) + "건", sub: r => /취소|대기|반려|불가/.test(r.k) ? "제외" : "포함" })}
        </section>
        <div class="sv-acts">
          <button class="btn btn-ghost" type="button" id="svCsv">표 내려받기 (CSV)</button>
          ${cur._src !== "seed" ? `<button class="btn btn-ghost" type="button" data-svdel="${esc(cur.key)}">이 분기 지우기</button>` : ""}
        </div>
      </div>
    </div>
    ${privacy}`;
}

/** 파일 → 2차원 표. 연수구청 .xls는 사실 HTML 표라서 브라우저에서 바로 읽고, 진짜 엑셀은 SheetJS로 읽는다 */
async function fileToGrid(file) {
  const buf = await file.arrayBuffer();
  const head = new TextDecoder("latin1").decode(buf.slice(0, 2048)).toLowerCase();
  if (/<(table|html|!doctype)/.test(head)) {
    const cs = (head.match(/charset=["']?([\w-]+)/) || [])[1];
    let text;
    try { text = new TextDecoder(cs || "utf-8", { fatal: true }).decode(buf); }
    catch { text = new TextDecoder("euc-kr").decode(buf); }
    const docu = new DOMParser().parseFromString(text, "text/html");
    const table = [...docu.querySelectorAll("table")].sort((a, b) => b.rows.length - a.rows.length)[0];
    if (!table) throw new Error("파일에서 표를 찾지 못했어요.");
    return expandSpans([...table.rows].map(tr => [...tr.cells].map(c => ({ text: c.textContent, rowspan: c.rowSpan, colspan: c.colSpan }))));
  }
  const XLSX = await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
  const wb = XLSX.read(buf, { type: "array", cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
}
async function onStatsFile(file) {
  toast("파일을 읽는 중…");
  try {
    const grid = await fileToGrid(file);
    const g = aggregate(grid, { fileName: file.name });
    SV.pending = { grid, fileName: file.name, agg: g };
    openSvForm();
  } catch (e) {
    console.warn(e);
    toast(e.message || "파일을 읽지 못했어요");
  }
}
function svPreview(a) {
  const T = a.total;
  return `<div class="stats-box sv-prev">${[
    [nf.format(T.enroll) + "명", "수강 인원"], [nf.format(T.senior) + "명", `65세 이상 · ${svPct(T.senior, T.enroll)}`],
    a.hasReduction ? [nf.format(T.reduced) + "명", "감면자"] : ["없음", "감면 칸"], [nf.format(a.programs.length) + "개", "강좌"],
  ].map(([b, t]) => `<div class="stat"><b class="num">${esc(b)}</b><span>${esc(t)}</span></div>`).join("")}</div>
  <p class="sv-note">65세 이상 = ${esc(a.baseYear)}년생 이하 · 전체 ${nf.format(T.rows)}건 중 취소·대기 ${nf.format(T.cancelled)}건 제외${T.badBirth ? ` · 생년월일 확인 필요 ${T.badBirth}건` : ""}${a.hasReduction ? "" : " · 감면 칸이 없어 감면자는 세지 않았어요"}</p>
  ${svAll().some(x => x.key === a.key) ? `<p class="err" style="color:var(--warn)">${esc(a.label)} 현황이 이미 있어요. 저장하면 새 파일 기준으로 바뀌어요.</p>` : ""}`;
}
function openSvForm() {
  const a = SV.pending.agg;
  const y = new Date().getFullYear();
  const years = [...new Set([a.year, y - 1, y, y + 1])].sort();
  openSheet(`<form id="svForm" novalidate>
    <p class="sv-note" style="margin-top:0">${esc(SV.pending.fileName)}</p>
    <div class="form-grid">
      <label class="field"><span>연도</span><select id="svYear" name="year">${years.map(x => `<option ${x === a.year ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label class="field"><span>분기</span><select id="svQ" name="q">${[1, 2, 3, 4].map(x => `<option value="${x}" ${x === a.q ? "selected" : ""}>${x}분기</option>`).join("")}</select></label>
    </div>
    <div id="svPrev">${svPreview(a)}</div>
    <div class="acts"><button class="btn btn-ghost" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">현황 저장</button></div>
  </form>`, "분기 현황 올리기");
}
function svRecalc() {
  const f = $("#svForm"); if (!f || !SV.pending) return;
  const year = Number(f.year.value), q = Number(f.q.value);
  SV.pending.agg = aggregate(SV.pending.grid, { fileName: SV.pending.fileName, year, q });
  $("#svPrev").innerHTML = svPreview(SV.pending.agg);
}
async function onStatsSave(f) {
  if (!SV.pending) return closeSheet();
  const a = SV.pending.agg;
  const btn = f.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "저장하는 중…";
  try {
    if (SV.mode === "cloud") await setDoc(doc(db, "stats", a.key), { ...a, uploadedAt: serverTimestamp() });
    else { SV.cloud = SV.cloud.filter(x => x.key !== a.key).concat({ ...a, uploadedAt: Date.now() }); ls.set("stats", SV.cloud); }
    SV.sel = a.key; SV.pending = null;
    closeSheet(); renderStats();
    toast(`${a.label} 현황을 저장했어요`);
  } catch (e) {
    console.warn(e);
    btn.disabled = false; btn.textContent = "현황 저장";
    toast("저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
  }
}
function svCsv() {
  const cur = svAll().find(x => x.key === SV.sel) || svAll()[0]; if (!cur) return;
  const red = cur.hasReduction;
  const q = s => `"${String(s).replace(/"/g, '""')}"`;
  const head = ["강좌", "수강 인원", "65세 이상", "65세 이상 비율(%)", ...(red ? ["감면자", "감면 유형"] : [])];
  const row = (n, p) => [n, p.enroll, p.senior, p.enroll ? (p.senior / p.enroll * 100).toFixed(1) : "", ...(red ? [p.reduced, svTypes(p.types || p.reducedTypes).map(([k, c]) => `${k} ${c}`).join(" / ")] : [])];
  const lines = [head, ...cur.programs.map(p => row(p.name, p)), row("합계(강좌별 합)", { ...cur.total, types: cur.total.reducedTypes }),
    ["실제 인원(중복 제외)", cur.total.people, cur.total.seniorPeople, cur.total.people ? (cur.total.seniorPeople / cur.total.people * 100).toFixed(1) : "", ...(red ? [cur.total.reducedPeople, ""] : [])]];
  const blob = new Blob(["﻿" + lines.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `동춘1동_수강생현황_${cur.key}.csv`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function onStatsClick(e) {
  const t = e.target;
  const q = t.closest("[data-svq]");
  if (q) { SV.sel = q.dataset.svq; renderStats(); return true; }
  if (t.closest("#svCsv")) { svCsv(); return true; }
  const del = t.closest("[data-svdel]");
  if (del) {
    const key = del.dataset.svdel;
    const x = svAll().find(y => y.key === key);
    if (x && confirm(`${x.label} 현황을 지울까요? 되돌릴 수 없어요.`)) {
      (SV.mode === "cloud" ? deleteDoc(doc(db, "stats", key)) : Promise.resolve(ls.set("stats", SV.cloud = SV.cloud.filter(y => y.key !== key))))
        .then(() => { SV.sel = ""; renderStats(); toast("현황을 지웠어요"); });
    }
    return true;
  }
  return false;
}

/* ================= 공강 제안 ================= */
function renderPropose() {
  let html = "";
  if (S.propMode === "local") html += `<div class="banner" role="note"><span>지금은 제안이 <b>이 기기에만</b> 저장돼요. 관리자끼리 함께 보려면 설정 화면의 "제안 공유 켜기"를 확인해 주세요.</span></div>`;
  html += `<div class="row-between"><p style="margin:0;color:var(--sub);font-size:14px">빈 시간에 들어갈 프로그램을 정리해서 주민자치회의 자료로 출력할 수 있어요.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost" type="button" data-propose="">새 제안 쓰기</button><button class="btn btn-primary" type="button" id="printBtn">회의 자료 만들기</button></div></div>`;

  const order = { "채택": 0, "검토중": 1, "보류": 2 };
  const props = S.proposals.slice().sort((a, b) => (order[a.state] ?? 1) - (order[b.state] ?? 1) || DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || String(a.start).localeCompare(String(b.start)));
  html += freeVizHTML();
  html += `<h2 class="section-title">제안한 프로그램 <span class="chip num">${props.length}</span></h2>`;
  html += props.length ? `<div class="rows">${props.map(p => {
    const cf = p.day ? conflicts(p.day, p.start, p.end, p.place, p.id) : [];
    return `<article class="prow" data-state="${esc(p.state || "검토중")}">
      <h3>${esc(p.title)} <span class="state-pill ${p.state === "채택" ? "on" : ""}">${esc(p.state || "검토중")}</span>${p.priority === "높음" ? `<span class="state-pill">우선</span>` : ""}</h3>
      <p class="num">${p.day ? `${esc(p.day)} ${esc(p.start)}~${esc(p.end)}` : "시간 미정"} · ${esc(p.place || "장소 미정")} · ${esc([CATS[p.category]?.name, p.target, p.fee !== "" && p.fee != null ? won(p.fee) : "", p.capacity ? p.capacity + "명" : ""].filter(Boolean).join(" · "))}</p>
      ${p.reason ? `<p>${esc(p.reason)}</p>` : ""}
      ${cf.length ? `<p style="color:var(--hot)">겹치는 시간: ${esc(cf.map(x => shortTitle(x.title)).join(", "))}</p>` : ""}
      <div class="acts"><button class="btn btn-ghost" type="button" data-editprop="${esc(p.id)}">수정</button><button class="btn btn-ghost" type="button" data-delprop="${esc(p.id)}">삭제</button></div>
    </article>`;
  }).join("")}</div>` : `<div class="empty">아직 제안이 없어요. 아래 공강 시간에서 "제안"을 누르거나 시간표의 빈 칸을 눌러 시작하세요.</div>`;

  $("#view-propose").innerHTML = html;
}

/** 장소별 주간 타임라인: 채워진 시간(강좌)·빈 시간(공강)·제안을 한눈에 */
function freeVizHTML() {
  const open = toMin(S.hours.open), close = toMin(S.hours.close), span = close - open;
  const days = usedDays();
  const x = m => ((Math.max(open, Math.min(close, m)) - open) / span * 100).toFixed(3);
  const w = (a, b) => ((Math.min(close, b) - Math.max(open, a)) / span * 100).toFixed(3);
  const rs = rooms();
  const freeBy = rs.map(r => ({ r, list: days.flatMap(d => freeSlots(r, d).map(([a, b]) => ({ d, a, b }))) }));
  const sum = l => l.reduce((t, s) => t + s.b - s.a, 0);
  const total = freeBy.reduce((t, o) => t + sum(o.list), 0);
  const roomTop = freeBy.slice().sort((a, b) => sum(b.list) - sum(a.list))[0];
  const dayTot = days.map(d => ({ d, m: freeBy.reduce((t, o) => t + sum(o.list.filter(s => s.d === d)), 0) })).sort((a, b) => b.m - a.m);
  const evening = freeBy.reduce((t, o) => t + o.list.reduce((u, s) => u + Math.max(0, s.b - Math.max(s.a, 18 * 60)), 0), 0);
  const hours = [];
  for (let m = Math.ceil(open / 60) * 60; m <= close; m += 60) hours.push(m);

  let h = `<div class="stats-box">${[
    [Math.round(total / 60) + "시간", "주간 공강 (장소 합계)"],
    [roomTop ? esc(roomTop.r) : "-", roomTop ? `가장 많이 빔 · 주 ${Math.round(sum(roomTop.list) / 60)}시간` : ""],
    [dayTot[0] ? dayTot[0].d + "요일" : "-", dayTot[0] ? `가장 많이 비는 요일 · ${Math.round(dayTot[0].m / 60)}시간` : ""],
    [Math.round(evening / 60) + "시간", "저녁 (18시 이후) 공강"],
    [S.proposals.length + "건", "제안한 프로그램"],
  ].map(([b, t]) => `<div class="stat"><b>${b}</b><span>${t}</span></div>`).join("")}</div>`;

  h += `<div class="row-between" style="margin-top:4px"><h2 class="section-title" style="margin:0">장소별 주간 공강</h2>
    <div class="legend"><span class="lg"><i class="lg-busy"></i>강좌</span><span class="lg"><i class="lg-free"></i>공강 (누르면 제안)</span><span class="lg"><i class="lg-prop"></i>제안</span></div></div>
    <p class="dash-note" style="margin:0 0 10px">운영시간 ${esc(S.hours.open)}~${esc(S.hours.close)}, ${esc(S.hours.min)}분 이상 비는 시간 기준 · 설정에서 바꿀 수 있어요</p>`;

  freeBy.forEach(({ r, list }) => {
    h += `<section class="panel gantt-panel" aria-label="${esc(r)} 주간 타임라인">
      <h3 class="g-title">${esc(r)} <small class="num">주 ${Math.round(sum(list) / 60)}시간 비어 있음 · 공강 ${list.length}칸</small></h3>
      <div class="g-scroll"><div class="gantt">
        <div class="g-row g-axis" aria-hidden="true"><span class="g-day"></span><div class="g-track">${hours.map(m => `<span style="left:${x(m)}%">${m / 60}</span>`).join("")}</div></div>`;
    days.forEach(d => {
      const busy = [];
      active().filter(p => p.place === r).forEach(p => (p.slots || []).filter(s => s.day === d).forEach(s => busy.push({ p, a: toMin(s.start), b: toMin(s.end) })));
      const props = S.proposals.filter(p => p.place === r && p.day === d && p.start && p.end);
      const frees = list.filter(s => s.d === d);
      h += `<div class="g-row"><span class="g-day">${d}</span><div class="g-track" style="background-size:${(60 / span * 100).toFixed(3)}% 100%;background-position:${x(hours[0])}% 0">
        ${frees.map(f => `<button type="button" class="g-seg g-free" style="left:${x(f.a)}%;width:${w(f.a, f.b)}%" data-propose="${d}|${hm(f.a)}|${hm(Math.min(f.b, f.a + 110))}|${esc(r)}" title="${d} ${hm(f.a)}~${hm(f.b)} · ${dur(f.b - f.a)} 비어 있음 · 눌러서 제안" aria-label="${esc(r)} ${d}요일 ${hm(f.a)}부터 ${hm(f.b)}까지 비어 있음, 제안하기"><span>${dur(f.b - f.a)}</span></button>`).join("")}
        ${busy.map(o => `<button type="button" class="g-seg g-busy s-${state(o.p)} cat-${catOf(o.p)}" style="left:${x(o.a)}%;width:${w(o.a, o.b)}%" data-open="${esc(o.p.id)}" title="${esc(shortTitle(o.p.title))} · ${hm(o.a)}~${hm(o.b)}"><span>${esc(shortTitle(o.p.title))}</span></button>`).join("")}
        ${props.map(p => `<button type="button" class="g-seg g-prop" style="left:${x(toMin(p.start))}%;width:${w(toMin(p.start), toMin(p.end))}%" data-editprop="${esc(p.id)}" title="제안: ${esc(p.title)} · ${esc(p.start)}~${esc(p.end)}"><span>${esc(p.title)}</span></button>`).join("")}
      </div></div>`;
    });
    h += `</div></div></section>`;
  });
  return h;
}

/* ================= 변경 기록 ================= */
function renderLog() {
  const names = { title: "이름", status: "상태", fee: "수강료", applied: "신청인원", capacity: "정원", slots: "요일·시간", place: "장소", instructor: "강사", edu_start: "시작일", edu_end: "종료일" };
  const fmt = v => Array.isArray(v) ? groupSlots(v) || "없음" : (v ?? "-");
  const df = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  $("#view-log").innerHTML = S.changes.length ? `<div class="card log">${S.changes.map(c => `
    <div class="day"><h3>${df.format(new Date(c.date))} <span class="chip num">${c.count}개 운영</span></h3>
    ${c.changes.length ? `<ul>${c.changes.map(x => `<li><span class="chip" style="${x.type === "신규" ? "color:var(--brand)" : x.type === "폐지" ? "color:var(--hot)" : ""}">${esc(x.type)}</span><b>${esc(shortTitle(x.title))}</b>${x.fields ? `<span>${x.fields.map(f => `${names[f] || f} ${esc(fmt(x.before[f]))} → ${esc(fmt(x.after[f]))}`).join(", ")}</span>` : ""}</li>`).join("")}</ul>` : `<p style="margin:0;color:var(--sub);font-size:14px">${c === S.changes[S.changes.length - 1] ? "첫 수집 (이날부터 변경을 기록해요)" : "바뀐 것 없음"}</p>`}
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

/** 연수구청 '기타 정보'(입금·결제·감면·환불) 원문을 읽기 쉽게: 소제목·번호·목록·주의 구분 */
function etcHTML(text) {
  const out = [];
  let list = [];
  const flush = () => { if (list.length) { out.push(`<ul>${list.join("")}</ul>`); list = []; } };
  String(text).split("\n").map(x => x.trim()).filter(Boolean).forEach(l => {
    if (/^(입금정보|취소환불규정|환불규정|기타\s*정보|유의사항)$/.test(l)) { flush(); out.push(`<h5>${esc(l === "입금정보" ? "결제·입금" : l === "취소환불규정" ? "취소·환불" : l)}</h5>`); }
    else if (/^\d+\.\s*/.test(l)) { flush(); out.push(`<p class="etc-h">${esc(l)}</p>`); }
    else if (/^[-·•]/.test(l)) list.push(`<li>${esc(l.replace(/^[-·•]\s*/, ""))}</li>`);
    else if (/^[※▶*]/.test(l)) { flush(); out.push(`<p class="etc-note">${esc(l)}</p>`); }
    else { flush(); out.push(`<p>${esc(l)}</p>`); }
  });
  flush();
  return out.join("");
}
function detailHTML(p, { closable = false } = {}) {
  const c = catOf(p), st = state(p), si = seatInfo(p);
  const pct = p.capacity ? Math.min(1, (p.applied || 0) / p.capacity) : 0;
  const R = 38, L = 2 * Math.PI * R;
  const chans = Object.entries(p.counts || {}).map(([k, v]) => {
    const nm = ({ online: "인터넷", visit: "방문", total: "전체" })[k] || k;
    const w = v.capacity ? Math.min(100, v.applied / v.capacity * 100) : 0;
    return `<div class="chan ${v.applied >= v.capacity ? "full" : ""}"><span>${nm}</span><span class="t"><i style="width:${w}%"></i></span><span>${v.applied}/${v.capacity}${v.applied >= v.capacity ? " 마감" : ` · ${v.capacity - v.applied}자리`}</span></div>`;
  }).join("");
  const info = (ic, label, val, sub = "", full = false) => `<div class="info ${full ? "full" : ""}"><span class="ic">${svg(ic)}</span><dl><dt>${label}</dt><dd>${val}${sub ? `<small>${sub}</small>` : ""}</dd></dl></div>`;
  const tel = p.phone ? `<a href="tel:${esc(p.phone.replace(/[^\d]/g, ""))}" style="color:var(--brand)">${esc(p.phone)}</a>` : "-";
  const feeMain = won(p.fee);
  const feeSub = (p.fee_text || "").replace(/^[\d,]+\s*원\s*/, "").replace(/^\(\s*|\s*\)$/g, "");
  return `<article class="detail">
    <header class="dhero cat-${c}">
      ${closable ? `<button class="icon-btn dclose" type="button" data-closedetail aria-label="상세 닫기">${svg("x")}</button>` : ""}
      <div class="tags">${chipState(p)}<span class="chip">${CATS[c].name}</span>${p.term ? `<span class="chip">${esc(p.term)}</span>` : ""}${isNew(p) ? `<span class="chip" style="color:var(--brand)">신규</span>` : ""}</div>
      <h2>${esc(shortTitle(p.title))}</h2>
      <p class="when">${esc(groupSlots(p.slots) || "시간 정보 없음")}</p>
    </header>
    <div class="dbody">
      ${p._gone ? `<div class="seats full"><div></div><div><h3>폐지된 강좌</h3><p>${esc(p.removed_on || "")}에 연수구청 목록에서 사라졌어요.</p></div></div>` : isCancelled(p) ? `<div class="seats full"><div></div><div><h3>폐강된 강좌</h3><p>연수구청 사이트에 폐강으로 나와 있어요. 이 시간은 공강으로 계산돼요.</p></div></div>` : si.left == null ? "" : `
      <div class="seats ${si.level}">
        <div class="ring" role="img" aria-label="정원 ${p.capacity}명 중 ${p.applied}명 신청, ${si.text}">
          <svg viewBox="0 0 92 92"><circle class="track" cx="46" cy="46" r="${R}"/><circle class="val" cx="46" cy="46" r="${R}" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - pct)}"/></svg>
          <div class="in"><b>${si.left === 0 ? "0" : si.left}</b><small>자리 남음</small></div>
        </div>
        <div style="min-width:0"><h3>${si.left === 0 ? "정원이 다 찼어요" : si.level === "hot" ? `마감 임박 · ${si.left}자리` : `${si.left}자리 남았어요`}</h3>
          <p class="num">정원 ${p.capacity}명 중 ${p.applied}명 신청 (${Math.round(pct * 100)}%)</p>${chans}</div>
      </div>`}
      <div class="info-grid">
        ${info("clock", "요일·시간", esc(groupSlots(p.slots) || "-"), p.sessions ? `총 ${p.sessions}회` : "")}
        ${info("pin", "장소", esc(p.place || "-"), esc(p.institution || ""))}
        ${info("user", "강사", esc(p.instructor || "-"))}
        ${info("won", "수강료", esc(feeMain), esc(feeSub))}
        ${info("cal", "교육기간", esc(p.edu_start ? `${p.edu_start.slice(5).replace("-", ".")} ~ ${p.edu_end.slice(5).replace("-", ".")}` : "-"), esc(p.edu_start ? p.edu_start.slice(0, 4) + "년" : ""))}
        ${info("users", "대상", esc(p.target || "-"))}
        ${info("check", "신청기간", esc(p.apply_start ? `${p.apply_start.slice(5).replace("-", ".")} ~ ${p.apply_end.slice(5).replace("-", ".")}` : "-"), esc(p.status || ""))}
        ${info("list", "모집 방식", esc(p.limit_method || "-"))}
        ${info("phone", "문의", tel, "", true)}
      </div>
      ${p.description ? `<section class="dsec"><h4>강좌 소개</h4><p class="desc">${esc(p.description)}</p></section>` : ""}
      ${p.etc_info ? `<details class="etc"><summary><span>결제·환불 등 기타 정보 자세히 보기</span>${svg("back", "chev")}</summary><div class="etc-body">${etcHTML(p.etc_info)}</div></details>` : ""}
      <div class="dacts">
        ${S.ui.tab !== "tt" ? `<button class="btn btn-ghost" type="button" data-showprog="${esc(p.id)}">${svg("cal")}시간표에서 보기</button>` : ""}
        <a class="btn btn-dark" href="${esc(p.url)}" target="_blank" rel="noopener">연수구청에서 보기${svg("ext")}</a>
      </div>
    </div>
  </article>`;
}

const allProgs = () => S.programs.concat(S.removed);
/** 다시 그려도 스크롤 위치(창, 목록, 시간표 격자)를 그대로 둔다 */
function keepScroll(fn) {
  const sel = [".list-col", ".tt-wrap", ".detail-pane"];
  const saved = sel.map(q => { const el = document.querySelector(q); return el ? [el.scrollTop, el.scrollLeft] : null; });
  const wy = window.scrollY;
  fn();
  sel.forEach((q, i) => { const el = document.querySelector(q); if (el && saved[i]) { el.scrollTop = saved[i][0]; el.scrollLeft = saved[i][1]; } });
  window.scrollTo({ top: wy });
}
function markCurrent(id) {
  document.querySelectorAll("[data-open]").forEach(el => {
    if (el.dataset.open === id) el.setAttribute("aria-current", "true"); else el.removeAttribute("aria-current");
  });
}
function openDetail(id) {
  const p = allProgs().find(x => x.id === id);
  if (!p) return;
  S.ui.detail = id;
  if (wide()) {
    if (S.ui.tab !== "tt" && S.ui.tab !== "list") return go("list");
    const pane = document.querySelector(`#view-${S.ui.tab} .detail-pane`);
    if (pane) {
      // 상세 패널만 바꾸고 목록은 그대로
      pane.innerHTML = detailHTML(p, { closable: S.ui.tab === "tt" });
      pane.scrollTop = 0;
      markCurrent(id);
      return;
    }
    return keepScroll(() => (S.ui.tab === "tt" ? renderTT() : renderList()));
  }
  // 휴대폰·태블릿: 전체 화면 상세 페이지
  lastFocus = document.activeElement;
  let pg = $("#dpage");
  if (!pg) { pg = document.createElement("div"); pg.id = "dpage"; pg.className = "dpage"; pg.setAttribute("role", "dialog"); pg.setAttribute("aria-modal", "true"); pg.setAttribute("aria-label", "강좌 상세"); document.body.appendChild(pg); }
  pg.innerHTML = `<div class="dpage-bar"><button class="icon-btn" type="button" data-closedetail aria-label="뒤로">${svg("back")}</button><span>강좌 상세</span></div>${detailHTML(p)}`;
  pg.hidden = false;
  requestAnimationFrame(() => pg.classList.add("on"));
  history.pushState({ detail: id }, "", location.hash);
  setTimeout(() => pg.querySelector("[data-closedetail]").focus({ preventScroll: true }), 60);
}
function closeDetail({ fromPop = false } = {}) {
  const pg = $("#dpage");
  if (pg && !pg.hidden && pg.classList.contains("on")) {
    pg.classList.remove("on");
    setTimeout(() => { pg.hidden = true; }, 260);
    if (!fromPop && history.state?.detail) history.back();
    lastFocus?.focus?.({ preventScroll: true });
    return true;
  }
  if (wide() && S.ui.detail && S.ui.tab === "tt") { S.ui.detail = ""; keepScroll(renderTT); return true; }
  return false;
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
  if (onStatsClick(e)) return;
  const t = e.target;
  const tab = t.closest("[data-tab]");
  if (tab) return go(tab.dataset.tab);
  if (t.closest("#menuBtn")) return setNav(true);
  if (t.closest("#navClose") || t.id === "navScrim") return setNav(false);
  if (t.closest("[data-closedetail]")) return closeDetail();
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
  const idea = t.closest("[data-idea]");
  if (idea) { try { return openPropForm(JSON.parse(idea.dataset.idea)); } catch { return; } }
  const sp = t.closest("[data-showprog]");
  if (sp) { S.ui.program = sp.dataset.showprog; S.ui.detail = ""; closeDetail(); closeSheet(); return go("tt"); }
  const ts = t.closest("[data-theme-set]");
  if (ts) return setTheme(ts.dataset.themeSet);
  if (t.closest("#themeBtn")) return setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  if (t.closest("#printBtn")) return openPrintForm();
  if (t.closest("#railToggle")) return setRail(!$("#app").classList.contains("rail-min"));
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
  if (id === "dTerm") { D.term = e.target.value; renderDash(); }
  if (id === "dTarget") { D.target = e.target.value; renderDash(); }
  if (id === "svSort") { SV.sort = e.target.value; renderStats(); }
  if (id === "svFile") { const f = e.target.files?.[0]; e.target.value = ""; if (f) onStatsFile(f); }
  if (e.target.closest("#svForm") && ["svYear", "svQ"].includes(id)) svRecalc();
  if (id === "fGone") { S.ui.gone = e.target.checked; ls.set("showGone", S.ui.gone); render(); }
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
  if (f.id === "svForm") return onStatsSave(f);
  if (f.id === "printForm") { buildPrint(f); closeSheet(); setTimeout(() => window.print(), 300); return; }
  if (f.id === "hoursForm") {
    const d = Object.fromEntries(new FormData(f));
    if (toMin(d.close) <= toMin(d.open)) return toast("운영 종료가 시작보다 늦어야 해요");
    S.hours = { open: d.open, close: d.close, min: Math.max(20, Number(d.min) || 50) };
    ls.set("hours", S.hours);
    toast("공강 기준을 저장했어요");
  }
});
document.addEventListener("toggle", e => { if (e.target.id === "filterMore") S.ui.filtersOpen = e.target.open; }, true);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { if ($("#app").classList.contains("nav-open")) return setNav(false); if ($("#sheet").hidden) closeDetail(); else closeSheet(); }
  if (e.key === "Tab" && $("#app").classList.contains("nav-open")) {
    const f = [...$("#rail").querySelectorAll("button")].filter(x => x.offsetParent);
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
  if (e.key === "Tab" && !$("#sheet").hidden) {
    const f = [...$("#sheet").querySelectorAll("button,input,select,textarea,a[href]")].filter(x => !x.disabled && !x.hidden && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});
addEventListener("hashchange", () => go(location.hash.slice(1), { push: false }));
addEventListener("popstate", () => closeDetail({ fromPop: true }));
let lastMobile = isMobile();
let lastWide = wide();
addEventListener("resize", () => {
  if (isMobile() !== lastMobile || wide() !== lastWide) { lastMobile = isMobile(); lastWide = wide(); syncNavInert(); if (["tt", "list"].includes(S.ui.tab)) render(); }
});
addEventListener("beforeunload", e => { if ($("#sheet").dataset.dirty === "1") { e.preventDefault(); e.returnValue = ""; } });

/* ================= 시작 ================= */
let started = false;
onAuthStateChanged(auth, async user => {
  if (!user) { unsub && unsub(); unsub = null; svUnsub && svUnsub(); svUnsub = null; started = false; return showLogin(); }
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#pw").value = "";
  if (started) return;
  started = true;
  const h = new Date().getHours();
  $("#hello").textContent = (h < 11 ? "좋은 아침이에요" : h < 18 ? "안녕하세요" : "오늘도 수고 많으셨어요") + ", 관리자님";
  await loadData();
  subscribeProposals();
  subscribeStats();
  go(location.hash.slice(1) || "tt", { push: false });
});
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
