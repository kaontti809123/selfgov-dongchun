// 수강생 현황 집계 — 연수구청 "수강생 전체" 엑셀을 표(2차원 배열)로 받아 숫자만 계산한다.
// 이름·생년월일·연락처는 계산할 때만 쓰고 결과에는 남기지 않는다 (저장소·사이트가 공개라서).

const norm = s => String(s ?? "").replace(/\s+/g, " ").trim();
const CANCEL_RE = /취소|대기|반려|불가/;
const REDUCE_HEAD_RE = /감면|할인|감경|경감|면제/;
const NOT_REDUCED_RE = /^(|-|없음|해당\s*없음|미해당|비해당|아니오|N|n|0|일반|정상|해당없음)$/;

/** 머리글 행을 찾아 열 이름을 만든다. 두 줄 머리글이면 "윗줄|아랫줄"로 합친다 */
function headerOf(grid) {
  const h = grid.findIndex(r => r.some(c => norm(c) === "강좌명"));
  if (h < 0) throw new Error("'강좌명' 칸을 찾지 못했어요. 연수구청에서 내려받은 '수강생 전체' 엑셀이 맞는지 확인해 주세요.");
  const top = grid[h].map(norm);
  const next = (grid[h + 1] || []).map(norm);
  const twoRows = next.some(c => /^(성명|생년월일|성별)$/.test(c)) && !next.some(c => /^\d{4}-\d{2}-\d{2}/.test(c));
  // 윗줄이 비어 있으면(병합) 앞의 값을 이어 쓴다
  let carry = "";
  const labels = top.map((t, i) => {
    if (t) carry = t;
    const sub = twoRows ? next[i] || "" : "";
    return sub ? `${t || carry}|${sub}` : t || carry;
  });
  return { labels, start: h + (twoRows ? 2 : 1) };
}

/** 열 찾기: 우선 "수강생" 묶음 안의 열, 없으면 첫 번째 */
function col(labels, re, prefer = /수강생/) {
  const hits = labels.map((l, i) => [l, i]).filter(([l]) => re.test(l.split("|").pop()));
  if (!hits.length) return -1;
  return (hits.find(([l]) => prefer.test(l)) || hits[0])[1];
}

const yearOf = s => { const m = String(s ?? "").match(/(\d{4})[-./]?\d{1,2}[-./]?\d{1,2}/); const y = m ? Number(m[1]) : NaN; return y >= 1900 && y <= 2100 ? y : null; };

/** 파일 이름(예: 수강생 전체202612.xls)이나 가장 늦은 신청일로 분기를 정한다 */
export function guessQuarter(fileName = "", dates = []) {
  let y, m;
  const f = String(fileName).match(/(20\d{2})(0[1-9]|1[0-2])(?!\d)/);
  if (f) { y = Number(f[1]); m = Number(f[2]); }
  else {
    const last = dates.map(d => String(d).match(/(20\d{2})-(\d{2})/)).filter(Boolean).map(x => x[1] + x[2]).sort().pop();
    if (last) { y = Number(last.slice(0, 4)); m = Number(last.slice(4)); }
  }
  if (!y) { const d = new Date(); y = d.getFullYear(); m = d.getMonth() + 1; }
  return { year: y, q: Math.ceil(m / 3) };
}
export const quarterKey = (y, q) => `${y}-Q${q}`;
export const quarterLabel = (y, q) => `${y}년 ${q}분기`;

/**
 * grid: 엑셀 표 (행 배열). opts.year/q: 분기, opts.fileName
 * 돌려주는 값에는 개인정보가 없다 (강좌별·전체 인원 수만).
 */
export function aggregate(grid, opts = {}) {
  const { labels, start } = headerOf(grid);
  const cTitle = col(labels, /^강좌명$/);
  const cName = col(labels, /^성명$/);
  const cBirth = col(labels, /^생년월일$/);
  const cState = col(labels, /^상태$/);
  const cDate = col(labels, /^신청일/);
  const cReduce = labels.findIndex(l => REDUCE_HEAD_RE.test(l));
  if (cBirth < 0) throw new Error("'생년월일' 칸을 찾지 못했어요.");

  const rows = grid.slice(start).filter(r => norm(r[cTitle]));
  const g = opts.year ? { year: opts.year, q: opts.q } : guessQuarter(opts.fileName, cDate >= 0 ? rows.map(r => r[cDate]) : []);
  const baseYear = opts.baseYear || g.year - 65; // 2026년이면 1961년생 이하

  const statusCounts = {};
  const progs = new Map();
  const people = new Map(); // 이름+생년월일 → {senior, reduced}  (메모리에서만 쓰고 버림)
  let cancelled = 0, badBirth = 0;
  const reducedTypes = {};

  for (const r of rows) {
    const st = norm(r[cState]) || "상태 없음";
    statusCounts[st] = (statusCounts[st] || 0) + 1;
    if (CANCEL_RE.test(st)) { cancelled++; continue; }
    const title = norm(r[cTitle]);
    const y = yearOf(r[cBirth]);
    if (y == null) badBirth++;
    const senior = y != null && y <= baseYear;
    const rv = cReduce >= 0 ? norm(r[cReduce]) : "";
    const reduced = cReduce >= 0 && !NOT_REDUCED_RE.test(rv);
    const p = progs.get(title) || { name: title, enroll: 0, senior: 0, reduced: 0, types: {} };
    p.enroll++;
    if (senior) p.senior++;
    if (reduced) { p.reduced++; p.types[rv] = (p.types[rv] || 0) + 1; reducedTypes[rv] = (reducedTypes[rv] || 0) + 1; }
    progs.set(title, p);
    const pk = `${norm(r[cName])}|${norm(r[cBirth])}`;
    const o = people.get(pk) || { senior: false, reduced: false };
    o.senior ||= senior; o.reduced ||= reduced;
    people.set(pk, o);
  }
  const list = [...progs.values()].sort((a, b) => b.senior - a.senior || b.enroll - a.enroll || a.name.localeCompare(b.name, "ko"));
  const sum = k => list.reduce((a, p) => a + p[k], 0);
  const ppl = [...people.values()];
  return {
    key: quarterKey(g.year, g.q), year: g.year, q: g.q, label: quarterLabel(g.year, g.q),
    baseYear, hasReduction: cReduce >= 0, fileName: String(opts.fileName || ""),
    total: {
      rows: rows.length, cancelled, badBirth, statusCounts,
      enroll: sum("enroll"), senior: sum("senior"), reduced: sum("reduced"),
      people: ppl.length, seniorPeople: ppl.filter(x => x.senior).length, reducedPeople: ppl.filter(x => x.reduced).length,
      reducedTypes,
    },
    programs: list,
  };
}

/** HTML 표의 행(칸마다 {text, rowspan, colspan})을 병합을 풀어 2차원 배열로 바꾼다 */
export function expandSpans(rows) {
  const grid = [];
  rows.forEach((cells, r) => {
    grid[r] ||= [];
    let c = 0;
    for (const cell of cells) {
      while (grid[r][c] !== undefined) c++;
      const rs = Math.max(1, cell.rowspan || 1), cs = Math.max(1, cell.colspan || 1);
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) { (grid[r + i] ||= [])[c + j] = cell.text; }
      c += cs;
    }
  });
  return grid.map(r => Array.from(r, v => v ?? ""));
}
